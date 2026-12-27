(() => {
  "use strict";

  const { normalizeJpNumbers, parseYenAmount } = globalThis.JRM_UTILS;

  const JP_PREF_RE =
    /(東京都|北海道|(?:京都|大阪)府|(?:青森|岩手|宮城|秋田|山形|福島|茨城|栃木|群馬|埼玉|千葉|神奈川|新潟|富山|石川|福井|山梨|長野|岐阜|静岡|愛知|三重|滋賀|兵庫|奈良|和歌山|鳥取|島根|岡山|広島|山口|徳島|香川|愛媛|高知|福岡|佐賀|長崎|熊本|大分|宮崎|鹿児島|沖縄)県)[^\s\n　<「」【】()（）]{2,48}/;

  const PHONE_RE = /(?:0\d{1,4}[-‐ー－]\d{1,4}[-‐ー－]\d{3,4}|0120[-‐ー－]\d{3}[-‐ー－]\d{3}|0037[-‐ー－]\d{4}[-‐ー－]\d{4,6})/;

  function detectSite(urlStr, doc) {
    const fixture = doc.body?.dataset?.jrmFixture;
    if (fixture === "suumo") return "SUUMO";
    if (fixture === "homes") return "HOME'S";
    if (/suumo\.jp/i.test(urlStr)) return "SUUMO";
    if (/homes\.co\.jp/i.test(urlStr)) return "HOME'S";
    return null;
  }

  function isListingDetailPage(urlStr, doc) {
    if (doc.body?.dataset?.jrmFixture) return true;
    const site = detectSite(urlStr, doc);
    if (!site) return false;

    if (site === "SUUMO") {
      if (/\/chintai\/(jnc_|bc_)/i.test(urlStr) || /\/jj\/chintai\/shosai\//i.test(urlStr)) {
        return true;
      }
      if (doc.querySelector(".section_h1-header-title, .property_view_note-emphasis, .property_view_table")) {
        return true;
      }
    }

    if (site === "HOME'S") {
      if (/\/chintai\/(b-|room\/)/i.test(urlStr)) {
        return true;
      }
      if (doc.querySelector(".prg-bukkenName, .mod-bukkenSpec, .priceLabel")) {
        return true;
      }
    }

    // Fallback check: page has both 所在地 and 賃料/間取り in table or dl
    const kv = collectKeyValues(doc);
    return Boolean(findKv(kv, ["所在地"]) && (findKv(kv, ["賃料", "家賃"]) || findKv(kv, ["間取り"])));
  }

  function textOf(el) {
    if (!el) return "";
    return normalizeJpNumbers((el.innerText || el.textContent || "").replace(/\s+/g, " "));
  }

  function collectKeyValues(doc) {
    const pairs = [];
    // Table rows: <th>...</th><td>...</td> (handles multi-column rows like th,td,th,td)
    doc.querySelectorAll("tr").forEach((tr) => {
      const cells = Array.from(tr.children).filter((c) => c.tagName === "TH" || c.tagName === "TD");
      for (let i = 0; i < cells.length - 1; i++) {
        if (cells[i].tagName === "TH" && cells[i + 1].tagName === "TD") {
          const k = textOf(cells[i]);
          const v = textOf(cells[i + 1]);
          if (k && v) pairs.push([k, v]);
        }
      }
    });
    // Definition lists: <dt>...</dt><dd>...</dd>
    doc.querySelectorAll("dl").forEach((dl) => {
      const children = Array.from(dl.children);
      for (let i = 0; i < children.length - 1; i++) {
        if (children[i].tagName === "DT" && children[i + 1].tagName === "DD") {
          const k = textOf(children[i]);
          const v = textOf(children[i + 1]);
          if (k && v) pairs.push([k, v]);
        }
      }
    });
    return pairs;
  }

  function findKv(pairs, keywords) {
    for (const kw of keywords) {
      const exact = pairs.find(([k]) => k === kw);
      if (exact) return exact[1];
    }
    for (const kw of keywords) {
      const partial = pairs.find(([k]) => k.includes(kw));
      if (partial) return partial[1];
    }
    return "";
  }

  function parseJsonLd(doc) {
    const out = {};
    doc.querySelectorAll('script[type="application/ld+json"]').forEach((sc) => {
      try {
        const parsed = JSON.parse(sc.textContent || "");
        const items = Array.isArray(parsed) ? parsed : [parsed];
        items.forEach((item) => {
          if (!item || typeof item !== "object") return;
          if (!out.name && typeof item.name === "string") out.name = item.name;
          if (!out.address && item.address) {
            if (typeof item.address === "string") {
              out.address = item.address;
            } else if (typeof item.address === "object") {
              out.address = [
                item.address.addressRegion,
                item.address.addressLocality,
                item.address.streetAddress,
              ]
                .filter(Boolean)
                .join("");
            }
          }
          if (!out.lat && item.geo?.latitude) {
            out.lat = Number(item.geo.latitude);
            out.lon = Number(item.geo.longitude);
          }
        });
      } catch {
        // ignore invalid JSON-LD
      }
    });
    return out;
  }

  function extractAreaSqm(raw) {
    const s = normalizeJpNumbers(raw);
    const m = s.match(/(\d+(?:\.\d+)?)\s*(?:m2|㎡|平米)/i);
    return m ? parseFloat(m[1]) : null;
  }

  function splitSlashFees(raw) {
    const parts = normalizeJpNumbers(raw).split(/[\/／・]/).map((p) => p.trim());
    return {
      first: parts[0] || "",
      second: parts[1] || "",
    };
  }

  function extractAgencyInfo(site, doc, pairs) {
    let agencyName = "";
    let agencyPhone = "";
    let agencyHours = "";
    let agencyHoliday = "";

    const agencySelectors =
      site === "SUUMO"
        ? [
            ".itemcassette-header-ttl",
            ".shop_info .shop_name",
            ".property_view_shop-title",
            "[data-testid='shop-name']",
            ".shop_cassette_title",
          ]
        : [
            ".mod-realtor .shopName",
            ".realtorName",
            ".prg-shopName",
            ".shopInfo .name",
            "[data-testid='realtor-name']",
          ];

    for (const sel of agencySelectors) {
      const el = doc.querySelector(sel);
      if (el && textOf(el)) {
        agencyName = textOf(el);
        break;
      }
    }

    if (!agencyName) {
      agencyName = findKv(pairs, ["取り扱い店舗", "取扱店舗", "取扱不動産会社", "不動産会社", "会社名", "店舗名", "情報提供会社"]);
    }

    // Look for agency block for phone/hours
    const agencyBlock = doc.querySelector(
      ".itemcassette, .shop_info, .property_view_shop, .mod-realtor, .shopInfo, #shopInfo, [data-jrm-agency]"
    );

    if (agencyBlock) {
      const blockText = textOf(agencyBlock);
      const pm = blockText.match(PHONE_RE);
      if (pm) agencyPhone = pm[0];
    }

    if (!agencyPhone) {
      const telLink = doc.querySelector('a[href^="tel:"]');
      if (telLink) {
        agencyPhone = normalizeJpNumbers(telLink.getAttribute("href").replace(/^tel:/i, ""));
      }
    }
    if (!agencyPhone) {
      const kvPhone = findKv(pairs, ["TEL", "電話番号", "電話", "お問い合わせ先"]);
      const pm = kvPhone.match(PHONE_RE);
      agencyPhone = pm ? pm[0] : kvPhone;
    }

    agencyHours = findKv(pairs, ["営業時間"]);
    agencyHoliday = findKv(pairs, ["定休日"]);

    return { agencyName, agencyPhone, agencyHours, agencyHoliday };
  }

  function findInquiryElement(doc) {
    const selectors = [
      ".itemcassette",
      ".property_view_shop",
      ".shop_info",
      ".mod-realtor",
      ".shopInfo",
      "#inquiry",
      "[data-jrm-agency]",
      'a[href*="inquiry"]',
      'a[href*="toiawase"]',
    ];
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function parseListing(urlStr = location.href, doc = document) {
    const site = detectSite(urlStr, doc) || "SUUMO";
    const pairs = collectKeyValues(doc);
    const ld = parseJsonLd(doc);

    // 1. Title
    const titleSelectors =
      site === "SUUMO"
        ? [".section_h1-header-title", "h1.property_view_title", "h1"]
        : [".prg-bukkenName", "h1.heading", "h1"];
    let title = "";
    for (const sel of titleSelectors) {
      const el = doc.querySelector(sel);
      if (el && textOf(el)) {
        title = textOf(el);
        break;
      }
    }
    if (!title) title = ld.name || doc.title.replace(/\s*[\|｜].*$/, "").trim();

    // 2. Address
    let address = findKv(pairs, ["所在地", "住所"]) || ld.address || "";
    address = address.replace(/地図を見る.*$/, "").replace(/マップを見る.*$/, "").trim();
    if (!address) {
      const bodyMatch = (doc.body?.innerText || "").match(JP_PREF_RE);
      if (bodyMatch) address = bodyMatch[0];
    }

    // 3. Rent & Management Fee
    let rentRaw = "";
    if (site === "SUUMO") {
      rentRaw = textOf(doc.querySelector(".property_view_note-emphasis, .property_view_main-emphasis"));
    } else {
      rentRaw = textOf(doc.querySelector(".priceLabel .num, .priceLabel, .prg-rent"));
    }
    if (!rentRaw) rentRaw = findKv(pairs, ["賃料", "家賃"]);
    let rentYen = parseYenAmount(rentRaw);

    let mgmtRaw = findKv(pairs, ["管理費・共益費", "管理費", "共益費"]);
    if (!mgmtRaw) {
      const noteText = textOf(doc.querySelector(".property_view_note-list, .property_view_note-info, .priceLabel"));
      const m = noteText.match(/(?:管理費|共益費)[^0-9万円]*([0-9,]+円|[0-9.]+万円|なし|-)/);
      if (m) mgmtRaw = m[1];
    }
    const mgmtFeeYen = parseYenAmount(mgmtRaw, rentYen);

    // 4. Shikikin & Reikin
    let shikikinRaw = findKv(pairs, ["敷金"]);
    let reikinRaw = findKv(pairs, ["礼金"]);
    const combinedSr = findKv(pairs, ["敷金/礼金", "敷金・礼金", "敷/礼"]);
    if (combinedSr && (!shikikinRaw || !reikinRaw || shikikinRaw === combinedSr)) {
      const sp = splitSlashFees(combinedSr);
      if (!shikikinRaw || shikikinRaw === combinedSr) shikikinRaw = sp.first;
      if (!reikinRaw || reikinRaw === combinedSr) reikinRaw = sp.second;
    }
    if (!shikikinRaw || !reikinRaw) {
      const noteText = textOf(doc.querySelector(".property_view_note-list, .property_view_note-info"));
      const sm = noteText.match(/敷金[:：\s]*([^\s/／]+)/);
      const rm = noteText.match(/礼金[:：\s]*([^\s/／]+)/);
      if (sm && !shikikinRaw) shikikinRaw = sm[1];
      if (rm && !reikinRaw) reikinRaw = rm[1];
    }

    const shikikinYen = parseYenAmount(shikikinRaw, rentYen);
    const reikinYen = parseYenAmount(reikinRaw, rentYen);

    // 5. Specs
    const layout = findKv(pairs, ["間取り"]) || "";
    const areaRaw = findKv(pairs, ["専有面積", "面積"]) || "";
    const areaSqm = extractAreaSqm(areaRaw);
    const ageText = findKv(pairs, ["築年数", "築年月"]) || "";
    const floorText = findKv(pairs, ["階", "所在階", "階建"]) || "";
    const directionText = findKv(pairs, ["向き", "主要採光面"]) || "";
    const structureText = findKv(pairs, ["構造", "建物種別"]) || "";

    // 6. Agency
    const agency = extractAgencyInfo(site, doc, pairs);

    // Stable ID from URL (strip query/hash)
    const canonicalUrl = urlStr.split("#")[0];
    const idSeed = canonicalUrl.replace(/[^a-zA-Z0-9]/g, "").slice(-28) || String(Date.now());
    const id = `${site.toLowerCase().replace(/[^a-z]/g, "")}-${idSeed}`;

    return {
      id,
      source: site,
      url: canonicalUrl,
      title: title || "Rental Listing",
      address,
      lat: ld.lat ?? null,
      lon: ld.lon ?? null,
      rentYen,
      mgmtFeeYen,
      shikikinYen,
      reikinYen,
      shikikinRaw: shikikinRaw || (shikikinYen ? `${shikikinYen}円` : "なし"),
      reikinRaw: reikinRaw || (reikinYen ? `${reikinYen}円` : "なし"),
      layout,
      areaSqm,
      ageText,
      floorText,
      directionText,
      structureText,
      agencyName: agency.agencyName,
      agencyPhone: agency.agencyPhone,
      agencyHours: agency.agencyHours,
      agencyHoliday: agency.agencyHoliday,
    };
  }

  function extractCleanPageText(doc = document) {
    const root = doc.querySelector("main, #contents, #wrapper, .l-main") || doc.body;
    if (!root) return "";
    const clone = root.cloneNode(true);
    clone
      .querySelectorAll("script, style, noscript, svg, iframe, nav, footer, #jrm-root, .ad, [aria-hidden='true']")
      .forEach((n) => n.remove());
    const raw = (clone.innerText || clone.textContent || "")
      .replace(/\r/g, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return raw.slice(0, 10500);
  }

  globalThis.JRM_PARSERS = {
    detectSite,
    isListingDetailPage,
    parseListing,
    findInquiryElement,
    extractCleanPageText,
  };
})();
