(() => {
  "use strict";

  const { t, GLOSSARY_EN } = globalThis.JRM_I18N;
  const U = globalThis.JRM_UTILS;
  const P = globalThis.JRM_PARSERS;

  if (!P.isListingDetailPage(location.href, document)) {
    return;
  }
  if (document.getElementById("jrm-root")) {
    return;
  }

  const WIDGET_CSS = `
    :host {
      all: initial;
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 2147483640;
      font-family: "Segoe UI", "Hiragino Sans", "Meiryo", -apple-system, BlinkMacSystemFont, sans-serif;
      color: #0f172a;
      font-size: 13px;
      line-height: 1.45;
    }
    * { box-sizing: border-box; }
    .jrm-collapsed-tab {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border-radius: 999px;
      background: linear-gradient(135deg, #1d4ed8, #0d9488);
      color: #ffffff;
      border: 1px solid rgba(255,255,255,0.28);
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.28);
      cursor: pointer;
      font-weight: 700;
      font-size: 13px;
    }
    .jrm-collapsed-tab:hover { filter: brightness(1.06); }
    .jrm-panel {
      width: 356px;
      max-height: calc(100vh - 32px);
      display: flex;
      flex-direction: column;
      background: #ffffff;
      border-radius: 16px;
      border: 1px solid #cbd5e1;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.24);
      overflow: hidden;
    }
    .jrm-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 11px 14px;
      background: linear-gradient(135deg, #1e3a8a, #0f766e);
      color: #ffffff;
      flex-shrink: 0;
    }
    .jrm-brand {
      display: flex;
      align-items: center;
      gap: 7px;
      font-weight: 700;
      font-size: 14px;
    }
    .jrm-source-pill {
      font-size: 10px;
      padding: 2px 6px;
      border-radius: 999px;
      background: rgba(255,255,255,0.2);
      font-weight: 700;
    }
    .jrm-header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .jrm-lang-btn, .jrm-collapse-btn {
      border: 1px solid rgba(255,255,255,0.35);
      background: rgba(255,255,255,0.14);
      color: #ffffff;
      border-radius: 7px;
      padding: 3px 8px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .jrm-lang-btn:hover, .jrm-collapse-btn:hover { background: rgba(255,255,255,0.28); }
    .jrm-body {
      overflow-y: auto;
      padding: 12px 14px;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .jrm-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 10px 12px;
    }
    .jrm-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .jrm-section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #475569;
    }
    .jrm-link-btn {
      border: none;
      background: none;
      color: #1d4ed8;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      padding: 0;
    }
    .jrm-link-btn:hover { text-decoration: underline; }
    .jrm-prop-title {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 2px;
      word-break: break-word;
    }
    .jrm-prop-addr {
      font-size: 11.5px;
      color: #475569;
      margin: 0 0 8px;
    }
    .jrm-price-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }
    .jrm-price-big {
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
    }
    .jrm-price-sub {
      font-size: 11.5px;
      color: #475569;
    }
    .jrm-fee-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 6px;
      margin-top: 6px;
    }
    .jrm-fee-item {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 5px 8px;
      font-size: 11.5px;
    }
    .jrm-fee-label {
      display: block;
      font-size: 10px;
      color: #64748b;
    }
    .jrm-fee-val {
      font-weight: 700;
      color: #0f172a;
    }
    .jrm-initial-bar {
      margin-top: 7px;
      padding: 6px 8px;
      border-radius: 8px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      cursor: pointer;
    }
    .jrm-initial-detail {
      margin-top: 5px;
      font-size: 11px;
      color: #475569;
      padding: 6px 8px;
      background: #ffffff;
      border-radius: 8px;
      border: 1px dashed #cbd5e1;
    }
    .jrm-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-top: 8px;
    }
    .jrm-chip {
      padding: 2px 7px;
      border-radius: 999px;
      background: #e2e8f0;
      color: #334155;
      font-size: 11px;
      font-weight: 600;
    }
    .jrm-select {
      width: 100%;
      padding: 6px 8px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 12px;
      margin-bottom: 8px;
    }
    .jrm-modes {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 5px;
      margin-bottom: 8px;
    }
    .jrm-mode-btn {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      border-radius: 8px;
      padding: 5px 4px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      text-align: center;
    }
    .jrm-mode-btn.active {
      background: #1d4ed8;
      border-color: #1d4ed8;
      color: #ffffff;
    }
    .jrm-route-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 9px;
      padding: 8px 10px;
    }
    .jrm-route-main {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .jrm-route-time {
      font-size: 18px;
      font-weight: 800;
      color: #0f766e;
    }
    .jrm-route-dist {
      font-size: 12px;
      color: #475569;
      font-weight: 600;
    }
    .jrm-route-sub {
      font-size: 11px;
      color: #64748b;
      margin-top: 3px;
    }
    .jrm-transit-lines {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 5px;
    }
    .jrm-line-pill {
      font-size: 10.5px;
      padding: 2px 6px;
      border-radius: 6px;
      background: #dbeafe;
      color: #1e40af;
      font-weight: 600;
    }
    .jrm-gmaps-link {
      display: inline-block;
      margin-top: 6px;
      font-size: 11.5px;
      font-weight: 600;
      color: #1d4ed8;
      text-decoration: none;
    }
    .jrm-gmaps-link:hover { text-decoration: underline; }
    .jrm-agency-name {
      font-weight: 700;
      font-size: 13px;
      color: #0f172a;
      margin-bottom: 3px;
    }
    .jrm-agency-meta {
      font-size: 11.5px;
      color: #475569;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .jrm-agency-meta a { color: #0f766e; font-weight: 700; text-decoration: none; }
    .jrm-ai-btn {
      width: 100%;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid #c7d2fe;
      background: linear-gradient(135deg, #eef2ff, #f0fdfa);
      color: #1e3a8a;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
    }
    .jrm-ai-btn:hover { filter: brightness(0.97); }
    .jrm-ai-btn:disabled { opacity: 0.6; cursor: wait; }
    .jrm-ai-result {
      margin-top: 8px;
      font-size: 12px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .jrm-ai-block {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 7px 9px;
    }
    .jrm-ai-block.red-flag {
      background: #fef2f2;
      border-color: #fecaca;
    }
    .jrm-ai-block h4 {
      margin: 0 0 4px;
      font-size: 11px;
      font-weight: 700;
      color: #334155;
    }
    .jrm-ai-block.red-flag h4 { color: #b91c1c; }
    .jrm-ai-block ul {
      margin: 0;
      padding-left: 16px;
    }
    .jrm-ai-block li { margin-bottom: 2px; }
    .jrm-hint {
      font-size: 11px;
      color: #64748b;
      margin-top: 6px;
    }
    .jrm-error {
      font-size: 11.5px;
      color: #b91c1c;
      margin-top: 6px;
    }
    .jrm-notes {
      width: 100%;
      min-height: 46px;
      resize: vertical;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      font-family: inherit;
      font-size: 12px;
    }
    .jrm-edit-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-top: 6px;
    }
    .jrm-edit-grid label {
      font-size: 10.5px;
      color: #475569;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .jrm-edit-grid input {
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      font-size: 12px;
      width: 100%;
    }
    .jrm-edit-grid .full { grid-column: 1 / -1; }
    .jrm-footer {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      padding: 10px 14px 12px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      flex-shrink: 0;
    }
    .jrm-btn-primary {
      border: none;
      border-radius: 9px;
      padding: 9px 10px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
      background: linear-gradient(135deg, #1d4ed8, #0f766e);
      color: #ffffff;
    }
    .jrm-btn-primary.saved {
      background: #0f766e;
    }
    .jrm-btn-secondary {
      border: 1px solid #cbd5e1;
      border-radius: 9px;
      padding: 9px 10px;
      font-weight: 700;
      font-size: 12px;
      cursor: pointer;
      background: #ffffff;
      color: #0f172a;
    }
    .jrm-btn-secondary:hover { background: #f1f5f9; }
    .jrm-small-btn {
      margin-top: 5px;
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .jrm-hidden { display: none !important; }
  `;

  const host = document.createElement("div");
  host.id = "jrm-root";
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });

  const state = {
    settings: { ...U.DEFAULT_SETTINGS },
    destinations: [...U.DEFAULT_DESTINATIONS],
    properties: [],
    property: P.parseListing(location.href, document),
    collapsed: false,
    editing: false,
    showInitialBreakdown: false,
    routeLoading: false,
    routeResult: null,
    routeError: "",
    aiLoading: false,
    aiResult: null,
    aiError: "",
    aiAppliedMsg: "",
    notes: "",
    isSaved: false,
  };

  function getActiveDest() {
    return (
      state.destinations.find((d) => d.id === state.settings.activeDestinationId) ||
      state.destinations[0]
    );
  }

  async function ensureCoordinates() {
    if (state.property.lat != null && state.property.lon != null) return true;
    if (!state.property.address) return false;
    try {
      const res = await U.sendBgMessage({ type: "GEOCODE", query: state.property.address, limit: 1 });
      if (res?.data && res.data.lat != null) {
        state.property.lat = res.data.lat;
        state.property.lon = res.data.lon;
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }

  async function refreshRoute() {
    const dest = getActiveDest();
    if (!dest) return;
    state.routeLoading = true;
    state.routeError = "";
    render();

    const hasCoords = await ensureCoordinates();
    if (!hasCoords) {
      state.routeLoading = false;
      state.routeResult = null;
      state.routeError = t(state.settings.lang, "routeUnavailable");
      render();
      return;
    }

    try {
      const res = await U.sendBgMessage({
        type: "ROUTE",
        origin: { lat: state.property.lat, lon: state.property.lon },
        dest: { lat: dest.lat, lon: dest.lon },
        mode: state.settings.travelMode,
        googleMapsApiKey: state.settings.googleMapsApiKey || "",
      });
      state.routeResult = res.data;
    } catch (err) {
      state.routeResult = null;
      state.routeError = err.message || t(state.settings.lang, "routeUnavailable");
    } finally {
      state.routeLoading = false;
      render();
    }
  }

  async function runAiAnalysis() {
    if (!state.settings.geminiApiKey) return;
    state.aiLoading = true;
    state.aiError = "";
    state.aiAppliedMsg = "";
    render();
    try {
      const pageText = P.extractCleanPageText(document);
      const res = await U.sendBgMessage({
        type: "GEMINI_ANALYZE",
        apiKey: state.settings.geminiApiKey,
        model: state.settings.geminiModel || "gemini-helium",
        lang: state.settings.lang,
        property: state.property,
        pageText,
      });
      state.aiResult = res.data;
      // Persist AI summary if property is already saved
      if (state.isSaved) {
        await saveCurrentProperty(true);
      }
    } catch (err) {
      state.aiError = err.message || "AI analysis failed";
    } finally {
      state.aiLoading = false;
      render();
    }
  }

  function applyAiExtractedFields() {
    const ext = state.aiResult?.extracted_fields;
    if (!ext) return;
    const p = state.property;
    let addressChanged = false;
    if (!p.address && ext.address) {
      p.address = ext.address;
      p.lat = null;
      p.lon = null;
      addressChanged = true;
    }
    if (!p.rentYen && ext.rentYen) p.rentYen = Number(ext.rentYen);
    if (!p.mgmtFeeYen && ext.mgmtFeeYen) p.mgmtFeeYen = Number(ext.mgmtFeeYen);
    if (!p.shikikinYen && ext.shikikinYen) p.shikikinYen = Number(ext.shikikinYen);
    if (!p.reikinYen && ext.reikinYen) p.reikinYen = Number(ext.reikinYen);
    if (!p.layout && ext.layout) p.layout = ext.layout;
    if (!p.areaSqm && ext.areaSqm) p.areaSqm = Number(ext.areaSqm);
    if (!p.ageText && ext.ageText) p.ageText = ext.ageText;
    if (!p.structureText && ext.structureText) p.structureText = ext.structureText;
    if (!p.agencyName && ext.agencyName) p.agencyName = ext.agencyName;
    if (!p.agencyPhone && ext.agencyPhone) p.agencyPhone = ext.agencyPhone;
    if (!p.agencyHours && ext.agencyHours) p.agencyHours = ext.agencyHours;
    state.aiAppliedMsg = t(state.settings.lang, "aiApplied");
    render();
    if (addressChanged) refreshRoute();
  }

  async function saveCurrentProperty(silent = false) {
    await ensureCoordinates();
    const record = {
      ...state.property,
      notes: state.notes,
      aiAnalysis: state.aiResult || state.property.aiAnalysis || null,
      savedAt: Date.now(),
    };
    const idx = state.properties.findIndex((x) => x.id === record.id || x.url === record.url);
    if (idx >= 0) {
      state.properties[idx] = record;
    } else {
      state.properties.unshift(record);
    }
    await U.storageSet({ properties: state.properties });
    state.isSaved = true;
    if (!silent) render();
  }

  async function toggleLang() {
    state.settings.lang = state.settings.lang === "ja" ? "en" : "ja";
    await U.storageSet({ settings: state.settings });
    render();
  }

  async function setDestination(destId) {
    state.settings.activeDestinationId = destId;
    await U.storageSet({ settings: state.settings });
    refreshRoute();
  }

  async function setTravelMode(mode) {
    state.settings.travelMode = mode;
    await U.storageSet({ settings: state.settings });
    refreshRoute();
  }

  function render() {
    const lang = state.settings.lang;
    const p = state.property;
    const dest = getActiveDest();
    const monthlyTotal = (p.rentYen || 0) + (p.mgmtFeeYen || 0);
    const initial = U.estimateInitialCost(p);
    const straightM =
      p.lat != null && p.lon != null && dest
        ? U.haversineMeters(p.lat, p.lon, dest.lat, dest.lon)
        : null;
    const gmapsUrl = dest
      ? U.buildGoogleMapsDirectionsUrl(p, dest, state.settings.travelMode)
      : "https://www.google.com/maps";

    if (state.collapsed) {
      shadow.innerHTML = `
        <style>${WIDGET_CSS}</style>
        <button class="jrm-collapsed-tab" id="jrm-expand" title="${U.escapeHtml(t(lang, "expand"))}">
          🏠 ${U.escapeHtml(t(lang, "appName"))}
        </button>
      `;
      shadow.getElementById("jrm-expand").addEventListener("click", () => {
        state.collapsed = false;
        render();
      });
      return;
    }

    const specs = [
      p.layout,
      p.areaSqm ? `${p.areaSqm}㎡` : "",
      p.ageText,
      p.structureText,
      p.floorText,
      p.directionText,
    ].filter(Boolean);

    const shikikinTip = lang === "en" ? ` title="${U.escapeHtml(GLOSSARY_EN.shikikin)}"` : "";
    const reikinTip = lang === "en" ? ` title="${U.escapeHtml(GLOSSARY_EN.reikin)}"` : "";
    const mgmtTip = lang === "en" ? ` title="${U.escapeHtml(GLOSSARY_EN.mgmtFee)}"` : "";

    let routeHtml = "";
    if (state.routeLoading) {
      routeHtml = `<div class="jrm-route-sub">${U.escapeHtml(t(lang, "calculatingRoute"))}</div>`;
    } else if (state.routeError) {
      routeHtml = `<div class="jrm-error">${U.escapeHtml(state.routeError)}</div>`;
    } else if (state.routeResult) {
      const r = state.routeResult;
      const linesHtml = (r.transitLines || [])
        .map((ln) => `<span class="jrm-line-pill">${U.escapeHtml(ln)}</span>`)
        .join("");
      const badgeText =
        r.mode === "transit"
          ? r.provider === "Google Routes"
            ? t(lang, "exactTransitBadge")
            : t(lang, "estTransitBadge")
          : `${r.provider}`;
      routeHtml = `
        <div class="jrm-route-main">
          <span class="jrm-route-time">${r.isEstimated ? "~" : ""}${r.durationMinutes} ${U.escapeHtml(t(lang, "minUnit"))}</span>
          <span class="jrm-route-dist">${U.escapeHtml(U.formatDistance(r.distanceMeters))}</span>
        </div>
        ${linesHtml ? `<div class="jrm-transit-lines">${linesHtml}</div>` : ""}
        <div class="jrm-route-sub">${U.escapeHtml(badgeText)}</div>
      `;
    }

    const straightHtml =
      straightM != null
        ? `<div class="jrm-route-sub">${U.escapeHtml(t(lang, "straightLine"))}: ${U.escapeHtml(
            U.formatDistance(straightM)
          )} (${U.escapeHtml(t(lang, "walkEquiv"))} ~${Math.max(1, Math.round(straightM / 80))} ${U.escapeHtml(
            t(lang, "minUnit")
          )})</div>`
        : "";

    let aiHtml = "";
    if (!state.settings.geminiApiKey) {
      aiHtml = `<div class="jrm-hint">${U.escapeHtml(t(lang, "aiNoKeyHint"))}</div>`;
    } else {
      aiHtml = `
        <button class="jrm-ai-btn" id="jrm-ai-run" ${state.aiLoading ? "disabled" : ""}>
          ${U.escapeHtml(
            state.aiLoading
              ? t(lang, "aiAnalyzing")
              : state.aiResult
              ? t(lang, "aiReanalyzeBtn")
              : t(lang, "aiAnalyzeBtn")
          )}
        </button>
      `;
      if (state.aiError) {
        aiHtml += `<div class="jrm-error">${U.escapeHtml(state.aiError)}</div>`;
      }
      if (state.aiResult) {
        const ai = state.aiResult;
        aiHtml += `
          <div class="jrm-ai-result">
            <div class="jrm-ai-block">
              <h4>${U.escapeHtml(t(lang, "aiSummary"))}</h4>
              <div>${U.escapeHtml(ai.summary || "")}</div>
            </div>
            ${
              ai.pros?.length
                ? `<div class="jrm-ai-block"><h4>✅ ${U.escapeHtml(t(lang, "aiPros"))}</h4><ul>${ai.pros
                    .map((x) => `<li>${U.escapeHtml(x)}</li>`)
                    .join("")}</ul></div>`
                : ""
            }
            ${
              ai.red_flags?.length
                ? `<div class="jrm-ai-block red-flag"><h4>⚠️ ${U.escapeHtml(t(lang, "aiRedFlags"))}</h4><ul>${ai.red_flags
                    .map((x) => `<li>${U.escapeHtml(x)}</li>`)
                    .join("")}</ul></div>`
                : ""
            }
            ${
              ai.questions_for_agency?.length
                ? `<div class="jrm-ai-block"><h4>💬 ${U.escapeHtml(t(lang, "aiQuestions"))}</h4><ul>${ai.questions_for_agency
                    .map((x) => `<li>${U.escapeHtml(x)}</li>`)
                    .join("")}</ul></div>`
                : ""
            }
            ${
              ai.extracted_fields
                ? `<button class="jrm-small-btn" id="jrm-ai-apply">${U.escapeHtml(
                    state.aiAppliedMsg || t(lang, "aiApplyFields")
                  )}</button>`
                : ""
            }
          </div>
        `;
      }
    }

    const editFormHtml = state.editing
      ? `
        <div class="jrm-edit-grid">
          <label class="full">${U.escapeHtml(t(lang, "address"))}<input id="edit-addr" value="${U.escapeHtml(p.address)}"></label>
          <label>${U.escapeHtml(t(lang, "rent"))} (¥)<input id="edit-rent" type="number" value="${p.rentYen || 0}"></label>
          <label>${U.escapeHtml(t(lang, "mgmtFee"))} (¥)<input id="edit-mgmt" type="number" value="${p.mgmtFeeYen || 0}"></label>
          <label>${U.escapeHtml(t(lang, "shikikin"))} (¥)<input id="edit-shiki" type="number" value="${p.shikikinYen || 0}"></label>
          <label>${U.escapeHtml(t(lang, "reikin"))} (¥)<input id="edit-rei" type="number" value="${p.reikinYen || 0}"></label>
          <label class="full">${U.escapeHtml(t(lang, "agencyTitle"))}<input id="edit-agency" value="${U.escapeHtml(p.agencyName)}"></label>
          <label class="full">${U.escapeHtml(t(lang, "agencyPhone"))}<input id="edit-phone" value="${U.escapeHtml(p.agencyPhone)}"></label>
        </div>
        <div style="display:flex;gap:6px;margin-top:6px;">
          <button class="jrm-small-btn" id="jrm-edit-save">${U.escapeHtml(t(lang, "saveEdit"))}</button>
          <button class="jrm-small-btn" id="jrm-edit-cancel">${U.escapeHtml(t(lang, "cancelEdit"))}</button>
        </div>
      `
      : "";

    shadow.innerHTML = `
      <style>${WIDGET_CSS}</style>
      <aside class="jrm-panel" aria-label="JP Rent Map Assistant">
        <header class="jrm-header">
          <div class="jrm-brand">
            <span>🏠 ${U.escapeHtml(t(lang, "appName"))}</span>
            <span class="jrm-source-pill">${U.escapeHtml(p.source)}</span>
          </div>
          <div class="jrm-header-actions">
            <button class="jrm-lang-btn" id="jrm-lang">${lang === "ja" ? "EN" : "日本語"}</button>
            <button class="jrm-collapse-btn" id="jrm-collapse" title="${U.escapeHtml(t(lang, "collapse"))}">—</button>
          </div>
        </header>

        <div class="jrm-body">
          <!-- Property & Fees -->
          <section class="jrm-card">
            <div class="jrm-card-head">
              <span class="jrm-section-title">${U.escapeHtml(t(lang, "monthlyTotal"))}</span>
              <button class="jrm-link-btn" id="jrm-edit-toggle">${U.escapeHtml(t(lang, "editFields"))}</button>
            </div>
            <h2 class="jrm-prop-title">${U.escapeHtml(p.title)}</h2>
            <p class="jrm-prop-addr">📍 ${U.escapeHtml(p.address || "-")}</p>
            <div class="jrm-price-row">
              <span class="jrm-price-big">${U.escapeHtml(U.formatYen(monthlyTotal, lang))}</span>
              <span class="jrm-price-sub"${mgmtTip}>${U.escapeHtml(t(lang, "rent"))} ${U.escapeHtml(
                U.formatYen(p.rentYen, lang)
              )} + ${U.escapeHtml(U.formatYen(p.mgmtFeeYen, lang))}</span>
            </div>
            <div class="jrm-fee-grid">
              <div class="jrm-fee-item"${shikikinTip}>
                <span class="jrm-fee-label">${U.escapeHtml(t(lang, "shikikin"))}</span>
                <span class="jrm-fee-val">${p.shikikinYen ? U.escapeHtml(U.formatYen(p.shikikinYen, lang)) : U.escapeHtml(t(lang, "none"))}</span>
              </div>
              <div class="jrm-fee-item"${reikinTip}>
                <span class="jrm-fee-label">${U.escapeHtml(t(lang, "reikin"))}</span>
                <span class="jrm-fee-val">${p.reikinYen ? U.escapeHtml(U.formatYen(p.reikinYen, lang)) : U.escapeHtml(t(lang, "none"))}</span>
              </div>
            </div>
            <div class="jrm-initial-bar" id="jrm-initial-toggle">
              <span><strong>${U.escapeHtml(t(lang, "initialEstimate"))}</strong></span>
              <strong>≈ ${U.escapeHtml(U.formatYen(initial.total, lang))} ▾</strong>
            </div>
            ${
              state.showInitialBreakdown
                ? `<div class="jrm-initial-detail">
                    ${U.escapeHtml(t(lang, "initialNote"))}<br>
                    1st mo: ${U.escapeHtml(U.formatYen(initial.firstMonth, lang))} · 敷/礼: ${U.escapeHtml(
                    U.formatYen(initial.shikikin + initial.reikin, lang)
                  )} · 仲介: ${U.escapeHtml(U.formatYen(initial.agencyFee, lang))} · 保証/保険/鍵: ${U.escapeHtml(
                    U.formatYen(initial.guarantorEst + initial.fireInsuranceEst + initial.keyChangeEst, lang)
                  )}
                  </div>`
                : ""
            }
            ${specs.length ? `<div class="jrm-chips">${specs.map((s) => `<span class="jrm-chip">${U.escapeHtml(s)}</span>`).join("")}</div>` : ""}
            ${editFormHtml}
          </section>

          <!-- Fastest Commute -->
          <section class="jrm-card">
            <div class="jrm-card-head">
              <span class="jrm-section-title">🎯 ${U.escapeHtml(t(lang, "destination"))}</span>
            </div>
            <select class="jrm-select" id="jrm-dest-select">
              ${state.destinations
                .map(
                  (d) =>
                    `<option value="${U.escapeHtml(d.id)}" ${
                      d.id === state.settings.activeDestinationId ? "selected" : ""
                    }>${U.escapeHtml(d.name)}</option>`
                )
                .join("")}
            </select>
            <div class="jrm-modes">
              ${[
                ["transit", "🚃", "modeTransit"],
                ["driving", "🚗", "modeDrive"],
                ["cycling", "🚲", "modeBike"],
                ["walking", "🚶", "modeWalk"],
              ]
                .map(
                  ([m, icon, key]) =>
                    `<button class="jrm-mode-btn ${state.settings.travelMode === m ? "active" : ""}" data-mode="${m}">${icon}<br>${U.escapeHtml(
                      t(lang, key)
                    )}</button>`
                )
                .join("")}
            </div>
            <div class="jrm-route-box">
              ${routeHtml}
              ${straightHtml}
              <a class="jrm-gmaps-link" href="${U.escapeHtml(gmapsUrl)}" target="_blank" rel="noopener noreferrer">
                ${U.escapeHtml(t(lang, "openGoogleMaps"))} ↗
              </a>
            </div>
          </section>

          <!-- Real Estate Agency -->
          <section class="jrm-card">
            <div class="jrm-card-head">
              <span class="jrm-section-title">🏢 ${U.escapeHtml(t(lang, "agencyTitle"))}</span>
              <button class="jrm-link-btn" id="jrm-jump-inquiry">${U.escapeHtml(t(lang, "jumpToInquiry"))}</button>
            </div>
            <div class="jrm-agency-name">${U.escapeHtml(p.agencyName || t(lang, "agencyUnknown"))}</div>
            <div class="jrm-agency-meta">
              ${p.agencyPhone ? `<span>📞 <a href="tel:${U.escapeHtml(p.agencyPhone)}">${U.escapeHtml(p.agencyPhone)}</a></span>` : ""}
              ${p.agencyHours ? `<span>🕒 ${U.escapeHtml(t(lang, "agencyHours"))}: ${U.escapeHtml(p.agencyHours)}</span>` : ""}
              ${p.agencyHoliday ? `<span>📅 ${U.escapeHtml(t(lang, "agencyHoliday"))}: ${U.escapeHtml(p.agencyHoliday)}</span>` : ""}
            </div>
          </section>

          <!-- Gemini AI Summary -->
          <section class="jrm-card">
            <div class="jrm-card-head">
              <span class="jrm-section-title">✨ ${U.escapeHtml(t(lang, "aiTitle"))}</span>
            </div>
            ${aiHtml}
          </section>

          <!-- Notes -->
          <section class="jrm-card">
            <div class="jrm-card-head">
              <span class="jrm-section-title">📝 ${U.escapeHtml(t(lang, "notesLabel"))}</span>
            </div>
            <textarea class="jrm-notes" id="jrm-notes" placeholder="${U.escapeHtml(t(lang, "notesPlaceholder"))}">${U.escapeHtml(
              state.notes
            )}</textarea>
          </section>
        </div>

        <footer class="jrm-footer">
          <button class="jrm-btn-primary ${state.isSaved ? "saved" : ""}" id="jrm-save-btn">
            ${U.escapeHtml(state.isSaved ? t(lang, "savedProperty") : t(lang, "saveProperty"))}
          </button>
          <button class="jrm-btn-secondary" id="jrm-open-map">${U.escapeHtml(t(lang, "openCompareMap"))}</button>
        </footer>
      </aside>
    `;

    // Wire events
    shadow.getElementById("jrm-lang").addEventListener("click", toggleLang);
    shadow.getElementById("jrm-collapse").addEventListener("click", () => {
      state.collapsed = true;
      render();
    });
    shadow.getElementById("jrm-initial-toggle").addEventListener("click", () => {
      state.showInitialBreakdown = !state.showInitialBreakdown;
      render();
    });
    shadow.getElementById("jrm-edit-toggle").addEventListener("click", () => {
      state.editing = !state.editing;
      render();
    });
    if (state.editing) {
      shadow.getElementById("jrm-edit-save").addEventListener("click", () => {
        const nextAddr = shadow.getElementById("edit-addr").value.trim();
        if (nextAddr !== state.property.address) {
          state.property.address = nextAddr;
          state.property.lat = null;
          state.property.lon = null;
        }
        state.property.rentYen = Number(shadow.getElementById("edit-rent").value) || 0;
        state.property.mgmtFeeYen = Number(shadow.getElementById("edit-mgmt").value) || 0;
        state.property.shikikinYen = Number(shadow.getElementById("edit-shiki").value) || 0;
        state.property.reikinYen = Number(shadow.getElementById("edit-rei").value) || 0;
        state.property.agencyName = shadow.getElementById("edit-agency").value.trim();
        state.property.agencyPhone = shadow.getElementById("edit-phone").value.trim();
        state.editing = false;
        render();
        refreshRoute();
      });
      shadow.getElementById("jrm-edit-cancel").addEventListener("click", () => {
        state.editing = false;
        render();
      });
    }
    shadow.getElementById("jrm-dest-select").addEventListener("change", (e) => {
      setDestination(e.target.value);
    });
    shadow.querySelectorAll(".jrm-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => setTravelMode(btn.dataset.mode));
    });
    shadow.getElementById("jrm-jump-inquiry").addEventListener("click", () => {
      const target = P.findInquiryElement(document);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    const aiRun = shadow.getElementById("jrm-ai-run");
    if (aiRun) aiRun.addEventListener("click", runAiAnalysis);
    const aiApply = shadow.getElementById("jrm-ai-apply");
    if (aiApply) aiApply.addEventListener("click", applyAiExtractedFields);

    shadow.getElementById("jrm-notes").addEventListener("input", (e) => {
      state.notes = e.target.value;
    });
    shadow.getElementById("jrm-save-btn").addEventListener("click", () => saveCurrentProperty(false));
    shadow.getElementById("jrm-open-map").addEventListener("click", () => {
      U.sendBgMessage({ type: "OPEN_MAP" }).catch(() => {
        // Fallback when previewed outside extension runtime
        window.open("../map/map.html", "_blank");
      });
    });
  }

  async function init() {
    const loaded = await U.loadAppState();
    state.settings = loaded.settings;
    state.destinations = loaded.destinations;
    state.properties = loaded.properties;
    state.collapsed = state.settings.defaultExpanded === false;

    const existing = state.properties.find(
      (x) => x.id === state.property.id || x.url === state.property.url
    );
    if (existing) {
      state.isSaved = true;
      state.notes = existing.notes || "";
      state.aiResult = existing.aiAnalysis || null;
      if (existing.lat != null && existing.lon != null) {
        state.property.lat = existing.lat;
        state.property.lon = existing.lon;
      }
    }

    render();
    refreshRoute();

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== "local") return;
        let needRoute = false;
        if (changes.settings?.newValue) {
          const prevDest = state.settings.activeDestinationId;
          const prevMode = state.settings.travelMode;
          state.settings = { ...U.DEFAULT_SETTINGS, ...changes.settings.newValue };
          if (state.settings.activeDestinationId !== prevDest || state.settings.travelMode !== prevMode) {
            needRoute = true;
          }
        }
        if (changes.destinations?.newValue) {
          state.destinations = changes.destinations.newValue;
        }
        if (changes.properties?.newValue) {
          state.properties = changes.properties.newValue;
          state.isSaved = state.properties.some(
            (x) => x.id === state.property.id || x.url === state.property.url
          );
        }
        render();
        if (needRoute) refreshRoute();
      });
    }
  }

  init();
})();
