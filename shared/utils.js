(() => {
  "use strict";

  const DEFAULT_DESTINATIONS = [
    {
      id: "dest-tokyo-u",
      name: "University of Tokyo (Hongo)",
      address: "東京都文京区本郷7-3-1",
      lat: 35.7127,
      lon: 139.762,
    },
    {
      id: "dest-hokudai",
      name: "Hokkaido University (Sapporo)",
      address: "北海道札幌市北区北8条西5丁目",
      lat: 43.0707,
      lon: 141.3418,
    },
    {
      id: "dest-sapporo-odori",
      name: "Sapporo / Odori Center (大通・さっぽろ)",
      address: "北海道札幌市中央区大通西3丁目",
      lat: 43.0606,
      lon: 141.3536,
    },
    {
      id: "dest-shinjuku",
      name: "Shinjuku Station",
      address: "東京都新宿区新宿3-38-1",
      lat: 35.6896,
      lon: 139.7006,
    },
  ];

  const DEFAULT_SETTINGS = {
    lang: "ja",
    activeDestinationId: "dest-tokyo-u",
    travelMode: "transit",
    defaultExpanded: true,
    geminiApiKey: "",
    geminiModel: "gemini-helium",
    googleMapsApiKey: "",
    radiusMeters: 2500,
    baseMap: "gsi-pale",
  };

  const DEMO_PROPERTIES = [
    {
      id: "demo-suumo-bunkyo-1",
      source: "SUUMO",
      url: "https://suumo.jp/chintai/",
      title: "パークサイド本郷 402号室",
      address: "東京都文京区本郷4丁目",
      lat: 35.7082,
      lon: 139.7544,
      rentYen: 92000,
      mgmtFeeYen: 8000,
      shikikinYen: 92000,
      reikinYen: 0,
      shikikinRaw: "1ヶ月",
      reikinRaw: "なし",
      layout: "1K",
      areaSqm: 25.6,
      ageText: "築7年",
      floorText: "4階 / 8階建",
      directionText: "南東",
      structureText: "RC造",
      agencyName: "エイブル 本郷三丁目店",
      agencyPhone: "03-5800-0101",
      agencyHours: "10:00〜18:30",
      agencyHoliday: "水曜日",
      notes: "RC structure, 0 key money, close to Hongo-sanchome station.",
      savedAt: Date.now() - 3600000 * 5,
    },
    {
      id: "demo-homes-nezu-2",
      source: "HOME'S",
      url: "https://www.homes.co.jp/chintai/",
      title: "メゾン根津グリーン 205",
      address: "東京都文京区根津2丁目",
      lat: 35.7192,
      lon: 139.7648,
      rentYen: 79000,
      mgmtFeeYen: 5000,
      shikikinYen: 0,
      reikinYen: 79000,
      shikikinRaw: "なし",
      reikinRaw: "1ヶ月",
      layout: "1K",
      areaSqm: 22.8,
      ageText: "築14年",
      floorText: "2階 / 4階建",
      directionText: "南",
      structureText: "鉄骨造",
      agencyName: "アパマンショップ 上野店",
      agencyPhone: "03-3831-0202",
      agencyHours: "10:00〜19:00",
      agencyHoliday: "無休",
      notes: "Quiet neighborhood, walking distance to campus & Akamon.",
      savedAt: Date.now() - 3600000 * 4,
    },
    {
      id: "demo-suumo-korakuen-3",
      source: "SUUMO",
      url: "https://suumo.jp/chintai/",
      title: "グランドメゾン春日通り 701",
      address: "東京都文京区春日1丁目",
      lat: 35.7069,
      lon: 139.7495,
      rentYen: 112000,
      mgmtFeeYen: 10000,
      shikikinYen: 112000,
      reikinYen: 112000,
      shikikinRaw: "1ヶ月",
      reikinRaw: "1ヶ月",
      layout: "1LDK",
      areaSqm: 36.4,
      ageText: "築4年",
      floorText: "7階 / 11階建",
      directionText: "南西",
      structureText: "RC造",
      agencyName: "ミニミニ 後楽園店",
      agencyPhone: "03-5840-0303",
      agencyHours: "10:00〜18:00",
      agencyHoliday: "火曜日",
      notes: "Right next to LaQua mall & Marunouchi/Namboku lines.",
      savedAt: Date.now() - 3600000 * 3,
    },
    {
      id: "demo-homes-komagome-4",
      source: "HOME'S",
      url: "https://www.homes.co.jp/chintai/",
      title: "サンハイツ駒込 303",
      address: "東京都豊島区駒込1丁目",
      lat: 35.7344,
      lon: 139.7483,
      rentYen: 69000,
      mgmtFeeYen: 4000,
      shikikinYen: 0,
      reikinYen: 0,
      shikikinRaw: "なし",
      reikinRaw: "なし",
      layout: "1R",
      areaSqm: 20.5,
      ageText: "築18年",
      floorText: "3階 / 5階建",
      directionText: "東",
      structureText: "RC造",
      agencyName: "ハウスコム 駒込店",
      agencyPhone: "03-5978-0404",
      agencyHours: "10:00〜18:30",
      agencyHoliday: "水曜日",
      notes: "Budget pick with 0 deposit and 0 key money, Yamanote & Namboku access.",
      savedAt: Date.now() - 3600000 * 2,
    },
    {
      id: "demo-suumo-sapporo-5",
      source: "SUUMO",
      url: "https://suumo.jp/chintai/",
      title: "ノースコート北18条 503",
      address: "北海道札幌市北区北18条西4丁目",
      lat: 43.0811,
      lon: 141.3461,
      rentYen: 48000,
      mgmtFeeYen: 3000,
      shikikinYen: 48000,
      reikinYen: 0,
      shikikinRaw: "1ヶ月",
      reikinRaw: "なし",
      layout: "1LDK",
      areaSqm: 34.2,
      ageText: "築9年",
      floorText: "5階 / 7階建",
      directionText: "南",
      structureText: "RC造",
      agencyName: "アパマンショップ 北18条店",
      agencyPhone: "011-707-0505",
      agencyHours: "9:30〜18:30",
      agencyHoliday: "水曜日",
      notes: "2 min to Kita-18-Jo subway station, great winter insulation.",
      savedAt: Date.now() - 3600000,
    },
  ];

  // Haversine straight-line distance in meters
  function haversineMeters(lat1, lon1, lat2, lon2) {
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  // Convert full-width digits/symbols to ASCII
  function normalizeJpNumbers(str) {
    if (!str) return "";
    return String(str)
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/．/g, ".")
      .replace(/，/g, ",")
      .replace(/[ー―‐−]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Parse Japanese rent/fee string to integer Yen (e.g. "6.8万円" -> 68000, "5,000円" -> 5000, "1.5ヶ月" -> 1.5*baseRent)
  function parseYenAmount(raw, baseRentYen = 0) {
    if (raw == null) return 0;
    if (typeof raw === "number" && !Number.isNaN(raw)) return Math.round(raw);
    const s = normalizeJpNumbers(String(raw));
    if (!s || /^(-|なし|無料|0円|0万円|—|ー)$/i.test(s)) return 0;

    // Months multiplier (e.g. "1ヶ月", "0.5か月", "2カ月")
    const mMonth = s.match(/(\d+(?:\.\d+)?)\s*(?:ヶ月|か月|カ月|ヵ月|ケ月|month)/i);
    if (mMonth && baseRentYen > 0) {
      return Math.round(parseFloat(mMonth[1]) * baseRentYen);
    }

    // Man-en (e.g. "6.8万円", "12.5万")
    const mMan = s.match(/(\d+(?:\.\d+)?)\s*万/);
    if (mMan) {
      return Math.round(parseFloat(mMan[1]) * 10000);
    }

    // Plain yen (e.g. "5,000円", "68000")
    const mYen = s.match(/(\d[\d,]*)\s*円?/);
    if (mYen) {
      const val = parseInt(mYen[1].replace(/,/g, ""), 10);
      return Number.isNaN(val) ? 0 : val;
    }

    return 0;
  }

  function estimateInitialCost(prop) {
    const rent = Number(prop.rentYen) || 0;
    const mgmt = Number(prop.mgmtFeeYen) || 0;
    const shikikin = Number(prop.shikikinYen) || 0;
    const reikin = Number(prop.reikinYen) || 0;
    const firstMonth = rent + mgmt;
    const agencyFee = Math.round(rent * 1.1); // Up to 1 month + 10% tax
    const guarantorEst = Math.round((rent + mgmt) * 0.5); // Typical 50% of monthly total
    const fireInsuranceEst = rent > 0 ? 18000 : 0;
    const keyChangeEst = rent > 0 ? 20000 : 0;
    const total = firstMonth + shikikin + reikin + agencyFee + guarantorEst + fireInsuranceEst + keyChangeEst;
    return {
      firstMonth,
      shikikin,
      reikin,
      agencyFee,
      guarantorEst,
      fireInsuranceEst,
      keyChangeEst,
      total,
    };
  }

  function formatYen(amount, lang = "ja") {
    const n = Number(amount);
    if (!Number.isFinite(n)) return "-";
    if (n === 0) return lang === "en" ? "¥0" : "0円";
    if (lang === "ja" && n >= 10000 && n % 100 === 0) {
      const man = (n / 10000).toFixed(n % 10000 === 0 ? 0 : n % 1000 === 0 ? 1 : 2);
      return `${man}万円`;
    }
    return `¥${Math.round(n).toLocaleString("en-US")}`;
  }

  function formatDistance(meters) {
    if (meters == null || !Number.isFinite(meters)) return "-";
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
  }

  function buildGoogleMapsDirectionsUrl(origin, dest, travelMode = "transit") {
    const modeMap = {
      transit: "transit",
      driving: "driving",
      cycling: "bicycling",
      walking: "walking",
    };
    const origStr =
      origin.lat != null && origin.lon != null
        ? `${origin.lat},${origin.lon}`
        : origin.address || "";
    const destStr =
      dest.lat != null && dest.lon != null
        ? `${dest.lat},${dest.lon}`
        : dest.address || dest.name || "";
    const params = new URLSearchParams({
      api: "1",
      origin: origStr,
      destination: destStr,
      travelmode: modeMap[travelMode] || "transit",
    });
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Storage helpers (works inside Chrome extension pages & content scripts, plus graceful localStorage fallback for local browser testing)
  const hasChromeStorage =
    typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;

  async function storageGet(keys) {
    if (hasChromeStorage) {
      return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
    }
    const out = {};
    const keyList = Array.isArray(keys) ? keys : [keys];
    keyList.forEach((k) => {
      try {
        const raw = localStorage.getItem(`jrm_${k}`);
        if (raw != null) out[k] = JSON.parse(raw);
      } catch {
        // ignore
      }
    });
    return out;
  }

  async function storageSet(obj) {
    if (hasChromeStorage) {
      return new Promise((resolve) => chrome.storage.local.set(obj, resolve));
    }
    Object.entries(obj).forEach(([k, v]) => {
      try {
        localStorage.setItem(`jrm_${k}`, JSON.stringify(v));
      } catch {
        // ignore
      }
    });
  }

  async function loadAppState() {
    const data = await storageGet(["settings", "destinations", "properties"]);
    const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    const destinations =
      Array.isArray(data.destinations) && data.destinations.length > 0
        ? data.destinations
        : DEFAULT_DESTINATIONS;
    const properties = Array.isArray(data.properties) ? data.properties : [];
    if (!destinations.some((d) => d.id === settings.activeDestinationId)) {
      settings.activeDestinationId = destinations[0].id;
    }
    return { settings, destinations, properties };
  }

  async function sendBgMessage(message) {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(message, (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (response && response.ok === false) {
            reject(new Error(response.error || "Background request failed"));
            return;
          }
          resolve(response);
        });
      });
    }
    throw new Error("Chrome extension runtime not available");
  }

  globalThis.JRM_UTILS = {
    DEFAULT_DESTINATIONS,
    DEFAULT_SETTINGS,
    DEMO_PROPERTIES,
    haversineMeters,
    normalizeJpNumbers,
    parseYenAmount,
    estimateInitialCost,
    formatYen,
    formatDistance,
    buildGoogleMapsDirectionsUrl,
    escapeHtml,
    storageGet,
    storageSet,
    loadAppState,
    sendBgMessage,
  };
})();
