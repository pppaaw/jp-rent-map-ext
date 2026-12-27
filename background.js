"use strict";

const GEOCODE_CACHE = new Map();
const AMENITY_CACHE = new Map();
const ROUTE_CACHE = new Map();

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-helium",
  "gemini-3.5-flash-lite",
  "gemini-4-neon",
]);

function haversineMeters(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// Decode Google encoded polyline string -> [[lat, lon], ...]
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

// Simplify Japanese address progressively when exact building/banchi doesn't match Nominatim
function buildAddressCandidates(rawAddress) {
  const clean = String(rawAddress || "")
    .replace(/〒\s*\d{3}-?\d{4}/g, "")
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return [];

  const candidates = [clean];

  // Strip trailing room/building after whitespace
  const firstToken = clean.split(" ")[0];
  if (firstToken && firstToken !== clean) candidates.push(firstToken);

  // Strip numeric banchi suffix like "1-2-3" or "12番地3号" after 丁目 or ward/town
  const strippedBanchi = firstToken
    .replace(/[0-9０-９]+[-ー－][0-9０-９]+([-ー－][0-9０-９]+)?.*$/, "")
    .replace(/[0-9０-９]+番地?.*$/, "")
    .trim();
  if (strippedBanchi && strippedBanchi.length >= 4 && !candidates.includes(strippedBanchi)) {
    candidates.push(strippedBanchi);
  }

  // Keep up to 丁目
  const chomeMatch = firstToken.match(/^(.+?[0-9０-９一二三四五六七八九十]+丁目)/);
  if (chomeMatch && !candidates.includes(chomeMatch[1])) {
    candidates.push(chomeMatch[1]);
  }

  return candidates;
}

async function geocodeAddress(query, limit = 1) {
  const key = `${query}|${limit}`;
  if (GEOCODE_CACHE.has(key)) return GEOCODE_CACHE.get(key);

  const candidates = limit > 1 ? [query] : buildAddressCandidates(query);
  for (const q of candidates) {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      q
    )}&format=jsonv2&addressdetails=1&countrycodes=jp&limit=${limit}&accept-language=ja,en`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) continue;
    const rows = await res.json();
    if (Array.isArray(rows) && rows.length > 0) {
      const mapped = rows.map((r) => ({
        lat: Number(r.lat),
        lon: Number(r.lon),
        displayName: r.display_name,
        matchedQuery: q,
      }));
      const result = limit > 1 ? mapped : mapped[0];
      GEOCODE_CACHE.set(key, result);
      return result;
    }
  }

  return limit > 1 ? [] : null;
}

async function queryOverpass(ql) {
  let lastErr = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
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
}

async function findNearestStation(lat, lon) {
  const ql = `
    [out:json][timeout:10];
    (
      node["railway"="station"](around:2000,${lat},${lon});
      way["railway"="station"](around:2000,${lat},${lon});
      node["public_transport"="station"]["railway"](around:2000,${lat},${lon});
    );
    out center 15;
  `;
  try {
    const data = await queryOverpass(ql);
    let best = null;
    for (const el of data.elements || []) {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (elLat == null || elLon == null) continue;
      const name = el.tags?.name || el.tags?.["name:en"] || "";
      if (!name) continue;
      const dist = haversineMeters(lat, lon, elLat, elLon);
      if (!best || dist < best.distMeters) {
        best = {
          name,
          nameEn: el.tags?.["name:en"] || name,
          lat: elLat,
          lon: elLon,
          distMeters: dist,
        };
      }
    }
    return best;
  } catch {
    return null;
  }
}

async function fetchOsrmRoute(origin, dest, mode) {
  const profileMap = {
    driving: "driving",
    cycling: "cycling",
    walking: "foot",
  };
  const profile = profileMap[mode] || "driving";
  const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lon},${origin.lat};${dest.lon},${dest.lat}?overview=full&geometries=geojson`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data.routes?.[0];
    if (!route) throw new Error("No route found");
    const polyline = (route.geometry?.coordinates || []).map(([lng, lt]) => [lt, lng]);
    // OSRM public demo uses driving profile speeds occasionally for cycling/foot; calibrate realistic urban speeds if needed
    const distM = Math.round(route.distance);
    let durMin = Math.max(1, Math.round(route.duration / 60));
    if (mode === "walking") {
      // Standard Japan walking speed ~80 m/min (4.8 km/h)
      durMin = Math.max(1, Math.round(distM / 80));
    } else if (mode === "cycling") {
      // Urban cycling speed ~220 m/min (~13.2 km/h)
      durMin = Math.max(1, Math.round(distM / 220));
    }
    return {
      mode,
      durationMinutes: durMin,
      distanceMeters: distM,
      polyline,
      isEstimated: false,
      provider: "OSRM",
      transitLines: [],
      transfers: 0,
    };
  } catch {
    clearTimeout(timer);
    // Clean Haversine road-factor fallback
    const straight = haversineMeters(origin.lat, origin.lon, dest.lat, dest.lon);
    const roadDist = Math.round(straight * 1.25);
    const speedMPerMin = mode === "driving" ? 450 : mode === "cycling" ? 210 : 80;
    return {
      mode,
      durationMinutes: Math.max(1, Math.round(roadDist / speedMPerMin)),
      distanceMeters: roadDist,
      polyline: [
        [origin.lat, origin.lon],
        [dest.lat, dest.lon],
      ],
      isEstimated: true,
      provider: "Estimated",
      transitLines: [],
      transfers: 0,
    };
  }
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
        "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.transitDetails",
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
  for (const leg of route.legs || []) {
    for (const step of leg.steps || []) {
      const line = step.transitDetails?.transitLine;
      if (line) {
        const label = line.nameShort || line.name || "";
        if (label) transitLines.push(label);
      }
    }
  }

  return {
    mode,
    durationMinutes: Math.max(1, Math.round(sec / 60)),
    distanceMeters: route.distanceMeters || haversineMeters(origin.lat, origin.lon, dest.lat, dest.lon),
    polyline: decodePolyline(route.polyline?.encodedPolyline),
    isEstimated: false,
    provider: "Google Routes",
    transitLines,
    transfers: Math.max(0, transitLines.length - 1),
  };
}

