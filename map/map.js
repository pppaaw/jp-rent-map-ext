(() => {
  "use strict";

  const { t, GLOSSARY_EN } = globalThis.JRM_I18N;
  const U = globalThis.JRM_UTILS;

  const AMENITY_META = {
    mall: { icon: "🛍️", cls: "cat-mall" },
    supermarket: { icon: "🛒", cls: "cat-supermarket" },
    convenience: { icon: "🏪", cls: "cat-convenience" },
    station: { icon: "🚃", cls: "cat-station" },
    medical: { icon: "💊", cls: "cat-medical" },
  };

  const state = {
    settings: { ...U.DEFAULT_SETTINGS },
    destinations: [...U.DEFAULT_DESTINATIONS],
    properties: [],
    selectedId: null,
    onlyInRadius: false,
    sortBy: "fastest",
    pickingDest: false,
    activeAmenityCats: new Set(["mall", "supermarket", "convenience", "station"]),
    amenityRadius: 1000,
    amenities: [],
    amenitiesCenterKey: "",
    amenitiesLoading: false,
    routesByPropId: new Map(),
  };

  const dom = {
    subtitle: document.getElementById("lbl-subtitle"),
    lblDest: document.getElementById("lbl-dest"),
    destSelect: document.getElementById("dest-select"),
    btnPickDest: document.getElementById("btn-pick-dest"),
    lblRadius: document.getElementById("lbl-radius"),
    valRadius: document.getElementById("val-radius"),
    radiusSlider: document.getElementById("radius-slider"),
    chkOnlyInRadius: document.getElementById("chk-only-in-radius"),
    lblOnlyInRadius: document.getElementById("lbl-only-in-radius"),
    modePills: document.getElementById("mode-pills"),
    basemapToggle: document.getElementById("basemap-toggle"),
    btnLang: document.getElementById("btn-lang"),
    pickBanner: document.getElementById("pick-banner"),
    lblAmenities: document.getElementById("lbl-amenities"),
    amenityChips: document.getElementById("amenity-chips"),
    amenityStatus: document.getElementById("amenity-status"),
    sortSelect: document.getElementById("sort-select"),
    btnAiCompare: document.getElementById("btn-ai-compare"),
    detailPanel: document.getElementById("detail-panel"),
    listContainer: document.getElementById("list-container"),
    btnLoadDemo: document.getElementById("btn-load-demo"),
    btnExport: document.getElementById("btn-export"),
    btnImport: document.getElementById("btn-import"),
    btnClearAll: document.getElementById("btn-clear-all"),
    fileImport: document.getElementById("file-import"),
    aiModal: document.getElementById("ai-modal"),
    aiModalTitle: document.getElementById("ai-modal-title"),
    aiModalBody: document.getElementById("ai-modal-body"),
    btnCloseModal: document.getElementById("btn-close-modal"),
  };

  // Leaflet layers
  let map;
  let baseLayers = {};
  let activeBaseLayer = null;
  let destMarker;
  let radiusCircle;
  let routePolyline;
  let propLayerGroup;
  let amenityLayerGroup;

  function getActiveDest() {
    return (
      state.destinations.find((d) => d.id === state.settings.activeDestinationId) ||
      state.destinations[0]
    );
  }

  // Fallback direct network helpers when previewing map.html outside extension runtime
  async function requestRoute(origin, dest, mode) {
    try {
      const res = await U.sendBgMessage({
        type: "ROUTE",
        origin,
        dest,
        mode,
        googleMapsApiKey: state.settings.googleMapsApiKey || "",
      });
      return res.data;
    } catch {
      // Direct fallback for local browser testing
      const straight = U.haversineMeters(origin.lat, origin.lon, dest.lat, dest.lon);
      if (mode === "transit") {
        const estDist = Math.round(straight * 1.2);
        return {
          mode,
          durationMinutes: Math.max(4, Math.round(estDist / 380) + 5),
          distanceMeters: estDist,
          polyline: [
            [origin.lat, origin.lon],
            [dest.lat, dest.lon],
          ],
          isEstimated: true,
          provider: "Station Estimate",
          transitLines: [],
          transfers: 0,
        };
      }
      const profile = mode === "driving" ? "driving" : mode === "cycling" ? "cycling" : "foot";
      try {
        const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lon},${origin.lat};${dest.lon},${dest.lat}?overview=full&geometries=geojson`;
        const r = await fetch(url);
        if (r.ok) {
          const data = await r.json();
          const rt = data.routes?.[0];
          if (rt) {
            const distM = Math.round(rt.distance);
            const durMin =
              mode === "walking"
                ? Math.max(1, Math.round(distM / 80))
                : mode === "cycling"
                ? Math.max(1, Math.round(distM / 220))
                : Math.max(1, Math.round(rt.duration / 60));
            return {
              mode,
              durationMinutes: durMin,
              distanceMeters: distM,
              polyline: (rt.geometry?.coordinates || []).map(([lng, lt]) => [lt, lng]),
              isEstimated: false,
              provider: "OSRM",
              transitLines: [],
              transfers: 0,
            };
          }
        }
      } catch {
        // fall through
      }
      const roadDist = Math.round(straight * 1.25);
      const speed = mode === "driving" ? 450 : mode === "cycling" ? 210 : 80;
      return {
        mode,
        durationMinutes: Math.max(1, Math.round(roadDist / speed)),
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

  async function requestAmenities(lat, lon, radiusMeters) {
    try {
      const res = await U.sendBgMessage({ type: "AMENITIES", lat, lon, radiusMeters });
      return res.data || [];
    } catch {
      // Direct Overpass fallback for local browser testing
      const ql = `[out:json][timeout:12];(node["shop"~"^(mall|department_store|supermarket|convenience|chemist)$"](around:${radiusMeters},${lat},${lon});way["shop"~"^(mall|department_store|supermarket|convenience)$"](around:${radiusMeters},${lat},${lon});node["railway"="station"](around:${radiusMeters},${lat},${lon});node["amenity"~"^(pharmacy|hospital|clinic|marketplace)$"](around:${radiusMeters},${lat},${lon}););out center 150;`;
      const endpoints = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
      ];
      for (const ep of endpoints) {
        try {
          const r = await fetch(ep, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
            body: `data=${encodeURIComponent(ql)}`,
          });
          if (!r.ok) continue;
          const data = await r.json();
          const out = [];
          const seen = new Set();
          for (const el of data.elements || []) {
            const elLat = el.lat ?? el.center?.lat;
            const elLon = el.lon ?? el.center?.lon;
            if (elLat == null || elLon == null) continue;
            const tags = el.tags || {};
            let category = null;
            if (tags.shop === "mall" || tags.shop === "department_store" || tags.amenity === "marketplace") category = "mall";
            else if (tags.shop === "supermarket") category = "supermarket";
            else if (tags.shop === "convenience") category = "convenience";
            else if (tags.railway === "station") category = "station";
            else if (tags.amenity === "pharmacy" || tags.shop === "chemist" || tags.amenity === "hospital" || tags.amenity === "clinic") category = "medical";
            if (!category) continue;
            const name = tags.name || tags["name:ja"] || tags["name:en"] || tags.brand || category;
            const nameEn = tags["name:en"] || tags["brand:en"] || name;
            const key = `${category}|${name.toLowerCase()}|${Math.round(elLat * 1000)}|${Math.round(elLon * 1000)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({
              id: `${el.type}-${el.id}`,
              category,
              name,
              nameEn,
              lat: elLat,
              lon: elLon,
              distMeters: U.haversineMeters(lat, lon, elLat, elLon),
            });
          }
          return out.sort((a, b) => a.distMeters - b.distMeters);
        } catch {
          // try next mirror
        }
      }
      return [];
    }
  }

  function initMap() {
    const dest = getActiveDest();
    map = L.map("map", { zoomControl: true }).setView([dest.lat, dest.lon], 13);

    baseLayers = {
      "gsi-pale": L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "&copy; 国土地理院 (GSI Japan Pale)",
      }),
      "gsi-std": L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "&copy; 国土地理院 (GSI Japan Std)",
      }),
      "gsi-photo": L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg", {
        maxZoom: 18,
        attribution: "&copy; 国土地理院 (GSI Aerial)",
      }),
      esri: L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          attribution: "&copy; Esri World Street Map",
        }
      ),
    };

    if (!baseLayers[state.settings.baseMap]) {
      state.settings.baseMap = "gsi-pale";
    }
    activeBaseLayer = baseLayers[state.settings.baseMap];
    activeBaseLayer.addTo(map);
    propLayerGroup = L.layerGroup().addTo(map);
    amenityLayerGroup = L.layerGroup().addTo(map);

    map.on("click", async (e) => {
      if (!state.pickingDest) return;
      state.pickingDest = false;
      const { lat, lng } = e.latlng;
      const customName =
        state.settings.lang === "en"
          ? `Pinned Spot (${lat.toFixed(3)}, ${lng.toFixed(3)})`
          : `地図で指定 (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
      const newDest = {
        id: `dest-pin-${Date.now()}`,
        name: customName,
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        lat,
        lon: lng,
      };
      state.destinations.push(newDest);
      state.settings.activeDestinationId = newDest.id;
      await U.storageSet({ destinations: state.destinations, settings: state.settings });
      state.routesByPropId.clear();
      renderAll();
      computeAllRoutes();
      refreshAmenities();
    });
  }

  function setBaseMap(kind) {
    const nextKey = baseLayers[kind] ? kind : "gsi-pale";
    state.settings.baseMap = nextKey;
    U.storageSet({ settings: state.settings });
    if (activeBaseLayer && map.hasLayer(activeBaseLayer)) {
      map.removeLayer(activeBaseLayer);
    }
    activeBaseLayer = baseLayers[nextKey];
    activeBaseLayer.addTo(map);
    dom.basemapToggle.querySelectorAll("[data-basemap]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.basemap === nextKey);
    });
  }

  function updateDestinationLayer() {
    const dest = getActiveDest();
    if (!dest || !map) return;

    if (destMarker) map.removeLayer(destMarker);
    destMarker = L.marker([dest.lat, dest.lon], {
      icon: L.divIcon({
        className: "",
        html: `<div class="jrm-dest-marker">🎯</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      }),
      zIndexOffset: 800,
    })
      .bindPopup(`<strong>🎯 ${U.escapeHtml(dest.name)}</strong><br>${U.escapeHtml(dest.address)}`)
      .addTo(map);

    if (radiusCircle) map.removeLayer(radiusCircle);
    radiusCircle = L.circle([dest.lat, dest.lon], {
      radius: state.settings.radiusMeters,
      color: "#2563eb",
      weight: 2,
      dashArray: "6 6",
      fillColor: "#3b82f6",
      fillOpacity: 0.09,
    }).addTo(map);
  }

  function getEnrichedProperties() {
    const dest = getActiveDest();
    const radius = state.settings.radiusMeters;
    return state.properties.map((p) => {
      const straightMeters =
        p.lat != null && p.lon != null && dest
          ? U.haversineMeters(p.lat, p.lon, dest.lat, dest.lon)
          : null;
      const inRadius = straightMeters != null ? straightMeters <= radius : false;
      const monthlyTotal = (p.rentYen || 0) + (p.mgmtFeeYen || 0);
      const initial = U.estimateInitialCost(p);
      const route = state.routesByPropId.get(p.id) || null;
      return {
        ...p,
        straightMeters,
        inRadius,
        monthlyTotal,
        initial,
        route,
      };
    });
  }

  function sortProperties(list) {
    const copy = [...list];
    copy.sort((a, b) => {
      if (state.sortBy === "fastest") {
        const ta = a.route?.durationMinutes ?? 9999;
        const tb = b.route?.durationMinutes ?? 9999;
        if (ta !== tb) return ta - tb;
        return (a.straightMeters ?? 999999) - (b.straightMeters ?? 999999);
      }
      if (state.sortBy === "monthly") return a.monthlyTotal - b.monthlyTotal;
      if (state.sortBy === "initial") return a.initial.total - b.initial.total;
      return (a.straightMeters ?? 999999) - (b.straightMeters ?? 999999);
    });
    return copy;
  }

  function renderMapMarkers(enriched) {
    propLayerGroup.clearLayers();
    const lang = state.settings.lang;
    const visible = state.onlyInRadius ? enriched.filter((p) => p.inRadius) : enriched;

    visible.forEach((p) => {
      if (p.lat == null || p.lon == null) return;
      const isSelected = p.id === state.selectedId;
      const timeTxt = p.route
        ? `${p.route.isEstimated ? "~" : ""}${p.route.durationMinutes}${lang === "ja" ? "分" : "m"}`
        : p.straightMeters != null
        ? U.formatDistance(p.straightMeters)
        : "";
      const cls = `jrm-prop-pin${p.inRadius ? "" : " out-range"}${isSelected ? " selected" : ""}`;
      const html = `<div class="${cls}">${U.escapeHtml(U.formatYen(p.monthlyTotal, lang))}${
        timeTxt ? ` · ${U.escapeHtml(timeTxt)}` : ""
      }</div>`;

      const marker = L.marker([p.lat, p.lon], {
        icon: L.divIcon({ className: "", html, iconSize: null }),
        zIndexOffset: isSelected ? 900 : p.inRadius ? 500 : 200,
      });
      marker.on("click", () => selectProperty(p.id));
      marker.addTo(propLayerGroup);
    });

    // Draw commute polyline for selected property
    if (routePolyline) {
      map.removeLayer(routePolyline);
      routePolyline = null;
    }
    const sel = enriched.find((p) => p.id === state.selectedId);
    if (sel?.route?.polyline?.length >= 2) {
      const isEstTransit = sel.route.mode === "transit" && sel.route.isEstimated;
      routePolyline = L.polyline(sel.route.polyline, {
        color: isEstTransit ? "#7c3aed" : "#0f766e",
        weight: 5,
        opacity: 0.85,
        dashArray: isEstTransit ? "8 8" : null,
      }).addTo(map);
    }
  }

  function renderAmenityMarkers() {
    amenityLayerGroup.clearLayers();
    const lang = state.settings.lang;
    const filtered = state.amenities.filter((a) => state.activeAmenityCats.has(a.category));
    filtered.forEach((a) => {
      const meta = AMENITY_META[a.category];
      if (!meta) return;
      const label = lang === "en" && a.nameEn ? a.nameEn : a.name;
      const walkMin = Math.max(1, Math.round(a.distMeters / 80));
      const m = L.marker([a.lat, a.lon], {
        icon: L.divIcon({
          className: "",
          html: `<div class="jrm-amenity-dot ${meta.cls}">${meta.icon}</div>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
        zIndexOffset: 100,
      }).bindPopup(
        `<strong>${meta.icon} ${U.escapeHtml(label)}</strong><br>${U.escapeHtml(
          U.formatDistance(a.distMeters)
        )} (🚶 ~${walkMin} ${U.escapeHtml(t(lang, "minUnit"))})`
      );
      m.addTo(amenityLayerGroup);
    });
  }

  function getAmenityCenter() {
    const sel = state.properties.find((p) => p.id === state.selectedId);
    if (sel && sel.lat != null && sel.lon != null) {
      return { lat: sel.lat, lon: sel.lon, label: sel.title };
    }
    const dest = getActiveDest();
    return dest ? { lat: dest.lat, lon: dest.lon, label: dest.name } : null;
  }

  async function refreshAmenities(force = false) {
    const center = getAmenityCenter();
    if (!center) return;
    const key = `${center.lat.toFixed(4)},${center.lon.toFixed(4)}|${state.amenityRadius}`;
    if (!force && key === state.amenitiesCenterKey && state.amenities.length > 0) {
      renderAmenityMarkers();
      return;
    }
    state.amenitiesCenterKey = key;
    state.amenitiesLoading = true;
    dom.amenityStatus.textContent = t(state.settings.lang, "amenityLoading");
    dom.amenityStatus.classList.remove("hidden");
    try {
      state.amenities = await requestAmenities(center.lat, center.lon, state.amenityRadius);
      renderAmenityMarkers();
    } catch {
      state.amenities = [];
    } finally {
      state.amenitiesLoading = false;
      dom.amenityStatus.classList.add("hidden");
      if (state.selectedId) {
        renderSidebar(getEnrichedProperties());
      }
    }
  }

  async function computeAllRoutes() {
    const dest = getActiveDest();
    if (!dest) return;
    const mode = state.settings.travelMode;
    const valid = state.properties.filter((p) => p.lat != null && p.lon != null);
    await Promise.all(
      valid.map(async (p) => {
        const r = await requestRoute({ lat: p.lat, lon: p.lon }, { lat: dest.lat, lon: dest.lon }, mode);
        state.routesByPropId.set(p.id, r);
      })
    );
    const enriched = getEnrichedProperties();
    renderMapMarkers(enriched);
    renderSidebar(enriched);
  }

  async function selectProperty(propId) {
    state.selectedId = propId;
    const enriched = getEnrichedProperties();
    const sel = enriched.find((p) => p.id === propId);
    renderMapMarkers(enriched);
    renderSidebar(enriched);
    if (sel && sel.lat != null && sel.lon != null) {
      map.panTo([sel.lat, sel.lon], { animate: true });
      if (!sel.route) {
        const dest = getActiveDest();
        if (dest) {
          const r = await requestRoute(
            { lat: sel.lat, lon: sel.lon },
            { lat: dest.lat, lon: dest.lon },
            state.settings.travelMode
          );
          state.routesByPropId.set(sel.id, r);
          const refreshed = getEnrichedProperties();
          renderMapMarkers(refreshed);
          renderSidebar(refreshed);
        }
      }
      refreshAmenities(false);
    }
  }

  async function deleteProperty(propId) {
    state.properties = state.properties.filter((p) => p.id !== propId);
    if (state.selectedId === propId) state.selectedId = null;
    await U.storageSet({ properties: state.properties });
    renderAll();
  }

  function renderDetailPanel(sel) {
    const lang = state.settings.lang;
    const dest = getActiveDest();
    const gmapsUrl = dest
      ? U.buildGoogleMapsDirectionsUrl(sel, dest, state.settings.travelMode)
      : "https://www.google.com/maps";

    const counts = { mall: 0, supermarket: 0, convenience: 0, station: 0, medical: 0 };
    state.amenities.forEach((a) => {
      if (counts[a.category] != null) counts[a.category]++;
    });
    const nearestStation = state.amenities.find((a) => a.category === "station");
    const notableAmenities = state.amenities
      .filter((a) => state.activeAmenityCats.has(a.category))
      .slice(0, 8);

    const summaryStr = t(lang, "amenityCountFmt", {
      radius: state.amenityRadius,
      station: counts.station,
      mall: counts.mall,
      supermarket: counts.supermarket,
      convenience: counts.convenience,
      medical: counts.medical,
    });

    const routeLine = sel.route
      ? `${sel.route.isEstimated ? "~" : ""}${sel.route.durationMinutes} ${t(lang, "minUnit")} · ${U.formatDistance(
          sel.route.distanceMeters
        )} (${sel.route.provider})`
      : t(lang, "calculatingRoute");

    const shikikinTip = lang === "en" ? ` title="${U.escapeHtml(GLOSSARY_EN.shikikin)}"` : "";
    const reikinTip = lang === "en" ? ` title="${U.escapeHtml(GLOSSARY_EN.reikin)}"` : "";

    dom.detailPanel.innerHTML = `
      <button type="button" class="detail-back" id="btn-detail-back">← ${U.escapeHtml(t(lang, "backToList"))}</button>

      <div class="detail-section">
        <div class="badge-row" style="margin-bottom:5px;">
          <span class="badge badge-source">${U.escapeHtml(sel.source)}</span>
          <span class="badge ${sel.inRadius ? "badge-in" : "badge-out"}">${U.escapeHtml(
            sel.inRadius ? t(lang, "inRadiusTag") : t(lang, "outRadiusTag")
          )}</span>
        </div>
        <h2 class="detail-title">${U.escapeHtml(sel.title)}</h2>
        <div style="font-size:12px;color:#475569;">📍 ${U.escapeHtml(sel.address || "-")}</div>
        <div class="detail-grid">
          <div class="detail-kv"><span>${U.escapeHtml(t(lang, "monthlyTotal"))}</span><strong>${U.escapeHtml(
            U.formatYen(sel.monthlyTotal, lang)
          )}</strong></div>
          <div class="detail-kv"><span>${U.escapeHtml(t(lang, "initialEstimate"))}</span><strong>≈ ${U.escapeHtml(
            U.formatYen(sel.initial.total, lang)
          )}</strong></div>
          <div class="detail-kv"${shikikinTip}><span>${U.escapeHtml(t(lang, "shikikin"))}</span><strong>${
            sel.shikikinYen ? U.escapeHtml(U.formatYen(sel.shikikinYen, lang)) : U.escapeHtml(t(lang, "none"))
          }</strong></div>
          <div class="detail-kv"${reikinTip}><span>${U.escapeHtml(t(lang, "reikin"))}</span><strong>${
            sel.reikinYen ? U.escapeHtml(U.formatYen(sel.reikinYen, lang)) : U.escapeHtml(t(lang, "none"))
          }</strong></div>
          <div class="detail-kv"><span>${U.escapeHtml(t(lang, "layout"))} / ${U.escapeHtml(
            t(lang, "area")
          )}</span><strong>${U.escapeHtml(sel.layout || "-")} · ${sel.areaSqm ? `${sel.areaSqm}㎡` : "-"}</strong></div>
          <div class="detail-kv"><span>${U.escapeHtml(t(lang, "age"))} / ${U.escapeHtml(
            t(lang, "structure")
          )}</span><strong>${U.escapeHtml([sel.ageText, sel.structureText].filter(Boolean).join(" / ") || "-")}</strong></div>
        </div>
        <a class="detail-link-btn" href="${U.escapeHtml(sel.url)}" target="_blank" rel="noopener noreferrer">
          ${U.escapeHtml(t(lang, "openOriginal"))} ↗
        </a>
      </div>

      <div class="detail-section">
        <h3>🎯 ${U.escapeHtml(t(lang, "destination"))}: ${U.escapeHtml(dest?.name || "")}</h3>
        <div style="font-size:15px;font-weight:800;color:#0f766e;">${U.escapeHtml(routeLine)}</div>
        ${
          sel.route?.transitLines?.length
            ? `<div style="margin-top:4px;font-size:11.5px;color:#1e40af;font-weight:600;">🚃 ${U.escapeHtml(
                sel.route.transitLines.join(" → ")
              )}</div>`
            : ""
        }
        ${
          sel.straightMeters != null
            ? `<div style="margin-top:3px;font-size:11.5px;color:#64748b;">${U.escapeHtml(
                t(lang, "straightLine")
              )}: ${U.escapeHtml(U.formatDistance(sel.straightMeters))}</div>`
            : ""
        }
        <a style="display:inline-block;margin-top:6px;font-weight:700;color:#1d4ed8;text-decoration:none;font-size:12px;" href="${U.escapeHtml(
          gmapsUrl
        )}" target="_blank" rel="noopener noreferrer">${U.escapeHtml(t(lang, "openGoogleMaps"))} ↗</a>
      </div>

      <div class="detail-section">
        <h3>🛍️ ${U.escapeHtml(t(lang, "mapAmenitiesTitle"))} (${state.amenityRadius}m)</h3>
        <div class="amenity-summary-box">
          ${
            state.amenitiesLoading
              ? U.escapeHtml(t(lang, "amenityLoading"))
              : `<div>${U.escapeHtml(summaryStr)}</div>
                 ${
                   nearestStation
                     ? `<div style="margin-top:4px;font-weight:700;color:#1d4ed8;">🚃 ${U.escapeHtml(
                         t(lang, "amenityNearestStation")
                       )}: ${U.escapeHtml(
                         lang === "en" && nearestStation.nameEn ? nearestStation.nameEn : nearestStation.name
                       )} (${U.escapeHtml(U.formatDistance(nearestStation.distMeters))})</div>`
                     : ""
                 }
                 <div class="amenity-pill-list">
                   ${notableAmenities
                     .map((a) => {
                       const nm = lang === "en" && a.nameEn ? a.nameEn : a.name;
                       return `<span class="amenity-mini-pill">${AMENITY_META[a.category].icon} ${U.escapeHtml(
                         nm
                       )} (${U.escapeHtml(U.formatDistance(a.distMeters))})</span>`;
                     })
                     .join("")}
                 </div>`
          }
        </div>
      </div>

      <div class="detail-section">
        <h3>🏢 ${U.escapeHtml(t(lang, "agencyTitle"))}</h3>
        <div style="font-weight:800;font-size:13.5px;margin-bottom:4px;">${U.escapeHtml(
          sel.agencyName || t(lang, "agencyUnknown")
        )}</div>
        ${
          sel.agencyPhone
            ? `<div>📞 <a href="tel:${U.escapeHtml(sel.agencyPhone)}" style="color:#0f766e;font-weight:700;text-decoration:none;">${U.escapeHtml(
                sel.agencyPhone
              )}</a></div>`
            : ""
        }
        ${sel.agencyHours ? `<div style="font-size:12px;color:#475569;">🕒 ${U.escapeHtml(sel.agencyHours)}</div>` : ""}
        ${sel.agencyHoliday ? `<div style="font-size:12px;color:#475569;">📅 ${U.escapeHtml(sel.agencyHoliday)}</div>` : ""}
      </div>

      ${
        sel.aiAnalysis
          ? `<div class="detail-section">
              <h3>✨ ${U.escapeHtml(t(lang, "aiTitle"))}</h3>
              <p style="margin:0 0 6px;">${U.escapeHtml(sel.aiAnalysis.summary || "")}</p>
              ${
                sel.aiAnalysis.red_flags?.length
                  ? `<div style="color:#b91c1c;font-weight:700;font-size:11.5px;">⚠️ ${U.escapeHtml(
                      t(lang, "aiRedFlags")
                    )}</div><ul style="margin:3px 0 0;padding-left:16px;font-size:11.5px;">${sel.aiAnalysis.red_flags
                      .map((x) => `<li>${U.escapeHtml(x)}</li>`)
                      .join("")}</ul>`
                  : ""
              }
            </div>`
          : ""
      }

      <div class="detail-section">
        <h3>📝 ${U.escapeHtml(t(lang, "notesLabel"))}</h3>
        <textarea id="detail-notes-input" class="detail-notes" placeholder="${U.escapeHtml(
          t(lang, "notesPlaceholder")
        )}">${U.escapeHtml(sel.notes || "")}</textarea>
      </div>
    `;

    document.getElementById("btn-detail-back").addEventListener("click", () => {
      state.selectedId = null;
      const e2 = getEnrichedProperties();
      renderMapMarkers(e2);
      renderSidebar(e2);
    });

    document.getElementById("detail-notes-input").addEventListener("input", async (e) => {
      const target = state.properties.find((x) => x.id === sel.id);
      if (target) {
        target.notes = e.target.value;
        await U.storageSet({ properties: state.properties });
      }
    });
  }

  function renderSidebar(enriched) {
    const lang = state.settings.lang;
    const sel = enriched.find((p) => p.id === state.selectedId);

    if (sel) {
      dom.detailPanel.classList.remove("hidden");
      dom.listContainer.classList.add("hidden");
      renderDetailPanel(sel);
      return;
    }

    dom.detailPanel.classList.add("hidden");
    dom.listContainer.classList.remove("hidden");

    const filtered = state.onlyInRadius ? enriched.filter((p) => p.inRadius) : enriched;
    const sorted = sortProperties(filtered);

    if (state.properties.length === 0) {
      dom.listContainer.innerHTML = `
        <div class="empty-state">
          <h3>${U.escapeHtml(t(lang, "noSavedTitle"))}</h3>
          <p>${U.escapeHtml(t(lang, "noSavedDesc"))}</p>
          <button type="button" class="empty-demo-btn" id="btn-empty-demo">${U.escapeHtml(
            t(lang, "loadDemoBtn")
          )}</button>
        </div>
      `;
      document.getElementById("btn-empty-demo").addEventListener("click", loadDemoData);
      return;
    }

    if (sorted.length === 0) {
      dom.listContainer.innerHTML = `
        <div class="empty-state">
          <h3>${U.escapeHtml(t(lang, "outRadiusTag"))}</h3>
          <p>${
            lang === "en"
              ? "No saved properties inside the current radius. Expand the radius slider or uncheck 'Inside radius only'."
              : "指定した半径内に保存物件がありません。半径スライダーを広げるか「範囲内のみ表示」を外してください。"
          }</p>
        </div>
      `;
      return;
    }

    dom.listContainer.innerHTML = "";
    sorted.forEach((p) => {
      const card = document.createElement("article");
      card.className = `prop-card${p.id === state.selectedId ? " selected" : ""}`;
      const commuteStr = p.route
        ? `${p.route.isEstimated ? "~" : ""}${p.route.durationMinutes} ${t(lang, "minUnit")}`
        : "…";
      card.innerHTML = `
        <div class="prop-card-top">
          <div class="badge-row">
            <span class="badge badge-source">${U.escapeHtml(p.source)}</span>
            <span class="badge ${p.inRadius ? "badge-in" : "badge-out"}">${U.escapeHtml(
              p.inRadius ? t(lang, "inRadiusTag") : t(lang, "outRadiusTag")
            )}</span>
          </div>
          <button type="button" class="card-del-btn" title="${U.escapeHtml(t(lang, "popupDelete"))}" data-del="${U.escapeHtml(
            p.id
          )}">✕</button>
        </div>
        <h3 class="prop-card-title">${U.escapeHtml(p.title)}</h3>
        <p class="prop-card-addr">📍 ${U.escapeHtml(p.address || "-")}</p>
        <div class="prop-card-metrics">
          <span class="prop-card-price">${U.escapeHtml(U.formatYen(p.monthlyTotal, lang))}</span>
          <span class="prop-card-commute">⏱ ${U.escapeHtml(commuteStr)}</span>
        </div>
        <div class="prop-card-meta">
          <span>${U.escapeHtml(p.layout || "-")} ${p.areaSqm ? `${p.areaSqm}㎡` : ""}</span>
          <span>${U.escapeHtml(t(lang, "straightLine"))}: ${U.escapeHtml(
            U.formatDistance(p.straightMeters)
          )}</span>
          ${p.agencyName ? `<span>🏢 ${U.escapeHtml(p.agencyName)}</span>` : ""}
        </div>
      `;
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-del]")) return;
        selectProperty(p.id);
      });
      card.querySelector("[data-del]").addEventListener("click", (e) => {
        e.stopPropagation();
        deleteProperty(p.id);
      });
      dom.listContainer.appendChild(card);
    });
  }

  function renderI18nChrome() {
    const lang = state.settings.lang;
    document.documentElement.lang = lang;
    dom.subtitle.textContent = t(lang, "appSubtitle");
    dom.lblDest.textContent = t(lang, "destination");
    dom.btnPickDest.title = t(lang, "mapClickSetDest");
    dom.btnPickDest.classList.toggle("active", state.pickingDest);
    dom.pickBanner.textContent = t(lang, "mapClickSetDestActive");
    dom.pickBanner.classList.toggle("hidden", !state.pickingDest);

    dom.lblRadius.textContent = t(lang, "mapRadius");
    dom.valRadius.textContent = U.formatDistance(state.settings.radiusMeters);
    dom.radiusSlider.value = String(state.settings.radiusMeters);
    dom.lblOnlyInRadius.textContent = t(lang, "mapOnlyInRadius");
    dom.chkOnlyInRadius.checked = state.onlyInRadius;

    dom.basemapToggle.querySelectorAll("[data-basemap]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.basemap === state.settings.baseMap);
    });
    dom.btnLang.textContent = lang === "ja" ? "EN" : "日本語";

    dom.lblAmenities.textContent = t(lang, "mapAmenitiesTitle");
    dom.btnAiCompare.textContent = t(lang, "aiCompareBtn");
    dom.btnLoadDemo.textContent = t(lang, "loadDemoBtn");
    dom.btnExport.textContent = t(lang, "exportJsonBtn");
    dom.btnImport.textContent = t(lang, "importJsonBtn");
    dom.btnClearAll.textContent = t(lang, "clearAllBtn");
    dom.aiModalTitle.textContent = `✨ ${t(lang, "aiCompareTitle")}`;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(lang, el.dataset.i18n);
    });

    // Destination select
    dom.destSelect.innerHTML = state.destinations
      .map(
        (d) =>
          `<option value="${U.escapeHtml(d.id)}" ${
            d.id === state.settings.activeDestinationId ? "selected" : ""
          }>${U.escapeHtml(d.name)}</option>`
      )
      .join("");

    // Mode pills
    dom.modePills.querySelectorAll(".mode-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mode === state.settings.travelMode);
    });
  }

  function renderAll() {
    renderI18nChrome();
    updateDestinationLayer();
    const enriched = getEnrichedProperties();
    renderMapMarkers(enriched);
    renderSidebar(enriched);
    renderAmenityMarkers();
  }

  async function loadDemoData() {
    const existingIds = new Set(state.properties.map((p) => p.id));
    const toAdd = U.DEMO_PROPERTIES.filter((d) => !existingIds.has(d.id));
    state.properties = [...toAdd, ...state.properties];
    await U.storageSet({ properties: state.properties });
    renderAll();
    computeAllRoutes();
    const dest = getActiveDest();
    if (dest) map.setView([dest.lat, dest.lon], 13);
    refreshAmenities(true);
  }

  async function runAiCompare() {
    const lang = state.settings.lang;
    dom.aiModal.classList.remove("hidden");

    if (state.properties.length < 2) {
      dom.aiModalBody.innerHTML = `<p>${U.escapeHtml(t(lang, "aiCompareNeedTwo"))}</p>`;
      return;
    }
    if (!state.settings.geminiApiKey) {
      dom.aiModalBody.innerHTML = `<p>${U.escapeHtml(t(lang, "aiNoKeyHint"))}</p>`;
      return;
    }

    dom.aiModalBody.innerHTML = `<p>${U.escapeHtml(t(lang, "aiCompareRunning"))}</p>`;
    try {
      const enriched = getEnrichedProperties().map((p) => ({
        ...p,
        initialEstimateYen: p.initial.total,
        commuteMinutes: p.route?.durationMinutes ?? null,
      }));
      const res = await U.sendBgMessage({
        type: "GEMINI_COMPARE",
        apiKey: state.settings.geminiApiKey,
        model: state.settings.geminiModel || "gemini-helium",
        lang,
        destination: getActiveDest(),
        travelMode: state.settings.travelMode,
        listings: enriched,
      });
      const r = res.data;
      dom.aiModalBody.innerHTML = `
        <div class="ai-rank-card" style="background:#eff6ff;border-color:#93c5fd;">
          <strong>🏆 ${lang === "en" ? "Overall Recommendation" : "総合おすすめ"}</strong>
          <p style="margin:5px 0 0;">${U.escapeHtml(r.overall_recommendation || "")}</p>
        </div>
        <div class="detail-grid" style="margin-top:0;">
          <div class="ai-rank-card">
            <strong>💰 ${lang === "en" ? "Best Value" : "コスパ重視"}</strong>
            <p style="margin:4px 0 0;font-size:12px;">${U.escapeHtml(r.best_value || "")}</p>
          </div>
          <div class="ai-rank-card">
            <strong>🚃 ${lang === "en" ? "Best Commute" : "通勤・立地重視"}</strong>
            <p style="margin:4px 0 0;font-size:12px;">${U.escapeHtml(r.best_commute || "")}</p>
          </div>
        </div>
        ${(r.rankings || [])
          .map(
            (item, idx) => `
          <div class="ai-rank-card">
            <strong>#${idx + 1} ${U.escapeHtml(item.title)}</strong>
            <div style="margin-top:3px;">${U.escapeHtml(item.verdict)}</div>
            <div style="margin-top:3px;font-size:11.5px;color:#64748b;">⚖️ ${U.escapeHtml(item.tradeoff)}</div>
          </div>`
          )
          .join("")}
      `;
    } catch (err) {
      dom.aiModalBody.innerHTML = `<p style="color:#b91c1c;">${U.escapeHtml(err.message)}</p>`;
    }
  }

  function bindEvents() {
    dom.btnLang.addEventListener("click", async () => {
      state.settings.lang = state.settings.lang === "ja" ? "en" : "ja";
      await U.storageSet({ settings: state.settings });
      renderAll();
    });

    dom.destSelect.addEventListener("change", async (e) => {
      state.settings.activeDestinationId = e.target.value;
      await U.storageSet({ settings: state.settings });
      state.routesByPropId.clear();
      const dest = getActiveDest();
      if (dest) map.setView([dest.lat, dest.lon], 13);
      renderAll();
      computeAllRoutes();
      refreshAmenities(false);
    });

    dom.btnPickDest.addEventListener("click", () => {
      state.pickingDest = !state.pickingDest;
      renderI18nChrome();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.pickingDest) {
          state.pickingDest = false;
          renderI18nChrome();
        }
        dom.aiModal.classList.add("hidden");
      }
    });

    dom.radiusSlider.addEventListener("input", async (e) => {
      state.settings.radiusMeters = Number(e.target.value);
      dom.valRadius.textContent = U.formatDistance(state.settings.radiusMeters);
      updateDestinationLayer();
      const enriched = getEnrichedProperties();
      renderMapMarkers(enriched);
      renderSidebar(enriched);
      await U.storageSet({ settings: state.settings });
    });

    dom.chkOnlyInRadius.addEventListener("change", (e) => {
      state.onlyInRadius = e.target.checked;
      const enriched = getEnrichedProperties();
      renderMapMarkers(enriched);
      renderSidebar(enriched);
    });

    dom.modePills.querySelectorAll(".mode-pill").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.settings.travelMode = btn.dataset.mode;
        await U.storageSet({ settings: state.settings });
        state.routesByPropId.clear();
        renderAll();
        computeAllRoutes();
      });
    });

    dom.basemapToggle.querySelectorAll("[data-basemap]").forEach((btn) => {
      btn.addEventListener("click", () => setBaseMap(btn.dataset.basemap));
    });

    dom.amenityChips.querySelectorAll(".amenity-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = btn.dataset.cat;
        if (state.activeAmenityCats.has(cat)) {
          state.activeAmenityCats.delete(cat);
          btn.classList.remove("active");
        } else {
          state.activeAmenityCats.add(cat);
          btn.classList.add("active");
        }
        renderAmenityMarkers();
        if (state.amenities.length === 0 && state.activeAmenityCats.size > 0) {
          refreshAmenities(true);
        }
      });
    });

    document.querySelectorAll(".ar-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".ar-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.amenityRadius = Number(btn.dataset.ar);
        refreshAmenities(true);
      });
    });

    dom.sortSelect.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderSidebar(getEnrichedProperties());
    });

    dom.btnLoadDemo.addEventListener("click", loadDemoData);

    dom.btnClearAll.addEventListener("click", async () => {
      if (!state.properties.length) return;
      if (!confirm(t(state.settings.lang, "confirmClearAll"))) return;
      state.properties = [];
      state.selectedId = null;
      await U.storageSet({ properties: [] });
      renderAll();
    });

    dom.btnExport.addEventListener("click", () => {
      const blob = new Blob(
        [JSON.stringify({ destinations: state.destinations, properties: state.properties }, null, 2)],
        { type: "application/json" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `jp-rent-map-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    dom.btnImport.addEventListener("click", () => dom.fileImport.click());
    dom.fileImport.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const importedProps = Array.isArray(parsed) ? parsed : parsed.properties;
        if (!Array.isArray(importedProps)) throw new Error("Invalid format");
        const existingIds = new Set(state.properties.map((p) => p.id));
        const merged = [...state.properties];
        importedProps.forEach((p) => {
          if (p && p.title && !existingIds.has(p.id)) {
            merged.push(p);
          }
        });
        state.properties = merged;
        if (Array.isArray(parsed.destinations) && parsed.destinations.length > 0) {
          state.destinations = parsed.destinations;
        }
        await U.storageSet({ properties: state.properties, destinations: state.destinations });
        alert(t(state.settings.lang, "importSuccess", { n: importedProps.length }));
        renderAll();
        computeAllRoutes();
      } catch {
        alert(t(state.settings.lang, "importError"));
      } finally {
        dom.fileImport.value = "";
      }
    });

    dom.btnAiCompare.addEventListener("click", runAiCompare);
    dom.btnCloseModal.addEventListener("click", () => dom.aiModal.classList.add("hidden"));
    dom.aiModal.addEventListener("click", (e) => {
      if (e.target === dom.aiModal) dom.aiModal.classList.add("hidden");
    });

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;
        let routesDirty = false;
        if (changes.settings?.newValue) {
          const prevDest = state.settings.activeDestinationId;
          const prevMode = state.settings.travelMode;
          state.settings = { ...U.DEFAULT_SETTINGS, ...changes.settings.newValue };
          if (state.settings.activeDestinationId !== prevDest || state.settings.travelMode !== prevMode) {
            routesDirty = true;
          }
        }
        if (changes.destinations?.newValue) state.destinations = changes.destinations.newValue;
        if (changes.properties?.newValue) {
          state.properties = changes.properties.newValue;
          routesDirty = true;
        }
        renderAll();
        if (routesDirty) {
          state.routesByPropId.clear();
          computeAllRoutes();
        }
      });
    }
  }

  async function init() {
    const loaded = await U.loadAppState();
    state.settings = loaded.settings;
    state.destinations = loaded.destinations;
    state.properties = loaded.properties;

    initMap();
    bindEvents();
    renderAll();
    if (state.properties.length > 0) {
      computeAllRoutes();
    }
    refreshAmenities(false);
  }

  init();
})();
