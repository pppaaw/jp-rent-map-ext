(() => {
  "use strict";

  const { t } = globalThis.JRM_I18N;
  const U = globalThis.JRM_UTILS;

  const state = {
    settings: { ...U.DEFAULT_SETTINGS },
    destinations: [...U.DEFAULT_DESTINATIONS],
    properties: [],
  };

  const dom = {
    subtitle: document.getElementById("lbl-subtitle"),
    btnLang: document.getElementById("btn-lang"),
    lblSavedCount: document.getElementById("lbl-saved-count"),
    valSavedCount: document.getElementById("val-saved-count"),
    btnOpenMap: document.getElementById("btn-open-map"),
    lblDestinations: document.getElementById("lbl-destinations"),
    destList: document.getElementById("dest-list"),
    destForm: document.getElementById("dest-form"),
    destName: document.getElementById("dest-name"),
    destAddr: document.getElementById("dest-addr"),
    btnAddDest: document.getElementById("btn-add-dest"),
    destError: document.getElementById("dest-error"),
    lblSettings: document.getElementById("lbl-settings"),
    lblGeminiKey: document.getElementById("lbl-gemini-key"),
    inputGeminiKey: document.getElementById("input-gemini-key"),
    lblGeminiModel: document.getElementById("lbl-gemini-model"),
    selectGeminiModel: document.getElementById("select-gemini-model"),
    lblGoogleKey: document.getElementById("lbl-google-key"),
    inputGoogleKey: document.getElementById("input-google-key"),
    chkDefaultExpanded: document.getElementById("chk-default-expanded"),
    lblDefaultExpanded: document.getElementById("lbl-default-expanded"),
    btnSaveSettings: document.getElementById("btn-save-settings"),
    saveToast: document.getElementById("save-toast"),
    lblPrivacy: document.getElementById("lbl-privacy"),
  };

  async function geocodeDestination(addr) {
    try {
      const res = await U.sendBgMessage({ type: "GEOCODE", query: addr, limit: 1 });
      return res.data;
    } catch {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
        addr
      )}&format=jsonv2&countrycodes=jp&limit=1&accept-language=ja,en`;
      const r = await fetch(url);
      if (!r.ok) return null;
      const rows = await r.json();
      if (!rows.length) return null;
      return { lat: Number(rows[0].lat), lon: Number(rows[0].lon), displayName: rows[0].display_name };
    }
  }

  function render() {
    const lang = state.settings.lang;
    document.documentElement.lang = lang;
    dom.subtitle.textContent = t(lang, "appSubtitle");
    dom.btnLang.textContent = lang === "ja" ? "EN" : "日本語";
    dom.lblSavedCount.textContent = t(lang, "popupSavedCount");
    dom.valSavedCount.textContent = String(state.properties.length);
    dom.btnOpenMap.textContent = `🗺 ${t(lang, "popupOpenMap")}`;
    dom.lblDestinations.textContent = `🎯 ${t(lang, "popupDestinations")}`;
    dom.destName.placeholder = t(lang, "popupDestNamePlaceholder");
    dom.destAddr.placeholder = t(lang, "popupDestAddrPlaceholder");
    dom.btnAddDest.textContent = `+ ${t(lang, "popupAddDest")}`;

    dom.lblSettings.textContent = `⚙ ${t(lang, "popupSettings")}`;
    dom.lblGeminiKey.textContent = t(lang, "popupGeminiKey");
    dom.lblGeminiModel.textContent = t(lang, "popupGeminiModel");
    dom.lblGoogleKey.textContent = t(lang, "popupGoogleKey");
    dom.lblDefaultExpanded.textContent = t(lang, "popupDefaultExpanded");
    dom.btnSaveSettings.textContent = t(lang, "popupSaveSettings");
    dom.lblPrivacy.textContent = t(lang, "popupLocalPrivacy");

    dom.inputGeminiKey.value = state.settings.geminiApiKey || "";
    dom.selectGeminiModel.value = state.settings.geminiModel || "gemini-helium";
    dom.inputGoogleKey.value = state.settings.googleMapsApiKey || "";
    dom.chkDefaultExpanded.checked = state.settings.defaultExpanded !== false;

    dom.destList.innerHTML = "";
    state.destinations.forEach((d) => {
      const isActive = d.id === state.settings.activeDestinationId;
      const li = document.createElement("li");
      li.className = `dest-item${isActive ? " active" : ""}`;
      li.innerHTML = `
        <div class="dest-info">
          <span class="dest-name">${U.escapeHtml(d.name)}</span>
          <span class="dest-addr">${U.escapeHtml(d.address)}</span>
        </div>
        <div class="dest-actions">
          <button type="button" class="mini-btn ${isActive ? "active" : ""}" data-use="${U.escapeHtml(d.id)}">
            ${U.escapeHtml(isActive ? t(lang, "popupActive") : t(lang, "popupUse"))}
          </button>
          ${
            state.destinations.length > 1
              ? `<button type="button" class="mini-btn danger" data-del="${U.escapeHtml(d.id)}">✕</button>`
              : ""
          }
        </div>
      `;
      dom.destList.appendChild(li);
    });

    dom.destList.querySelectorAll("[data-use]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.settings.activeDestinationId = btn.dataset.use;
        await U.storageSet({ settings: state.settings });
        render();
      });
    });

    dom.destList.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.del;
        state.destinations = state.destinations.filter((x) => x.id !== id);
        if (state.settings.activeDestinationId === id && state.destinations.length > 0) {
          state.settings.activeDestinationId = state.destinations[0].id;
        }
        await U.storageSet({ destinations: state.destinations, settings: state.settings });
        render();
      });
    });
  }

  dom.btnLang.addEventListener("click", async () => {
    state.settings.lang = state.settings.lang === "ja" ? "en" : "ja";
    await U.storageSet({ settings: state.settings });
    render();
  });

  dom.btnOpenMap.addEventListener("click", () => {
    U.sendBgMessage({ type: "OPEN_MAP" }).catch(() => {
      window.open("../map/map.html", "_blank");
    });
  });

  dom.destForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = dom.destName.value.trim();
    const addr = dom.destAddr.value.trim();
    if (!name || !addr) return;
    dom.destError.classList.add("hidden");
    dom.btnAddDest.disabled = true;
    try {
      const geo = await geocodeDestination(addr);
      if (!geo) {
        dom.destError.textContent =
          state.settings.lang === "en"
            ? "Could not locate that address in Japan. Try adding a city/station name."
            : "住所または駅が見つかりませんでした。市区町村や駅名を含めてお試しください。";
        dom.destError.classList.remove("hidden");
        return;
      }
      const newDest = {
        id: `dest-${Date.now()}`,
        name,
        address: addr,
        lat: geo.lat,
        lon: geo.lon,
      };
      state.destinations.push(newDest);
      state.settings.activeDestinationId = newDest.id;
      await U.storageSet({ destinations: state.destinations, settings: state.settings });
      dom.destName.value = "";
      dom.destAddr.value = "";
      render();
    } finally {
      dom.btnAddDest.disabled = false;
    }
  });

  dom.btnSaveSettings.addEventListener("click", async () => {
    state.settings.geminiApiKey = dom.inputGeminiKey.value.trim();
    state.settings.geminiModel = dom.selectGeminiModel.value;
    state.settings.googleMapsApiKey = dom.inputGoogleKey.value.trim();
    state.settings.defaultExpanded = dom.chkDefaultExpanded.checked;
    await U.storageSet({ settings: state.settings });
    dom.saveToast.textContent = `✓ ${t(state.settings.lang, "popupSavedToast")}`;
    dom.saveToast.classList.remove("hidden");
    setTimeout(() => dom.saveToast.classList.add("hidden"), 2200);
  });

  document.querySelectorAll(".eye-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById(btn.dataset.target);
      inp.type = inp.type === "password" ? "text" : "password";
    });
  });

  U.loadAppState().then((loaded) => {
    state.settings = loaded.settings;
    state.destinations = loaded.destinations;
    state.properties = loaded.properties;
    render();
  });
})();