async function computeRoute({ origin, dest, mode, googleMapsApiKey }) {
  const cacheKey = `${origin.lat.toFixed(4)},${origin.lon.toFixed(4)}->${dest.lat.toFixed(4)},${dest.lon.toFixed(4)}|${mode}|${googleMapsApiKey ? "g" : "f"}`;
  if (ROUTE_CACHE.has(cacheKey)) return ROUTE_CACHE.get(cacheKey);

  let result;
  if (googleMapsApiKey) {
    try {
      result = await fetchGoogleRoute(origin, dest, mode, googleMapsApiKey);
    } catch {
      // Fall back smoothly to free routing if Google key fails or lacks Routes API enabled
      result = null;
    }
  }

  if (!result) {
    if (mode === "transit") {
      const straight = haversineMeters(origin.lat, origin.lon, dest.lat, dest.lon);
      // If very close (< 900m), walking is usually faster than taking a train
      if (straight < 900) {
        const walkRes = await fetchOsrmRoute(origin, dest, "walking");
        result = {
          ...walkRes,
          mode: "transit",
          isEstimated: true,
          provider: "Walk (Short Distance)",
          originStation: null,
          destStation: null,
        };
      } else {
        const [stOrig, stDest] = await Promise.all([
          findNearestStation(origin.lat, origin.lon),
          findNearestStation(dest.lat, dest.lon),
        ]);
        if (stOrig && stDest && stOrig.name !== stDest.name) {
          const walk1Min = Math.round((stOrig.distMeters * 1.2) / 80);
          const walk2Min = Math.round((stDest.distMeters * 1.2) / 80);
          const railDistM = Math.round(haversineMeters(stOrig.lat, stOrig.lon, stDest.lat, stDest.lon) * 1.15);
          // Avg Japan urban subway/rail speed ~28 km/h (~467 m/min) + 5 min avg wait/transfer buffer
          const railMin = Math.max(3, Math.round(railDistM / 467));
          const waitBuffer = railDistM > 6000 ? 7 : 4;
          result = {
            mode: "transit",
            durationMinutes: Math.max(4, walk1Min + railMin + walk2Min + waitBuffer),
            distanceMeters: Math.round(stOrig.distMeters * 1.2 + railDistM + stDest.distMeters * 1.2),
            polyline: [
              [origin.lat, origin.lon],
              [stOrig.lat, stOrig.lon],
              [stDest.lat, stDest.lon],
              [dest.lat, dest.lon],
            ],
            isEstimated: true,
            provider: "Station Estimate",
            originStation: stOrig,
            destStation: stDest,
            transitLines: [`${stOrig.name} → ${stDest.name}`],
            transfers: 0,
          };
        } else {
          const estDist = Math.round(straight * 1.2);
          result = {
            mode: "transit",
            durationMinutes: Math.max(5, Math.round(estDist / 380) + 6),
            distanceMeters: estDist,
            polyline: [
              [origin.lat, origin.lon],
              [dest.lat, dest.lon],
            ],
            isEstimated: true,
            provider: "Estimate",
            originStation: stOrig,
            destStation: stDest,
            transitLines: [],
            transfers: 0,
          };
        }
      }
    } else {
      result = await fetchOsrmRoute(origin, dest, mode);
    }
  }

  ROUTE_CACHE.set(cacheKey, result);
  return result;
}

