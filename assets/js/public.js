/* Public browse URLs contain presentation filters only, never account/session data. */
(() => {
  if (window.CARD_BROWSE_LINKS) return;
  const labels = Object.freeze({aikatsu:"アイカツ！アンコール",onegai:"おねがいアイプリ",himitsu:"ひみつのアイプリ",
    "verse-onegai":"おねがいアイプリバース","verse-himitsu":"ひみつのアイプリバース","verse-primagi":"ワッチャプリマジ！",
    "all-cardlist":"アイカツ！","all-stars":"アイカツスターズ！","all-friends":"アイカツフレンズ！",
    "all-onparade":"アイカツオンパレード！","all-planet":"アイカツプラネット！","all-academy":"アイカツアカデミー！"});
  const keys = new Set(["series","type","rarity","category","brand","character","variant","songs","group","primagi-verse-compat"]);
  function cleanFilters(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("絞り込み条件の形式を確認してください。");
    if (Object.keys(input).length > 24) throw Error("絞り込み条件が多すぎます。");
    const result = Object.create(null);
    for (const [key, value] of Object.entries(input)) {
      if (!keys.has(key) && !(key.startsWith("archive:") && key.length > 8 && key.length <= 100)) throw Error("絞り込み項目を確認してください。");
      const choices = Array.isArray(value) ? value : [value];
      if (choices.length > 32 || choices.some(s => typeof s !== "string" || s.length > 500 || /[\u0000-\u001f]/.test(s))) throw Error("絞り込み条件を確認してください。");
      const values = [...new Set(choices.filter(Boolean))];
      if (values.length) result[key] = values;
    }
    if (JSON.stringify(result).length > 6000) throw Error("条件が長すぎます。選択項目を減らしてください。");
    return result;
  }
  function parse(params) {
    const type = params.get("type") || "aikatsu";
    if (!Object.hasOwn(labels,type)) throw Error("指定されたシリーズを確認してください。");
    const q = params.get("q") || "";
    if (q.length > 500 || /[\u0000-\u001f]/.test(q)) throw Error("検索語を確認してください。");
    const raw = params.get("f");
    if (raw && raw.length > 6000) throw Error("絞り込み条件が長すぎます。");
    let filters;
    try { filters = cleanFilters(raw ? JSON.parse(raw) : {}); }
    catch { throw Error("URLの絞り込み条件を確認してください。"); }
    const size = params.get("size") || "20", columns = params.get("cols") || "3";
    if (!["20","50","100","all"].includes(size) || !["2","3"].includes(columns)) throw Error("表示設定を確認してください。");
    return {type,q,filters,size,columns,explicit:["f","q","size","cols"].some(key=>params.has(key))};
  }
  function roundNumber(label) {
    return label.normalize("NFKC").match(/^(?:おねがい(?:アイプリ)?\s*)?([1-9]\d*)\s*(?:弾|だん)$/u)?.[1];
  }
  const fieldCodes = Object.freeze({
    series: "s", type: "t", rarity: "r", category: "c", brand: "b",
    character: "ch", variant: "v", songs: "m", group: "g", "primagi-verse-compat": "p",
  });
  const fieldsByCode = new Map(Object.entries(fieldCodes).map(([key, code]) => [code, key]));
  const unknown = () => Error("URLの絞り込み条件を特定できませんでした。指定されたURLを確認してください。");
  // Keep a previous label here when renaming a catalog option, within its original scope and field.
  // Entries use [scope, field, previousLabel, currentLabel]. Keep older entries pointing to the current label.
  const renamedChoices = [];

  function readableCode(type, key, value) {
    if (key === "rarity") {
      const star = value.match(/^☆([１-４])$/u);
      if (star) return "r" + star[1].normalize("NFKC");
    }
    if (type === "onegai") {
      if (key === "character" && value === "フォーチュ") return "fortune";
      if (key === "series") {
        const bracketed = value.match(/^【(おねがいアイプリ\s*[1-9]\d*\s*(?:だん|弾))】$/u);
        const round = roundNumber(bracketed?.[1] || value);
        if (round && round.length <= 6) return round;
        const gumi = value.match(/^アイプリカード♪コレクショングミ Vol\.([1-9]\d{0,5})$/u);
        if (gumi) return "gumi" + gumi[1];
      }
    }
    return "";
  }

  // The namespace and exact string are part of the format. Do not normalize or reorder them.
  async function digest(parts) {
    const data = new TextEncoder().encode(JSON.stringify(parts));
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return Array.from(bytes.subarray(0, 12), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function addCode(index, code, value) {
    if (index.has(code) && index.get(code) !== value) index.set(code, null);
    else index.set(code, value);
  }

  const automaticCode = (type, key, value) =>
    digest(["browse-value-1", type, key, value]).then(hash => "x" + hash);

  async function choiceIndex(type, key, choices, needAutomatic) {
    const index = new Map();
    const entries = [...new Set(choices)].filter(value => typeof value === "string" && value)
      .map(value => [value, value]);
    const current = new Set(entries.map(([value]) => value));
    for (const [scope, field, oldLabel, newLabel] of renamedChoices) {
      if (scope === type && field === key && current.has(newLabel)) entries.push([oldLabel, newLabel]);
    }
    for (const [label, value] of entries) {
      const readable = readableCode(type, key, label);
      if (readable) addCode(index, readable, value);
    }
    if (needAutomatic) {
      await Promise.all(entries.map(async ([label, value]) => {
        addCode(index, await automaticCode(type, key, label), value);
      }));
    }
    return index;
  }

  const archiveCode = key => digest(["browse-field-1", key]).then(hash => "a" + hash);

  async function resolveShort(preset, allowed, choices) {
    if (!Object.keys(preset.codes).length) return preset.filters;
    const filters = Object.assign(Object.create(null), preset.filters);
    const archiveFields = new Map();
    if (Object.keys(preset.codes).some(code => code.startsWith("a"))) {
      await Promise.all([...allowed].filter(key => key.startsWith("archive:")).map(async key => {
        addCode(archiveFields, await archiveCode(key), key);
      }));
    }
    await Promise.all(Object.entries(preset.codes).map(async ([code, tokens]) => {
      const key = fieldsByCode.get(code) || archiveFields.get(code);
      if (!key || !allowed.has(key) || Object.hasOwn(filters, key)) throw unknown();
      const index = await choiceIndex(preset.type, key, choices(key), tokens.some(token => token.startsWith("x")));
      const values = tokens.map(token => index.get(token));
      if (values.some(value => !value)) throw unknown();
      filters[key] = values;
    }));
    return cleanFilters(filters);
  }

  function parseShort(hash) {
    if (hash.length > 24000) throw Error("URLが長すぎます。");
    const [type, ...segments] = (hash.slice(1) || "aikatsu").split("/");
    if (!Object.hasOwn(labels, type)) throw Error("指定されたシリーズを確認してください。");
    const params = new URLSearchParams({type});
    const filters = Object.create(null);
    const codes = Object.create(null);
    let round;
    for (const segment of segments) {
      if (type === "onegai" && /^[1-9]\d{0,5}$/.test(segment) && !round) {
        round = segment;
        continue;
      }
      const gummy = type === "onegai" && segment.match(/^gummy([1-9]\d*)$/);
      if (gummy) {
        (filters.series ||= []).push("アイプリカード♪コレクショングミ Vol." + gummy[1]);
        continue;
      }
      if (/^r[1-4]$/.test(segment)) {
        (codes.r ||= []).push(segment);
        continue;
      }
      const star = segment.match(/^rarity([1-4])$/);
      if (star) {
        (filters.rarity ||= []).push("☆" + String.fromCharCode(0xff10 + Number(star[1])));
        continue;
      }
      const separator = segment.indexOf("=");
      if (separator < 1) throw Error("URLの絞り込み条件を確認してください。");
      const encodedKey = segment.slice(0, separator);
      if (fieldsByCode.has(encodedKey) || /^a[0-9a-f]{24}$/.test(encodedKey)) {
        const token = segment.slice(separator + 1);
        if (!/^(?:x[0-9a-f]{24}|[a-z][a-z0-9]{0,11}|[1-9][0-9]{0,5})$/.test(token)) throw unknown();
        (codes[encodedKey] ||= []).push(token);
        continue;
      }
      const key = decodeURIComponent(encodedKey);
      const value = decodeURIComponent(segment.slice(separator + 1));
      if (["q","size","cols"].includes(key)) {
        if (params.has(key)) throw Error("URLの表示設定を確認してください。");
        params.set(key, value);
      } else {
        (filters[key] ||= []).push(value);
      }
    }
    if (Object.keys(codes).length > 24 || Object.values(codes).some(tokens => tokens.length > 32)) throw unknown();
    if (round && (filters.series || codes.s)) throw Error("弾数の指定が重複しています。");
    params.set("f", JSON.stringify(cleanFilters(filters)));
    return {...parse(params), round, codes};
  }
  async function build(base, state, choices = new Map()) {
    const url = new URL(base);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname))) throw Error("一般サイトのURLを確認してください。");
    if (url.username || url.password) throw Error("一般サイトのURLを確認してください。");
    if (!Object.hasOwn(labels, state.type)) throw Error("指定されたシリーズを確認してください。");
    const filters = cleanFilters(state.filters || {});
    const segments = [state.type];
    const entries = Object.entries(filters);
    const archiveFields = new Map();
    if (entries.some(([key]) => key.startsWith("archive:"))) {
      await Promise.all([...choices.keys()].filter(key => key.startsWith("archive:")).map(async key => {
        addCode(archiveFields, await archiveCode(key), key);
      }));
    }
    const encoded = await Promise.all(entries.map(async ([key, values]) => {
      const code = fieldCodes[key] || await archiveCode(key);
      if (key.startsWith("archive:") && archiveFields.get(code) !== key) throw unknown();
      const available = choices.get(key) || [];
      if (values.some(value => !available.includes(value))) throw unknown();
      const aliases = await choiceIndex(state.type, key, available, false);
      const readable = values.map(value => readableCode(state.type, key, value));
      const needsAutomatic = values.some((value, i) => !readable[i] || aliases.get(readable[i]) !== value);
      const index = needsAutomatic ? await choiceIndex(state.type, key, available, true) : aliases;
      return Promise.all(values.map(async (value, i) => {
        const alias = readable[i];
        const token = alias && index.get(alias) === value ? alias : await automaticCode(state.type, key, value);
        if (index.get(token) !== value) throw unknown();
        return key === "rarity" && /^r[1-4]$/.test(token) ? token : code + "=" + token;
      }));
    }));
    segments.push(...encoded.flat());
    if (state.q) segments.push("q=" + encodeURIComponent(state.q));
    if (state.size && String(state.size) !== "20") segments.push("size=" + encodeURIComponent(state.size));
    if (state.columns && String(state.columns) !== "3") segments.push("cols=" + encodeURIComponent(state.columns));
    url.pathname = url.pathname.replace(/(?:\/index\.html|\/)?$/, "/") + "view/";
    url.search = "";
    url.hash = segments.join("/");
    parseShort(url.hash);
    if (url.href.length > 24000) throw Error("URLが長すぎます。選択項目を減らしてください。");
    return url.href;
  }
  window.CARD_BROWSE_LINKS = Object.freeze({labels,cleanFilters,parse,parseShort,roundNumber,resolveShort,build});
})();

