(() => {
  "use strict";

  const OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  const FOSSGIS_PROFILES = {
    driving: "routed-car",
    cycling: "routed-bike",
    walking: "routed-foot",
  };

  const EXPRESS_RE = /(特急|新幹線|ライナー|ホームライナー|エアポート|Shinkansen|Limited Express|Narita Express|Skyliner)/i;

  const ROUTE_CACHE = new Map();
  const TRACK_CACHE = new Map();
  let overpassQueue = Promise.resolve();

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function decodePolyline(encoded) {
    if (!encoded) return [];
    const points = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
      let b;
      let shift = 0;
      let result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      lat += result & 1 ? ~(result >> 1) : result >> 1;

      shift = 0;
      result = 0;
      do {
        b = encoded.charCodeAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      lng += result & 1 ? ~(result >> 1) : result >> 1;

      points.push([lat / 1e5, lng / 1e5]);
    }
    return points;
  }

  async function queryOverpass(ql, timeoutMs = 12000) {
    // Serialize Overpass requests to prevent concurrent 429/504 throttling
    const run = async () => {
      let lastErr = null;
      for (const endpoint of OVERPASS_ENDPOINTS) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
            body: `data=${encodeURIComponent(ql)}`,
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (!res.ok) {
            lastErr = new Error(`Overpass HTTP ${res.status}`);
            continue;
          }
          return await res.json();
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error("Overpass API unavailable");
    };
    const next = overpassQueue.then(run, run);
    overpassQueue = next.catch(() => {});
    return next;
  }

  // Real street routing via FOSSGIS OSRM (dedicated car, bike, foot graphs worldwide including Japan)
  async function fetchStreetRoute(origin, dest, mode = "walking") {
    const srv = FOSSGIS_PROFILES[mode] || "routed-foot";
    const urls = [
      `https://routing.openstreetmap.de/${srv}/route/v1/driving/${origin.lon},${origin.lat};${dest.lon},${dest.lat}?overview=full&geometries=geojson`,
    ];
    if (mode === "driving") {
      urls.push(
        `https://router.project-osrm.org/route/v1/driving/${origin.lon},${origin.lat};${dest.lon},${dest.lat}?overview=full&geometries=geojson`
      );
    }

    const modeColors = {
      driving: "#1d4ed8",
      cycling: "#0284c7",
      walking: "#0d9488",
    };

    for (const url of urls) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        const route = data.routes?.[0];
        if (!route || !route.geometry?.coordinates?.length) continue;

        const polyline = route.geometry.coordinates.map(([lng, lt]) => [lt, lng]);
        const distM = Math.round(route.distance);
        let durMin = Math.max(1, Math.round(route.duration / 60));
        // Keep realistic Japanese urban walking pace (~78-80 m/min) if router returns extreme value
        if (mode === "walking") {
          const jpWalkMin = Math.max(1, Math.round(distM / 78));
          durMin = Math.max(1, Math.round((durMin + jpWalkMin) / 2));
        }
        return {
          mode,
          durationMinutes: durMin,
          distanceMeters: distM,
          polyline,
          segments: [
            {
              type: mode,
              color: modeColors[mode] || "#0d9488",
              dashed: mode === "walking",
              polyline,
            },
          ],
          stops: [],
          isEstimated: false,
          provider: "OSM Street Route",
          transitLines: [],
          transfers: 0,
        };
      } catch {
        clearTimeout(timer);
      }
    }

    // Last-resort fallback only if all routing servers fail
    const straight = haversineMeters(origin.lat, origin.lon, dest.lat, dest.lon);
    const roadDist = Math.round(straight * 1.25);
    const speed = mode === "driving" ? 450 : mode === "cycling" ? 200 : 78;
    const fallbackLine = [
      [origin.lat, origin.lon],
      [dest.lat, dest.lon],
    ];
    return {
      mode,
      durationMinutes: Math.max(1, Math.round(roadDist / speed)),
      distanceMeters: roadDist,
      polyline: fallbackLine,
      segments: [
        {
          type: mode,
          color: modeColors[mode] || "#0d9488",
          dashed: true,
          polyline: fallbackLine,
        },
      ],
      stops: [],
      isEstimated: true,
      provider: "Estimated",
      transitLines: [],
      transfers: 0,
    };
  }

  // Classify station system cleanly so JR 札幌 and 地下鉄 さっぽろ are NEVER confused
  function classifyStationSystem(stopTags = {}, relTags = {}) {
    const op = `${stopTags.operator || ""} ${relTags.operator || ""} ${stopTags.network || ""} ${relTags.network || ""}`;
    const lineName = relTags.name || "";
    const isSubway =
      stopTags.subway === "yes" ||
      stopTags.station === "subway" ||
      relTags.route === "subway" ||
      /地下鉄|メトロ|交通局|Metro|Subway/i.test(op + " " + lineName);
    const isJr =
      /旅客鉄道|JR|Japan Railways/i.test(op) ||
      /^JR/i.test(lineName) ||
      (stopTags.train === "yes" && /北海道|東日本|西日本|東海|九州|四国/.test(op));
    const isTram = relTags.route === "tram" || stopTags.tram === "yes" || /市電|都電|路面/.test(lineName);

    if (isSubway) return { kind: "subway", prefixJa: "地下鉄 ", prefixEn: "Subway " };
    if (isJr) return { kind: "jr", prefixJa: "JR ", prefixEn: "JR " };
    if (isTram) return { kind: "tram", prefixJa: "路面 ", prefixEn: "Tram " };
    return { kind: "rail", prefixJa: "", prefixEn: "" };
  }

  function formatStationName(stop, rel = null) {
    const tags = stop.tags || {};
    const relTags = rel?.tags || {};
    const baseJa = tags.name || tags["name:ja"] || tags["name:en"] || "Station";
    const baseEn = tags["name:en"] || baseJa;
    const sys = classifyStationSystem(tags, relTags);
    const ja = baseJa.startsWith(sys.prefixJa.trim()) ? baseJa : `${sys.prefixJa}${baseJa}`;
    const en = baseEn.startsWith(sys.prefixEn.trim()) ? baseEn : `${sys.prefixEn}${baseEn}`;
    return { ja, en, kind: sys.kind, rawName: baseJa };
  }

  function cleanLineName(rel) {
    const raw = rel?.tags?.name || rel?.tags?.["name:ja"] || rel?.tags?.ref || "";
    if (!raw) return "";
    // Remove verbose direction suffixes like "南北線: 麻生 → 真駒内" or "(真駒内方面)"
    return raw
      .replace(/[:：].*$/, "")
      .replace(/[（(][^）)]*(?:方面|行き|bound|->|→)[^）)]*[）)]/gi, "")
      .trim();
  }

  function normalizeColor(c) {
    if (!c) return "#2563eb";
    const s = String(c).trim();
    if (/^#[0-9a-fA-F]{3,6}$/.test(s) || /^[a-zA-Z]+$/.test(s)) return s;
    return "#2563eb";
  }

  // Fetch exact railway/subway track polyline between two stop nodes on a relation
  async function fetchRelationTrackSegment(relId, origStop, destStop) {
    const cacheKey = `${relId}|${origStop.id}|${destStop.id}`;
    if (TRACK_CACHE.has(cacheKey)) return TRACK_CACHE.get(cacheKey);

    try {
      const ql = `[out:json][timeout:10];rel(${relId});out geom;`;
      const data = await queryOverpass(ql, 11000);
      const rel = data.elements?.[0];
      if (!rel || !Array.isArray(rel.members)) return null;

      // Count intermediate stops cleanly
      const stopMembers = rel.members.filter(
        (m) => m.type === "node" && (m.role || "").includes("stop") && m.lat != null
      );
      const stopIdxO = stopMembers.findIndex((m) => m.ref === origStop.id);
      const stopIdxD = stopMembers.findIndex((m) => m.ref === destStop.id);
      const stopCount =
        stopIdxO >= 0 && stopIdxD >= 0 ? Math.abs(stopIdxD - stopIdxO) : null;

      // Chain way geometries in order
      const ways = rel.members.filter((m) => m.type === "way" && Array.isArray(m.geometry) && m.geometry.length > 0);
      const pts = [];
      for (const w of ways) {
        const g = w.geometry.map((p) => [p.lat, p.lon]);
        if (!pts.length) {
          pts.push(...g);
        } else {
          const last = pts[pts.length - 1];
          const dStart = haversineMeters(last[0], last[1], g[0][0], g[0][1]);
          const dEnd = haversineMeters(last[0], last[1], g[g.length - 1][0], g[g.length - 1][1]);
          if (dEnd < dStart) g.reverse();
          const dConn = haversineMeters(last[0], last[1], g[0][0], g[0][1]);
          // Only chain if contiguous (skip huge jumps from stray yard tracks)
          if (dConn < 600) {
            pts.push(...(dConn < 5 ? g.slice(1) : g));
          }
        }
      }

      if (pts.length >= 2) {
        let idxO = 0;
        let minO = Infinity;
        let idxD = 0;
        let minD = Infinity;
        for (let i = 0; i < pts.length; i++) {
          const doM = haversineMeters(pts[i][0], pts[i][1], origStop.lat, origStop.lon);
          if (doM < minO) {
            minO = doM;
            idxO = i;
          }
          const ddM = haversineMeters(pts[i][0], pts[i][1], destStop.lat, destStop.lon);
          if (ddM < minD) {
            minD = ddM;
            idxD = i;
          }
        }
        // Validate snapped points are actually near both stops (< 500m)
        if (minO < 500 && minD < 500 && idxO !== idxD) {
          const lo = Math.min(idxO, idxD);
          const hi = Math.max(idxO, idxD);
          const sliced = pts.slice(lo, hi + 1);
          if (idxO > idxD) sliced.reverse();

          let railMeters = 0;
          for (let i = 0; i < sliced.length - 1; i++) {
            railMeters += haversineMeters(sliced[i][0], sliced[i][1], sliced[i + 1][0], sliced[i + 1][1]);
          }
          const result = { polyline: sliced, railMeters: Math.round(railMeters), stopCount };
          TRACK_CACHE.set(cacheKey, result);
          return result;
        }
      }

      // Fallback: connect intermediate stop coordinates along the line (still follows exact station curve!)
      if (stopIdxO >= 0 && stopIdxD >= 0 && stopIdxO !== stopIdxD) {
        const lo = Math.min(stopIdxO, stopIdxD);
        const hi = Math.max(stopIdxO, stopIdxD);
        const slicedStops = stopMembers.slice(lo, hi + 1).map((m) => [m.lat, m.lon]);
        if (stopIdxO > stopIdxD) slicedStops.reverse();
        let railMeters = 0;
        for (let i = 0; i < slicedStops.length - 1; i++) {
          railMeters += haversineMeters(
            slicedStops[i][0],
            slicedStops[i][1],
            slicedStops[i + 1][0],
            slicedStops[i + 1][1]
          );
        }
        const result = { polyline: slicedStops, railMeters: Math.round(railMeters), stopCount };
        TRACK_CACHE.set(cacheKey, result);
        return result;
      }
    } catch {
      // ignore and fall back
    }
    return null;
  }

  // Free smart multi-leg Japanese rail/subway transit routing
  async function computeFreeTransitRoute(origin, dest) {
    const straight = haversineMeters(origin.lat, origin.lon, dest.lat, dest.lon);

    // Cross-region (> 60km, e.g. Tokyo property vs Sapporo destination): don't waste API calls
    if (straight > 60000) {
      return {
        mode: "transit",
        durationMinutes: Math.round(straight / 1500),
        distanceMeters: straight,
        polyline: [],
        segments: [],
        stops: [],
        isEstimated: true,
        provider: "Long Distance",
        transitLines: [],
        transfers: 0,
      };
    }

    // 1. Check built-in Japan core subway/JR Dijkstra graph (0ms, works even if Overpass is 504!)
    const offlineSol = globalThis.JRM_JP_RAIL?.solveOfflineTransit(origin, dest) || null;
    const directWalk = await fetchStreetRoute(origin, dest, "walking");

    if (directWalk.distanceMeters <= 800) {
      return {
        ...directWalk,
        mode: "transit",
        provider: "Walk (Fastest)",
        isEstimated: false,
      };
    }

    if (offlineSol) {
      const { boardNode, alightNode, rideLegs, transfers } = offlineSol;
      const [walk1, walk2] = await Promise.all([
        fetchStreetRoute(origin, { lat: boardNode.lat, lon: boardNode.lon }, "walking"),
        fetchStreetRoute({ lat: alightNode.lat, lon: alightNode.lon }, dest, "walking"),
      ]);

      let railMin = 0;
      let railDistM = 0;
      const segments = [
        { type: "walk", color: "#0d9488", dashed: true, polyline: walk1.polyline },
      ];
      const stops = [
        {
          name: boardNode.nameJa,
          nameEn: boardNode.nameEn,
          lat: boardNode.lat,
          lon: boardNode.lon,
          role: "board",
          color: rideLegs[0].line.color,
        },
      ];
      const transitLines = [];
      const fullPolyline = [...walk1.polyline];

      rideLegs.forEach((leg, idx) => {
        railMin += Math.round(leg.rideMin);
        railDistM += leg.distM;
        const legPts = leg.nodes.map((n) => [n.lat, n.lon]);
        segments.push({
          type: "transit",
          color: leg.line.color,
          dashed: false,
          polyline: legPts,
        });
        fullPolyline.push(...legPts);

        const firstN = leg.nodes[0];
        const lastN = leg.nodes[leg.nodes.length - 1];
        const numStops = leg.nodes.length - 1;
        transitLines.push(`${leg.line.nameJa} (${firstN.nameJa} → ${lastN.nameJa} · ${numStops}駅)`);

        if (idx < rideLegs.length - 1) {
          const nextFirst = rideLegs[idx + 1].nodes[0];
          // Draw short transfer link if distinct platforms (e.g. JR 札幌 <-> 地下鉄 さっぽろ)
          if (haversineMeters(lastN.lat, lastN.lon, nextFirst.lat, nextFirst.lon) > 30) {
            segments.push({
              type: "walk",
              color: "#0d9488",
              dashed: true,
              polyline: [
                [lastN.lat, lastN.lon],
                [nextFirst.lat, nextFirst.lon],
              ],
            });
          }
          stops.push({
            name: lastN.nameJa,
            nameEn: lastN.nameEn,
            lat: lastN.lat,
            lon: lastN.lon,
            role: "transfer",
            color: rideLegs[idx + 1].line.color,
          });
        }
      });

      stops.push({
        name: alightNode.nameJa,
        nameEn: alightNode.nameEn,
        lat: alightNode.lat,
        lon: alightNode.lon,
        role: "alight",
        color: rideLegs[rideLegs.length - 1].line.color,
      });

      segments.push({ type: "walk", color: "#0d9488", dashed: true, polyline: walk2.polyline });
      fullPolyline.push(...walk2.polyline);

      const totalMin = walk1.durationMinutes + 4 + railMin + transfers * 5 + walk2.durationMinutes;
      if (directWalk.durationMinutes <= totalMin) {
        return {
          ...directWalk,
          mode: "transit",
          provider: "Walk (Fastest)",
          isEstimated: false,
        };
      }

      return {
        mode: "transit",
        durationMinutes: totalMin,
        distanceMeters: walk1.distanceMeters + railDistM + walk2.distanceMeters,
        polyline: fullPolyline,
        segments,
        stops,
        isEstimated: true,
        provider: "JP Rail Graph + Street Walk",
        transitLines,
        transfers,
      };
    }

    // 2. Outside built-in metro coverage: query live Overpass rail stop/relation graph
    const ql = `
      [out:json][timeout:12];
      (
        node["public_transport"="stop_position"]["train"="yes"](around:1500,${origin.lat},${origin.lon});
        node["public_transport"="stop_position"]["subway"="yes"](around:1500,${origin.lat},${origin.lon});
        node["railway"="stop"](around:1500,${origin.lat},${origin.lon});
        node["public_transport"="stop_position"]["train"="yes"](around:1500,${dest.lat},${dest.lon});
        node["public_transport"="stop_position"]["subway"="yes"](around:1500,${dest.lat},${dest.lon});
        node["railway"="stop"](around:1500,${dest.lat},${dest.lon});
      )->.stops;
      .stops out body;
      rel(bn.stops)["type"="route"]["route"~"^(train|subway|light_rail|monorail|tram)$"];
      out body;
    `;

    const ovData = await queryOverpass(ql).catch(() => null);

    const stopNodes = (ovData?.elements || []).filter((e) => e.type === "node" && e.tags?.name);
    const allRels = (ovData?.elements || []).filter((e) => e.type === "relation");

    // Split stops into origin-side and dest-side (with distance)
    const origStops = [];
    const destStops = [];
    const stopById = new Map();

    for (const s of stopNodes) {
      stopById.set(s.id, s);
      const dO = haversineMeters(origin.lat, origin.lon, s.lat, s.lon);
      const dD = haversineMeters(dest.lat, dest.lon, s.lat, s.lon);
      if (dO <= 1550) origStops.push({ ...s, distFromOrigin: dO });
      if (dD <= 1550) destStops.push({ ...s, distFromDest: dD });
    }

    const origIdSet = new Set(origStops.map((s) => s.id));
    const destIdSet = new Set(destStops.map((s) => s.id));

    // Prefer commuter lines (subway, local train, light_rail, tram) over limited express
    const commuterRels = allRels.filter((r) => !EXPRESS_RE.test(r.tags?.name || ""));
    const candidateRels = commuterRels.length > 0 ? commuterRels : allRels;

    // Map each stop to its commuter relations
    const stopRelsMap = new Map();
    for (const rel of candidateRels) {
      for (const m of rel.members || []) {
        if (m.type === "node" && stopById.has(m.ref)) {
          if (!stopRelsMap.has(m.ref)) stopRelsMap.set(m.ref, []);
          stopRelsMap.get(m.ref).push(rel);
        }
      }
    }

    // 1. Find best DIRECT (0-transfer) same-line match!
    let bestDirect = null;
    for (const rel of candidateRels) {
      const memberNodeIds = (rel.members || []).filter((m) => m.type === "node").map((m) => m.ref);
      const relOrigStops = memberNodeIds
        .filter((id) => origIdSet.has(id))
        .map((id) => origStops.find((s) => s.id === id))
        .filter(Boolean);
      const relDestStops = memberNodeIds
        .filter((id) => destIdSet.has(id))
        .map((id) => destStops.find((s) => s.id === id))
        .filter(Boolean);

      for (const so of relOrigStops) {
        for (const sd of relDestStops) {
          if (so.id === sd.id || so.tags.name === sd.tags.name) continue;
          const railStraight = haversineMeters(so.lat, so.lon, sd.lat, sd.lon);
          if (railStraight < 350) continue;

          const idxO = memberNodeIds.indexOf(so.id);
          const idxD = memberNodeIds.indexOf(sd.id);
          const estWalk1 = (so.distFromOrigin * 1.25) / 78;
          const estWalk2 = (sd.distFromDest * 1.25) / 78;
          const estRail = Math.max(2, (railStraight * 1.12) / 500);
          // Small preference for subway/urban commuter + matching direction order (idxO < idxD)
          const dirBonus = idxO >= 0 && idxD >= 0 && idxO < idxD ? -0.3 : 0;
          const score = estWalk1 + estRail + estWalk2 + 4 + dirBonus;

          if (!bestDirect || score < bestDirect.score) {
            bestDirect = { rel, origStop: so, destStop: sd, score };
          }
        }
      }
    }

    if (bestDirect) {
      const { rel, origStop, destStop } = bestDirect;
      const [walk1, walk2, track] = await Promise.all([
        fetchStreetRoute(origin, { lat: origStop.lat, lon: origStop.lon }, "walking"),
        fetchStreetRoute({ lat: destStop.lat, lon: destStop.lon }, dest, "walking"),
        fetchRelationTrackSegment(rel.id, origStop, destStop),
      ]);

      const railMeters = track?.railMeters ?? Math.round(haversineMeters(origStop.lat, origStop.lon, destStop.lat, destStop.lon) * 1.12);
      const railPolyline = track?.polyline || [
        [origStop.lat, origStop.lon],
        [destStop.lat, destStop.lon],
      ];
      // Realistic Japan rail/subway timing: ~2.1 min per stop or ~30 km/h (500 m/min)
      const railMin =
        track?.stopCount != null && track.stopCount > 0
          ? Math.max(2, Math.round(track.stopCount * 2.1))
          : Math.max(2, Math.round(railMeters / 500));
      const totalMin = walk1.durationMinutes + 4 + railMin + walk2.durationMinutes;

      // If walking directly on real streets is faster than taking the train, recommend walking!
      if (directWalk.durationMinutes <= totalMin) {
        return {
          ...directWalk,
          mode: "transit",
          provider: "Walk (Fastest)",
          isEstimated: false,
        };
      }

      const origFmt = formatStationName(origStop, rel);
      const destFmt = formatStationName(destStop, rel);
      const lineTitle = cleanLineName(rel) || (rel.tags?.route === "subway" ? "地下鉄" : "電車");
      const lineColor = normalizeColor(rel.tags?.colour);
      const stopText = track?.stopCount ? ` · ${track.stopCount}駅` : "";

      const fullPolyline = [...walk1.polyline, ...railPolyline, ...walk2.polyline];
      return {
        mode: "transit",
        durationMinutes: totalMin,
        distanceMeters: walk1.distanceMeters + railMeters + walk2.distanceMeters,
        polyline: fullPolyline,
        segments: [
          { type: "walk", color: "#0d9488", dashed: true, polyline: walk1.polyline },
          { type: "transit", color: lineColor, dashed: false, polyline: railPolyline },
          { type: "walk", color: "#0d9488", dashed: true, polyline: walk2.polyline },
        ],
        stops: [
          { name: origFmt.ja, nameEn: origFmt.en, lat: origStop.lat, lon: origStop.lon, role: "board", color: lineColor },
          { name: destFmt.ja, nameEn: destFmt.en, lat: destStop.lat, lon: destStop.lon, role: "alight", color: lineColor },
        ],
        isEstimated: true,
        provider: "OSM Rail + Walk",
        transitLines: [`${lineTitle} (${origFmt.ja} → ${destFmt.ja}${stopText})`],
        transfers: 0,
      };
    }

    // 2. Transfer fallback (no single direct line): pick best same-network / nearest station pair + REAL street walks on both ends!
    if (origStops.length > 0 && destStops.length > 0) {
      let bestPair = null;
      const topOrig = origStops.sort((a, b) => a.distFromOrigin - b.distFromOrigin).slice(0, 8);
      const topDest = destStops.sort((a, b) => a.distFromDest - b.distFromDest).slice(0, 8);

      for (const so of topOrig) {
        const oRel = (stopRelsMap.get(so.id) || [])[0] || null;
        const oSys = classifyStationSystem(so.tags, oRel?.tags);
        for (const sd of topDest) {
          if (so.tags.name === sd.tags.name) continue;
          const railStraight = haversineMeters(so.lat, so.lon, sd.lat, sd.lon);
          if (railStraight < 400) continue;
          const dRel = (stopRelsMap.get(sd.id) || [])[0] || null;
          const dSys = classifyStationSystem(sd.tags, dRel?.tags);
          // Prefer matching network (e.g. subway-to-subway or JR-to-JR) to reduce cross-operator transfer penalty
          const crossPenalty = oSys.kind === dSys.kind ? 0 : 4;
          const score =
            (so.distFromOrigin * 1.25) / 78 +
            (sd.distFromDest * 1.25) / 78 +
            (railStraight * 1.15) / 450 +
            8 +
            crossPenalty;
          if (!bestPair || score < bestPair.score) {
            bestPair = { origStop: so, destStop: sd, oRel, dRel, score };
          }
        }
      }

      if (bestPair) {
        const { origStop, destStop, oRel, dRel } = bestPair;
        const [walk1, walk2] = await Promise.all([
          fetchStreetRoute(origin, { lat: origStop.lat, lon: origStop.lon }, "walking"),
          fetchStreetRoute({ lat: destStop.lat, lon: destStop.lon }, dest, "walking"),
        ]);
        const railMeters = Math.round(haversineMeters(origStop.lat, origStop.lon, destStop.lat, destStop.lon) * 1.15);
        const railMin = Math.max(4, Math.round(railMeters / 450));
        const totalMin = walk1.durationMinutes + 8 + railMin + walk2.durationMinutes;

        if (directWalk.durationMinutes <= totalMin) {
          return {
            ...directWalk,
            mode: "transit",
            provider: "Walk (Fastest)",
            isEstimated: false,
          };
        }

        const origFmt = formatStationName(origStop, oRel);
        const destFmt = formatStationName(destStop, dRel);
        const line1 = cleanLineName(oRel);
        const line2 = cleanLineName(dRel);
        const lineDesc =
          line1 && line2 && line1 !== line2
            ? `${line1} → ${line2} (${origFmt.ja} → ${destFmt.ja})`
            : `${origFmt.ja} → ${destFmt.ja}`;
        const railSeg = [
          [origStop.lat, origStop.lon],
          [destStop.lat, destStop.lon],
        ];
        return {
          mode: "transit",
          durationMinutes: totalMin,
          distanceMeters: walk1.distanceMeters + railMeters + walk2.distanceMeters,
          polyline: [...walk1.polyline, ...railSeg, ...walk2.polyline],
          segments: [
            { type: "walk", color: "#0d9488", dashed: true, polyline: walk1.polyline },
            { type: "transit", color: "#6366f1", dashed: true, polyline: railSeg },
            { type: "walk", color: "#0d9488", dashed: true, polyline: walk2.polyline },
          ],
          stops: [
            { name: origFmt.ja, nameEn: origFmt.en, lat: origStop.lat, lon: origStop.lon, role: "board", color: "#6366f1" },
            { name: destFmt.ja, nameEn: destFmt.en, lat: destStop.lat, lon: destStop.lon, role: "alight", color: "#6366f1" },
          ],
          isEstimated: true,
          provider: "OSM Rail + Walk",
          transitLines: [lineDesc],
          transfers: 1,
        };
      }
    }

    // 3. No rail stations nearby -> return real direct walking route
    if (straight < 4000) {
      return {
        ...directWalk,
        mode: "transit",
        provider: "Walk (No Nearby Rail)",
        isEstimated: false,
      };
    }
    return {
      ...directWalk,
      mode: "transit",
      durationMinutes: Math.max(8, Math.round((straight * 1.2) / 380) + 6),
      isEstimated: true,
      provider: "Estimate",
    };
  }

  async function fetchGoogleRoute(origin, dest, mode, apiKey) {
    const modeMap = {
      transit: "TRANSIT",
      driving: "DRIVE",
      cycling: "BICYCLE",
      walking: "WALK",
    };
    const travelMode = modeMap[mode] || "TRANSIT";
    const body = {
      origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lon } } },
      destination: { location: { latLng: { latitude: dest.lat, longitude: dest.lon } } },
      travelMode,
      computeAlternativeRoutes: false,
    };
    if (travelMode === "DRIVE") {
      body.routingPreference = "TRAFFIC_AWARE";
    }

    const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.transitDetails,routes.legs.steps.polyline.encodedPolyline,routes.legs.steps.travelMode",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Google Routes API error (${res.status}): ${errText.slice(0, 140)}`);
    }

    const data = await res.json();
    const route = data.routes?.[0];
    if (!route) throw new Error("No Google route returned");

    const sec = parseInt(String(route.duration || "0").replace(/s$/, ""), 10) || 0;
    const transitLines = [];
    const segments = [];
    const stops = [];

    for (const leg of route.legs || []) {
      for (const step of leg.steps || []) {
        const pts = decodePolyline(step.polyline?.encodedPolyline);
        const td = step.transitDetails;
        if (td?.transitLine) {
          const line = td.transitLine;
          const label = line.nameShort || line.name || "";
          const color = normalizeColor(line.color);
          const dep = td.stopDetails?.departureStop;
          const arr = td.stopDetails?.arrivalStop;
          if (label) {
            const stopSuffix = dep?.name && arr?.name ? ` (${dep.name} → ${arr.name})` : "";
            transitLines.push(`${label}${stopSuffix}`);
          }
          if (dep?.location?.latLng) {
            stops.push({ name: dep.name, nameEn: dep.name, lat: dep.location.latLng.latitude, lon: dep.location.latLng.longitude, role: "board", color });
          }
          if (arr?.location?.latLng) {
            stops.push({ name: arr.name, nameEn: arr.name, lat: arr.location.latLng.latitude, lon: arr.location.latLng.longitude, role: "alight", color });
          }
          if (pts.length >= 2) segments.push({ type: "transit", color, dashed: false, polyline: pts });
        } else if (pts.length >= 2) {
          const isWalk = step.travelMode === "WALK";
          segments.push({
            type: isWalk ? "walk" : mode,
            color: isWalk ? "#0d9488" : "#1d4ed8",
            dashed: isWalk,
            polyline: pts,
          });
        }
      }
    }

    const fullPolyline = decodePolyline(route.polyline?.encodedPolyline);
    if (!segments.length && fullPolyline.length >= 2) {
      segments.push({ type: mode, color: "#1d4ed8", dashed: mode === "walking", polyline: fullPolyline });
    }

    return {
      mode,
      durationMinutes: Math.max(1, Math.round(sec / 60)),
      distanceMeters: route.distanceMeters || haversineMeters(origin.lat, origin.lon, dest.lat, dest.lon),
      polyline: fullPolyline,
      segments,
      stops,
      isEstimated: false,
      provider: "Google Routes",
      transitLines,
      transfers: Math.max(0, transitLines.length - 1),
    };
  }

  async function computeRoute({ origin, dest, mode, googleMapsApiKey }) {
    const cacheKey = `${origin.lat.toFixed(4)},${origin.lon.toFixed(4)}->${dest.lat.toFixed(4)},${dest.lon.toFixed(4)}|${mode}|${googleMapsApiKey ? "g" : "f"}`;
    if (ROUTE_CACHE.has(cacheKey)) return ROUTE_CACHE.get(cacheKey);

    let result = null;
    if (googleMapsApiKey) {
      try {
        result = await fetchGoogleRoute(origin, dest, mode, googleMapsApiKey);
      } catch {
        result = null;
      }
    }

    if (!result) {
      if (mode === "transit") {
        result = await computeFreeTransitRoute(origin, dest);
      } else {
        result = await fetchStreetRoute(origin, dest, mode);
      }
    }

    // Only cache successful non-degraded routes (don't cache temporary 504/network fallbacks)
    const isDegraded =
      !result ||
      result.provider === "Estimate" ||
      result.provider === "Estimated" ||
      result.provider === "Walk (No Nearby Rail)";
    if (!isDegraded) {
      ROUTE_CACHE.set(cacheKey, result);
    }
    return result;
  }

  async function fetchNearbyAmenities({ lat, lon, radiusMeters = 800 }) {
    const r = Math.min(2000, Math.max(300, Number(radiusMeters) || 800));
    const ql = `
      [out:json][timeout:14];
      (
        node["shop"~"^(mall|department_store|supermarket|convenience|chemist)$"](around:${r},${lat},${lon});
        way["shop"~"^(mall|department_store|supermarket|convenience)$"](around:${r},${lat},${lon});
        node["railway"="station"](around:${r},${lat},${lon});
        way["railway"="station"](around:${r},${lat},${lon});
        node["amenity"~"^(pharmacy|hospital|clinic|marketplace)$"](around:${r},${lat},${lon});
        way["amenity"~"^(hospital|clinic|marketplace)$"](around:${r},${lat},${lon});
      );
      out center 180;
    `;

    let data = null;
    try {
      data = await queryOverpass(ql);
    } catch {
      data = null;
    }
    const items = [];
    const seen = new Set();

    // If Overpass is temporarily down, still provide accurate JR/Subway stations from built-in graph
    if (!data && globalThis.JRM_JP_RAIL?.LINES) {
      for (const line of globalThis.JRM_JP_RAIL.LINES) {
        for (const [code, nameJa, nameEn, sLat, sLon] of line.stops) {
          const distMeters = haversineMeters(lat, lon, sLat, sLon);
          if (distMeters > r) continue;
          const dedupeKey = `station|${line.system}|${nameJa}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          items.push({
            id: `builtin-${line.id}-${code}`,
            category: "station",
            name: nameJa,
            nameEn,
            brand: line.nameJa,
            lat: sLat,
            lon: sLon,
            distMeters,
          });
        }
      }
      return items.sort((a, b) => a.distMeters - b.distMeters);
    }

    for (const el of data?.elements || []) {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (elLat == null || elLon == null) continue;
      const tags = el.tags || {};

      let category = null;
      if (tags.shop === "mall" || tags.shop === "department_store" || tags.amenity === "marketplace") {
        category = "mall";
      } else if (tags.shop === "supermarket") {
        category = "supermarket";
      } else if (tags.shop === "convenience") {
        category = "convenience";
      } else if (tags.railway === "station") {
        category = "station";
      } else if (
        tags.amenity === "pharmacy" ||
        tags.shop === "chemist" ||
        tags.amenity === "hospital" ||
        tags.amenity === "clinic"
      ) {
        category = "medical";
      }
      if (!category) continue;

      let name = tags.name || tags["name:ja"] || tags["name:en"] || tags.brand || "";
      let nameEn = tags["name:en"] || tags["brand:en"] || name || category;

      // Properly distinguish JR 札幌 vs 地下鉄 さっぽろ (and all JR vs Subway stations!)
      let stationKind = "";
      if (category === "station" && name) {
        const sys = classifyStationSystem(tags, {});
        stationKind = sys.kind;
        if (sys.prefixJa && !name.startsWith(sys.prefixJa.trim())) {
          name = `${sys.prefixJa}${name}`;
        }
        if (sys.prefixEn && !nameEn.startsWith(sys.prefixEn.trim())) {
          nameEn = `${sys.prefixEn}${nameEn}`;
        }
      }

      const distMeters = haversineMeters(lat, lon, elLat, elLon);
      // Include stationKind in dedupe key so JR 札幌 and 地下鉄 さっぽろ don't collapse into each other
      const dedupeKey = `${category}|${stationKind}|${(name || "").toLowerCase()}|${Math.round(elLat * 1000)}|${Math.round(elLon * 1000)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      items.push({
        id: `${el.type}-${el.id}`,
        category,
        name: name || nameEn,
        nameEn,
        brand: tags.brand || "",
        lat: elLat,
        lon: elLon,
        distMeters,
      });
    }

    items.sort((a, b) => a.distMeters - b.distMeters);
    return items;
  }

  globalThis.JRM_ROUTING = {
    queryOverpass,
    fetchStreetRoute,
    computeRoute,
    fetchNearbyAmenities,
    classifyStationSystem,
  };
})();