async function fetchNearbyAmenities({ lat, lon, radiusMeters = 800 }) {
  const r = Math.min(2000, Math.max(300, Number(radiusMeters) || 800));
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}|${r}`;
  if (AMENITY_CACHE.has(key)) return AMENITY_CACHE.get(key);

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

  const data = await queryOverpass(ql);
  const items = [];
  const seen = new Set();

  for (const el of data.elements || []) {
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
    } else if (tags.amenity === "pharmacy" || tags.shop === "chemist" || tags.amenity === "hospital" || tags.amenity === "clinic") {
      category = "medical";
    }
    if (!category) continue;

    const name = tags.name || tags["name:ja"] || tags["name:en"] || tags.brand || "";
    const nameEn = tags["name:en"] || tags["brand:en"] || name || category;
    const distMeters = haversineMeters(lat, lon, elLat, elLon);

    // Deduplicate same-name POIs within ~80m
    const dedupeKey = `${category}|${(name || "").toLowerCase()}|${Math.round(elLat * 1000)}|${Math.round(elLon * 1000)}`;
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
  AMENITY_CACHE.set(key, items);
  return items;
}

// Extract text from Gemini Interactions API v1 response (`steps` schema)
function extractInteractionText(data) {
  if (typeof data?.output_text === "string" && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const chunks = [];
  for (const step of data?.steps || []) {
    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const part of step.content) {
        if (part.type === "text" && typeof part.text === "string") {
          chunks.push(part.text);
        }
      }
    }
  }
  return chunks.join("\n").trim();
}

async function callGeminiInteractions({ apiKey, model, systemInstruction, input, jsonSchema }) {
  if (!apiKey) {
    throw new Error("Gemini API key is not configured.");
  }
  const selectedModel = ALLOWED_GEMINI_MODELS.has(model) ? model : "gemini-helium";

  const payload = {
    model: selectedModel,
    system_instruction: systemInstruction,
    input,
    store: false,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: jsonSchema,
    },
  };

  const res = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey.trim(),
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini API HTTP ${res.status}`;
    throw new Error(msg);
  }

  const rawText = extractInteractionText(data);
  if (!rawText) {
    throw new Error("Empty response from Gemini API");
  }
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  return JSON.parse(cleaned);
}

async function analyzeListingWithGemini({ apiKey, model, lang, property, pageText }) {
  const isEn = lang === "en";
  const systemInstruction = isEn
    ? "You are an expert Japanese rental housing advisor helping a resident evaluate a Japanese apartment listing from SUUMO or LIFULL HOME'S. Be concise, practical, and watch carefully for Japanese rental red flags and hidden fees (fixed-term lease 定期借家, propane gas プロパンガス, short-term cancellation penalty 短期解約違約金, mandatory move-out cleaning fee, key replacement fee, 24h support fee, wooden 1F noise/security, guarantor/foreigner clauses). Output strictly in English following the JSON schema."
    : "あなたは日本の賃貸不動産に詳しいアドバイザーです。SUUMOまたはLIFULL HOME'Sの物件ページを読み、借り手目線で簡潔かつ実践的に分析してください。特に定期借家、プロパンガス、短期解約違約金、退去時クリーニング費、鍵交換代、24時間サポート費、木造1階の防音・防犯、更新料や保証会社条件などの注意点・隠れコストを見逃さずに指摘してください。JSONスキーマに従い日本語で出力してください。";

  const trimmedText = String(pageText || "").slice(0, 11000);
  const input = `Current parsed snapshot:\n${JSON.stringify(property)}\n\nListing webpage text:\n${trimmedText}`;

  const schema = {
    type: "object",
    properties: {
      summary: { type: "string", description: "2-3 concise sentences summarizing this rental listing." },
      pros: {
        type: "array",
        items: { type: "string" },
        description: "3-5 clear positive highlights.",
      },
      red_flags: {
        type: "array",
        items: { type: "string" },
        description: "Hidden costs, lease traps, or potential drawbacks found in the page text.",
      },
      questions_for_agency: {
        type: "array",
        items: { type: "string" },
        description: "2-3 specific practical questions to ask the real estate agency before viewing.",
      },
      extracted_fields: {
        type: "object",
        description: "Any key listing details recovered from the page text to fill missing values.",
        properties: {
          title: { type: "string" },
          address: { type: "string" },
          rentYen: { type: "number" },
          mgmtFeeYen: { type: "number" },
          shikikinYen: { type: "number" },
          reikinYen: { type: "number" },
          layout: { type: "string" },
          areaSqm: { type: "number" },
          ageText: { type: "string" },
          structureText: { type: "string" },
          agencyName: { type: "string" },
          agencyPhone: { type: "string" },
          agencyHours: { type: "string" },
        },
      },
    },
    required: ["summary", "pros", "red_flags", "questions_for_agency"],
  };

  return callGeminiInteractions({
    apiKey,
    model,
    systemInstruction,
    input,
    jsonSchema: schema,
  });
}