/* Card Album: public.js. Original vendor notices: assets/licenses. */
(() => {
  const { modules, loadModule, ensureQRBundle, ensureQREncoder } = window.CARD_RUNTIME;
  modules["shared.js"] = function (sourceURL) {
    /* catalog-cache.js */

    /* Native shared-page images avoid canvas allocation and scroll-time redraw cycles. */
    (() => {
      const frames =
        ".public-image,.public-banner-image,.public-modal-image,.verse-part-image-frame";
      function normalize(image) {
        if (!(image instanceof HTMLImageElement)) return;
        image.removeAttribute("data-low-resolution");
        const parent = image.parentElement;
        if (
          parent?.matches(frames) &&
          !image.closest("dialog") &&
          image.complete &&
          image.naturalWidth
        ) {
          const landscape = image.naturalWidth > image.naturalHeight;
          if (parent.classList.contains("landscape") !== landscape)
            parent.classList.toggle("landscape", landscape);
        }
      }
      function scan(root) {
        if (root instanceof HTMLImageElement) normalize(root);
        else root.querySelectorAll?.("img").forEach(normalize);
      }
      document.querySelectorAll("canvas.low-resolution-image").forEach((canvas) => canvas.remove());
      document.addEventListener("load", (event) => normalize(event.target), true);
      new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === "attributes") normalize(record.target);
          else for (const node of record.addedNodes) if (node.nodeType === 1) scan(node);
        }
      }).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["src"],
      });
      scan(document);
    })();

    /* public-share.js */
    (() => {
      "use strict";
      const $ = (id) => document.getElementById(id),
        esc = (s) =>
          String(s ?? "").replace(
            /[&<>"']/g,
            (c) =>
              ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
              })[c],
          );
      const labels = {
        aikatsu: "アイカツアンコール",
        onegai: "おねがいアイプリ",
        himitsu: "ひみつのアイプリ",
        "verse-onegai": "おねがいアイプリバース",
        "verse-himitsu": "ひみつのアイプリバース",
        "verse-primagi": "ワッチャプリマジ！",
      };
      const values = (v) => (Array.isArray(v) ? v : v ? [v] : []),
        normal = (s) =>
          String(s || "")
            .normalize("NFKC")
            .toLowerCase()
            .replace(/[\s‐‑–—−_-]/g, "");
      const browseOnly = document.documentElement.dataset.cardPage === "browse";
      const archiveSystems = {
        "all-cardlist": "アイカツ！",
        "all-stars": "アイカツスターズ！",
        "all-friends": "アイカツフレンズ！",
        "all-onparade": "アイカツオンパレード！",
        "all-planet": "アイカツプラネット！",
        "all-academy": "アイカツアカデミー！",
      };
      for (const [key, title] of Object.entries(archiveSystems))
        labels[key] = "アイカツALL｜" + title;
      const archive = () => Object.hasOwn(archiveSystems, scope);
      const archiveRoot = new URL("../aikatsu-all/", sourceURL);
      const archiveCache = new Map(),
        archiveFlights = new Map();
      async function loadArchive(key) {
        if (!Object.hasOwn(archiveSystems, key)) throw Error("カード情報を表示できません");
        if (archiveCache.has(key)) return archiveCache.get(key);
        if (archiveFlights.has(key)) return archiveFlights.get(key);
        const system = key.slice(4);
        const task = (async () => {
          const response = await fetch(
            new URL(system + ".json?v=20261211-all-assets-v3", archiveRoot),
            { cache: "force-cache", credentials: "omit" },
          );
          if (!response.ok)
            throw Error("カード情報を読み込めませんでした。時間をおいて再度お試しください。");
          const data = await response.json();
          if (
            data.system !== system ||
            !Array.isArray(data.cards) ||
            new Set(data.cards.map((c) => c.id)).size !== data.cards.length ||
            data.cards.some(
              (c) =>
                c.system !== system ||
                !new RegExp("^aikatsu-all:" + system + ":[a-f0-9]{20}$").test(c.id) ||
                !c.front?.startsWith("https://card.aikatsu.net/"),
            )
          )
            throw Error("カード情報を表示できません");
          const rows = data.cards.map((c) => ({
            ...c,
            game: "aikatsu",
            rarity: values(c.details?.["レアリティ"]).join(" ／ ") || "未取得",
            character: values(c.details?.["キャラ名"]).join(" ／ "),
          }));
          archiveCache.set(key, rows);
          return rows;
        })().finally(() => archiveFlights.delete(key));
        archiveFlights.set(key, task);
        return task;
      }
      const browseScopes = [
        "aikatsu",
        "onegai",
        "himitsu",
        "verse-onegai",
        "verse-himitsu",
        "verse-primagi",
        ...Object.keys(archiveSystems),
      ];
      const token = browseOnly ? "" : location.hash.slice(1);
      let verseCatalog = null,
        publicCatalog = null,
        bannerFlight = false;
      let client,
        scope = new URLSearchParams(location.search).get("type"),
        snapshot = null,
        items = [],
        parts = new Map(),
        quantities = new Map(),
        fullQuantities = new Map(),
        filters = {},
        ownership = "all",
        page = 1,
        size = 20,
        selected = null,
        side = 0,
        generation = 0,
        busy = false,
        lastRead = 0,
        channel = null,
        liveClosing = false,
        liveWanted = false,
        refreshTimer = null,
        pendingRefresh = false;
      let initialBrowsePreset = null, browsePresetError = "", browsePresetApplied = false;
      window.CARD_NOTICE_CONTEXT = () => ({ ready: !!scope, signedIn: false, busy, series: scope === "aikatsu" ? "encore" : scope === "himitsu" ? "aipri" : scope?.startsWith("all-") ? "all" : scope });
      if (browseOnly) {
        try {
          const links = window.CARD_BROWSE_LINKS;
          initialBrowsePreset = document.documentElement.dataset.browseRoute === "short"
            ? links.parseShort(location.hash)
            : links.parse(new URLSearchParams(location.search));
          scope = initialBrowsePreset.type;
        } catch (error) {
          browsePresetError = error instanceof URIError ? "URLの絞り込み条件を確認してください。" : error.message;
        }
      }
      let shareReadBlockedUntil = 0;
      let shareDeadline = 0;
      let shareExpiryTimer;
      const shareVerificationMs = 120000;
      function expireShare() {
        if (browseOnly || !shareDeadline || Date.now() < shareDeadline) return;
        unavailable({ invalidate: false });
        $("public-status").textContent =
          "共有状態を確認できません。通信状態を確認して再読み込みしてください。";
      }
      function renewShareDeadline(confirmedAt) {
        if (browseOnly) return;
        clearTimeout(shareExpiryTimer);
        shareDeadline = confirmedAt + shareVerificationMs;
        shareExpiryTimer = setTimeout(expireShare, Math.max(0, shareDeadline - Date.now()));
      }
      function readShare(wanted) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(
          Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 10000 })
        ), 10000);
        return Promise.resolve(client.rpc("card_album_share_read", {
          p_token: token, p_scope: wanted || null,
        }).abortSignal(controller.signal)).finally(() => clearTimeout(timer));
      }
      function showShareReadLimit(data) {
        const seconds = Math.min(300, Math.max(1, Number(data.retry_after) || 60));
        shareReadBlockedUntil = Date.now() + seconds * 1000;
        clearTimeout(refreshTimer);
        pendingRefresh = false;
        unavailable();
        $("public-unavailable").hidden = true;
        $("public-status").textContent =
          `アクセスが集中しています。${seconds}秒ほど待ってから再読み込みしてください。`;
      }
      const scopeFilters = new Map();
      const verse = () => scope?.startsWith("verse-");
      function unavailable({ invalidate = true } = {}) {
        clearTimeout(shareExpiryTimer);
        shareDeadline = 0;
        if (invalidate) {
          generation++;
          busy = false;
          pendingRefresh = false;
          stopLive();
        }
        snapshot = null;
        $("public-scope-note")?.replaceChildren();
        if ($("public-scope-note")) $("public-scope-note").hidden = true;
        items = [];
        quantities.clear();
        fullQuantities.clear();
        parts.clear();
        selected = null;
        $("public-owner").textContent = "カードアルバム";
        for (const id of [
          "public-cards", "public-detail-content", "public-count", "public-rate",
          "public-filtered-rate", "public-series-progress", "public-scopes",
          "public-tags", "public-fields", "public-found", "public-pages",
        ]) $(id)?.replaceChildren();
        $("public-progress-bar").style.width = "0%";
        if ($("public-detail").open) $("public-detail").close();
        $("public-album").hidden = true;
        $("public-unavailable").hidden = false;
        $("public-status").textContent = "";
      }
      function rarity(c) {
        return window.CARD_VISIBILITY.inferredRarity(c, true) || window.CARD_VISIBILITY.rarity(c.rarity || "記載なし");
      }
      function ownsFull(c) {
        return verse() ? (fullQuantities.get(c.id) || 0) > 0 : (quantities.get(c.id) || 0) > 0;
      }
      function ownsAllParts(c) {
        return (
          verse() &&
          c.part_ids?.length > 0 &&
          c.part_ids.every((id) => (quantities.get(id) || 0) > 0)
        );
      }
      function partBadge(c) {
        if (browseOnly || !verse() || !c.part_ids.some((id) => (quantities.get(id) || 0) > 0))
          return "";
        return `<span class="public-partial ${ownsAllParts(c) ? "is-parts-complete" : ""}">${ownsAllParts(c) ? "パーツコンプ" : "パーツ一部獲得"}</span>`;
      }
      function full(c) {
        return verse()
          ? (fullQuantities.get(c.id) || 0) > 0 ||
              (c.part_ids?.length > 0 && c.part_ids.every((id) => (quantities.get(id) || 0) > 0))
          : (quantities.get(c.id) || 0) > 0;
      }
      function state(c) {
        return full(c)
          ? "yes"
          : verse() && c.part_ids.some((id) => (quantities.get(id) || 0) > 0)
            ? "partial"
            : "no";
      }
      const chapterLabel = (value) =>
        scope === "verse-primagi"
          ? window.CARD_PRIMAGI.chapterLabel(value)
          : window.CARD_MULTI_FILTER.edition(value);
      function series(c) {
        const labels = verse()
          ? [...new Set((c.appearances || []).map((a) => a.series))]
          : values(c.series);
        return Array.isArray(snapshot?.series_filter)
          ? labels.filter((label) => snapshot.series_filter.includes(label))
          : labels;
      }
      function groups(c) {
        return [
          ...new Set(
            (c.appearances || [])
              .filter(
                (a) =>
                  !Array.isArray(snapshot?.series_filter) ||
                  snapshot.series_filter.includes(a.series),
              )
              .map((a) => a.group),
          ),
        ];
      }
      function fields() {
        if (archive()) {
          const preferred = [
            "だん数",
            "タイプ",
            "ブランド",
            "レアリティ",
            "カテゴリー",
            "キャラ名",
            "ラッキースター",
            "星座",
            "ロマンス",
            "レベル",
            "ユニットタイプ",
            "イラストレーター",
            "学園",
            "コスメ",
            "ラインナップ",
            "収録セット",
            "フレーム",
            "カード種別",
          ];
          const excluded = new Set([
            "カード画像",
            "カード番号",
            "カード名",
            "備考",
            "説明",
            "スキル",
            "ユニットスキル",
            "アピールポイント",
            "AP",
            "ドレスアピール",
            "コーデ",
            "ドレスグリッター",
            "グレードアップ",
            "単体効果",
            "アクセ効果",
            "コスメの効果",
            "お知らせ",
            "配布",
          ]);

          const available = [...new Set(items.flatMap(card => Object.keys(card.details || {})))]
            .filter(key => !excluded.has(key) && key !== "だん数");
          const keys = [...preferred.filter(key => available.includes(key)), ...available.filter(key => !preferred.includes(key))];
          return [
            ["series", scope === "all-academy" ? "収録区分" : "弾数"],
            ...keys.map(key => ["archive:" + key, window.CARD_UI.label(key)]),
          ];
        }
        return verse()
          ? [
              ...(scope === "verse-primagi"
                ? [["primagi-verse-compat", "アイプリバース対応"], ["rarity", "レアリティ"]]
                : []),
              ["series", scope === "verse-primagi" ? "章" : "弾数"],
              ["group", "ガチャ・キャンペーン"],
            ]
          : scope === "aikatsu"
            ? [
                ["series", "弾数"],
                ["type", "タイプ"],
                ["rarity", "レアリティ"],
                ["category", "カテゴリ"],
                ["brand", "ブランド"],
                ["character", "キャラクター"],
                ["variant", "カードの種類"],
              ]
            : [
                ["series", "弾数"],
                ["character", "キャラクター"],
                ["rarity", "レアリティ"],
                ["songs", "遊べる曲"],
                ["type", "タイプ"],
                ...(scope === "himitsu" ? [["brand", "ブランド"]] : []),
              ];
      }
      function songFilterValue(value) {
        return window.CARD_VISIBILITY.songFilterValue(value);
      }

      function fieldValues(c, key) {
        if (key === "favorite")
          return snapshot?.share_favorites === true && snapshot.favorites?.includes(c.id) ? ["only"] : [];
        if (key === "trade") {
          if (snapshot?.share_trade !== true) return [];
          return (snapshot.trades || []).filter(row =>
            row.kind === (verse() ? "coordinate" : "card") && row.target_id === c.id ||
            verse() && row.kind === "part" && (c.part_ids || []).some(id => String(id) === row.target_id)
          ).map(row => row.side);
        }
        if (key === "duplicate") {
          const count = verse() ? fullQuantities.get(c.id) : quantities.get(c.id);
          const duplicated = (count || 0) >= 2 ||
            verse() && (c.part_ids || []).some(id => (quantities.get(id) || 0) >= 2);
          return duplicated ? ["only"] : [];
        }
        if (key.startsWith("archive:")) {
          const data = values(c.details?.[key.slice(8)]).filter(value => value && value !== "-");
          return data.length ? data.map(value => value.normalize("NFKC")) : ["__unknown__"];
        }
        if (key === "primagi-verse-compat") {
          const api = window.CARD_PRIMAGI_VERSE_COMPAT;
          return [api.labels[api.coordinateStatus(c, parts)]];
        }
        return key === "series"
          ? series(c)
          : key === "group"
            ? groups(c)
            : key === "rarity"
              ? verse() ? String(c.rarity || "").split(" ／ ").filter(Boolean) : [rarity(c)]
              : key === "songs"
                ? values(c.songs).map(songFilterValue)
                : values(c[key]);
      }
      function filtered(includeOwned = true) {
        const terms = $("public-query").value.normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean).map(normal);
        const codeText = text => normal(text).replace(/[-‐‑‒–—―−\s]/g, "");
        return items.filter(
          (c) =>
            terms.every(term => normal([
              c.code, c.name, c.character, c.brand, c.type, c.category,
              ...(c.part_ids || []).map(id => parts.get(id)?.metadata?.name || ""),
              ...(archive() ? [c.series, ...Object.values(c.details || {}).flat()].flat() : []),
              ...values(c.songs), ...groups(c), ...series(c),
            ].join(" ")).includes(term) || codeText(c.code || "").includes(codeText(term))) &&
            Object.entries(filters).every(([key, value]) =>
              window.CARD_MULTI_FILTER.matches(fieldValues(c, key), value),
            ) &&
            (!includeOwned || ownership === "all" || state(c) === ownership),
        );
      }
      function fillFields() {
        if (snapshot?.share_favorites !== true) delete filters.favorite;
        if (snapshot?.share_trade !== true) delete filters.trade;
        const definitions = fields();
        if (scope === "aikatsu" && filters.variant)
          filters.variant = window.CARD_MULTI_FILTER.pack(
            window.CARD_MULTI_FILTER.values(filters.variant).filter(value =>
              window.CARD_MULTI_FILTER.optionAllowed("variant", value, scope)),
          );
        if (filters.series) {
          const inSeries = items.filter((card) => window.CARD_MULTI_FILTER.matches(series(card), filters.series));
          for (const [key] of definitions) {
            if (!filters[key] || !window.CARD_MULTI_FILTER.dependsOnSeries(key, scope)) continue;
            filters[key] = window.CARD_MULTI_FILTER.retain(filters[key], inSeries.flatMap((card) => fieldValues(card, key)));
          }
        }
        $("public-fields").innerHTML = definitions
          .map(([key, label]) => {
            const depends = window.CARD_MULTI_FILTER.dependsOnSeries(key, scope) || key === "group";
            const rows = depends && filters.series
              ? items.filter(card => window.CARD_MULTI_FILTER.matches(series(card), filters.series))
              : items;
            const rank = label => {
              const text = String(label).normalize("NFKC");
              if (scope === "verse-primagi") return window.CARD_PRIMAGI.chapterRank(text);
              const number = text.match(/(\d+)\s*(?:だん|弾)/);
              return number ? (text.includes("リング") ? 1000000 : 0) + Number(number[1]) : -1;
            };
            const options = [...new Set(rows.flatMap(card => key === "group"
              ? (card.appearances || []).filter(appearance =>
                  (!Array.isArray(snapshot?.series_filter) || snapshot.series_filter.includes(appearance.series)) &&
                  window.CARD_MULTI_FILTER.matches(appearance.series, filters.series)
                ).map(appearance => appearance.group)
              : fieldValues(card, key)).filter(value =>
                value && window.CARD_MULTI_FILTER.optionAllowed(key, value, scope)))].sort((a, b) => {
                if (key === "rarity" && scope === "aikatsu") {
                  const order = ["ER", "PR", "R", "N"];
                  return (order.includes(a) ? order.indexOf(a) : 99) -
                    (order.includes(b) ? order.indexOf(b) : 99) || a.localeCompare(b, "ja");
                }
                if (key === "series" && !archive()) return rank(b) - rank(a) || a.localeCompare(b, "ja", { numeric: true });
                if (key === "group") {
                  const stars = text => Math.max(0, ...(text.match(/[★☆]+/g) || []).map(part => part.length));
                  return stars(b) - stars(a) || a.localeCompare(b, "ja");
                }
                return a.localeCompare(b, "ja", { numeric: true });
              });
            if (key.startsWith("archive:")) {
              const missing = options.indexOf("__unknown__");
              if (missing >= 0) options.splice(missing, 1);
              if (!depends || !filters.series || rows.some(card => fieldValues(card, key).includes("__unknown__")))
                options.push("__unknown__");
            }
            filters[key] = window.CARD_MULTI_FILTER.retain(filters[key], options);
            return `<label>${esc(label)}<select multiple data-public-filter="${esc(key)}"><option value="">すべて</option>${options.map((v) => `<option value="${esc(v)}" ${window.CARD_MULTI_FILTER.values(filters[key]).includes(v) ? "selected" : ""}>${esc(v === "__unknown__" ? "未取得・未設定" : window.CARD_UI.value(key, key === "series" ? chapterLabel(v) : v))}</option>`).join("")}</select></label>`;
          })
          .join("") + (!browseOnly ? [
            ...(snapshot.share_favorites === true
              ? [["favorite", "お気に入り", [["only", "☆ お気に入りのみ"]]]] : []),
            ["duplicate", "重複", [["only", "重複あり"]]],
            ...(snapshot.share_trade === true
              ? [["trade", "譲渡関係", [["offer", "譲れるもの"], ["want", "求めるもの"]]]] : []),
          ].map(([key, label, options]) =>
            `<label class="${key}-filter"><span class="filter-label">${label}<button type="button" class="filter-clear" data-public-clear="${key}" ${filters[key] ? "" : "disabled"}>解除</button></span><select data-public-filter="${key}"><option value="">すべて</option>${options.map(([value, text]) => `<option value="${value}" ${filters[key] === value ? "selected" : ""}>${text}</option>`).join("")}</select></label>`
          ).join("") : "");
      }
      function image(c, large = false) {
        const url = verse()
          ? window.CARD_PRIMAGI.verseImage(c.image) || window.CARD_PRIMAGI.verseImage(c.thumbnail)
          : side && large
            ? c.back
            : c.front;
        if (url) {
          const markup = `<img src="${esc(window.CARD_PRIMAGI.image(url, large ? 900 : 420))}" alt="${esc(c.name || c.code)}" loading="${large ? "eager" : "lazy"}" decoding="async">`;
          return !verse() && (!large || !side)
            ? window.CARD_IMAGE_TRANSFORM.wrap(markup, c.frontTransform)
            : markup;
        }
        const images = (c.part_ids || [])
          .map((id) => window.CARD_PRIMAGI.verseImage(parts.get(id)?.image))
          .filter(Boolean);
        return images.length
          ? `<span class="public-collage">${images.map((url) => `<img src="${esc(url)}" alt="" loading="lazy">`).join("")}</span>`
          : verse()
            ? window.CARD_UI.coordinatePlaceholder("full")
            : `<span class="catalog-image-unavailable">画像なし</span>`;
      }
      function renderScopeNote() {
        if (browseOnly) return;
        const note = $("public-scope-note");
        if (!note) return;
        note.replaceChildren();
        const selected = snapshot?.series_filter;
        note.hidden = !Array.isArray(selected);
        if (note.hidden) return;
        const labels = [...new Set(selected.map((value) => chapterLabel(String(value))))];
        const caption = document.createElement("span");
        caption.className = "public-scope-caption";
        caption.textContent = "公開範囲";
        const text = document.createElement("span");
        text.textContent = labels.length ? labels.slice(0, 3).join("・") : "弾数・プロモの選択なし";
        if (labels.length <= 3) {
          note.append(caption, text);
          return;
        }
        const details = document.createElement("details"),
          summary = document.createElement("summary"),
          more = document.createElement("span"),
          list = document.createElement("div");
        more.className = "public-scope-more";
        more.textContent = "ほか" + (labels.length - 3) + "件";
        summary.append(caption, text, more);
        list.className = "public-scope-list";
        for (const label of labels) {
          const item = document.createElement("span");
          item.textContent = chapterLabel(label);
          list.append(item);
        }
        details.append(summary, list);
        note.append(details);
      }
      function render() {
        for (const option of $("public-size").options) {
          if (option.value !== "all") option.textContent = option.value + (verse() ? "件" : "枚");
        }
        renderScopeNote();
        if (!snapshot) return;
        if (!browseOnly) renderProgressDetails();
        const all = filtered(),
          got = items.filter(full).length,
          count = items.length;
        page = Math.min(
          page,
          Math.max(1, Math.ceil(all.length / (size === "all" ? Math.max(1, all.length) : size))),
        );
        const limit = size === "all" ? Math.max(1, all.length) : size;
        $("public-title").textContent = labels[scope];
        $("public-owner").textContent = browseOnly
          ? "カードアルバム｜カード検索"
          : (snapshot.nickname || "ゲスト") + "のカードアルバム";
        const subset = filtered(false),
          subsetGot = subset.filter(full).length,
          unit = verse() ? "コーデ" : "枚";
        $("public-filtered-rate").innerHTML =
          `<span>絞り込み内の取得率</span><strong>${(subset.length ? (subsetGot / subset.length) * 100 : 0).toFixed(1)}%</strong><small>取得済 ${window.CARD_UI.number(subsetGot)}${unit} ／ 未取得 ${window.CARD_UI.number(subset.length - subsetGot)}${unit}</small>`;
        $("public-filter-label").textContent = verse() ? "コーデを絞り込む" : "カードを絞り込む";
        document.body.classList.toggle(
          "game-aipri",
          scope !== "aikatsu" && scope !== "verse-primagi" && !archive(),
        );
        document.body.classList.toggle("game-primagi", scope === "verse-primagi");
        $("public-rate").textContent = (count ? (got / count) * 100 : 0).toFixed(1) + "%";
        $("public-progress-bar").style.width = (count ? (got / count) * 100 : 0) + "%";
        $("public-layout-label").textContent = verse() ? "コーデの並び" : "カードの並び";
        $("public-count").textContent =
          `取得済 ${window.CARD_UI.number(got)} ／ 未取得 ${window.CARD_UI.number(count - got)} ／ 全${window.CARD_UI.number(count)}${verse() ? "コーデ" : "枚"}`;
        $("public-scopes").innerHTML =
          snapshot.scopes
            .filter(
              (id) => !browseOnly || !Object.hasOwn(archiveSystems, id) || id === "all-cardlist",
            )
            .map(
              (id) =>
                `<button type="button" data-public-scope="${esc(id)}" aria-pressed="${id === scope || (browseOnly && id === "all-cardlist" && archive())}">${esc(browseOnly && id === "all-cardlist" ? "アイカツALL" : labels[id])}</button>`,
            )
            .join("") +
          (browseOnly && archive()
            ? `<div class="public-all-systems" role="group" aria-label="アイカツALLの作品を切り替える">${Object.entries(
                archiveSystems,
              )
                .map(
                  ([id, title]) =>
                    `<button type="button" data-public-scope="${id}" aria-pressed="${id === scope}">${esc(title)}</button>`,
                )
                .join("")}</div>`
            : "");
        const choices = [
          ["all", "すべて"],
          ["yes", verse() ? "すべて持っている" : "持っている"],
          ...(verse() ? [["partial", "一部持っている"]] : []),
          ["no", "持っていない"],
        ];
        if ($("public-owned").dataset.count !== String(choices.length)) {
          $("public-owned").innerHTML =
            '<span class="owned-tabs-slider" aria-hidden="true"></span>' +
            choices
              .map(
                ([id, label]) =>
                  `<button type="button" data-public-owned="${id}">${label}</button>`,
              )
              .join("");
          $("public-owned").dataset.count = choices.length;
        }
        $("public-owned").style.setProperty("--count", choices.length);
        $("public-owned").style.setProperty(
          "--index",
          choices.findIndex(([id]) => id === ownership),
        );
        $("public-owned")
          .querySelectorAll("button")
          .forEach((b) => {
            b.classList.toggle("active", b.dataset.publicOwned === ownership);
            b.setAttribute("aria-pressed", String(b.dataset.publicOwned === ownership));
          });
        const active =
          Object.values(filters).filter(Boolean).length + ($("public-query").value.trim() ? 1 : 0);
        $("public-filter-count").textContent = active ? `適用中 ${active}件` : "";
        $("public-tags").innerHTML =
          Object.entries(filters)
            .filter(([, v]) => v)
            .map(
              ([key, value]) =>
                `<button class="filter-chip" type="button" data-public-clear="${esc(key)}">${esc(fields().find(([k]) => k === key)?.[1] || ({ duplicate: "重複", favorite: "お気に入り", trade: "譲渡関係" }[key] || key))}：${esc(window.CARD_MULTI_FILTER.text(value, (choice) => ["duplicate", "favorite", "trade"].includes(key)
                  ? ({ duplicate: "重複あり", favorite: "☆ お気に入りのみ", trade: choice === "offer" ? "譲れるもの" : "求めるもの" }[key])
                  : window.CARD_UI.value(key, key === "series" ? chapterLabel(choice) : choice)))}<span aria-hidden="true">×</span></button>`,
            )
            .join("") +
          ($("public-query").value.trim()
            ? `<button class="filter-chip" type="button" data-public-clear="query">検索：${esc($("public-query").value.trim())}<span aria-hidden="true">×</span></button>`
            : "");
        $("public-found").textContent =
          `見つかった${verse() ? "コーデ" : "カード"} ${window.CARD_UI.number(all.length)}${verse() ? "件" : "枚"}`;
        $("public-cards").innerHTML = all
          .slice((page - 1) * limit, page * limit)
          .map(
            (c) =>
              `<article class="public-card ${verse() ? "is-verse" : ""} ${ownsFull(c) ? "is-owned" : ownsAllParts(c) ? "is-parts-complete" : state(c) === "partial" ? "is-partial" : ""}"><button type="button" data-public-detail="${esc(c.id)}"><span class="public-image ${browseOnly || full(c) ? "" : "is-unowned"}">${image(c)}${(verse() ? fullQuantities.get(c.id) : quantities.get(c.id)) > 0 ? `<span class="public-quantity">${verse() ? fullQuantities.get(c.id) : quantities.get(c.id)}枚</span>` : ""}${partBadge(c)}</span><span class="public-code">${esc(c.code || "コード記載なし")}</span><strong>${esc(c.name || "カード名未取得")}</strong>${verse() ? "" : `<small>${esc(rarity(c))}</small>`}</button></article>`,
          )
          .join("");
        $("public-empty").hidden = all.length > 0;
        renderPages(Math.max(1, Math.ceil(all.length / limit)));
      }
      function renderPages(total) {
        const compact = innerWidth <= 760,
          width = $("public-pages").clientWidth || Math.min(innerWidth - 32, 1100);
        const slots = compact ? Math.max(3, Math.min(9, Math.floor((width - 100) / 34))) : 9;
        let candidates;
        if (total <= slots) candidates = Array.from({ length: total }, (_, i) => i + 1);
        else {
          const count = Math.max(1, slots - 4),
            start = Math.max(2, Math.min(page - Math.floor(count / 2), total - count));
          candidates = [
            ...new Set([1, ...Array.from({ length: count }, (_, i) => start + i), total]),
          ].sort((a, b) => a - b);
        }
        let previous = 0;
        $("public-pages").innerHTML =
          `<button type="button" data-public-page="${page - 1}" ${page === 1 ? "disabled" : ""}>${compact ? "前へ" : "前のページ"}</button>` +
          candidates
            .map((n) => {
              const gap =
                previous && n - previous > 1
                  ? '<span class="page-gap" aria-hidden="true">…</span>'
                  : "";
              previous = n;
              return (
                gap +
                `<button type="button" data-public-page="${n}" ${n === page ? 'aria-current="page"' : ""} aria-label="${n}ページ目">${n}</button>`
              );
            })
            .join("") +
          `<button type="button" data-public-page="${page + 1}" ${page === total ? "disabled" : ""}>${compact ? "次へ" : "次のページ"}</button>`;
      }
      function detail() {
        const c = selected;
        if (!c) return;
        window.CARD_DETAIL_PRELOAD?.prepare($("public-detail"), !verse() && c.back ? window.CARD_PRIMAGI.image(c.back, 900) : null, c.id);
        const held = full(c);
        const rows = archive()
          ? [
              ["作品", archiveSystems[scope]],
              ["弾数", series(c).join(" ／ ")],
              ...Object.entries(c.details || {})
                .filter(([k]) => k !== "だん数")
                .map(([k, v]) => [k, values(v).join(" ／ ") || "未取得"]),
            ]
          : verse()
            ? [
                ["シリーズ", labels[scope]],
                [scope === "verse-primagi" ? "章" : "弾数", series(c).join(" ／ ")],
                [
                  scope === "verse-primagi" ? "入手方法" : "ガチャ・キャンペーン",
                  groups(c).join(" ／ "),
                ],
              ]
            : [
                ["キャラクター", c.character],
                ["レアリティ", rarity(c)],
                ["弾数", series(c).join(" ／ ")],
                ...(scope === "aikatsu" ? [
                  ["タイプ", values(c.type).join(" ／ ")],
                  ["カテゴリ", values(c.category).join(" ／ ")],
                  ["ブランド", values(c.brand).join(" ／ ")],
                ] : []),
                ["遊べる曲", values(c.songs).join(" ／ ")],
                ...(scope !== "aikatsu" ? [
                  ["タイプ", values(c.type).join(" ／ ")],
                  ...(scope === "himitsu" ? [["ブランド", values(c.brand).join(" ／ ")]] : []),
                ] : []),
              ];
        $("public-detail-content").innerHTML =
          `<div class="public-modal-layout"><div><div class="public-modal-image">${image(c, true)}</div>${!verse() ? `<div class="public-side-switch" role="group" aria-label="表面・裏面"><button type="button" data-public-side="0" aria-pressed="${!side}">表面</button><button type="button" data-public-side="1" aria-pressed="${!!side}" ${!c.back ? "disabled" : ""}>裏面</button></div>` : ""}</div><div><span class="public-code">${esc(c.code || "コード記載なし")}</span><h2>${esc(c.name || "カード名未取得")}</h2>${browseOnly ? "" : `<p class="public-possession is-${verse() ? (ownsFull(c) ? "yes" : "no") : state(c)}">${verse() ? (ownsFull(c) ? "フルコーデ持ってる" : "フルコーデ未所持") : held ? "持っている" : "持っていない"}</p>`}<dl>${rows
            .filter(([, v]) => v)
            .map(
              ([k, v]) =>
                `<dt>${esc(window.CARD_UI.label(k))}</dt><dd>${esc(window.CARD_UI.value(k, k === "章" || k === "だん数" || k === "弾数" ? chapterLabel(v) : v))}</dd>`,
            )
            .join("")}</dl></div></div>${
            verse()
              ? `<h3>${browseOnly ? "構成パーツ" : "パーツごとの所持状況"}</h3><div class="public-modal-parts">${c.part_ids
                  .map((id) => {
                    const p = parts.get(id);
                    return `<article>${window.CARD_PRIMAGI.verseImage(p?.image) ? `<img src="${esc(window.CARD_PRIMAGI.verseImage(p?.image))}" alt="${esc(p?.slot)}">` : window.CARD_UI.coordinatePlaceholder(p?.slot || "part")}<span>${esc(p?.slot)}${scope === "verse-primagi" ? " · " + esc(p?.metadata?.name || "未取得") : ""} ／ ${p?.buzz == null ? (scope === "verse-primagi" ? "ワッチャ未取得" : "BP未取得") : `${p.buzz} ${scope === "verse-primagi" ? "ワッチャ" : "バズパワー"}`}</span>${browseOnly ? "" : `<small class="public-part-state ${(quantities.get(id) || 0) > 0 ? "is-yes" : "is-no"}">${(quantities.get(id) || 0) > 0 ? "持っている " + quantities.get(id) + "枚" : "持っていない"}</small>`}</article>`;
                  })
                  .join("")}</div>${c.metadata?.part_structure_status === "provisional_four" ? '<p class="public-provisional-parts">パーツ構成の資料が未確認のため、暫定で4種（トップス・ボトムス・シューズ・アクセ）として登録しています。実際の構成と異なる場合があります。</p>' : ""}`
              : ""
          }`;
      }
      document.addEventListener("card-visibility-updated", () => {
        publicCatalog = window.CARD_VISIBILITY.cache();
        if (!snapshot || !publicCatalog || !scope || scope.startsWith("verse-") || archive()) return;
        const scroll = { x: window.scrollX, y: window.scrollY };
        const dialog = $("public-detail"),
          content = $("public-detail-content");
        const ds = dialog.scrollTop,
          cs = content.scrollTop,
          selectedId = selected?.id;
        items = publicCatalog.cards.filter((c) =>
          scope === "aikatsu"
            ? c.game === "aikatsu"
            : c.game === "aipri" &&
              [scope, scope === "onegai" ? "おねがい" : "ひみつ"].includes(c.family),
        );
        if (Array.isArray(snapshot?.visible_ids)) {
          const visible = new Set(snapshot.visible_ids);
          items = items.filter((c) => visible.has(c.id));
        }
        fillFields();
        render();
        fillBanner();
        if (selectedId && dialog.open) {
          selected = items.find(card => card.id === selectedId) || null;
          if (!selected) { content.replaceChildren(); dialog.close(); }
          else { if (!selected.back) side = 0; detail(); }
          dialog.scrollTop = ds;
          content.scrollTop = cs;
        }
        window.scrollTo(scroll.x, scroll.y);
      });
      let visibilityPictureFlight = null;
      document.addEventListener("card-visibility-updated", () => {
        if (!client || !scope?.startsWith("verse-") || !snapshot || visibilityPictureFlight) return;
        const wanted = scope,
          current = generation;
        visibilityPictureFlight = (async () => {
          const data = await window.CARD_VERSE_CATALOG.load(client, {
            family: wanted.slice(6),
            force: true,
          });
          if (scope !== wanted || generation !== current) return;
          verseCatalog = { data, error: null };
          let rows = data.coordinates.filter((c) => c.family === scope.slice(6));
          if (Array.isArray(snapshot.visible_ids)) {
            const visible = new Set(snapshot.visible_ids);
            rows = rows.filter((c) => visible.has(c.id));
          }
          const scroll = { x: window.scrollX, y: window.scrollY },
            dialog = $("public-detail"),
            content = $("public-detail-content");
          const ds = dialog.scrollTop,
            cs = content.scrollTop,
            selectedId = selected?.id;
          items = rows;
          parts = new Map(data.parts.map((p) => [p.id, p]));
          fillFields();
          render();
          fillBanner();
          if (selectedId && dialog.open) {
            selected = items.find((c) => c.id === selectedId) || null;
            if (selected) detail();
            else { content.replaceChildren(); dialog.close(); }
            dialog.scrollTop = ds;
            content.scrollTop = cs;
          }
          window.scrollTo(scroll.x, scroll.y);
        })()
          .catch(() => {})
          .finally(() => {
            visibilityPictureFlight = null;
          });
      });
      async function load(wanted = scope, quiet = false) {
        if (browseOnly && browsePresetError) {
          unavailable();
          $("public-status").textContent = browsePresetError;
          return;
        }
        expireShare();
        if (Date.now() < shareReadBlockedUntil) {
          $("public-status").textContent =
            `アクセスが集中しています。あと${Math.ceil((shareReadBlockedUntil - Date.now()) / 1000)}秒ほど待ってから再読み込みしてください。`;
          return;
        }
        const g = ++generation;
        busy = true;
        if (!quiet) {
          $("public-status").textContent = browseOnly
            ? "カード情報を読み込み中…"
            : "所持状況を読み込み中…";
          $("public-album").hidden = true;
          selected = null;
          if ($("public-detail").open) $("public-detail").close();
        }
        try {
          const r = browseOnly
            ? {
                data: {
                  available: true,
                  scope: browseScopes.includes(wanted) ? wanted : "aikatsu",
                  scopes: browseScopes,
                },
              }
            : await readShare(wanted);
          if (g !== generation) return;
          if (r.error) throw r.error;
          if (r.data?.rate_limited === true) {
            showShareReadLimit(r.data);
            return;
          }
          if (r.data?.available !== true) {
            if (quiet && wanted) {
              unavailable({ invalidate: false });
              const retry = await readShare(null);
              if (g !== generation) return;
              if (retry.error) throw retry.error;
              if (retry.data?.rate_limited === true) {
                showShareReadLimit(retry.data);
                return;
              }
              if (retry.data?.available === true) {
                r.data = retry.data;
              } else {
                unavailable();
                return;
              }
            } else {
              unavailable();
              return;
            }
          }
          const snap = r.data;
          const confirmedAt = Date.now();
          let rows,
            partMap = new Map();
          if (Object.hasOwn(archiveSystems, snap.scope)) {
            if (!snap.scopes.includes(snap.scope)) {
              unavailable();
              return;
            }
            rows = await loadArchive(snap.scope);
            if (!browseOnly && Array.isArray(snap.series_filter)) {
              const allowed = new Set(snap.series_filter);
              rows = rows.filter((card) => values(card.series).some((label) => allowed.has(label)));
            }
          } else if (snap.scope.startsWith("verse-")) {
            const c = {
              data: await window.CARD_VERSE_CATALOG.load(client, {
                family: snap.scope.slice(6),
              }),
              error: null,
            };
            if (c.error || !Array.isArray(c.data?.coordinates) || !Array.isArray(c.data?.parts))
              throw Error("コーデ情報を取得できませんでした。");
            verseCatalog = c;
            const family = snap.scope.slice(6);
            rows = c.data.coordinates.filter((x) => x.family === family);
            partMap = new Map(c.data.parts.map((p) => [p.id, p]));
          } else {
            const catalog = await window.PUBLIC_CATALOG_CACHE.load({ force: !quiet });
            publicCatalog = catalog;
            const patches = new Map(catalog.overrides.map((r) => [r.card_id, r.patch]));
            rows = catalog.cards
              .map((c) => ({ ...c, ...(patches.get(c.id) || {}) }))
              .filter((c) =>
                snap.scope === "aikatsu"
                  ? c.game === "aikatsu"
                  : c.game === "aipri" &&
                    [snap.scope, snap.scope === "onegai" ? "おねがい" : "ひみつ"].includes(
                      c.family,
                    ),
              );
          }
          if (Array.isArray(snap.visible_ids)) {
            const visible = new Set(snap.visible_ids);
            rows = rows.filter((row) => visible.has(row.id));
          }
          if (g !== generation) return;
          if (!browseOnly && Date.now() >= confirmedAt + shareVerificationMs)
            throw Error("共有状態を確認できません。再読み込みしてください。");
          const changed = scope !== snap.scope || !scopeFilters.has(snap.scope);
          scope = snap.scope;
          snapshot = snap;
          items = rows;
          parts = partMap;
          quantities = new Map(
            (snap.cards || snap.parts || []).map((r) => [r.card_id ?? r.part_id, r.quantity]),
          );
          fullQuantities = new Map(
            (snap.coordinates || []).map((r) => [r.coordinate_id, r.quantity]),
          );
          if (changed) {
            filters = scopeFilters.get(scope) || {};
            if (!scopeFilters.has(scope)) {
              const rank = (t) => {
                const x = String(t).normalize("NFKC");
                if (scope === "verse-primagi") return window.CARD_PRIMAGI.chapterRank(x);
                const n = x.match(/(\d+)\s*(?:だん|弾)/);
                return n ? (x.includes("リング") ? 1000000 : 0) + Number(n[1]) : -1;
              };
              const latest = [...new Set(items.flatMap(series))]
                .filter((t) => rank(t) >= 0 && (scope !== "aikatsu" || Date.now() >= Date.parse("2026-12-17T00:00:00+09:00") || rank(t) <= 1) && (!(scope === "onegai" || scope === "verse-onegai") || Date.now() >= Date.parse("2026-12-03T00:00:00+09:00") || rank(t) <= 4))
                .sort((a, b) => rank(b) - rank(a))[0];
              if (latest && !archive() && !(browseOnly && initialBrowsePreset?.explicit && !browsePresetApplied)) filters.series = latest;
              scopeFilters.set(scope, filters);
            }
            ownership = "all";
            page = 1;
            $("public-query").value = "";
          }
          if (browseOnly && !browsePresetApplied && initialBrowsePreset) {
            const allowed = new Set(fields().map(([key]) => key));
            let presetFilters = initialBrowsePreset.filters;
            if (initialBrowsePreset.codes && Object.keys(initialBrowsePreset.codes).length) {
              const choices = key => key === "primagi-verse-compat"
                ? Object.values(window.CARD_PRIMAGI_VERSE_COMPAT.labels)
                : [...new Set(items.flatMap(card => fieldValues(card, key)))];
              presetFilters = await window.CARD_BROWSE_LINKS.resolveShort(initialBrowsePreset, allowed, choices);
              if (g !== generation) return;
            }
            if (Object.keys(presetFilters).some(key => !allowed.has(key)))
              throw Error("このシリーズでは使えない絞り込み項目が指定されています。");
            if (initialBrowsePreset.explicit) {
              filters = Object.fromEntries(Object.entries(presetFilters).map(([key,values]) => [key,window.CARD_MULTI_FILTER.pack(values)]));
              if (initialBrowsePreset.round) {
                const round = initialBrowsePreset.round;
                const labels = [...new Set(items.flatMap(series))].filter(
                  label => window.CARD_BROWSE_LINKS.roundNumber(label) === round,
                );
                filters.series = window.CARD_MULTI_FILTER.pack(labels.length ? labels : [`おねがい${round}弾`]);
              }
              scopeFilters.set(scope,filters);
              $("public-query").value = initialBrowsePreset.q;
              size = initialBrowsePreset.size === "all" ? "all" : Number(initialBrowsePreset.size);
              $("public-size").value = String(size);
              $("public-cards").style.setProperty("--public-columns",initialBrowsePreset.columns);
              document.querySelectorAll("[data-public-columns]").forEach(button => button.setAttribute("aria-pressed",String(button.dataset.publicColumns===initialBrowsePreset.columns)));
            }
            browsePresetApplied = true;
          }
          // Keep multiple selections and stale bookmarks; zero matches must not widen the filter.
          fillFields();
          render();
          $("public-unavailable").hidden = true;
          $("public-album").hidden = false;
          $("public-status").textContent = "";
          renewShareDeadline(confirmedAt);
          lastRead = Date.now();
          startLive();
          fillBanner();
          if (quiet && selected) {
            selected = items.find((c) => c.id === selected.id);
            if (selected) detail();
            else {
              $("public-detail-content").replaceChildren();
              if ($("public-detail").open) $("public-detail").close();
            }
          }
        } catch (error) {
          if (g === generation) {
            if (!quiet) unavailable();
            else expireShare();
            $("public-status").textContent = window.CARD_ERROR.message(error);
          }
        } finally {
          if (g === generation) {
            busy = false;
            if (pendingRefresh) {
              pendingRefresh = false;
              scheduleRefresh();
            }
          }
        }
      }
      document.addEventListener("click", (e) => {
        const columns = e.target.closest("[data-public-columns]");
        if (columns) {
          $("public-cards").style.setProperty("--public-columns", columns.dataset.publicColumns);
          document
            .querySelectorAll("[data-public-columns]")
            .forEach((b) => b.setAttribute("aria-pressed", String(b === columns)));
          return;
        }
        const clear = e.target.closest("[data-public-clear]");
        if (clear) {
          if (clear.dataset.publicClear === "query") $("public-query").value = "";
          else delete filters[clear.dataset.publicClear];
          page = 1;
          fillFields();
          render();
          return;
        }
        const s = e.target.closest("[data-public-scope]");
        if (s) {
          if (!snapshot?.scopes.includes(s.dataset.publicScope)) return;
          load(s.dataset.publicScope);
          return;
        }
        const own = e.target.closest("[data-public-owned]");
        if (own) {
          ownership = own.dataset.publicOwned;
          page = 1;
          render();
          return;
        }
        const pg = e.target.closest("[data-public-page]");
        if (pg && !pg.disabled) {
          page = Number(pg.dataset.publicPage);
          render();
          $("public-cards").scrollIntoView({ block: "start" });
          return;
        }
        const card = e.target.closest("[data-public-detail]");
        if (card) {
          selected = items.find((c) => c.id === card.dataset.publicDetail);
          side = 0;
          detail();
          $("public-detail").tabIndex = -1;
          $("public-detail").showModal();
          $("public-detail-content").scrollTop = 0;
          $("public-detail").scrollTop = 0;
          $("public-detail").focus({ preventScroll: true });
          return;
        }
        const flip = e.target.closest("[data-public-side]");
        if (flip && !flip.disabled) {
          side = Number(flip.dataset.publicSide);
          detail();
        }
      });
      $("public-fields").onchange = (e) => {
        const key = e.target.dataset.publicFilter;
        if (!key) return;
        filters[key] = e.target.value;
        page = 1;
        fillFields();
        const refreshed = [...$("public-fields").querySelectorAll("select")].find(
          (input) => input.dataset.publicFilter === key,
        );
        if (refreshed?.multiple) {
          window.CARD_MULTI_FILTER.enhance(refreshed);
          refreshed.closest(".multi-filter").open = true;
        }
        render();
      };
      let publicQueryTimer = null;
      $("public-query").oninput = () => {
        page = 1;
        clearTimeout(publicQueryTimer);
        publicQueryTimer = setTimeout(render,150);
      };
      $("public-reset").onclick = () => {
        filters = {};
        scopeFilters.set(scope, filters);
        ownership = "all";
        page = 1;
        $("public-query").value = "";
        fillFields();
        render();
      };
      $("public-size").onchange = () => {
        size = $("public-size").value === "all" ? "all" : Number($("public-size").value);
        page = 1;
        render();
      };
      window.CARD_DETAIL_SWIPE($("public-detail"), ".public-modal-image", (direction) => {
        const rows = filtered();
        const index = rows.findIndex((c) => c.id === selected?.id);
        if (index < 0 || !rows[index + direction]) return false;
        selected = rows[index + direction];
        side = 0;
        detail();
        $("public-detail").scrollTop = 0;
        $("public-detail-content").scrollTop = 0;
        window.CARD_MODAL_SCROLL?.refresh($("public-detail"));
        return true;
      });
      $("public-close").onclick = () => $("public-detail").close();
      $("public-banner-close").onclick = () => {
        $("public-banner").hidden = true;
        document.body.classList.add("public-banner-dismissed");
      };
      $("public-refresh").onclick = () => load();
      document.addEventListener(
        "load",
        (event) => {
          const image = event.target;
          if (image.tagName === "IMG" && image.parentElement?.classList.contains("public-image"))
            image.parentElement.classList.toggle(
              "landscape",
              image.naturalWidth > image.naturalHeight,
            );
        },
        true,
      );
      function scheduleRefresh() {
        if (document.hidden || Date.now() < shareReadBlockedUntil) return;
        if (busy) {
          pendingRefresh = true;
          return;
        }
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => load(scope, true), 500);
      }
      function stopLive() {
        liveWanted = false;
        clearTimeout(refreshTimer);
        if (channel) {
          const previous = channel;
          channel = null;
          liveClosing = true;
          Promise.resolve(client.removeChannel(previous))
            .catch(() => {})
            .finally(() => {
              liveClosing = false;
              if (liveWanted && !document.hidden) startLive();
            });
        }
      }
      function startLive() {
        if (browseOnly) return;
        liveWanted = true;
        if (channel || liveClosing || document.hidden || typeof client.channel !== "function")
          return;
        channel = client
          .channel("album-share:" + token, { config: { private: false } })
          .on("broadcast", { event: "refresh" }, scheduleRefresh)
          .subscribe((status) => {
            if (status === "SUBSCRIBED") scheduleRefresh();
          });
      }
      function shuffle(rows) {
        const result = [...rows];
        for (let i = result.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [result[i], result[j]] = [result[j], result[i]];
        }
        return result;
      }
      async function fillBanner() {
        const box = $("public-banner-cards");
        if (box.dataset.ready || bannerFlight) return;
        bannerFlight = true;
        try {
          const catalog = publicCatalog || (await window.PUBLIC_CATALOG_CACHE.load());
          publicCatalog = catalog;
          const candidates = catalog.cards.filter((c) => {
            try {
              return (
                !!c.front && ["aipri.jp", "dcd.aikatsu.com"].includes(new URL(c.front).hostname)
              );
            } catch {
              return false;
            }
          });
          const a = shuffle(candidates.filter((c) => c.game === "aikatsu")),
            b = shuffle(candidates.filter((c) => c.game === "aipri"));
          const count = Math.min(7, a.length, b.length);
          const cards = count
            ? shuffle([...a.slice(0, count), ...b.slice(0, count)])
            : shuffle([...a, ...b]).slice(0, 14);
          if (!cards.length) return;
          const sequence = cards
            .map(
              (c) =>
                `<span class="public-banner-image" data-banner-game="${esc(c.game)}"><img src="${esc(c.front)}" alt="" loading="eager" decoding="async" fetchpriority="low"></span>`,
            )
            .join("");
          box.innerHTML = sequence + sequence;
          box.dataset.ready = "true";
        } catch {
        } finally {
          bannerFlight = false;
        }
      }
      function renderProgressDetails() {
        if (!$("public-progress-details").open) return;
        const rank = (t) => {
          const x = String(t).normalize("NFKC");
          if (scope === "verse-primagi") return window.CARD_PRIMAGI.chapterRank(x);
          const n = x.match(/(\d+)\s*(?:だん|弾)/);
          return n ? (x.includes("リング") ? 1000000 : 0) + Number(n[1]) : -1;
        };
        const labels = [...new Set(items.flatMap(series))]
          .filter(Boolean)
          .sort(
            (a, b) =>
              rank(b) - rank(a) || String(a).localeCompare(String(b), "ja", { numeric: true }),
          );
        $("public-series-progress").innerHTML = labels
          .map((label) => {
            const rows = items.filter((c) => series(c).includes(label)),
              got = rows.filter(full).length,
              rate = rows.length ? (got / rows.length) * 100 : 0,
              unit = verse() ? "コーデ" : "枚";
            return `<div class="public-series-rate"><div><span>${esc(chapterLabel(label))}</span><strong>${rate.toFixed(1)}%</strong></div><div class="public-progress-track"><span style="width:${rate}%"></span></div><p>取得済 ${window.CARD_UI.number(got)}${unit} ／ 未取得 ${rows.length - got}${unit}</p></div>`;
          })
          .join("");
      }
      let pagingWidth = document.documentElement.clientWidth;
      let pagingResizeFrame = null;
      window.addEventListener(
        "resize",
        () => {
          const width = document.documentElement.clientWidth;
          if (width === pagingWidth) return;
          pagingWidth = width;
          if (pagingResizeFrame !== null) cancelAnimationFrame(pagingResizeFrame);
          pagingResizeFrame = requestAnimationFrame(() => {
            pagingResizeFrame = null;
            if (snapshot) {
              const count = filtered().length;
              renderPages(
                Math.max(1, Math.ceil(count / (size === "all" ? Math.max(1, count) : size))),
              );
            }
          });
        },
        { passive: true },
      );
      $("public-progress-details").addEventListener("toggle", renderProgressDetails);
      document.addEventListener("visibilitychange", () => {
        expireShare();
        if (document.hidden) stopLive();
        else if (client) {
          startLive();
          if (!busy) load(scope, true);
        }
      });
      if (!browseOnly) {
        window.CARD_PAGE_LIFECYCLE.repeat(() => {
          expireShare();
          if (client && !busy && !document.hidden && snapshot && Date.now() - lastRead >= 60000)
            load(scope, true);
        }, 10000);
      }
      window.addEventListener("pagehide", stopLive);
      window.addEventListener("focus", () => {
        expireShare();
        if (client && !busy && Date.now() - lastRead > 60000) load(scope, true);
      });
      window.addEventListener("pageshow", (event) => {
        expireShare();
        if (client && event.persisted) {
          startLive();
          load(scope, true);
        }
      });
      if (browseOnly) {
        document.body.classList.add("guest-browse");
        $("public-owner").textContent = "カードアルバム｜カード検索";
        $("public-scopes").setAttribute("aria-label", "検索するシリーズ");
        $("public-refresh").setAttribute("aria-label", "カード情報を再読み込み");
        $("public-status").textContent = "カード情報を読み込み中…";
        $("public-unavailable").querySelector("h1").textContent = "カード情報を表示できません";
        $("public-unavailable").querySelector("p").textContent =
          "通信環境を確認して再読み込みしてください。";
        $("public-owner").setAttribute("aria-label", "ログイン画面へ戻る");
      }
      if (!browseOnly && !/^[0-9a-f]{64}$/.test(token)) {
        unavailable();
        return;
      }
      try {
        client = window.CARD_DB.createClient(
          window.APP_CONFIG.supabaseUrl,
          window.APP_CONFIG.supabaseKey,
          {
            auth: {
              storageKey: "card-public-album-anonymous",
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
          },
        );
        load();
      } catch {
        unavailable();
      }
    })();

    /* modal-scrollbar.js */
    (() => {
      "use strict";
      const desktop = matchMedia("(min-width: 761px) and (hover: hover) and (pointer: fine)");
      const root = document.documentElement;
      const rail = document.createElement("div");
      rail.id = "modal-scroll-rail";
      rail.setAttribute("popover", "manual");
      rail.setAttribute("role", "scrollbar");
      rail.setAttribute("aria-orientation", "vertical");
      rail.setAttribute("aria-label", "モーダルをスクロール");
      rail.tabIndex = 0;
      const thumb = document.createElement("span");
      thumb.className = "modal-scroll-thumb";
      thumb.setAttribute("aria-hidden", "true");
      rail.append(thumb);
      let modal = null,
        target = null,
        frame = 0,
        drag = null;
      let trackHeight = 0,
        thumbHeight = 0,
        thumbTop = 0,
        nextId = 0,
        sequence = 0;
      const order = new WeakMap();
      const canPopover = typeof rail.showPopover === "function";
      const resize = new ResizeObserver(schedule);
      function scrollable(node) {
        return (
          node instanceof HTMLElement &&
          node !== rail &&
          !rail.contains(node) &&
          node.clientHeight > 0 &&
          node.scrollHeight > node.clientHeight + 1 &&
          /auto|scroll/.test(getComputedStyle(node).overflowY)
        );
      }
      function hideRail() {
        if (target) target.classList.remove("external-modal-scroll");
        if (rail.isConnected && canPopover) {
          try {
            rail.hidePopover();
          } catch (_) {}
        }
        if (drag && rail.hasPointerCapture(drag.id)) rail.releasePointerCapture(drag.id);
        drag = null;
      }
      function clear() {
        hideRail();
        resize.disconnect();
        rail.remove();
        modal = target = null;
      }
      function schedule() {
        if (!frame) frame = requestAnimationFrame(update);
      }
      function update() {
        frame = 0;
        const dialogs = [...document.querySelectorAll("dialog[open]")].filter((d) =>
          d.matches(":modal"),
        );
        dialogs.forEach((d) => {
          if (!order.has(d)) order.set(d, ++sequence);
        });
        const active = dialogs.sort((a, b) => order.get(a) - order.get(b)).at(-1);
        root.classList.toggle("album-modal-open", Boolean(active));
        if (!active) {
          clear();
          return;
        }
        if (active !== modal) {
          clear();
          modal = active;
          resize.observe(active);
        }
        if (!canPopover) {
          hideRail();
          target = null;
          return;
        }
        const candidates = [active, ...active.querySelectorAll("*")].filter(scrollable);
        const cardBody = active.id === "detail" ? active.querySelector(".modal-body") : null;
        const scroller = cardBody
          ? scrollable(cardBody)
            ? cardBody
            : null
          : scrollable(target) && active.contains(target)
            ? target
            : candidates.includes(active)
              ? active
              : candidates.sort(
                  (a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight,
                )[0];
        if (!scroller) {
          hideRail();
          target = null;
          return;
        }
        if (target !== scroller) {
          hideRail();
          resize.disconnect();
          target = scroller;
          resize.observe(active);
          if (target !== active) resize.observe(target);
          if (target.firstElementChild) resize.observe(target.firstElementChild);
        }
        // 内部のスクロール領域に追従し、画面内に収めます。
        const rect = target.getBoundingClientRect();
        const box = active.getBoundingClientRect();
        const vv = window.visualViewport;
        const left = vv?.offsetLeft || 0,
          top = vv?.offsetTop || 0;
        const width = vv?.width || innerWidth,
          height = vv?.height || innerHeight;
        const y = Math.max(top + 8, box.top + 8);
        const bottom = Math.min(top + height - 8, box.bottom - 8);
        trackHeight = Math.max(0, bottom - y);
        const max = Math.max(0, target.scrollHeight - target.clientHeight);
        if (!max || trackHeight < 40) {
          hideRail();
          return;
        }
        if (!rail.isConnected || rail.parentElement !== active) active.append(rail);
        rail.style.left = Math.max(left + 2, Math.min(left + width - 10, box.right + 8)) + "px";
        rail.style.top = y + "px";
        rail.style.height = trackHeight + "px";
        try {
          if (!rail.matches(":popover-open")) rail.showPopover();
        } catch (_) {
          hideRail();
          return;
        }
        // 表示に成功した場合だけ、その領域の標準バーを隠します。
        target.classList.add("external-modal-scroll");
        if (!target.id) target.id = "modal-scroll-target-" + ++nextId;
        rail.setAttribute("aria-controls", target.id);
        rail.setAttribute("aria-valuemin", "0");
        rail.setAttribute("aria-valuemax", String(Math.round(max)));
        rail.setAttribute("aria-valuenow", String(Math.round(target.scrollTop)));
        thumbHeight = Math.min(
          trackHeight,
          Math.max(28, (trackHeight * target.clientHeight) / target.scrollHeight),
        );
        thumbTop = (trackHeight - thumbHeight) * Math.min(1, Math.max(0, target.scrollTop / max));
        thumb.style.height = thumbHeight + "px";
        thumb.style.transform = "translateY(" + thumbTop + "px)";
      }
      function move(y, offset) {
        if (!target) return;
        const ratio =
          (y - rail.getBoundingClientRect().top - offset) / Math.max(1, trackHeight - thumbHeight);
        target.scrollTop =
          Math.max(0, Math.min(1, ratio)) * Math.max(0, target.scrollHeight - target.clientHeight);
        schedule();
      }
      rail.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || !target) return;
        e.preventDefault();
        rail.focus({ preventScroll: true });
        const y = e.clientY - rail.getBoundingClientRect().top;
        drag = {
          id: e.pointerId,
          offset: y >= thumbTop && y <= thumbTop + thumbHeight ? y - thumbTop : thumbHeight / 2,
        };
        rail.setPointerCapture(e.pointerId);
        move(e.clientY, drag.offset);
      });
      rail.addEventListener("pointermove", (e) => {
        if (drag?.id === e.pointerId) move(e.clientY, drag.offset);
      });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
        rail.addEventListener(type, () => {
          drag = null;
        });
      rail.addEventListener(
        "wheel",
        (e) => {
          if (!target) return;
          e.preventDefault();
          target.scrollTop +=
            e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? target.clientHeight : 1);
          schedule();
        },
        { passive: false },
      );
      rail.addEventListener("keydown", (e) => {
        if (
          !target ||
          !["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key)
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Home") target.scrollTop = 0;
        else if (e.key === "End") target.scrollTop = target.scrollHeight;
        else
          target.scrollTop +=
            (e.key.endsWith("Up") ? -1 : 1) *
            (e.key.startsWith("Page") ? target.clientHeight * 0.85 : 40);
        schedule();
      });
      new MutationObserver((records) => {
        let changed = false;
        for (const record of records) {
          if (record.target === rail || rail.contains(record.target)) continue;
          if (record.attributeName === "open" && record.target instanceof HTMLDialogElement) {
            if (record.target.open) order.set(record.target, ++sequence);
            else order.delete(record.target);
          }
          changed = true;
        }
        if (changed) schedule();
      }).observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["open", "hidden"],
      });
      document.addEventListener(
        "scroll",
        (e) => {
          if (!modal) return;
          if (modal.contains(e.target) && scrollable(e.target) && e.target !== target) {
            hideRail();
            target = e.target;
            resize.observe(target);
          }
          schedule();
        },
        true,
      );
      document.addEventListener(
        "load",
        () => {
          if (modal) schedule();
        },
        true,
      );
      document.addEventListener("close", schedule, true);
      addEventListener("resize", schedule, { passive: true });
      desktop.addEventListener("change", schedule);
      window.visualViewport?.addEventListener("resize", schedule, {
        passive: true,
      });
      window.visualViewport?.addEventListener("scroll", schedule, {
        passive: true,
      });
      schedule();
    })();

    /* Dropdown behavior is owned by CARD_SITE_COMMON. */
    window.CARD_SELECTS.refresh();

    /* public-info.js */
    (() => {
      "use strict";
      const information = {
        terms: {title:"利用規約",body:"<p class=\"effective-date\">閲覧専用画面について<br>改定日：公開時に確定</p><h3>第1条（適用）</h3><p>本規約は、カードアルバムの閲覧専用画面の利用条件を定めます。</p><h3>第2条（閲覧機能）</h3><p>1　公開カード・コーデの検索、絞り込み及び画像の閲覧ができます。共有URLからは、持ち主が公開した所持状況、所持数、取得率及び公開を許可したお気に入り・譲渡・交換希望を確認できます。</p><p>2　ログインは不要です。所持情報の登録、変更及び削除はできません。</p><h3>第3条（公開範囲及び共有）</h3><p>1　共有URLを知っている方は、持ち主が設定した範囲の情報を閲覧できます。第三者への再共有は持ち主の意向に配慮してください。</p><p>2　持ち主は公開範囲を変更し、共有URLを削除することができます。所持状況及び公開設定の変更は発行済みの共有URLにも反映されます。</p><p>3　個々の利用者と対応付けることができない統計情報を公開する場合があります。登録内容に基づく統計であり、実際のゲームにおける排出確率を示すものではありません。</p><h3>第4条（禁止事項）</h3><p>不正アクセス、権限又は公開範囲の制限の回避、過度な負荷をかける行為、公開情報の不正利用、なりすまし、嫌がらせ及び権利侵害を禁止します。</p><h3>第5条（掲載情報及び権利）</h3><p>1　所持状況は持ち主の登録記録であり、実際の所持や交換・譲渡の可否を保証するものではありません。</p><p>2　掲載情報には誤りや更新の遅れが含まれる場合があります。作品名、画像及び名称などの権利は各権利者に帰属します。</p><h3>第6条（変更、停止及び責任）</h3><p>1　持ち主の設定変更、保守、障害等により公開内容が変更されたり閲覧が停止されたりする場合があります。</p><p>2　運営者は掲載情報の正確性及び安定的な提供に努めますが、完全な正確性や継続的な提供を保証するものではありません。</p><h3>第7条（規約の変更）</h3><p>法令に従い、本規約を変更する場合があります。変更内容及び適用開始日は本サイトにおいて周知します。</p><h3>附則</h3><p>本改定は、別途周知する適用開始日から適用します。</p>"},
        privacy: {title:"プライバシーポリシー",body:"<p class=\"effective-date\">閲覧専用画面について<br>改定日：公開時に確定</p><h3>第1条（基本方針）</h3><p>本ポリシーは、閲覧専用画面における情報の取扱いを説明します。</p><h3>第2条（表示される情報）</h3><p>1　共有URLから閲覧する場合、持ち主が公開したニックネーム、アルバムの名称、所持状況、所持数、取得率及び公開を許可したお気に入り・譲渡・交換希望を表示します。</p><p>2　アルバムID、利用者識別情報、メールアドレス、認証情報、登録QRコードの読み取りデータ、公開を許可していないお気に入り・譲渡・交換希望は公開対象に含まれません。共有URLにもアルバムIDは含まれません。</p><p>3　一般サイトのプライバシーポリシーに従い、個々の利用者と対応付けることができない所持状況の統計情報を公開する場合があります。個別のアルバムの公開設定は変更されません。</p><h3>第3条（閲覧者の情報）</h3><p>1　閲覧に当たり、アカウントの登録、ログイン又は氏名等の入力は必要ありません。</p><p>2　外部サービス（GitHub Pages、Supabase、Google Fonts及び外部画像配信元等）では、配信、データ取得、書体・画像の表示、不正利用の防止及び障害対応等のためにIPアドレスやアクセス日時などの通信情報が取得される場合があります。</p><p>3　エラー発生時には、障害の調査に必要な診断情報が自動取得される場合があります。取扱いは一般サイトのプライバシーポリシーに準じます。</p><h3>第4条（利用端末への保存）</h3><p>表示を速くするため、公開カード情報をブラウザに保存する場合があります。共有先のニックネーム及び所持情報を、この画面の機能で永続的に保存することはありません。検索及び絞り込みは画面内で処理します。</p><h3>第5条（公開内容の変更）</h3><p>1　公開範囲の変更又は共有URLの削除は、持ち主が通常サイトで管理します。ログアウトによって共有URLが失効することはありません。</p><p>2　公開を停止しても、閲覧者が既に保存した画像やスクリーンショット等の削除は保証されません。</p><h3>第6条（更新通知）</h3><p>公開設定及び所持情報の変更を確認するため、閲覧中に更新通知を受け取る場合があります。通知本文にニックネーム及び所持情報は含めません。画面を離れている間は通知の購読を停止します。</p><h3>第7条（お問い合わせ）</h3><p>情報の取扱いについては、通常サイトのお問い合わせフォームからご連絡ください。</p><h3>附則</h3><p>本改定は、別途周知する適用開始日から適用します。</p>"},
        about: {
          title: "このサイトについて",
          body: "<p>カードアルバムは、アイカツ！シリーズ・アイプリシリーズ・ワッチャプリマジ！のカードやコーデを検索し、コレクションを記録・管理できる、個人運営の非公式サイトです。</p><h3>完全無料でご利用いただけます</h3><p>すべての機能を完全無料で提供しています。登録料・月額料金・機能ごとの追加料金はかかりません。</p><section class=\"about-features\" aria-labelledby=\"about-features-heading\"><h3 id=\"about-features-heading\">未ログイン・ログイン後にできること</h3><table><thead><tr><th scope=\"col\">機能</th><th scope=\"col\">未ログイン</th><th scope=\"col\">ログイン後</th></tr></thead><tbody><tr><th scope=\"row\">カード・コーデの検索・絞り込み</th><td aria-label=\"利用できます\">○</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">カード・コーデの画像・詳細の閲覧</th><td aria-label=\"利用できます\">○</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">共有URL先のアルバムの閲覧</th><td aria-label=\"利用できます\">○</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">カード・コーデ・パーツの所持数の記録</th><td aria-label=\"ログインが必要です\">—</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">自分の取得率・所持記録に基づく割合の確認</th><td aria-label=\"ログインが必要です\">—</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">お気に入り・交換希望の記録</th><td aria-label=\"ログインが必要です\">—</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">QRコードの保管・表示</th><td aria-label=\"ログインが必要です\">—</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">セーブコード・フレンドカードの管理</th><td aria-label=\"ログインが必要です\">—</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">所持状況・交換希望の共有用画像の作成</th><td aria-label=\"ログインが必要です\">—</td><td aria-label=\"利用できます\">○</td></tr><tr><th scope=\"row\">自分のアルバムの共有URLの発行・公開設定</th><td aria-label=\"ログインが必要です\">—</td><td aria-label=\"利用できます\">○</td></tr></tbody></table><p class=\"about-features-note\">○ 利用できます　— ログインが必要です</p><p>利用できる機能や画像は、作品・カード・コーデの種類によって異なります。共有URLで閲覧できる情報は、持ち主が公開した範囲です。</p></section><h3>この画面について</h3><p>カード・コーデの情報や、持ち主が公開したコレクションを閲覧するための画面です。検索や絞り込み、画像の閲覧、共有範囲内の所持数・取得率の確認ができます。記録の追加や変更はできません。</p><h3>公式サービスとの関係</h3><p>本サイトは各作品・ゲームの公式運営者及び関係企業・団体とは関係ありません。作品名、画像等に関する権利は各権利者に帰属します。</p><p>公式運営者、権利者又はその正当な代理人から、掲載内容やサイトの運営に関する申し立て、修正・削除等のご要請があった場合は、速やかに内容を確認し、必要に応じて掲載の停止、修正、削除等の対応を行います。</p><p>ゲームの仕様や最新情報は各公式サイトをご確認ください。</p><h3>自分のアルバムを作るには</h3><p>画面下部の「アルバムを作成する」から通常サイトへ進めます。閲覧のみの場合は登録不要です。</p><h3>お問い合わせ</h3><p>本サイトに関するお問い合わせは、以下のフォームへお願いいたします。</p><p>運営者：ここっと</p><p><a href=\"https://iprimaker.github.io/card-management/contact/\">お問い合わせフォームへ</a></p>",
        },
      };
      const dialog = document.getElementById("public-info-dialog"),
        title = document.getElementById("public-info-title"),
        body = document.getElementById("public-info-body");
      document.querySelectorAll("[data-share-info]").forEach((button) =>
        button.addEventListener("click", () => {
          const item = information[button.dataset.shareInfo];
          if (!item) return;
          title.textContent = item.title;
          body.innerHTML = item.body;
          dialog.showModal();
          dialog.scrollTop = 0;
          title.focus({ preventScroll: true });
        }),
      );
      document.getElementById("public-info-close").onclick = () => dialog.close();
    })();

    (() => {
      const banner = document.getElementById("public-banner"),
        track = document.getElementById("public-banner-cards");
      if (!banner || !track) return;
      let timer = 0,
        paused = false;
      function pause() {
        clearTimeout(timer);
        if (!paused) {
          paused = true;
          track.style.animationPlayState = "paused";
        }
      }
      function resume() {
        clearTimeout(timer);
        timer = setTimeout(() => {
          paused = false;
          track.style.animationPlayState = "";
        }, 180);
      }
      document.addEventListener("touchstart", pause, { passive: true });
      document.addEventListener("touchmove", pause, { passive: true });
      document.addEventListener("touchend", resume, { passive: true });
      document.addEventListener("touchcancel", resume, { passive: true });
    })();
  };
})();