async function compareListingsWithGemini({ apiKey, model, lang, destination, travelMode, listings }) {
  const isEn = lang === "en";
  const systemInstruction = isEn
    ? "You are a Japanese rental housing advisor comparing multiple saved apartments for a user. Weigh monthly total cost (rent + management fee), move-in initial cost, commute time, floor area, building age/structure, nearby living amenities, and notes. Output strictly in English matching the JSON schema."
    : "あなたは日本の賃貸選びのアドバイザーです。保存された複数の候補物件について、月額合計（賃料+管理費）、初期費用、通勤時間、広さ・構造・築年数、周辺施設、メモを総合して実践的に比較提案してください。JSONスキーマに従い日本語で出力してください。";

  const compact = listings.slice(0, 10).map((p) => ({
    id: p.id,
    title: p.title,
    source: p.source,
    address: p.address,
    monthlyTotalYen: (p.rentYen || 0) + (p.mgmtFeeYen || 0),
    shikikinYen: p.shikikinYen || 0,
    reikinYen: p.reikinYen || 0,
    initialEstimateYen: p.initialEstimateYen || 0,
    layout: p.layout,
    areaSqm: p.areaSqm,
    ageText: p.ageText,
    structureText: p.structureText,
    commuteMinutes: p.commuteMinutes,
    straightMeters: p.straightMeters,
    agencyName: p.agencyName,
    notes: p.notes || "",
    aiSummary: p.aiAnalysis?.summary || "",
    aiRedFlags: p.aiAnalysis?.red_flags || [],
  }));

  const input = `Destination: ${destination?.name || ""} (${destination?.address || ""})\nTravel mode: ${travelMode}\nCandidate listings:\n${JSON.stringify(compact, null, 2)}`;

  const schema = {
    type: "object",
    properties: {
      overall_recommendation: { type: "string", description: "Clear 2-3 sentence top recommendation and why." },
      best_value: { type: "string", description: "Which property is best value for money and brief reason." },
      best_commute: { type: "string", description: "Which property is best for commuting/location and brief reason." },
      rankings: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            verdict: { type: "string" },
            tradeoff: { type: "string" },
          },
          required: ["title", "verdict", "tradeoff"],
        },
      },
    },
    required: ["overall_recommendation", "best_value", "best_commute", "rankings"],
  };

  return callGeminiInteractions({
    apiKey,
    model,
    systemInstruction,
    input,
    jsonSchema: schema,
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case "OPEN_MAP": {
          const mapUrl = chrome.runtime.getURL("map/map.html");
          const existing = await chrome.tabs.query({ url: `${mapUrl}*` });
          if (existing.length > 0 && existing[0].id != null) {
            await chrome.tabs.update(existing[0].id, { active: true });
            if (existing[0].windowId != null) {
              await chrome.windows.update(existing[0].windowId, { focused: true });
            }
          } else {
            await chrome.tabs.create({ url: mapUrl });
          }
          sendResponse({ ok: true });
          break;
        }
        case "GEOCODE": {
          const data = await geocodeAddress(message.query, message.limit || 1);
          sendResponse({ ok: true, data });
          break;
        }
        case "ROUTE": {
          const data = await computeRoute(message);
          sendResponse({ ok: true, data });
          break;
        }
        case "AMENITIES": {
          const data = await fetchNearbyAmenities(message);
          sendResponse({ ok: true, data });
          break;
        }
        case "GEMINI_ANALYZE": {
          const data = await analyzeListingWithGemini(message);
          sendResponse({ ok: true, data });
          break;
        }
        case "GEMINI_COMPARE": {
          const data = await compareListingsWithGemini(message);
          sendResponse({ ok: true, data });
          break;
        }
        default:
          sendResponse({ ok: false, error: `Unknown message type: ${message.type}` });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();
  return true; // keep message channel open for async response
});
