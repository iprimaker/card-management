/* Card Album: album.js. Original vendor notices: assets/licenses. */
// Compatibility for an already-open tab that lazily loads a newer bundle.
window.CARD_ADVANCED_SETTINGS ||= Object.freeze({
  get: () => false, rates: rows => rows, order: rows => rows,
  heading: () => '', prefetch() {}, initialSide: () => 0, rememberSide() {},
});
(() => {
  const { modules, loadModule, ensureQRBundle, ensureQREncoder } =
    window.CARD_RUNTIME;
  modules["album.js"] = function (sourceURL) {
    let seriesMenuCloseTimer = null;
    /* Site information is supplied by CARD_SITE_COMMON.init before this module. */

    /* catalog-cache.js */

    /* maintenance.js */

    /* app-title-fix.js */
    const albumSessionStorage = (() => {
      const project = new URL(window.APP_CONFIG.supabaseUrl).hostname.split(
        ".",
      )[0];
      const baseKey = `sb-${project}-auth-token`;
      const preferenceKey = `${baseKey}-remember`;
      const memory = new Map();
      function read(area, key) {
        try {
          return window[area].getItem(key);
        } catch {
          return memory.get(`${area}:${key}`) ?? null;
        }
      }
      function write(area, key, value) {
        memory.set(`${area}:${key}`, value);
        try {
          window[area].setItem(key, value);
        } catch {}
      }
      function remove(area, key) {
        memory.delete(`${area}:${key}`);
        try {
          window[area].removeItem(key);
        } catch {}
      }
      function remembered() {
        const tabChoice = read("sessionStorage", preferenceKey);
        if (tabChoice !== null) return tabChoice !== "false";

        if (read("localStorage", baseKey)) return true;
        return read("localStorage", preferenceKey) !== "false";
      }
      function choose(value) {
        write("sessionStorage", preferenceKey, String(value));
        write("localStorage", preferenceKey, String(value));
      }
      function options(remember = remembered()) {
        const area = remember ? "localStorage" : "sessionStorage";

        const storageKey = remember
          ? baseKey
          : `${baseKey}-private-${crypto.randomUUID()}`;
        const savedKey = remember ? baseKey : `${baseKey}-session`;
        const mapKey = (key) => savedKey + key.slice(storageKey.length);
        return {
          persistSession: true,
          autoRefreshToken: true,
          storageKey,
          storage: {
            getItem: (key) => read(area, mapKey(key)),
            setItem: (key, value) => write(area, mapKey(key), value),
            removeItem: (key) => remove(area, mapKey(key)),
          },
        };
      }
      return { remembered, choose, options };
    })();

    const revealStates = new WeakMap();
    function resetReveal(element, hidden) {
      const state = revealStates.get(element);
      state?.animation?.cancel();
      revealStates.delete(element);
      element.hidden = hidden;
      if (state) {
        element.style.overflow = state.overflow;
        element.style.boxSizing = state.boxSizing;
      }
    }
    function animateReveal(element, expanded, completed) {
      const previous = revealStates.get(element);
      const fromHeight = previous?.animation
        ? element.getBoundingClientRect().height
        : expanded
          ? 0
          : element.getBoundingClientRect().height;
      const fromOpacity = previous?.animation
        ? getComputedStyle(element).opacity
        : expanded
          ? "0"
          : "1";
      previous?.animation?.cancel();
      element.hidden = false;
      const overflow = previous?.overflow ?? element.style.overflow;
      const boxSizing = previous?.boxSizing ?? element.style.boxSizing;
      const state = { expanded, animation: null, overflow, boxSizing };
      revealStates.set(element, state);
      const finish = () => {
        if (revealStates.get(element) !== state) return;
        state.animation?.cancel();
        state.animation = null;
        element.hidden = !expanded;
        element.style.overflow = overflow;
        element.style.boxSizing = boxSizing;
        completed?.();
      };
      if (
        !element.animate ||
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ) {
        finish();
        return;
      }
      const fullHeight = element.getBoundingClientRect().height;
      element.style.overflow = "hidden";
      element.style.boxSizing = "border-box";
      try {
        state.animation = element.animate(
          [
            { height: fromHeight + "px", opacity: fromOpacity },
            {
              height: (expanded ? fullHeight : 0) + "px",
              opacity: expanded ? "1" : "0",
            },
          ],
          { duration: 220, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" },
        );
        state.animation.onfinish = finish;
      } catch {
        finish();
      }
    }

    let coordinatePanel = null;
    let coordinateSeries = "all";
    let coordinateRenderKey = "";
    let coordinateExcludeSingle = false;
    let coordinateAPOrder = false;
    let coordinateCollectionFilter = "all";
    let modeButton = null;
    function syncOwnershipMode() {
      if (!modeButton) {
        modeButton = document.createElement("button");
        modeButton.id = "album-ownership-mode";
        modeButton.type = "button";
        modeButton.className = "album-back-to-top";
        modeButton.addEventListener("click", () => {
          if (window.CARD_PLAY_MODE) { window.CARD_PLAY_MODE.toggleMenu(); return; }
          window.CARD_OWNERSHIP_MODE.toggle();
          syncOwnershipMode();

        });
        document.body.append(modeButton);
      }
      const editing = window.CARD_OWNERSHIP_MODE.editing();
      const label = window.CARD_OWNERSHIP_MODE.current?.() === "play" ? "プレイモード" : editing ? "編集モード" : "閲覧モード";
      document.body.classList.toggle("ownership-readonly", !editing);
      modeButton.hidden = !session || !document.querySelector("#collection:not([hidden]), #verse:not([hidden]), #all-collection:not([hidden])");
      modeButton.setAttribute("aria-label", label + "（タップで切り替え）");
      modeButton.title = label + "（タップで切り替え）";
      if (modeButton.dataset.mode !== label) {
        modeButton.dataset.mode = label;
        modeButton.innerHTML = window.CARD_OWNERSHIP_MODE.current?.() === "play"
          ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="14" height="18" rx="2"/><path d="M3 6v12a3 3 0 0 0 3 3"/><path d="m13 8 1.35 2.74 3.02.44-2.19 2.13.52 3.01L13 14.9l-2.7 1.42.52-3.01-2.19-2.13 3.02-.44Z"/></svg>'
          : editing
          ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4.5-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L4 20Z"/></svg>'
          : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
      }
    }
    let backToTopButton = null;

    function syncBackToTop() {
      syncOwnershipMode();
      if (!backToTopButton) {
        backToTopButton = document.createElement("button");
        backToTopButton.id = "album-back-to-top";
        backToTopButton.type = "button";
        backToTopButton.className = "album-back-to-top";
        backToTopButton.setAttribute("aria-label", "ページ上部に戻る");
        backToTopButton.title = "ページ上部に戻る";
        backToTopButton.innerHTML = '<span aria-hidden="true">↑</span>';
        backToTopButton.hidden = true;
        backToTopButton.addEventListener("click", () => {
          window.scrollTo({
            top: 0,
            behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)")
              .matches
              ? "instant"
              : "smooth",
          });
        });
        document.body.append(backToTopButton);
        let scheduled = false;
        window.addEventListener(
          "scroll",
          () => {
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(() => {
              scheduled = false;
              syncBackToTop();
            });
          },
          { passive: true },
        );
      }
      const visibleAlbum = document.querySelector(
        "#collection:not([hidden]), #probabilities:not([hidden]), #verse:not([hidden])",
      );
      const hidden = !visibleAlbum || window.scrollY < 320;

      if (backToTopButton.hidden !== hidden) backToTopButton.hidden = hidden;
    }

    function isSingleFullCoordinate(group) {
      return (
        group.total === 1 &&
        group.members.length === 1 &&
        values(group.members[0]?.category).includes("フルコーデ")
      );
    }

    function cardAP(card) {
      const ap = card?.ap;
      return typeof ap === "number" && Number.isInteger(ap) && ap >= 0
        ? ap
        : null;
    }

    function coordinateGroups(cards, ownership, ready, series = "all") {
      const byID = new Map(cards.map((card) => [card.id, card]));
      const definitions = new Map();
      for (const card of cards) {
        for (const definition of values(card.coordinateDefinitions)) {
          if (
            !definition ||
            typeof definition.id !== "string" ||
            !Array.isArray(definition.cardIds) ||
            definition.cardIds.length > 4
          )
            continue;
          definitions.set(definition.id, definition);
        }
      }
      return [...definitions.values()]
        .sort((a, b) => a.id.localeCompare(b.id))
        .filter(
          (definition) =>
            series === "all" || values(definition.series).includes(series),
        )
        .map((definition) => {
          const ids = [...new Set(definition.cardIds)].slice(0, 4);
          const members = ids.map((id) => byID.get(id) || null);
          const missing = values(definition.missingParts).slice(
            0,
            4 - ids.length,
          );
          const total = ids.length + missing.length;
          const got = ready ? ids.filter((id) => ownership.has(id)).length : 0;
          const complete =
            ready && total > 0 && got === total && members.every(Boolean);
          const allAPKnown =
            missing.length === 0 &&
            members.every((card) => cardAP(card) !== null);
          const ap = allAPKnown
            ? members.reduce((sum, card) => sum + cardAP(card), 0)
            : null;
          const acquiredAP = ready
            ? members.reduce(
                (sum, card) =>
                  sum +
                  (card && ownership.has(card.id) ? cardAP(card) || 0 : 0),
                0,
              )
            : null;
          return {
            ...definition,
            members,
            missing,
            total,
            got,
            complete,
            ap,
            acquiredAP,
          };
        });
    }

    function mountCoordinatePanel() {
      if (coordinatePanel?.isConnected) return coordinatePanel;
      const collection = $("collection");
      if (!collection) return null;
      coordinatePanel = document.createElement("details");
      coordinateRenderKey = "";
      coordinatePanel.id = "coordinate-panel";
      coordinatePanel.className = "coordinate-panel";
      coordinatePanel.innerHTML = `
    <summary><span class="coordinate-summary-title">コーデ収集状況</span>
      <span id="coordinate-summary-count" class="coordinate-summary-count"></span>
      <span class="coordinate-chevron" aria-hidden="true"></span></summary>
    <div class="coordinate-body">
      <div class="coordinate-toolbar"><label for="coordinate-series">弾数</label>
        <select id="coordinate-series" aria-label="コーデの弾数"><option value="all">すべて</option></select>
        <span id="coordinate-visible-count" role="status"></span></div>
      <div class="coordinate-options"><button id="coordinate-exclude-single" type="button" aria-pressed="false">1枚フルコーデを除く</button><button id="coordinate-ap-order" type="button" aria-pressed="false">APの高い順</button><button id="coordinate-complete-only" type="button" aria-pressed="false">完成コーデのみ</button><button id="coordinate-one-away" type="button" aria-pressed="false">あと1枚で完成</button></div>
      <div id="coordinate-list" class="coordinate-list"></div>
      <p id="coordinate-empty" class="coordinate-empty" hidden>該当するコーデがありません。</p>
      <p class="coordinate-footnote">合計APは各カード1枚分の合計です。ゲーム内のボーナスは含みません。</p>
    </div>`;
      const anchor = $("filter-panel")?.closest(".catalog-search-layout") || $("filter-panel");
      if (anchor) anchor.before(coordinatePanel);
      else collection.append(coordinatePanel);
      coordinatePanel
        .querySelector("summary")
        .addEventListener("click", (event) => {
          event.preventDefault();
          const body = coordinatePanel.querySelector(".coordinate-body");
          const expanded = !(
            revealStates.get(body)?.expanded ?? coordinatePanel.open
          );
          if (expanded) {
            coordinatePanel.open = true;
            renderCoordinates();
          }
          animateReveal(body, expanded, () => {
            if (!expanded) coordinatePanel.open = false;
            body.hidden = false;
          });
        });
      coordinatePanel.addEventListener("toggle", () => {
        if (coordinatePanel.open) renderCoordinates();
      });
      $("coordinate-series").addEventListener("change", () => {
        coordinateSeries = $("coordinate-series").value;
        renderCoordinates();
      });
      $("coordinate-list").addEventListener("click", (event) => {
        const trigger = event.target.closest("[data-coordinate-card]");
        if (trigger) openDetail(trigger.dataset.coordinateCard, trigger);
      });
      $("coordinate-list").addEventListener(
        "load",
        (event) => {
          const image = event.target;
          if (!image.matches?.(".coordinate-card-image img")) return;
          image.parentElement.classList.toggle(
            "is-landscape",
            image.naturalWidth > image.naturalHeight,
          );
        },
        true,
      );
      $("coordinate-exclude-single").addEventListener("click", () => {
        coordinateExcludeSingle = !coordinateExcludeSingle;
        renderCoordinates();
      });
      $("coordinate-ap-order").onclick = () => {
        coordinateAPOrder = !coordinateAPOrder;
        renderCoordinates();
      };
      $("coordinate-complete-only").onclick = () => {
        coordinateCollectionFilter =
          coordinateCollectionFilter === "complete" ? "all" : "complete";
        renderCoordinates();
      };
      $("coordinate-one-away").onclick = () => {
        coordinateCollectionFilter =
          coordinateCollectionFilter === "one-away" ? "all" : "one-away";
        renderCoordinates();
      };
      return coordinatePanel;
    }

    function renderCoordinates() {
      syncBackToTop();
      if (game !== "aikatsu") {
        if (coordinatePanel) coordinatePanel.hidden = true;
        return;
      }
      const panel = mountCoordinatePanel();
      if (!panel) return;
      panel.hidden = false;
      const cards = catalog.cards.filter((card) => card.game === "aikatsu");
      const all = coordinateGroups(cards, owned, ownershipReady);
      const eligible = all.filter(
        (group) => !coordinateExcludeSingle || !isSingleFullCoordinate(group),
      );
      $("coordinate-summary-count").textContent = ownershipReady
        ? `収集済 ${eligible.filter((group) => group.complete).length} ／ 未収集 ${eligible.filter((group) => !group.complete).length}`
        : "所持データを確認中";
      if (!panel.open) return;
      const labels = [
        ...new Set(all.flatMap((group) => values(group.series))),
      ].sort((a, b) => compareCatalogEditions(a, b));
      if (coordinateSeries !== "all" && !labels.includes(coordinateSeries))
        coordinateSeries = "all";
      const select = $("coordinate-series");
      const optionsKey = JSON.stringify(labels);
      if (select.dataset.optionsKey !== optionsKey) {
        select.innerHTML =
          '<option value="all">すべて</option>' +
          labels
            .map(
              (label) => `<option value="${esc(label)}">${esc(label)}</option>`,
            )
            .join("");
        select.dataset.optionsKey = optionsKey;
      }
      select.value = coordinateSeries;
      $("coordinate-exclude-single").setAttribute(
        "aria-pressed",
        String(coordinateExcludeSingle),
      );
      $("coordinate-ap-order").setAttribute(
        "aria-pressed",
        String(coordinateAPOrder),
      );
      $("coordinate-complete-only").setAttribute(
        "aria-pressed",
        String(coordinateCollectionFilter === "complete"),
      );
      $("coordinate-one-away").setAttribute(
        "aria-pressed",
        String(coordinateCollectionFilter === "one-away"),
      );
      $("coordinate-complete-only").disabled = $(
        "coordinate-one-away",
      ).disabled = !ownershipReady;
      const groups = eligible.filter(
        (group) =>
          (coordinateSeries === "all" ||
            values(group.series).includes(coordinateSeries)) &&
          (coordinateCollectionFilter === "all" ||
            (ownershipReady &&
              (coordinateCollectionFilter === "complete"
                ? group.complete
                : group.total - group.got === 1 &&
                  group.members.every(Boolean) &&
                  !group.missing.length))),
      );
      if (!coordinateAPOrder)
        groups.sort((a, b) => compareCatalogEditions(catalogEdition(a), catalogEdition(b)));
      else
        groups.sort(
          (a, b) =>
            (a.ap === null) - (b.ap === null) ||
            (b.ap ?? 0) - (a.ap ?? 0) ||
            a.id.localeCompare(b.id),
        );
      $("coordinate-visible-count").textContent = `${groups.length}コーデ`;
      $("coordinate-empty").hidden = groups.length > 0;
      const key = JSON.stringify([
        ownershipReady,
        coordinateSeries,
        coordinateExcludeSingle,
        coordinateAPOrder,
        coordinateCollectionFilter,
        groups.map((group) => [
          group.id,
          group.name,
          group.got,
          group.complete,
          group.ap,
          group.missing,
          group.members.map((card) =>
            card
              ? [
                  card.id,
                  card.name,
                  card.front,
                  card.frontTransform,
                  card.ap,
                  owned.has(card.id),
                ]
              : null,
          ),
        ]),
      ]);
      if (key === coordinateRenderKey) return;
      coordinateRenderKey = key;
      $("coordinate-list").innerHTML = groups
        .map(
          (group, groupIndex) => `
    <article class="coordinate-group ${group.complete ? "is-complete" : ""}">
      <div class="coordinate-heading"><h3>${esc(group.name)}</h3>
        <span class="coordinate-completion">${ownershipReady ? `${group.got} / ${group.total}` : "—"}${group.complete ? " 揃いました" : ""}</span></div>
      <div class="coordinate-ap"><span>合計AP</span><strong>${group.ap === null ? "未確認" : group.ap.toLocaleString("ja-JP") + " AP"}</strong></div>
      <div class="coordinate-cards" style="--coordinate-count:${Math.max(1, group.total)}">
        ${group.members
          .map((card, index) =>
            card
              ? `
          <button type="button" class="coordinate-card ${ownershipReady && owned.has(card.id) ? "is-owned" : "is-missing"}"
            data-coordinate-card="${esc(card.id)}" aria-label="${esc(name(card))}：${ownershipReady ? (owned.has(card.id) ? "持っている" : "持っていない") : "所持状況未確認"}。詳細を開く">
            <span class="coordinate-card-image">${window.CARD_IMAGE_TRANSFORM.wrap(`<img src="${esc(card.front)}" alt="${esc(name(card))}" loading="${groupIndex < 6 ? "eager" : "lazy"}" decoding="async">`, card.frontTransform)}</span>
          </button>`
              : "",
          )
          .join("")}

      </div>
    </article>`,
        )
        .join("");
    }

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
    let db,
      session,
      catalog = {
        cards: [],
        source: "snapshot",
      },
      game = null,
      owned = new Set(),
      ownedCounts = new Map(),
      ownershipReady = false,
      mode = "login",
      filters = {},
      ownershipFilter = "all",
      page = 1,
      selected = null,
      side = 0,
      lastFocus = null,
      loadGeneration = 0,
      toastTimer,
      poll;

    let favorites = new Set();
    let favoritesReady = false;
    let favoriteFilter = false;
    let duplicateFilter = false;
    let favoritesGeneration = 0;
    let favoritesMutation = 0;
    let favoritesCheckedAt = 0;
    let favoritesLoadedUser = null;
    let favoritesRequest = null;
    const favoriteSaving = new Set(), favoriteUnconfirmed = new Set();
    const favoriteStar =
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L2.9 9.6l6.3-.9Z"/></svg>';
    const emptyMessage = $("empty");
    if (emptyMessage) {
      emptyMessage.innerHTML = `<strong>見つかりませんでした</strong><span>条件を変えて探してみてください</span>`;
    }
    let lastManualCatalogRefreshAt = 0;
    const catalogRefreshButton = document.createElement("button");
    catalogRefreshButton.id = "sync-status";
    catalogRefreshButton.type = "button";
    catalogRefreshButton.className = "catalog-update-text";
    catalogRefreshButton.setAttribute("aria-label", "カード情報を更新する");
    $("sync-status").replaceWith(catalogRefreshButton);
    catalogRefreshButton.onclick = async () => {
      if (!session || !db || catalogLoading || maintenanceActive) return;
      if (
        lastManualCatalogRefreshAt &&
        Date.now() - lastManualCatalogRefreshAt < 10000
      ) {
        toast("少し待ってから更新してください");
        return;
      }
      lastManualCatalogRefreshAt = Date.now();
      const uid = session.user.id;
      const succeeded = await fetchCatalog(true);
      if (session?.user.id === uid)
        toast(
          succeeded
            ? "最新のカード情報を確認しました"
            : "カード情報を取得できませんでした。時間をおいてお試しください",
        );
    };
    function resetFavorites() {
      favoritesGeneration++;
      favoritesMutation++;
      favorites = new Set();
      favoritesReady = false;
      favoriteFilter = duplicateFilter = false;
      window.CARD_TRADE?.clear("card");
      favoritesCheckedAt = 0;
      favoritesLoadedUser = null;
      favoritesRequest = null;
      favoriteSaving.clear(); favoriteUnconfirmed.clear();
      updateModalFavorite();
    }
    function favoriteButton(card) {
      const active = favoritesReady && favorites.has(card.id);
      const label = active ? "お気に入りを解除" : "お気に入りに登録";
      return `<button type="button" class="favorite-button ${active ? "is-favorite" : ""}" data-favorite="${esc(card.id)}" aria-label="${esc(name(card) + "：" + label)}" aria-pressed="${active}" title="${label}" ${!session || !favoritesReady || favoriteUnconfirmed.has(card.id) ? "disabled" : ""}>${favoriteStar}</button>`;
    }
    function favoriteFilterMarkup() {
      return `<label class="favorite-filter"><span class="filter-label">お気に入り<button type="button" class="filter-clear" data-clear-favorites aria-label="お気に入りの絞り込みを解除" ${favoriteFilter ? "" : "disabled"}>解除</button></span><select id="favorite-filter" data-favorite-filter ${favoritesReady ? "" : "disabled"}><option value="all" ${favoriteFilter ? "" : "selected"}>すべて</option><option value="only" ${favoriteFilter ? "selected" : ""}>☆ お気に入りのみ</option></select></label>`;
    }
    function duplicateFilterMarkup() {
      return `<label class="duplicate-filter"><span class="filter-label">重複<button type="button" class="filter-clear" data-clear-duplicates aria-label="重複の絞り込みを解除" ${duplicateFilter ? "" : "disabled"}>解除</button></span><select id="duplicate-filter" data-duplicate-filter ${ownershipReady ? "" : "disabled"}><option value="all" ${duplicateFilter ? "" : "selected"}>すべて</option><option value="only" ${duplicateFilter ? "selected" : ""}>重複あり</option></select></label>`;
    }
    function syncDuplicateFilter() {
      const input = $("duplicate-filter"),
        clear = document.querySelector("[data-clear-duplicates]");
      if (input) {
        input.value = duplicateFilter ? "only" : "all";
        input.disabled = !ownershipReady;
      }
      if (clear) clear.disabled = !duplicateFilter;
    }
    function syncFavoriteFilter() {
      const input = $("favorite-filter");
      if (input) {
        input.disabled = !favoritesReady;
        input.value = favoriteFilter ? "only" : "all";
      }
      const clear = document.querySelector("[data-clear-favorites]");
      if (clear) clear.disabled = !favoriteFilter;
    }
    function updateModalFavorite() {
      let button = $("modal-favorite");
      if (!button && $("modal-owned")) {
        button = document.createElement("button");
        button.id = "modal-favorite";
        button.type = "button";
        button.className = "modal-favorite";
        button.hidden = true;
        $("modal-owned").before(button);
        button.onclick = () => {
          if (selected) saveFavorite(selected.id);
        };
      }
      if (!button) return;
      const active = selected && favoritesReady && favorites.has(selected.id);
      button.hidden = !session || !selected || !$("auth").hidden;
      button.disabled = !favoritesReady || favoriteUnconfirmed.has(selected?.id);
      button.setAttribute(
        "aria-disabled",
        String(favoriteSaving.has(selected?.id)),
      );
      button.classList.toggle("is-favorite", !!active);
      button.setAttribute("aria-pressed", String(!!active));
      button.innerHTML =
        favoriteStar +
        `<span>${active ? "お気に入り登録済み" : "お気に入りに登録"}</span>`;
    }
    let favoritesNeedsRetry = false, ownershipNeedsRetry = false;
    function loadFavorites(force = false) {
      const uid = session?.user.id;
      if (!uid || !db) return Promise.resolve();
      if (document.hidden || navigator.onLine === false) { favoritesNeedsRetry = true; return Promise.resolve(); }
      if (favoritesRequest?.uid === uid) return favoritesRequest.promise;
      if (favoriteSaving.size) return Promise.resolve();
      if (
        !force &&
        (favoriteSaving.size ||
          (favoritesReady &&
            favoritesLoadedUser === uid &&
            Date.now() - favoritesCheckedAt < 300000))
      )
        return Promise.resolve();
      const client = db;
      favoritesNeedsRetry = true;
      const request = { uid, promise: null };
      const generation = favoritesGeneration;
      const mutation = favoritesMutation;
      request.promise = (async () => {
        try {
          const rows = [];
          let offset = 0;
          while (true) {
            const result = await window.CARD_READ_RETRY(
              () => client.from("card_favorites").select("card_id").eq("user_id", uid).order("card_id").range(offset, offset + 999),
              () => !document.hidden && client === db && uid === session?.user.id && generation === favoritesGeneration && mutation === favoritesMutation,
            );
            if (result.error) throw result.error;
            rows.push(...result.data);
            if (result.data.length < 1000) break;
            offset += 1000;
          }
          if (
            generation !== favoritesGeneration ||
            mutation !== favoritesMutation ||
            uid !== session?.user.id
          )
            return;
          favorites = new Set(rows.map((row) => row.card_id)); favoriteUnconfirmed.clear();
          favoritesNeedsRetry = false;
          favoritesReady = true;
          favoritesLoadedUser = uid;
          favoritesCheckedAt = Date.now();
        } catch (error) {
          if (document.hidden || generation !== favoritesGeneration || uid !== session?.user.id)
            return;
          toast(
            "お気に入りを取得できませんでした。通信状態を確認してください。画面に戻ると再確認します。",
          );
        } finally {
          if (favoritesRequest === request) favoritesRequest = null;
          if (generation === favoritesGeneration && uid === session?.user.id) {
            syncFavoriteFilter();
            syncDuplicateFilter();
            updateModalFavorite();
            if (game) render();
          }
        }
      })();
      favoritesRequest = request;
      return request.promise;
    }
    function refreshFavoriteUI(id) {
      for (const button of document.querySelectorAll("[data-favorite]")) {
        if (button.dataset.favorite !== id) continue;
        const active = favorites.has(id);
        const label = active ? "お気に入りを解除" : "お気に入りに登録";
        const card = catalog.cards.find((card) => card.id === id);
        button.classList.toggle("is-favorite", active);
        button.setAttribute("aria-pressed", String(active));
        button.setAttribute(
          "aria-label",
          (card ? name(card) + "：" : "") + label,
        );
        button.title = label;
        button.disabled = !session || !favoritesReady || favoriteUnconfirmed.has(id);
        button.setAttribute("aria-disabled", String(favoriteSaving.has(id)));
      }
      updateModalFavorite();

      if ((favoriteFilter || window.CARD_ADVANCED_SETTINGS.get("favoriteFirst")) && game) render();
    }
    async function saveFavorite(id) {
      if (!requireEditingSession()) return;
      if (
        !session ||
        !favoritesReady ||
        favoriteSaving.has(id) || favoriteUnconfirmed.has(id) ||
        maintenanceActive
      )
        return;
      const uid = session.user.id;
      const generation = favoritesGeneration;
      const wasEnabled = favorites.has(id);
      const enabled = !wasEnabled;
      favoritesMutation++;
      favoriteSaving.add(id);
      if (enabled) favorites.add(id);
      else favorites.delete(id);
      refreshFavoriteUI(id);
      document.dispatchEvent(
        new CustomEvent("card-album-operation-start", {
          detail: { userId: uid },
        }),
      );
      try {
        const result = await db.rpc("card_album_set_favorite", {
          p_card_id: id,
          p_enabled: enabled,
        });
        if (generation !== favoritesGeneration || uid !== session?.user.id)
          return;
        if (result.error) throw result.error;
        if (result.data !== enabled) throw Error("Unexpected favorite state");
        favoritesCheckedAt = Date.now();
        document.dispatchEvent(
          new CustomEvent("card-album-operation-saved", {
            detail: {
              kind: "favorite",
              userId: uid,
              cardId: id,
              before: wasEnabled,
              enabled,
            },
          }),
        );
      } catch (caughtError) {
        if (generation !== favoritesGeneration || uid !== session?.user.id)
          return;
        if (wasEnabled) favorites.add(id);
        else favorites.delete(id);
        refreshFavoriteUI(id);
        favoritesNeedsRetry = true; favoritesCheckedAt = 0; favoriteUnconfirmed.add(id);
        const client = db;
        const current = () => generation === favoritesGeneration && uid === session?.user.id && db === client;
        try {
          const check = await window.CARD_NETWORK.readResult(() => client
            .from("card_favorites")
            .select("card_id")
            .eq("user_id", uid)
            .eq("card_id", id)
            .maybeSingle(), current);
          if (
            !check.error &&
            generation === favoritesGeneration &&
            uid === session?.user.id
          ) {
            favoriteUnconfirmed.delete(id);
            if (check.data) favorites.add(id);
            else favorites.delete(id);
            if (Boolean(check.data) === enabled) return;
          }
        } catch {}
        if (current()) toast("お気に入りの保存結果を確認できません。通信復旧後に再取得します。", "warning");
      } finally {
        if (generation === favoritesGeneration && uid === session?.user.id) {
          favoritesMutation++;
          favoriteSaving.delete(id);
          refreshFavoriteUI(id);
        }
        document.dispatchEvent(
          new CustomEvent("card-album-operation-finished", {
            detail: { userId: uid },
          }),
        );
      }
    }

    let pendingSignupEmail = "";
    try {
      const saved = JSON.parse(
        localStorage.getItem("card-album-pending-signup") || "null",
      );
      if (
        saved &&
        Date.now() - saved.at < 86400000 &&
        typeof saved.email === "string"
      )
        pendingSignupEmail = saved.email;
    } catch {}
    function clearPendingSignup() {
      pendingSignupEmail = "";
      try {
        localStorage.removeItem("card-album-pending-signup");
      } catch {}
      $("resend").hidden = true;
    }
    const adminOverrides = new Map();
    let marqueePaused = false;
    const saving = new Set();
    const uncertainOwnership = new Map();
    let pageSize = 20;
    let aipriFamily = "おねがい",
      headerImageKey = "";
    const startupProbabilityRoute = location.hash.match(
      /^#probabilities-(aikatsu|onegai|himitsu)$/,
    )?.[1];
    const callbackQuery = new URLSearchParams(location.search),
      callbackHash = new URLSearchParams(location.hash.slice(1));
    const callbackType = callbackHash.get("type") || callbackQuery.get("type");
    // Registration links are independent of auth callback parameters.
    const registrationTypes = new Set(["aikatsu", "onegai", "himitsu",
      "verse-onegai", "verse-himitsu", "verse-primagi", "all-cardlist",
      "all-stars", "all-friends", "all-onparade", "all-planet", "all-academy"]);
    function readRegistrationTarget(params) {
      const type = params.get("registrationType"), query = (params.get("registrationQuery") || "").trim();
      return registrationTypes.has(type) && query && query.length <= 500 ? {type, query} : null;
    }
    let registrationTarget = readRegistrationTarget(callbackQuery);
    const callbackError =
      callbackHash.get("error_description") ||
      callbackQuery.get("error_description") ||
      callbackHash.get("error") ||
      callbackQuery.get("error");
    const callbackPayload =
      callbackHash.has("access_token") ||
      callbackQuery.has("code") ||
      callbackQuery.has("token_hash");
    const confirmationCallback =
      callbackType !== "recovery" &&
      (callbackType === "signup" ||
        callbackType === "email" ||
        (callbackQuery.get("auth") === "confirm" && callbackPayload));
    let callbackPending = !!callbackError || confirmationCallback,
      authResultShowing = false;
    function authRedirect(kind) {
      const u = new URL(siteBase);
      u.searchParams.set("auth", kind);
      return u.href;
    }
    function clearAuthURL() {
      const u = new URL(location.href);
      for (const k of [
        "auth",
        "code",
        "token_hash",
        "type",
        "error",
        "error_code",
        "error_description",
      ])
        u.searchParams.delete(k);
      u.hash = "";
      history.replaceState(null, "", u.pathname + u.search);
    }
    $("auth-result-retention").innerHTML = `
  <span class="signup-notice-item"><strong>アルバムID・パスワードを大切に保管</strong><span>パスワードを忘れた場合、再設定やアカウントの復旧はできません。アルバムIDとパスワードは、安全な場所に保存してください。</span></span>
`;
    function authResult(ok, message) {
      if (ok) clearPendingSignup();
      callbackPending = false;
      authResultShowing = true;
      clearAuthURL();
      $("auth-result-title").textContent = ok
        ? "登録できました"
        : "メールを確認できませんでした";
      $("auth-result-text").textContent = message;
      $("auth-result-album-id").hidden = true;
      $("auth-result-retention").hidden = true;
      $("auth-result-icon").textContent = ok ? "✓" : "!";
      $("auth-result-next").textContent =
        ok && session ? "アルバムを開く" : "ログイン画面へ";
      $("auth-result-next").hidden = invitationPage && !session;
      screen("auth-result");
    }
    const siteBase = new URL("./", location.href),
      personalMetadata = new Map();
    let catalogLoading = false,
      catalogFallback = null,
      metadataGeneration = 0,
      ocrWorker = null,
      ocrRunning = false,
      recovering = false;
    const ocrAttempted = new Set();
    const fields = {
      aikatsu: [
        ["series", "弾数"],
        ["type", "タイプ"],
        ["rarity", "レアリティ"],
        ["category", "カテゴリ"],
        ["brand", "ブランド"],
        ["character", "キャラクター"],
        ["variant", "カードの種類"],
      ],
      aipri: [
        ["family", "ひみつ・おねがい"],
        ["series", "弾数"],
        ["character", "キャラクター"],
        ["rarity", "レアリティ"],
        ["songs", "遊べる曲"],
        ["type", "タイプ"],
        ["brand", "ブランド"],
      ],
    };
    function cardFields(cardGame = game, family = aipriFamily) {
      return (fields[cardGame] || []).filter(([key]) =>
        key !== "brand" || cardGame !== "aipri" || ["ひみつ", "himitsu"].includes(family),
      );
    }
    const values = (v) => (Array.isArray(v) ? v : v ? [v] : []);
    function songFilterValue(value) {
      return window.CARD_VISIBILITY.songFilterValue(value);
    }

    function toast(s, kind = "normal") {
      if (
        kind === "normal" &&
        typeof s === "string" &&
        /できませんでした|失敗しました|エラーが発生/.test(s)
      )
        kind = "error";
      window.CARD_ERROR.renderToast($("toast"), s, kind === "error" || kind === "warning", { notice: kind === "warning" });
      $("toast").hidden = false;
      window.CARD_TOAST_LAYER.raise($("toast"));
      clearTimeout(toastTimer);
      toastTimer = setTimeout(
        () => {
          window.CARD_TOAST_LAYER.hide($("toast"));
          $("toast").hidden = true;
        },
        kind === "error" || kind === "warning" ? 7000 : 3500,
      );
    }
    function randomizeAuthTheme() {
      if (document.body.classList.contains("signup-shard-handoff")) return;
      document.body.classList.remove("game-primagi");
      document.body.classList.toggle(
        "game-aipri",
        crypto.getRandomValues(new Uint8Array(1))[0] < 128,
      );
    }
    function finishAuthCheck() {
      const handoff = document.body.classList.contains("signup-shard-handoff");
      document.body.classList.remove("auth-checking", "signup-shard-handoff");
      document.getElementById("auth-checking-status")?.remove();
      if (handoff) {
        $("auth").inert = false;
        if (mode === "signup") renderSignupRegistrationAvailability();
      }
    }
    function screen(id, options = {}) {
      queueMicrotask(() => document.dispatchEvent(new Event("card-album-view-changed")));
      finishAuthCheck();
      for (const dialog of document.querySelectorAll(
        "dialog.album-tool-dialog[open]",
      ))
        dialog.close();
      if (maintenanceActive) id = "auth";
      if (id === "auth" && $("auth").hidden) randomizeAuthTheme();
      for (const s of [
        "auth",
        "auth-result",
        "selection",
        "collection",
        "all-selection",
        "all-collection",
        "probabilities",
        "verse",
        "trade-page",
        "command-page",
      ]) {
        const panel = $(s);
        if (panel) panel.hidden = s !== id;
      }
      if (id !== "verse") window.CARD_VERSE?.leave();
      if (!id.startsWith("all-")) window.CARD_ALL?.leave();
      $("nav").hidden = !session;
      $("menu-toggle").hidden = !session;
      if (!options.keepMenuOpen || !session || maintenanceActive) closeMenu();
      updateHeader();
      syncBackToTop();
      if (id !== "selection") revealedOwnerAlbumId = "";
      renderOwnerAlbumId();
      if (id === "selection") {
        resetOwnerCardPreview();
        loadAlbumNews();
        void refreshAlbumOwnerSummary();
      }
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
    let albumIdentity = "";
    let revealedOwnerAlbumId = "";
    // Invitation proof stays in memory only; reloading cannot resume a claim.
    let invitationPage =
      new URLSearchParams(location.search).get("view") === "invite";
    let invitationToken = invitationPage
      ? new URLSearchParams(location.hash.slice(1)).get("invite")
      : null;
    let invitationStarted = false,
      invitationEnded = false;
    const invitationNotice =
      "こちらでの登録は1度のみ可能です。再読み込み・ページを閉じる・再アクセスすると登録手続きを再開できません。招待URLの再発行はいたしかねます。";
    if (invitationPage) {
      history.replaceState(null, "", location.pathname + location.search);
      $("auth-normal-panel").querySelector("h2").textContent =
        "招待からアルバムを作成";
      $("login-tab").parentElement.hidden = true;
      const note = document.createElement("p");
      note.id = "invitation-notice";
      note.className = "id-save-note";
      note.textContent = invitationNotice;
      $("signup-flow").prepend(note);
      document.querySelector(".id-expiry-note").textContent =
        "このままパスワード設定に進んでください。再読み込みせず、アルバムID発行から30分以内に登録を完了してください。";
    }
    let signupReservation = null;
    let signupStep = "id";
    let signupBusy = false;
    let signupIssueState = "unknown",
      signupIssueBusy = false,
      signupIssueFlight = null;
    const signupIssueStorageKey =
      "card-album-reservation-attempt-v1" +
      (window.CARD_DB.key === "main" ? "" : ":" + window.CARD_DB.key);
    async function signupIssueKey() {
      const readOrCreate = () => {
        const existing = localStorage.getItem(signupIssueStorageKey);
        if (/^[a-f0-9]{64}$/.test(existing || "")) return existing;
        const key = Array.from(
          crypto.getRandomValues(new Uint8Array(32)),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("");
        // Do not issue if the recovery key cannot survive a reload.
        localStorage.setItem(signupIssueStorageKey, key);
        if (localStorage.getItem(signupIssueStorageKey) !== key)
          throw Error("登録状態を保存できません。");
        return key;
      };
      return navigator.locks
        ? navigator.locks.request(signupIssueStorageKey, readOrCreate)
        : readOrCreate();
    }
    let signupReservationConnection = null;
    let signupReservationConnectionKey = "";
    function anonymousReservationClient() {
      const config = window.APP_CONFIG;
      const key = config.supabaseUrl + "|" + config.supabaseKey;
      if (!signupReservationConnection || signupReservationConnectionKey !== key) {
        signupReservationConnection = window.CARD_DB.createClient(
          config.supabaseUrl, config.supabaseKey, {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
              storageKey: "card-reservation-anon:" + crypto.randomUUID(),
            },
          },
        );
        signupReservationConnectionKey = key;
      }
      return signupReservationConnection;
    }
    async function signupIssueRPC(issue) {
      const key = await signupIssueKey();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 12000 })), 12000);
          window.CARD_NETWORK?.trackDeadline(controller.signal, 12000);
      try {
        const client = anonymousReservationClient();
        const make = () => client.rpc("card_album_reservation_v1", {p_key:key,p_issue:issue});
        let response;
        if (!issue) response = await window.CARD_NETWORK.readResult(make, () => mode === "signup" && !session && !window.CARD_DB.isNavigating());
        else { let request = make(); if (typeof request.abortSignal === "function") request = request.abortSignal(controller.signal); response = await request; }
        const { data, error } = response;
        if (
          error ||
          !["unissued", "issued", "completed"].includes(data?.state) ||
          (data.state === "issued" &&
            (!data.album_id || !data.reservation_token))
        )
          throw error || Error("発行状況を確認できませんでした。");
        return data;
      } finally {
        clearTimeout(timeout);
      }
    }
    function applySignupIssueState(data) {
      signupIssueState = data.state;
      if (data.state === "issued") {
        const same = signupReservation?.album_id === data.album_id;
        signupReservation = data;
        if (!same && mode === "signup") renderSignupStep("id");
      } else if (signupReservation && !invitationPage) {
        signupReservation = null;
        if (mode === "signup") renderSignupStep("id");
      }
    }
    let signupReservationRead = null;
    function readSignupReservation() {
      const client = db;
      if (signupReservationRead?.client === client)
        return signupReservationRead.promise;
      const request = { client, promise: null };
      request.promise = signupIssueRPC(false).finally(() => {
        if (signupReservationRead === request) signupReservationRead = null;
      });
      signupReservationRead = request;
      return request.promise;
    }
    async function checkSignupIssue() {
      if (!db || mode !== "signup" || invitationPage || session || signupIssueBusy)
        return;
      if (signupIssueFlight) return signupIssueFlight;
      signupIssueFlight = readSignupReservation()
        .then((data) => {
          applySignupIssueState(data);
          return data;
        })
        .catch(() => {
          if (signupIssueState === "unknown") signupIssueState = "unavailable";
        })
        .finally(() => {
          signupIssueFlight = null;
          renderSignupRegistrationAvailability();
        });
      renderSignupRegistrationAvailability();
      return signupIssueFlight;
    }
    $("signup-issue-recheck").onclick = () => void checkSignupIssue();
    let signupRegistrationAllowed = null;
    let signupInvitationAllowed = false;
    let signupRegistrationMode = null;
    let signupReservationLimited = false;
    let signupShardFull = false;
    let signupStatusUnavailable = false;
    let signupCapacityLimited = false,
      signupCapacityRetryAt = null,
      signupCapacityFetchFailed = false;
    const signupCapacityNotice = document.createElement("div");
    signupCapacityNotice.id = "signup-capacity-notice";
    signupCapacityNotice.hidden = true;
    signupCapacityNotice.setAttribute("role", "status");
    signupCapacityNotice.setAttribute("aria-live", "polite");
    signupCapacityNotice.innerHTML =
      '<div class="signup-capacity-art" aria-hidden="true"><svg viewBox="0 0 72 64"><rect x="13" y="8" width="31" height="43" rx="7" transform="rotate(-12 28.5 29.5)"/><rect x="27" y="7" width="31" height="43" rx="7" transform="rotate(8 42.5 28.5)"/><circle cx="53" cy="47" r="12"/><path d="M53 40v7l5 3"/></svg></div><span class="signup-capacity-badge">受付を一時停止しています</span><h3>新規登録が混み合っています</h3><p class="signup-capacity-intro">少し時間をおいて、改めてアクセスしてください。</p><div class="signup-capacity-retry"><span class="signup-capacity-label">再受付の目安</span><div class="signup-capacity-schedule"><span class="signup-capacity-date"></span><span class="signup-capacity-clock"><time></time><span>以降</span></span></div></div><p class="signup-capacity-help"></p><button type="button" class="signup-capacity-refresh"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 8a8.5 8.5 0 1 0 .3 7M20 3v5h-5"/></svg><span>受付状況を更新</span></button>';
    $("signup-flow").prepend(signupCapacityNotice);
    signupCapacityNotice.querySelector("button").onclick = async (event) => {
      event.currentTarget.disabled = true;
      await refreshSignupRegistrationStatus({ force: true });
    };
    function renderSignupCapacityNotice() {
      const limited =
        !invitationPage && !signupReservation && signupCapacityLimited;
      signupCapacityNotice.hidden = !limited;
      $("signup-flow").classList.toggle(
        "capacity-paused",
        limited && !signupReservation,
      );
      if (limited) {
        const raw = Date.parse(signupCapacityRetryAt || "");
        const retry = Number.isFinite(raw)
          ? new Date(Math.ceil(raw / 60000) * 60000)
          : null;
        const schedule = signupCapacityNotice.querySelector(
          ".signup-capacity-retry",
        );
        schedule.hidden = !retry;
        if (retry) {
          const time = signupCapacityNotice.querySelector("time");
          time.dateTime = retry.toISOString();
          time.textContent = new Intl.DateTimeFormat("ja-JP", {
            timeZone: "Asia/Tokyo",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          }).format(retry);
          signupCapacityNotice.querySelector(
            ".signup-capacity-date",
          ).textContent = new Intl.DateTimeFormat("ja-JP", {
            timeZone: "Asia/Tokyo",
            month: "long",
            day: "numeric",
          }).format(retry);
        }
        signupCapacityNotice.querySelector(
          ".signup-capacity-help",
        ).textContent = signupCapacityFetchFailed
          ? "受付状況を確認できませんでした。通信環境を確認して、もう一度更新してください。"
          : retry
            ? "この時刻以降に、受付状況を更新してご確認ください。"
            : "しばらく時間をおいて、受付状況を更新してください。";
        const refresh = signupCapacityNotice.querySelector("button");
        refresh.disabled = signupBusy || !!signupRegistrationFlight;
        refresh.setAttribute("aria-busy", String(!!signupRegistrationFlight));
        refresh.querySelector("span").textContent = signupRegistrationFlight
          ? "確認しています…"
          : "受付状況を更新";
      }
      $("album-create").disabled = signupBusy || limited;
    }
    let signupRegistrationMessage = "受付状況を確認しています…";
    let signupRegistrationFlight = null,
      signupRegistrationFreshUntil = 0,
      signupRegistrationTimer;
    const signupPauseNotice = document.createElement("section");
    signupPauseNotice.id = "signup-pause-notice";
    signupPauseNotice.hidden = true;
    signupPauseNotice.setAttribute("aria-labelledby", "signup-pause-title");
    signupPauseNotice.innerHTML = `
      <div class="signup-pause-symbol" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none"><rect x="12" y="12" width="35" height="43" rx="8" transform="rotate(-8 12 12)"/><path d="M24 23h13M24 30h9"/><circle cx="46" cy="43" r="14"/><path d="M42 38v10M49 38v10"/></svg>
      </div>
      <span class="signup-pause-label">新規登録について</span>
      <h3 id="signup-pause-title"></h3>
      <p class="signup-pause-description"></p>
      <div class="signup-pause-info"><span class="signup-pause-dot" aria-hidden="true"></span><span class="signup-pause-help"></span></div>
      <button type="button" class="signup-pause-refresh"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 8a8.5 8.5 0 1 0 .3 7M20 3v5h-5"/></svg><span>受付状況を更新</span></button>
      <p class="signup-pause-login">登録済みの方は「ログイン」からご利用いただけます。</p>`;
    $("signup-flow").prepend(signupPauseNotice);
    signupPauseNotice.querySelector("button").onclick = async () => {
      if (signupBusy || signupRegistrationFlight) return;
      await refreshSignupRegistrationStatus({ force: true });
    };
    function renderSignupPauseNotice(inviteOnly) {
      const show =
        !invitationPage &&
        !session &&
        !signupReservation &&
        signupIssueState !== "completed" &&
        !inviteOnly &&
        !signupCapacityLimited &&
        (signupRegistrationAllowed === false || signupStatusUnavailable);
      signupPauseNotice.hidden = !show;
      $("signup-flow").classList.toggle("registration-suspended", show);
      if (!show) return false;

      let title = "新規登録の受付を停止しています";
      let description =
        signupRegistrationMessage ||
        "現在、新しいアルバムの作成を受け付けていません。";
      let help = "受付を再開した際は、この画面からお手続きいただけます。";
      let kind = "closed";
      if (signupStatusUnavailable) {
        kind = "unavailable";
        title = "受付状況を確認できませんでした";
        description = "通信環境を確認し、もう一度お試しください。";
        help = "現在の受付状況は、下のボタンから確認できます。";
      } else if (signupReservationLimited) {
        kind = "reservation";
        title = "新規登録を一時停止しています";
        description =
          "現在、登録手続き中の方がいるため、新しいアルバムの作成を一時的に停止しています。";
        help = "受付状況を更新して、再開をお待ちください。";
      } else if (signupShardFull) {
        kind = "full";
        title = "新規登録を一時停止しています";
        description =
          "現在、登録可能な人数の上限に達しています。受付再開までお待ちください。";
      }
      signupPauseNotice.dataset.state = kind;
      signupPauseNotice.querySelector("h3").textContent = title;
      signupPauseNotice.querySelector(".signup-pause-description").textContent =
        description;
      signupPauseNotice.querySelector(".signup-pause-help").textContent = help;
      const button = signupPauseNotice.querySelector("button");
      const checking = !!signupRegistrationFlight;
      button.disabled = signupBusy || checking;
      button.setAttribute("aria-busy", String(checking));
      button.querySelector("span").textContent = checking
        ? "確認しています…"
        : "受付状況を更新";
      return true;
    }
    // Keep the live status text independent of the decorative CSS spinner.
    function setSignupRegistrationStatus(message, checking = false) {
      const status = $("signup-registration-status");
      status.dataset.checking = String(checking);
      if (status.textContent.trim() !== message) status.textContent = message;
    }
    function renderSignupRegistrationAvailability() {
      if (document.body.classList.contains("signup-shard-handoff") ||
          (mode === "signup" && window.CARD_DB.isNavigating())) {
        $("signup-registration-status").hidden = false;
        setSignupRegistrationStatus("受付状況を確認しています…", true);
        $("issue-album-id").hidden = true;
        $("signup-issue-notice").hidden = true;
        $("signup-issue-recheck").hidden = true;
        return;
      }
      renderSignupCapacityNotice();
      const inviteOnly =
        !invitationPage &&
        !signupReservation &&
        signupRegistrationAllowed === false &&
        signupRegistrationMode === "invitation" &&
        signupInvitationAllowed &&
        !signupCapacityLimited;
      const paused = renderSignupPauseNotice(inviteOnly);
      $("signup-invitation-notice").hidden = !inviteOnly;
      $("signup-flow").classList.toggle("invitation-only", inviteOnly);
      $("signup-flow").classList.toggle(
        "registration-paused",
        !invitationPage &&
          !signupReservation &&
          signupRegistrationAllowed === false,
      );
      const issue = $("issue-album-id"),
        notice = $("signup-issue-notice"),
        retry = $("signup-issue-recheck");
      const canIssue =
        !invitationPage &&
        !session &&
        !signupReservation &&
        signupRegistrationAllowed === true;
      const showIssue = canIssue && signupIssueState === "unissued";
      issue.hidden = !showIssue;
      notice.hidden = !showIssue;
      retry.hidden = !canIssue || signupIssueState !== "unavailable";
      retry.disabled = !!signupIssueFlight;
      retry.setAttribute("aria-busy", String(!!signupIssueFlight));
      issue.disabled = signupBusy || !!signupIssueFlight;
      issue.setAttribute("aria-busy", String(signupIssueBusy));
      issue.textContent = signupIssueBusy
        ? "発行しています…"
        : "アルバムIDを発行";
      if (invitationPage) {
        const status = $("signup-registration-status");
        status.hidden = !!signupReservation;
        setSignupRegistrationStatus(
          invitationEnded
            ? "登録手続きは終了しました。この招待URLでは再開できません。"
            : "招待URLを確認し、アルバムIDを割り当てています…",
          !invitationEnded && !signupReservation,
        );
        return;
      }
      const status = $("signup-registration-status");
      status.hidden =
        !!signupReservation ||
        (signupRegistrationAllowed === true &&
          signupIssueState === "unissued") ||
        inviteOnly ||
        paused ||
        signupCapacityLimited;
      const checkingRegistration = !status.hidden && signupIssueState !== "completed" &&
        signupRegistrationAllowed !== true && !!signupRegistrationFlight &&
        !signupStatusUnavailable;
      const checkingIssue = !status.hidden && signupIssueState !== "completed" &&
        signupRegistrationAllowed === true && !!signupIssueFlight;
      setSignupRegistrationStatus(
        signupIssueState === "completed"
          ? "登録済みです。発行されたアルバムIDでログインしてください。"
          : signupRegistrationAllowed !== true
            ? signupRegistrationMessage
            : signupIssueState === "unavailable" && !checkingIssue
              ? "発行状況を確認できませんでした。通信環境をご確認ください。"
              : "発行状況を確認しています…",
        checkingRegistration || checkingIssue,
      );
    }
    function scheduleSignupRegistrationCheck() {
      clearTimeout(signupRegistrationTimer);
      if (
        mode !== "signup" ||
        document.hidden ||
        navigator.onLine === false ||
        $("auth").hidden ||
        (signupReservation && !signupCapacityLimited)
      )
        return;
      signupRegistrationTimer = setTimeout(
        () => {
          if (
            mode === "signup" &&
            !document.hidden &&
            !$("auth").hidden &&
            (!signupReservation || signupCapacityLimited)
          )
            void refreshSignupRegistrationStatus();
        },
        60000 + Math.random() * 12000,
      );
    }
    async function refreshSignupRegistrationStatus({ force = false } = {}) {
      if (!db || invitationPage) return;
      if (signupRegistrationFlight) return signupRegistrationFlight;
      if (!force && Date.now() < signupRegistrationFreshUntil) {
        renderSignupRegistrationAvailability();
        scheduleSignupRegistrationCheck();
        return;
      }
      signupRegistrationFlight = (async () => {
        const controller = new AbortController(),
          timeout = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 10000 })), 10000);
          window.CARD_NETWORK?.trackDeadline(controller.signal, 10000);
        try {
          if (mode === "signup" && !session && !signupReservation) {
            const recovered = await readSignupReservation();
            applySignupIssueState(recovered);
            if (recovered.state === "unissued") {
              const target = await window.CARD_DB.registrationTarget();
              if (mode === "signup" && !session && !signupReservation &&
                  target.key && target.key !== window.CARD_DB.key) {
                window.CARD_DB.navigate(target.key, true);
                return;
              }
            }
          }
          let request = db.rpc("card_album_registration_status_v3");
          if (typeof request.abortSignal === "function")
            request = request.abortSignal(controller.signal);
          const { data, error } = await request;
          if (error || typeof data?.allowed !== "boolean")
            throw Error("registration status unavailable");
          signupRegistrationAllowed = data.allowed;
          signupRegistrationMode = ["open", "invitation", "closed"].includes(
            data.mode,
          )
            ? data.mode
            : null;
          signupInvitationAllowed = data.invitation_allowed === true;
          signupReservationLimited = data.reservation_limited === true;
          signupShardFull = data.shard_full === true;
          signupStatusUnavailable = false;
          signupCapacityLimited = data.capacity_limited === true;
          signupCapacityRetryAt = data.retry_at || null;
          signupCapacityFetchFailed = false;
          signupRegistrationMessage = data.allowed
            ? ""
            : data.message || "現在、新規登録の受付を停止しています。";
        } catch {
          signupRegistrationAllowed = null;
          signupInvitationAllowed = false;
          signupRegistrationMode = null;
          signupCapacityFetchFailed = true;
          signupReservationLimited = false;
          signupShardFull = false;
          signupStatusUnavailable = true;
          signupRegistrationMessage =
            "受付状況を確認できませんでした。時間をおいて再度お試しください。";
        } finally {
          clearTimeout(timeout);
          signupRegistrationFreshUntil = Date.now() + 30000;
          renderSignupRegistrationAvailability();
          scheduleSignupRegistrationCheck();
        }
      })().finally(() => {
        signupRegistrationFlight = null;
        renderSignupRegistrationAvailability();
      });
      renderSignupRegistrationAvailability();
      return signupRegistrationFlight;
    }
    document.addEventListener("visibilitychange", () => {
      clearTimeout(signupRegistrationTimer);
      if (!document.hidden && mode === "signup" && !$("auth").hidden) {
        void refreshSignupRegistrationStatus();
        void checkSignupIssue();
      }
    });
    window.addEventListener("online", () => {
      if (mode === "signup" && !$("auth").hidden) {
        void refreshSignupRegistrationStatus();
        void checkSignupIssue();
      }
    });

    try {
      localStorage.removeItem("card-album-id-reservation");
    } catch {}
    window.addEventListener("pagehide", () => {
      signupReservation = null;
      signupIssueState = "unknown";
      if (invitationPage) {
        invitationToken = null;
        invitationEnded = true;
      }
      try {
        localStorage.removeItem("card-album-id-reservation");
      } catch {}
      $("signup-password").value = $("signup-password-confirm").value = "";
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted && mode === "signup") {
        renderSignupStep("id");
        void checkSignupIssue();
      }
    });
    async function startInvitationRegistration(existingSession) {
      if (invitationStarted) return;
      invitationStarted = true;
      screen("auth");
      const token = invitationToken;
      invitationToken = null;
      try {
        if (existingSession)
          throw Error(
            "ログイン中は招待登録を開始できません。ログアウトしてから招待URLを開いてください。",
          );
        if (!token || !/^[0-9a-f]{64}$/.test(token) || invitationEnded)
          throw Error(
            "この招待URLは利用できません。使用済み、期限切れ、または無効なURLです。",
          );
        const controller = new AbortController(),
          timer = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 20000 })), 20000);
          window.CARD_NETWORK?.trackDeadline(controller.signal, 20000);
        let result;
        try {
          let request = db.rpc("card_album_invitation_claim", {
            p_token: token,
          });
          if (typeof request.abortSignal === "function")
            request = request.abortSignal(controller.signal);
          result = await request;
        } finally {
          clearTimeout(timer);
        }
        if (invitationEnded) return;
        if (result.error)
          throw Error(
            "招待URLの確認を完了できませんでした。通信状態を確認してください。IDの割り当てが完了していた場合、同じURLは利用できません。",
          );
        if (result.data?.error) throw Error(result.data.error);
        if (
          !/^[A-HJ-NP-Z0-9]{12}$/.test(result.data?.album_id || "") ||
          !/^[0-9a-f]{64}$/.test(result.data?.reservation_token || "")
        )
          throw Error(
            "招待URLを確認できませんでした。時間をおいてお試しください。",
          );
        signupReservation = result.data;
        renderSignupStep("id");
      } catch (error) {
        invitationEnded = true;
        renderSignupStep("id");
        setSignupRegistrationStatus(error.message);
      }
    }
    function authMode(m) {
      if (invitationPage) m = "signup";
      const enteringSignup = m === "signup" && mode !== "signup";
      if (enteringSignup) {
        if (!invitationPage) {
          signupIssueState = "unknown";
          signupReservationLimited = false;
          signupShardFull = false;
          signupStatusUnavailable = false;
          signupRegistrationAllowed = null;
          signupInvitationAllowed = false;
          signupRegistrationMode = null;
          signupCapacityLimited = false;
          signupCapacityRetryAt = null;
          signupCapacityFetchFailed = false;
          signupRegistrationFreshUntil = 0;
          signupRegistrationMessage = "受付状況を確認しています…";
        }
        signupReservation = null;
        signupStep = "id";
        try {
          localStorage.removeItem("card-album-id-reservation");
        } catch {}
        $("signup-password").value = $("signup-password-confirm").value = "";
        $("nickname").value = "";
        $("nickname-privacy-ack").checked = false;
        $("signup-terms-ack").checked = false;
        $("signup-terms-error").hidden = true;
        $("signup-terms-error").textContent = "";
      }
      mode = m;
      for (const id of ["nickname", "email", "password"]) {
        $(id + "-error").hidden = true;
        $(id).removeAttribute("aria-invalid");
      }
      $("auth-form").hidden = m !== "login";
      $("signup-flow").hidden = m !== "signup";
      $("login-tab").classList.toggle("active", m === "login");
      $("signup-tab").classList.toggle("active", m === "signup");
      $("login-identifier-label").textContent = "アルバムID";
      $("email").type = "text";
      $("email").placeholder = "アルバムID";
      $("email").autocapitalize = "none";
      $("auth-message").textContent = "";
      updateLoginIdentifier();
      resetPasswordVisibility();
      if (m === "signup") {
        renderSignupStep(signupStep);
        void refreshSignupRegistrationStatus({ force: enteringSignup });
        if (enteringSignup || signupIssueState === "unknown")
          void checkSignupIssue();
      } else clearTimeout(signupRegistrationTimer);
    }
    function translatedError(e) {
      return window.CARD_CAPTCHA?.errorMessage(e) || window.CARD_ERROR.message(e);
    }

    let ownershipRequest = null;
    let ownershipMutation = 0;
    let ownershipCheckedAt = 0,
      ownershipLoadedUser = null;
    function loadOwnership(force = false) {
      const uid = session?.user.id;
      if (document.hidden || navigator.onLine === false) { ownershipNeedsRetry = true; return Promise.resolve(); }
      if (saving.size) return Promise.resolve();
      if (ownershipRequest?.uid === uid) return ownershipRequest.promise;
      if (
        !force &&
        ownershipReady &&
        ownershipLoadedUser === uid &&
        Date.now() - ownershipCheckedAt < 300000
      )
        return Promise.resolve();
      const request = { uid, promise: null };
      ownershipNeedsRetry = true;
      request.promise = readOwnership()
        .then((loaded) => {
          if (loaded && uid === session?.user.id && ownershipReady) {
            ownershipNeedsRetry = false;
            ownershipLoadedUser = uid;
            ownershipCheckedAt = Date.now();
          }
        })
        .finally(() => {
          if (ownershipRequest === request) ownershipRequest = null;
        });
      ownershipRequest = request;
      return request.promise;
    }
    window.CARD_QUANTITY_RECOVERY?.bind(() => {
      const client = db, user = session?.user.id;
      return {client, user, allowed: () => !!user && !!session?.access_token && session?.user.id === user && db === client && !maintenanceActive};
    });
    document.addEventListener("card-album-quantity-reconciled", event => {
      if (event.detail?.userId !== session?.user.id || event.detail?.database !== window.CARD_DB.key) return;
      ownershipCheckedAt = 0; ownershipNeedsRetry = true;
      if (event.detail.results?.some(r=>r.state==="expired")) toast("保存結果の確認期限が切れました。現在の所持数を再取得します。", "warning");
      void loadOwnership(true);
    });
    document.addEventListener("card-album-operation-finished", () => {
      if ((ownershipNeedsRetry || favoritesNeedsRetry) && !saving.size) resumeFailedReads();
    });
    function resumeFailedReads() {
      if (document.hidden || navigator.onLine === false || !session?.user.id) return;
      if (ownershipNeedsRetry || uncertainOwnership.size) void loadOwnership(true);
      if (favoritesNeedsRetry) void loadFavorites(true);
    }
    document.addEventListener("visibilitychange", resumeFailedReads);
    window.addEventListener("online", resumeFailedReads);
    async function readOwnership() {
      const generation = ++loadGeneration,
        uid = session?.user.id;
      if (!ownershipReady || ownershipLoadedUser !== uid) {
        ownershipReady = false;
        owned = new Set();
        ownedCounts = new Map();
      }
      if (!uid || !session?.access_token) return;
      const client = db;
      const mutation = ownershipMutation;
      let all = [],
        offset = 0;
      try {
        while (true) {
          if (client !== db || uid !== session?.user.id || generation !== loadGeneration)
            return;
          const { data, error } = await window.CARD_READ_RETRY(
            () => client.from("card_ownership").select("card_id,quantity").eq("user_id", uid).order("card_id").range(offset, offset + 999),
            () => !document.hidden && client === db && uid === session?.user.id && generation === loadGeneration && mutation === ownershipMutation,
          );
          if (error) throw error;
          all.push(...data);
          if (data.length < 1000) break;
          offset += 1000;
        }
        if (client !== db || generation !== loadGeneration || uid !== session?.user.id || mutation !== ownershipMutation) return;
        ownedCounts = new Map(
          all.map((r) => [r.card_id, Number(r.quantity) || 1]),
        );
        owned = new Set(ownedCounts.keys());
        for (const [target, op] of uncertainOwnership) if (!window.CARD_QUANTITY_RECOVERY.pending(uid,op)) uncertainOwnership.delete(target);
        ownershipReady = true;
        renderAlbumOwnerSummary();
        if (game) render();
        return true;
      } catch (e) {
        if (!document.hidden && client === db && uid === session?.user.id && generation === loadGeneration)
          toast(
            "所持データを取得できませんでした。通信状態を確認してください。画面に戻ると再確認します。",
          );
      }
      if (game) render();
    }

    let accountPresencePending = Promise.resolve(),
      accountPresenceLoggingOut = false,
      accountPresenceSent = 0,
      accountPresenceBusy = false,
      accountPresenceRetryAt = 0,
      accountPresenceFailures = 0;
    function recordAccountPresence(logout = false) {
      if (
        !db ||
        !session?.access_token ||
        navigator.onLine === false ||
        (!logout &&
          (document.hidden ||
            accountPresenceLoggingOut || accountPresenceBusy ||
            Date.now() < accountPresenceRetryAt ||
            Date.now() - accountPresenceSent < 300000))
      )
        return Promise.resolve();
      const client = db,
        uid = session.user.id;
      accountPresenceSent = Date.now();
      accountPresenceBusy = true;
      accountPresencePending = accountPresencePending
        .catch(() => {})
        .then(async () => {
          if (
            db !== client ||
            session?.user.id !== uid ||
            (!logout && (accountPresenceLoggingOut || document.hidden))
          )
            return;
          const controller = new AbortController(),
            timer = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 10000 })), 10000);
          window.CARD_NETWORK?.trackDeadline(controller.signal, 10000);
          const requestToken = session?.access_token;
          try {
            let request = client.rpc("card_account_presence_touch", {
              p_logout: logout,
              p_all: true,
            });
            if (typeof request.abortSignal === "function")
              request = request.abortSignal(controller.signal);
            const result = await request;
            if (db !== client || session?.user?.id !== uid) return;
            if (result.error) {
              accountPresenceFailures = Math.min(accountPresenceFailures + 1, 4);
              accountPresenceRetryAt = Date.now() + Math.min(300000, 60000 * 2 ** (accountPresenceFailures - 1));
              const invalidSession =
                [401, 403].includes(result.status) &&
                result.error.code === "42501" &&
                (result.error.card_auth_invalid === true ||
                 ["認証が必要です", "認証セッションが無効です"].includes(
                   String(result.error.message || "").trim()));
              if (
                !logout &&
                invalidSession &&
                db === client &&
                session?.user?.id === uid &&
                session?.access_token === requestToken &&
                !maintenanceActive
              ) {
                void recoverAlbumSession();
              }
            } else {
              accountPresenceFailures = 0;
              accountPresenceRetryAt = 0;
            }
          } catch {
            if (db !== client || session?.user?.id !== uid) return;
            accountPresenceFailures = Math.min(accountPresenceFailures + 1, 4);
            accountPresenceRetryAt = Date.now() + Math.min(300000, 60000 * 2 ** (accountPresenceFailures - 1));
          } finally {
            clearTimeout(timer);
          }
        }).finally(() => { accountPresenceBusy = false; });
      return accountPresencePending;
    }
    async function recordConfirmedLogout(previous, all = true) {
      if (!previous?.access_token) return;
      const controller = new AbortController(),
        timer = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 3000 })), 3000);
          window.CARD_NETWORK?.trackDeadline(controller.signal, 3000);
      try {
        await fetch(
          new URL(
            "/rest/v1/rpc/card_account_presence_touch",
            window.APP_CONFIG.supabaseUrl,
          ).href,
          {
            method: "POST",
            headers: {
              apikey: window.APP_CONFIG.supabaseKey,
              Authorization: "Bearer " + previous.access_token,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ p_logout: true, p_all: all }),
            signal: controller.signal,
            cache: "no-store",
          },
        );
      } catch {
      } finally {
        clearTimeout(timer);
      }
    }
    window.CARD_PAGE_LIFECYCLE.repeat(() => recordAccountPresence(), 60000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) recordAccountPresence();
    });
    window.addEventListener("online", () => recordAccountPresence());
    let lastActivityTouch = 0;
    async function recordAccountVisit() {
      if (
        !session ||
        !db ||
        document.hidden || navigator.onLine === false ||
        Date.now() - lastActivityTouch < 3600000
      )
        return;
      lastActivityTouch = Date.now();
      const client = db, uid = session.user.id;
      const retry = () => { if (client === db && uid === session?.user?.id) lastActivityTouch = Date.now() - 3300000; };
      try {
        const { error } = await client.rpc("card_album_touch_activity");
        if (error) retry();
      } catch { retry(); }
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        window.CARD_MAINTENANCE?.check().catch(() => {});
        recordAccountVisit();
        if (
          db &&
          Date.now() - catalogCheckedAt >=
            (window.APP_CONFIG.refreshMs || 86400000)
        )
          fetchCatalog();
      }
    });

    async function authChanged(event, next) {
      // 招待の確認中・エラー時は既存セッションによって通常画面へ切り替えない。
      // 新規作成の完了処理ではauthResultShowingを立ててからセッションを反映する。
      if (invitationPage && !authResultShowing) {
        screen("auth");
        return;
      }
      if (maintenanceActive) next = null;
      const previous = session?.user.id;
      // Explicit successful signup/login takes precedence over a failed
      // ordinary startup. Do not restore a stale session over it later.
      if (normalStartup && event === "SIGNED_IN" && next) {
        startupReady = true;
        clearStartupRetry();
      }
      session = next;
      document.dispatchEvent(new Event("card-album-session-changed"));
      if (!next || (previous && previous !== next.user.id)) clearSessionFilters();
      if (previous !== session?.user.id) stopAccountRequests();
      if (previous !== session?.user.id)
        accountPresenceSent = accountPresenceRetryAt = accountPresenceFailures = 0;
      if (next) {
        accountPresenceLoggingOut = false;
        recordAccountPresence();
      }
      if (previous !== session?.user.id) {
        albumIdentity = "";
        revealedOwnerAlbumId = "";
        renderOwnerAlbumId();
        resetAlbumOwnerSummary();
        resetContactReplyNews();
        resetFavorites();
        ownershipRequest = null;
        loadGeneration++;
        ownershipReady = false;
        saving.clear();
        uncertainOwnership.clear();
        window.CARD_VERSE?.reset();
        window.CARD_ALL?.reset();
      }
      updateHeader();
      if (selected) updateModalOwnership();
      if (event === "PASSWORD_RECOVERY") {
        recovering = true;
        $("auth-form").hidden = true;
        $("password-form").hidden = false;
        screen("auth");
        return;
      }
      if (!session) {
        lastActivityTouch = 0;
        ownershipCheckedAt = 0;
        ownershipLoadedUser = null;
        loadGeneration++;
        owned = new Set();
        ownedCounts = new Map();
        ownershipReady = false;
        game = null;
        albumIdentity = "";
        revealedOwnerAlbumId = "";
        renderOwnerAlbumId();
        $("account-id-value").textContent = "";
        $("account-id-message").textContent = "";
        personalMetadata.clear();
        metadataGeneration++;
        ocrAttempted.clear();
        recovering = false;
        const publicCards = window.PUBLIC_CATALOG_CACHE?.peek();
        const fallback = publicCards?.cards.length
          ? publicCards
          : catalogFallback;
        if (fallback) {
          catalog = {
            ...fallback,
            cards: fallback.cards.map((c) => ({ ...c })),
            source: publicCards?.cards.length ? "live" : "snapshot",
          };
          applyPersonalMetadata();
          art();
        }
        if (!callbackPending && !authResultShowing) screen("auth");
        return;
      }
      if (recovering) return;
      recordAccountVisit();
      if (previous !== session.user.id) {
        $("account").textContent = "";
        loadAlbumIdentity().catch(() => {});
        if (!callbackPending && !authResultShowing) screen("selection");
        // Optional account reads do not invalidate a successful authentication.
        const reads = await Promise.allSettled([
          loadOwnership(),
          loadPersonalMetadata(),
          loadFavorites(),
        ]);
        if (session?.user.id !== next.user.id) return;
        for (const result of reads)
          if (result.status === "rejected")
            window.CARD_DIAGNOSTICS?.report(result.reason);
        if (session?.user.id !== next.user.id) return;
        if (catalogFallback) await fetchCatalog();
      }
    }
    function loadInitialCatalog() {
      const saved = window.PUBLIC_CATALOG_CACHE?.peek();
      if (saved?.cards.length) {
        catalogFallback = saved;
        catalog = {
          cards: saved.cards.map((c) => ({ ...c })),
          source: "live",
          errors: [],
        };
        adminOverrides.clear();
        saved.overrides.forEach((r) => adminOverrides.set(r.card_id, r.patch));
        applyPersonalMetadata();
        art();
      }
    }
    let catalogCheckedAt = 0, catalogRequest = null, catalogNeedsRetry = false,
      catalogRetryTimer = null, catalogRetryAt = 0, catalogFailures = 0;
    function scheduleCatalogRetry() {
      clearTimeout(catalogRetryTimer);
      if (!catalogNeedsRetry || !db || document.hidden || navigator.onLine === false) return;
      catalogRetryTimer = setTimeout(() => {
        if (!document.hidden && navigator.onLine !== false && catalogNeedsRetry) void fetchCatalog(true);
      }, Math.max(1000,catalogRetryAt-Date.now()));
    }
    function resumeCatalog() {
      if (catalogNeedsRetry && !document.hidden && navigator.onLine !== false) void fetchCatalog(true);
    }
    window.addEventListener("online",resumeCatalog);
    document.addEventListener("visibilitychange",resumeCatalog);
    async function fetchCatalog(force = false) {
      if (catalogRequest) return catalogRequest;
      if (
        !db ||
        (!force && Date.now() - catalogCheckedAt < 60000) ||
        document.hidden
      )
        return false;
      clearTimeout(catalogRetryTimer);
      catalogLoading = true;
      catalogRequest = Promise.resolve().then(async () => {
        try {
          updateSyncIndicator();
          const data = await window.PUBLIC_CATALOG_CACHE.load({ force });
          catalogCheckedAt = Date.now();
          catalogNeedsRetry = false; catalogFailures = 0; catalogRetryAt = 0;
          catalogFallback = data;
          adminOverrides.clear();
          data.overrides.forEach((r) => adminOverrides.set(r.card_id, r.patch));
          catalog = {
            cards: data.cards.map((c) => ({ ...c })),
            source: "live",
            errors: [],
            updatedAt: data.state.updated_at,
            sync: { running: false },
          };
          applyPersonalMetadata();
          art();
          if (game) {
            fillFilters();
            render();
          }
          return true;
        } catch (e) {
          catalogNeedsRetry = true;
          catalogFailures=Math.min(4,catalogFailures+1);catalogRetryAt=Date.now()+Math.min(120000,15000*2**(catalogFailures-1));
          catalog.errors = [e];
          $("data-warning").textContent = window.CARD_ERROR.message(e);
          $("data-warning").hidden = false;
          return false;
        } finally {
          catalogLoading = false;
          if (game) render();
          updateSyncIndicator();
          clearTimeout(poll);
          poll = null;
        }
      }).finally(() => { catalogRequest = null; scheduleCatalogRetry(); });
      return catalogRequest;
    }
    function applyPersonalMetadata() {
      for (const c of catalog.cards) {
        const patch = personalMetadata.get(c.id);
        if (patch) {
          if (patch.name) c.name = patch.name;
          if (patch.character) c.character = patch.character;
          if (
            c.id !== "aipri:OP-072" &&
            Array.isArray(patch.songs) &&
            patch.songs.length
          )
            c.songs = patch.songs;
          c.metadataSource =
            patch.metadataSource || "画像文字読み取り（未確認）";
        }
        const forced = adminOverrides.get(c.id);
        if (forced) Object.assign(c, forced);
        const visible = window.CARD_VISIBILITY.mask([c])[0];
        if (visible !== c) {
          Object.keys(c).forEach((key) => delete c[key]);
          Object.assign(c, visible);
        }
        const inferred = window.CARD_VISIBILITY.inferredRarity(c);
        if (inferred) c.rarity = inferred;
      }
    }
    async function loadPersonalMetadata() {
      const uid = session?.user.id,
        generation = ++metadataGeneration;
      personalMetadata.clear();
      if (!uid) return;
      let offset = 0;
      while (true) {
        const { data, error } = await db
          .from("card_metadata_notes")
          .select("card_id,patch")
          .eq("user_id", uid)
          .order("card_id")
          .range(offset, offset + 499);
        if (
          error ||
          generation !== metadataGeneration ||
          uid !== session?.user.id
        )
          return;
        data.forEach((r) => personalMetadata.set(r.card_id, r.patch));
        if (data.length < 500) break;
        offset += 500;
      }
      applyPersonalMetadata();
      if (game) {
        fillFilters();
        render();
      }
    }

    function normalizeAlbumArt() {
      for (const root of document.querySelectorAll(
        "#selection .album-images",
      )) {
        for (const image of root.querySelectorAll("img")) {
          if (image.parentElement.classList.contains("album-card-frame"))
            continue;
          const frame = document.createElement("span");
          frame.className = "album-card-frame";
          image.before(frame);
          frame.append(image);
          const orient = () =>
            frame.classList.toggle(
              "is-landscape",
              image.naturalWidth > image.naturalHeight,
            );
          image.addEventListener("load", orient);
          if (image.complete && image.naturalWidth) orient();
        }
      }
    }
    function art() {
      updateHeader();
      for (const g of ["aikatsu", "aipri"]) {
        const available = catalog.cards.filter(
          (c) => c.game === g && isOfficialMarqueeCard(c),
        );
        let picks = available.slice(0, 2);
        if (g === "aikatsu") {
          const preferred = window.CARD_STARTUP_PREVIEW?.preferredAikatsu || [
            "aikatsu:E1-01_PR",
            "aikatsu:E1-83_N",
          ];
          picks = ["いちご", "パリン"]
            .map((character, index) => {
              const pool = available.filter((c) =>
                (c.character || "").includes(character),
              );
              return pool.find((c) => c.id === preferred[index]) || pool[0];
            })
            .filter(Boolean);
        }
        if (g === "aipri") {
          const preferred = window.CARD_STARTUP_PREVIEW?.preferredAipri || [
            "aipri:OA5-010",
            "aipri:OA5-007",
          ];
          picks = ["いのり", "フォーチュ"]
            .map((character, index) => {
              const pool = available.filter(
                (c) =>
                  c.family === "おねがい" &&
                  c.character === character &&
                  /[★☆]\s*[4４]|4つ星/.test(c.rarity || ""),
              );
              return (
                pool.find((c) => c.id === preferred[index]) ||
                pool.sort((a, b) =>
                  String(b.code).localeCompare(String(a.code), "en", {
                    numeric: true,
                  }),
                )[0]
              );
            })
            .filter(Boolean);
        }
        if (!picks.length) continue;
        const root = $(g + "-art");
        if (
          root.dataset.cards ===
          picks.map((c) => c.id + "|" + c.front).join(",")
        )
          continue;
        root.dataset.cards = picks.map((c) => c.id + "|" + c.front).join(",");
        root.innerHTML = picks
          .map(
            (c) =>
              `<img src="${esc(c.front)}" alt="${esc(c.name || c.code)}（${esc(c.character || c.code)}）" loading="eager" decoding="async">`,
          )
          .join("");
      }
      normalizeAlbumArt();
      buildMarquee();
    }

    // Keep list filters for the current browser tab and authenticated session.
    // sessionStorage survives reloads but normally ends when the tab is closed.
    const sessionFilterPrefix = "card-album:session-filter:v2:";
    const sessionFilterMemory = new Map();
    function readSessionFilter(key) {
      try {
        const raw = sessionStorage.getItem(key);
        const saved = raw ? JSON.parse(raw) : sessionFilterMemory.get(key);
        return saved && typeof saved === "object" ? saved : null;
      } catch { return sessionFilterMemory.get(key) || null; }
    }
    function writeSessionFilter(key, state) {
      if (!key) return;
      const raw = JSON.stringify(state);
      if (JSON.stringify(sessionFilterMemory.get(key)) === raw) return;
      sessionFilterMemory.set(key, state);
      try { sessionStorage.setItem(key, raw); } catch {}
    }
    function clearSessionFilters() {
      try { sessionStorage.removeItem("card-album:reload-view:v1:" + window.CARD_DB.key); } catch {}
      sessionFilterMemory.clear();
      cardFilterKey = "";
      try {
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const key = sessionStorage.key(i);
          if (key?.startsWith(sessionFilterPrefix)) sessionStorage.removeItem(key);
        }
      } catch {}
    }
    let cardFilterKey = "";
    function restoreCardFilters() {
      cardFilterKey = sessionFilterPrefix + session.user.id + ":card:" + game +
        (game === "aipri" ? ":" + aipriFamily : "");
      const saved = readSessionFilter(cardFilterKey);
      if (!saved) { setLatestSeries(); return; }
      filters = Object.fromEntries(cardFields().map(([key]) => [key, saved.filters?.[key] || ""]));
      ownershipFilter = ["all", "yes", "no"].includes(saved.ownership) ? saved.ownership : "all";
      favoriteFilter = saved.favorite === true;
      duplicateFilter = saved.duplicate === true;
      $("query").value = typeof saved.query === "string" ? saved.query : "";
    }
    function rememberCardFilters() {
      if (!session || $("collection").hidden || !albumCards().length) return;
      writeSessionFilter(cardFilterKey, {
        filters: {...filters}, ownership: ownershipFilter, favorite: favoriteFilter,
        duplicate: duplicateFilter, query: $("query").value
      });
    }
    function chooseGame(g, options = {}) {
      if (!session) return;
      if (!options.keepMenuOpen) closeMenu();
      game = g;
      document.body.classList.toggle("game-primagi", g === "primagi");
      filters = {};
      ownershipFilter = "all";
      favoriteFilter = duplicateFilter = false;
      window.CARD_TRADE?.clear("card");
      page = 1;
      $("query").value = "";
      document.body.classList.toggle("game-aipri", g === "aipri");
      $("aipri-families").hidden = g !== "aipri";
      updateHeader();
      if (g === "primagi") {
        history.replaceState(null, "", "#primagi");
        window.CARD_VERSE.open("primagi", options);
        return;
      }
      screen("collection", options);
      if (typeof options.query === "string" && options.query.trim()) {
        // A registration link starts from an unrestricted list, not a saved edition/preset.
        $("query").value = options.query.trim();
      } else restoreCardFilters();
      if (typeof options.query === "string" && options.query.trim()) {
        cardFilterKey = sessionFilterPrefix + session.user.id + ":card:" + game +
          (game === "aipri" ? ":" + aipriFamily : "");
      }
      resetReveal($("filter-panel").querySelector(".filter-content"), false);
      $("filter-panel").open = false;
      resetReveal($("series-progress"), true);
      $("progress-details").setAttribute("aria-expanded", "false");
      $("progress-details").innerHTML =
        '<span class="progress-chevron" aria-hidden="true"></span>';
      $("progress-details").setAttribute("aria-label", "弾ごとの取得率を表示");
      fillFilters();
      render();
      history.replaceState(null, "", "#" + g);
    }
    function albumCards() {
      return catalog.cards.filter(
        (c) =>
          c.game === game && (game !== "aipri" || c.family === aipriFamily),
      );
    }
    function seriesRank(label) {
      const text = String(label).normalize("NFKC");
      const number = text.match(/(\d+)\s*(?:だん|弾)/);
      return number
        ? (text.includes("リング") ? 1000000 : 0) + Number(number[1])
        : -1;
    }
    function setLatestSeries() {
      const series = [
        ...new Set(albumCards().flatMap((c) => values(c.series))),
      ];
      const beforeOA5 = Date.now() < Date.parse("2026-12-03T00:00:00+09:00");
      const beforeEncore2 = Date.now() < Date.parse("2026-12-17T00:00:00+09:00");
      const latest = series
        .filter((s) => {
          const rank = seriesRank(s);
          return rank >= 0 &&
            (!(game === "aipri" && aipriFamily === "おねがい" && beforeOA5) || rank <= 4) &&
            (!(game === "aikatsu" && beforeEncore2) || rank <= 1);
        })
        .sort((a, b) => seriesRank(b) - seriesRank(a))[0];
      if (latest) filters.series = latest;
    }
    function renderFamilyTabs() {
      document.querySelectorAll("[data-family]").forEach((button) => {
        const family = button.dataset.family;
        const candidates = catalog.cards.filter(
          (c) => c.game === "aipri" && c.family === family && c.front,
        );
        const preferred =
          candidates.find(
            (c) => c.code === (family === "おねがい" ? "OA4-001" : "APR6-001"),
          ) || candidates[0];
        const imageURL = preferred?.front || "";
        const tabKey = family + "|" + imageURL;
        if (button.dataset.imageKey === tabKey) return;
        button.dataset.imageKey = tabKey;
        button.innerHTML = `${imageURL ? `<span class="family-card-image" aria-hidden="true"><img src="${esc(imageURL)}" alt="" loading="eager" decoding="async"></span>` : ""}<span class="family-card-label"><strong>${family === "おねがい" ? "おねがいアイプリ" : "ひみつのアイプリ"}</strong></span>`;
      });
    }
    function renderSeriesProgress() {
      const all = window.CARD_ADVANCED_SETTINGS.rates(albumCards());
      const series = [...new Set(all.flatMap((c) => values(c.series)))].sort(
        (a, b) =>
          seriesRank(b) - seriesRank(a) ||
          a.localeCompare(b, "ja", { numeric: true }),
      );
      $("series-progress").innerHTML = series
        .map((label) => {
          const cards = all.filter((c) => values(c.series).includes(label));
          const got = cards.filter((c) => owned.has(c.id)).length;
          const rate = cards.length ? (got / cards.length) * 100 : 0;
          return `<div class="progress-card progress-card-small"><div><span>${esc(window.CARD_MULTI_FILTER.edition(label))}</span><strong>${ownershipReady ? rate.toFixed(1) + "%" : "—"}</strong></div><div class="progress-track"><span style="width:${ownershipReady ? rate : 0}%"></span></div><p>${ownershipReady ? `取得済 ${window.CARD_UI.number(got)}枚 ／ 未取得 ${window.CARD_UI.number(cards.length - got)}枚` : "読み込み中…"}</p></div>`;
        })
        .join("");
    }
    function cardFilterOptions(cards, key, series) {
      if (window.CARD_MULTI_FILTER.dependsOnSeries(key, game) && series)
        cards = cards.filter((card) => window.CARD_MULTI_FILTER.matches(values(card.series), series));
      return [
        ...new Set(
          cards.flatMap((c) =>
            key === "songs"
              ? values(c.songs).map(songFilterValue)
              : values(c[key]),
          ),
        ),
      ].filter((value) => window.CARD_MULTI_FILTER.optionAllowed(key, value, game)).sort((a, b) => {
        if (game === "aikatsu" && key === "rarity") {
          const order = ["ER", "PR", "R", "N"];
          return (
            (order.includes(a) ? order.indexOf(a) : 99) -
              (order.includes(b) ? order.indexOf(b) : 99) ||
            a.localeCompare(b, "ja")
          );
        }
        return key === "series"
          ? compareCatalogEditions(a, b)
          : a.localeCompare(b, "ja", { numeric: true });
      });
    }
    function refreshCardSeriesOptions() {
      const cards = albumCards();
      for (const select of $("filters").querySelectorAll("select[data-filter]")) {
        const key = select.dataset.filter;
        if (!window.CARD_MULTI_FILTER.dependsOnSeries(key, game)) continue;
        const options = cardFilterOptions(cards, key, filters.series);
        filters[key] = window.CARD_MULTI_FILTER.setOptions(select, [
          { value: "", text: "すべて" },
          ...options.map((value) => ({ value, text: value })),
        ], filters[key]);
      }
    }
    function fillFilters() {
      if (game === "primagi") return;
      for (const card of catalog.cards)
        if (card.game === "aipri") card.rarity = displayRarity(card);
      const cards = albumCards();
      $("game-title").textContent =
        game === "aikatsu"
          ? "アイカツ！アンコール"
          : aipriFamily === "おねがい"
            ? "おねがいアイプリ"
            : "ひみつのアイプリ";
      document.querySelectorAll("[data-family]").forEach((b) => {
        b.classList.toggle("active", b.dataset.family === aipriFamily);
        b.setAttribute(
          "aria-pressed",
          String(b.dataset.family === aipriFamily),
        );
      });
      renderFamilyTabs();
      $("filters").innerHTML =
        cardFields()
          .filter(([key]) => key !== "family")
          .map(([key, label]) => {
            const opts = cardFilterOptions(cards, key, filters.series);
            filters[key] = window.CARD_MULTI_FILTER.retain(filters[key], opts);
            return `<label><span class="filter-label">${label}<button type="button" class="filter-clear" data-clear-filter="${key}" aria-label="${label}の絞り込みを解除">解除</button></span><select multiple data-filter="${key}"><option value="">すべて</option>${opts.map((v) => `<option value="${esc(v)}" ${window.CARD_MULTI_FILTER.values(filters[key]).includes(v) ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
          })
          .join("") +
        favoriteFilterMarkup() +
        duplicateFilterMarkup() +
        (window.CARD_TRADE?.filterMarkup("card") || "");
    }
    function chooseFamily(f) {
      if (!["おねがい", "ひみつ"].includes(f)) return;
      aipriFamily = f;
      updateHeader();
      filters = {};
      ownershipFilter = "all";
      favoriteFilter = duplicateFilter = false;
      window.CARD_TRADE?.clear("card");
      page = 1;
      $("query").value = "";
      restoreCardFilters();
      fillFilters();
      render();
    }
    function normalizeCardCode(value) {
      return String(value || "")
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[-‐‑‒–—―−\s]/g, "");
    }
    // Standard order follows release editions, never internal catalog IDs.
    // Reissued items are grouped under their newest known edition; extras stay after
    // regular editions in either direction, with numbered volumes sorted naturally.
    function catalogEditionKey(label) {
      const text = String(label || "").normalize("NFKC").trim();
      const volume = Number(text.match(/vol\.?\s*(\d+)/i)?.[1] || 0);
      if (/グミ/.test(text)) return [1, 0, volume];
      if (/ミルフィー/.test(text)) return [1, /ミルフィーカードR/i.test(text) ? 2 : 1, volume];
      const number = text.match(/(\d+)\s*(?:だん|弾|章)/);
      if (number) {
        const year = Number(text.match(/(20\d{2})\s*シリーズ/)?.[1] || 0);
        const stage = year ? year * 10
          : /オールスター/.test(text) ? 40
          : /スタジオ|おねがい/.test(text) ? 30
          : /リング|星のツバサ|かがやきのジュエル|ドリームストーリー|ユニットステージ/.test(text) ? 20
          : 10;
        return [0, stage, Number(number[1])];
      }
      if (volume) return [1, 3, volume];
      return [2, 0, 0];
    }
    function compareCatalogEditions(a, b, descending = true) {
      const ak = catalogEditionKey(a), bk = catalogEditionKey(b);
      const direction = descending ? -1 : 1;
      return ak[0] - bk[0] ||
        (ak[0] === 0 ? direction : 1) * (ak[1] - bk[1]) ||
        direction * (ak[2] - bk[2]) ||
        String(a || "").localeCompare(String(b || ""), "ja", { numeric: true });
    }
    function catalogEdition(row) {
      const source = row.series?.length ? row.series
        : row.appearances?.map(a => a.series) || row.details?.["弾数"] || [];
      return (Array.isArray(source) ? source : [source]).filter(Boolean)
        .sort((a, b) => compareCatalogEditions(a, b))[0] || "その他";
    }
    window.CARD_EDITION_ORDER = Object.freeze({
      compare: compareCatalogEditions, edition: catalogEdition,
    });
    function sortCatalogList(
      rows,
      order,
      quantity,
      character = (row) => row.character,
    ) {
      const collator = new Intl.Collator("ja", { numeric: true });
      const compareText = (a, b) =>
        collator.compare(String(a || ""), String(b || ""));
      const compareCode = (a, b) => compareText(a.code, b.code);

      if (!order || order === "official" || order === "official-asc") {
        const descending = order !== "official-asc";
        return rows.map(row => ({ row, edition: catalogEdition(row) }))
          .sort((a, b) => compareCatalogEditions(a.edition, b.edition, descending) ||
            Number(!a.row.code) - Number(!b.row.code) ||
            compareCode(a.row, b.row) || compareText(a.row.name, b.row.name))
          .map(({ row }) => row);
      }
      if (order === "character") {
        return rows
          .map((row) => {
            const characterValue = character(row);
            const key = (Array.isArray(characterValue)
              ? characterValue.join(" ／ ")
              : String(characterValue || "")
            ).normalize("NFKC").trim();
            return { row, key };
          })
          .sort((a, b) =>
            Number(!a.key) - Number(!b.key) ||
            compareText(a.key, b.key) ||
            compareCode(a.row, b.row),
          )
          .map(({ row }) => row);
      }
      if (order === "quantity") {
        return rows
          .map((row) => ({ row, count: quantity(row) }))
          .sort((a, b) => b.count - a.count || compareCode(a.row, b.row))
          .map(({ row }) => row);
      }
      if (order === "name") {
        return [...rows].sort(
          (a, b) => compareText(a.name, b.name) || compareCode(a, b),
        );
      }
      return [...rows].sort(compareCode);
    }

    function filtered(includeOwnership = true, local = null) {
      const q = (local?.query ?? $("query").value)
        .normalize("NFKC")
        .toLowerCase()
        .trim();
      const selectedOwnership = local?.ownership ?? ownershipFilter;
      const compactQuery = normalizeCardCode(q);
      const selectedFields = local
        ? cardFields().map(([key]) => [key, local[key]])
        : Object.entries(filters);
      const rows = albumCards().filter(
        (c) =>
          (!(local ? local.favorite === "only" : favoriteFilter) ||
            (favoritesReady && favorites.has(c.id))) &&
          (!(local ? local.duplicate === "only" : duplicateFilter) ||
            (ownershipReady && quantityOf(c.id) >= 2)) &&
          (window.CARD_TRADE?.matches("card", c.id, local?.trade) ?? true) &&
          imageQRMatches("card", c.id, [], local?.qr) &&
          (!q ||
            [
              c.name,
              c.code,
              ...values(c.codeAliases),
              c.rarity,
              c.character,
              ...values(c.brand),
              ...values(c.songs),
            ]
              .join(" ")
              .normalize("NFKC")
              .toLowerCase()
              .includes(q) ||
            (compactQuery &&
              [c.code, ...values(c.codeAliases)].some((code) =>
                normalizeCardCode(code).includes(compactQuery),
              ))) &&
          selectedFields.every(([k, v]) =>
            window.CARD_MULTI_FILTER.matches(
              k === "songs"
                ? values(c.songs).map(songFilterValue)
                : values(c[k]),
              v,
            ),
          ) &&
          (!includeOwnership ||
            selectedOwnership === "all" ||
            (selectedOwnership === "yes" ? owned.has(c.id) : !owned.has(c.id))),
      );
      return window.CARD_ADVANCED_SETTINGS.order(sortCatalogList(rows, $("card-sort").value, (card) => ownershipReady ? quantityOf(card.id) : 0), card => favorites.has(card.id));
    }
    function name(c) {
      return c.name || "カード名未取得";
    }
    function imageQRMatches(kind, id, parts, selected) {
      if (selected === undefined)
        return window.CARD_QR?.matches(kind, id, parts) ?? true;
      if (selected === "all") return true;
      return (
        Boolean(window.CARD_QR?.badge(kind, id, parts)) === (selected === "yes")
      );
    }
    function ownershipImageControls(specs) {
      return specs.flatMap(([key, selector, label]) => {
        const input = document.querySelector(selector);
        if (!input || input.closest("label")?.hidden) return [];
        return [
          {
            key,
            label,
            value: input.value,
            disabled: input.disabled,
            multiple: input.matches(
              "select[data-filter], #verse-series, #verse-group, #primagi-rarity, #primagi-verse-compat",
            ),
            options: input.options
              ? Array.from(input.options, ({ value, text, disabled }) => ({
                  value,
                  text,
                  disabled,
                }))
              : null,
            placeholder: input.placeholder,
          },
        ];
      });
    }
    function cardOwnershipImage() {
      if (!game || game === "primagi" || !ownershipReady) return null;
      const toRow = (c) => ({
        id: c.id,
        name: name(c),
        code: c.code,
        image: c._visibility?.image ? "" : c.front,
        editions: values(c.series),
        character: values(c.character).join(" ／ "),
        rarity: displayRarity(c),
        transform: c.frontTransform,
        quantity: quantityOf(c.id),
        collected: owned.has(c.id),
        duplicate: quantityOf(c.id) >= 2,
        rotate: c.game === "aikatsu",
      });
      const controls = ownershipImageControls([
        ["query", "#query", "検索"],
        ...cardFields().map(([key, label]) => [
          key,
          `#filters select[data-filter="${key}"]`,
          label,
        ]),
        ["favorite", "#favorite-filter", "お気に入り"],
        ["duplicate", "#duplicate-filter", "重複"],
        ["trade", '#filters [data-trade-filter="card"]', "譲渡関係"],
        ["qr", '#filters [data-qr-filter="card"]', "QRコード"],
      ]);
      const cards = albumCards();
      for (const control of controls) {
        if (!window.CARD_MULTI_FILTER.dependsOnSeries(control.key, game)) continue;
        control.optionsForSeries = (series) => [
          { value: "", text: "すべて" },
          ...cardFilterOptions(cards, control.key, series).map((value) => ({ value, text: value })),
        ];
        control.options = control.optionsForSeries("");
      }
      return {
        title:
          game === "aikatsu"
            ? "アイカツ！アンコール"
            : aipriFamily === "ひみつ"
              ? "ひみつのアイプリ"
              : "おねがいアイプリ",
        theme: game === "aipri" ? "blue" : "rose",
        unit: "種",
        editionLabel: "弾数",
        controls,
        select: (local) => {
          const rows = filtered(false, local).map(toRow);
          return {
            edition:
              game === "aipri" && aipriFamily !== "ひみつ"
                ? window.CARD_MULTI_FILTER.text(
                    local.series,
                    (v) =>
                      v.match(
                        /^【?おねがいアイプリ\s*([0-9０-９]+(?:だん|弾))】?$/,
                      )?.[1] || v,
                  )
                : window.CARD_MULTI_FILTER.text(local.series),
            filtered: rows,
            rateBase: rows,
            conditions: ownershipImageConditions(controls, local),
          };
        },
      };
    }

    function ownershipImageConditions(controls, local) {
      return controls.flatMap(({ key, label, options }) => {
        const value = local[key]?.trim();
        if (!value || value === "all" || key === "series") return [];
        const text = window.CARD_MULTI_FILTER.optionsText(options || [], value);
        return [`${label}：${text}`];
      });
    }
    function activeCardFilters() {
      const active = Object.entries(filters)
        .filter(([, value]) => value)
        .map(([key, value]) => ({
          key,
          label: cardFields().find(([field]) => field === key)?.[1] || key,
          value: window.CARD_MULTI_FILTER.text(value),
        }));
      if (favoriteFilter)
        active.push({ key: "favorites", label: "お気に入り", value: "のみ" });
      if (duplicateFilter)
        active.push({ key: "duplicates", label: "重複", value: "あり" });
      const qr = window.CARD_QR?.entry("card");
      if (qr) active.push(qr);
      const trade = window.CARD_TRADE?.entry("card");
      if (trade) active.push(trade);
      const query = $("query").value.trim();
      if (query) active.push({ key: "query", label: "検索", value: query });
      return active;
    }
    function renderActiveFilters() {
      const active = activeCardFilters();
      $("active-filters").innerHTML = active.length
        ? `<span class="active-filters-label">適用中</span>${active.map(({ key, label, value }) => `<button type="button" class="filter-chip" data-remove-condition="${esc(key)}" aria-label="${esc(label + "：" + value)}を解除"><span>${esc(label)}：<strong>${esc(value)}</strong></span><span class="filter-chip-close" aria-hidden="true">×</span></button>`).join("")}`
        : '<span class="no-active-filters">絞り込みなし</span>';
    }
    function getPageSize(count) {
      return pageSize === "all" ? Math.max(1, count) : pageSize;
    }
    function renderPageNumbers(total) {
      const compact =
        window.matchMedia?.("(max-width: 760px)").matches ||
        window.innerWidth <= 760;
      const viewport =
        $("page-numbers")?.parentElement?.clientWidth ||
        Math.min(window.innerWidth - 32, 1100);
      const maxSlots = compact
        ? Math.max(3, Math.min(9, Math.floor((viewport - 100) / 34)))
        : 9;
      let candidates;
      if (total <= maxSlots)
        candidates = Array.from({ length: total }, (_, i) => i + 1);
      else {
        const count = Math.max(1, maxSlots - 4);
        const start = Math.max(
          2,
          Math.min(page - Math.floor(count / 2), total - count),
        );
        candidates = [
          ...new Set([
            1,
            ...Array.from({ length: count }, (_, i) => start + i),
            total,
          ]),
        ].sort((a, b) => a - b);
        if (page <= 2 && maxSlots >= 6)
          candidates = [
            ...new Set([1, 2, ...candidates, total - 1, total]),
          ].sort((a, b) => a - b);
      }
      let previous = 0;
      $("prev").textContent = compact ? "前へ" : "前のページ";
      $("next").textContent = compact ? "次へ" : "次のページ";
      $("page-numbers").innerHTML = candidates
        .map((n) => {
          const gap =
            previous && n - previous > 1
              ? '<span class="page-gap" aria-hidden="true">…</span>'
              : "";
          previous = n;
          return `${gap}<button type="button" data-page="${n}" ${n === page ? 'aria-current="page"' : ""} aria-label="${n}ページ目">${n}</button>`;
        })
        .join("");
    }
    function render(keepCardNodes = false) {
      if (!game) return;
      if (game === "primagi") {
        window.CARD_VERSE?.refreshTrade();
        return;
      }
      rememberCardFilters();
      renderActiveFilters();
      syncFavoriteFilter();
      syncDuplicateFilter();
      const all = albumCards(),
        rateCards = window.CARD_ADVANCED_SETTINGS.rates(all),
        got = rateCards.filter((c) => owned.has(c.id)).length,
        rate = rateCards.length ? (got / rateCards.length) * 100 : 0,
        base = filtered(false),
        list = ownershipFilter === "all"
          ? base
          : base.filter((card) => owned.has(card.id) === (ownershipFilter === "yes")),
        rateBase = window.CARD_ADVANCED_SETTINGS.rates(base),
        baseGot = rateBase.filter((c) => owned.has(c.id)).length;
      $("filter-summary").textContent =
        Object.values(filters).filter(Boolean).length +
        ($("query").value.trim() ? 1 : 0) +
        (favoriteFilter ? 1 : 0) +
        (duplicateFilter ? 1 : 0) +
        (window.CARD_TRADE?.entry("card") ? 1 : 0)
          ? String(Object.values(filters).filter(Boolean).length + ($("query").value.trim() ? 1 : 0) + (favoriteFilter ? 1 : 0) + (duplicateFilter ? 1 : 0) + (window.CARD_TRADE?.entry("card") ? 1 : 0))
          : "";
      document
        .querySelectorAll("[data-clear-filter]")
        .forEach((b) => (b.disabled = !filters[b.dataset.clearFilter]));
      $("clear-query").disabled = !$("query").value;
      if (!$("series-progress").hidden) renderSeriesProgress();
      $("total").textContent = `全${window.CARD_UI.number(all.length)}枚`;
      $("percent").textContent = ownershipReady ? rate.toFixed(1) + "%" : "—";
      $("progress-bar").style.width = (ownershipReady ? rate : 0) + "%";
      $("progress-count").textContent = ownershipReady
        ? `取得済 ${window.CARD_UI.number(got)}枚 ／ 未取得 ${window.CARD_UI.number(rateCards.length - got)}枚`
        : "読み込み中…";
      $("result-count").textContent =
        `見つかったカード ${window.CARD_UI.number(list.length)}枚`;
      $("filtered-rate").innerHTML = ownershipReady
        ? `<span class="rate-caption">絞り込み内の取得率</span><strong>${rateBase.length ? ((baseGot / rateBase.length) * 100).toFixed(1) : "0.0"}%</strong><span class="rate-fraction">取得済 ${window.CARD_UI.number(baseGot)}枚 ／ 未取得 ${window.CARD_UI.number(rateBase.length - baseGot)}枚</span>`
        : "";
      document
        .querySelector(".owned-tabs")
        .style.setProperty(
          "--owned-index",
          String(["all", "yes", "no"].indexOf(ownershipFilter)),
        );
      document.querySelectorAll("[data-owned]").forEach((b) => {
        b.classList.toggle("active", b.dataset.owned === ownershipFilter);
        b.setAttribute(
          "aria-pressed",
          String(b.dataset.owned === ownershipFilter),
        );
        b.disabled = !ownershipReady;
      });
      const size = getPageSize(list.length);
      const pageCount = Math.max(1, Math.ceil(list.length / size));
      page = Math.min(page, pageCount);
      window.CARD_ADVANCED_SETTINGS.prefetch(list.slice(page * size), c => c.front);
      $("page-size").value = String(pageSize);
      renderPageNumbers(pageCount);
      const visible = list.slice((page - 1) * size, page * size);
      const cards = $("cards");
      const existing = keepCardNodes === true
        ? cards.querySelectorAll("[data-toggle]")
        : null;
      const reuseCards =
        existing?.length === visible.length &&
        visible.every((card, index) => existing[index].dataset.toggle === card.id);
      if (!reuseCards)
        cards.innerHTML = visible
          .map(
            (c, index) =>
              window.CARD_ADVANCED_SETTINGS.heading(c, index, visible) + `<article data-card-layout="rows" class="card card-list-quantity ${owned.has(c.id) ? "owned" : ""}">${favoriteButton(c)}<button type="button" class="card-trigger card-image-trigger" data-detail="${esc(c.id)}" aria-label="${esc(name(c))}の詳細"><span class="card-image-frame">${window.CARD_IMAGE_TRANSFORM.wrap(`<img data-card-image src="${esc(c.front)}" loading="lazy" decoding="async" alt="${esc(name(c))}">`, c.frontTransform)}${quantityOf(c.id) >= 2 ? '<span class="card-duplicate-tag">重複あり</span>' : ""}${window.CARD_QR?.badge("card", c.id) || ""}</span></button><div class="card-code-row"><button type="button" class="card-code-link" data-detail="${esc(c.id)}" aria-label="${esc(name(c))}の詳細"><span class="code">${esc(c.code)}</span></button>${window.CARD_RARITY_LABEL(displayRarity(c))}</div><button type="button" class="card-trigger card-text-trigger" data-detail="${esc(c.id)}" aria-label="${esc(name(c))}の詳細"><span class="card-meta"><span>${esc(c.character || "")}</span></span>${c.game === "aikatsu" && c.variant === "パラレル" ? window.CARD_RARITY_LABEL("パラレル", "parallel-tag") : ""}<span class="card-name">${esc(name(c))}</span>${game === "aipri" ? `<span class="card-song">♪ ${esc(c.songs?.join(" ／ ") || "曲名未取得")}</span>` : ""}</button>${listQuantityMarkup(c.id)}</article>`,
          )
          .join("");
      else syncOwnershipCardNodes();
      $("empty").hidden = list.length > 0;
      $("prev").disabled = page === 1;
      $("next").disabled = page * size >= list.length;
      updateSyncIndicator();
      $("sync-status").textContent = catalogLoading
        ? "カード情報を確認中"
        : catalog.sync?.running
          ? `${catalog.sync.stage}…`
          : catalog.updatedAt
            ? `カード情報の更新：${new Date(catalog.updatedAt).toLocaleString("ja-JP")}`
            : "カード情報の更新";
      const errors = catalog.errors?.length;
      $("data-warning").hidden = !errors;
      $("data-warning").textContent = errors
        ? window.CARD_ERROR.message(catalog.errors[0])
        : "";
      renderCoordinates();
      if (selected) updateModalOwnership();
      if (!$("probabilities").hidden) renderProbabilities();
      scheduleOCR();
      window.CARD_TRADE?.patchBadges?.();
    }
    function listQuantityMarkup(id) {
      const n = quantityOf(id), disabled = !ownershipReady || (saving.has(id) || uncertainOwnership.has(id));
      return `<div class="list-quantity-slot" data-toggle="${esc(id)}">${window.CARD_LIST_QUANTITY(n, disabled)}</div>`;
    }
    function quantityOf(id) {
      return owned.has(id) ? ownedCounts.get(id) || 1 : 0;
    }
    function setLocalQuantity(id, count) {
      if (count > 0) {
        owned.add(id);
        ownedCounts.set(id, count);
      } else {
        owned.delete(id);
        ownedCounts.delete(id);
      }
      renderAlbumOwnerSummary();
    }
    function syncOwnershipCardNodes() {
      for (const button of $("cards").querySelectorAll("[data-toggle]")) {
        const id = button.dataset.toggle;
        const active = owned.has(id);
        const article = button.closest(".card");
        article.classList.toggle("owned", active);
        window.CARD_LIST_QUANTITY.sync(button, quantityOf(id), !ownershipReady || saving.has(id) || uncertainOwnership.has(id));
        const frame = article.querySelector(".card-image-frame");
        frame.querySelector(".owned-badge")?.remove();
        let repeated = frame.querySelector(".card-duplicate-tag");
        if (quantityOf(id) >= 2) {
          if (!repeated) {
            repeated = document.createElement("span");
            repeated.className = "card-duplicate-tag";
            repeated.textContent = "重複あり";
            frame.append(repeated);
          }
        } else repeated?.remove();
      }
    }
    async function readQuantity(user, id) {
      const check = await db.from("card_ownership").select("quantity")
        .eq("user_id", user).eq("card_id", id).maybeSingle();
      if (check.error) throw check.error;
      return check.data ? Number(check.data.quantity) : 0;
    }
    async function saveQuantity(id, delta, clear = false, absolute = null) {
      if (!window.CARD_OWNERSHIP_MODE.editing()) return;
      if (!requireEditingSession()) return;
      if (!session || !ownershipReady || (saving.has(id) || uncertainOwnership.has(id)) || maintenanceActive)
        return;
      if (navigator.onLine === false) {
        toast(
          "通信に接続されていません。接続を確認して、もう一度お試しください。",
          "error",
        );
        return;
      }
      const uid = session.user.id;
      const generation = loadGeneration;
      const operationID = window.CARD_QUANTITY_OPERATION.createID();
      const current = () => session?.user.id === uid && generation === loadGeneration;
      const before = quantityOf(id);
      const predicted = absolute !== null ? absolute : clear
        ? 0
        : Math.min(1000000, Math.max(0, before + delta));
      ownershipMutation++;
      saving.add(id);
      setLocalQuantity(id, predicted);
      render(true);
      document.dispatchEvent(
        new CustomEvent("card-album-operation-start", {
          detail: { userId: uid },
        }),
      );
      try {
        const result = await window.CARD_QUANTITY_OPERATION.send(
          db,
          absolute !== null ? "card_quantity_set_once" : clear ? "card_album_clear_quantity_once" : "card_album_change_quantity_once",
          absolute !== null ? {p_kind:"card",p_target:id,p_part:null,p_before:before,p_quantity:absolute} : clear ? { p_card_id: id } : { p_card_id: id, p_delta: delta },
          uid, operationID, current,
        );
        if (session?.user.id !== uid || generation !== loadGeneration) return;
        if (result.error) throw { ...result.error, status: result.status };
        const count = result.quantityReplayed ? await readQuantity(uid, id) : Number(result.data);
        if (!current()) return;
        if (
          result.data === null ||
          !Number.isInteger(count) ||
          count < 0 ||
          count > 1000000
        )
          throw Error("Unexpected ownership quantity");
        setLocalQuantity(id, count);
        ownershipCheckedAt = Date.now();
        document.dispatchEvent(
          new CustomEvent("card-album-operation-saved", {
            detail: {
              kind: "ownership",
              userId: uid,
              cardId: id,
              before,
              quantity: count,
            },
          }),
        );
      } catch (caughtError) {
        if (session?.user.id !== uid || generation !== loadGeneration) return;
        if (caughtError?.quantityUnconfirmed || !caughtError?.status || caughtError.status === 408 || caughtError.status >= 500 || caughtError.code === "57014" ||
            ["TimeoutError", "AbortError"].includes(caughtError.name))
          uncertainOwnership.set(id, operationID);
        setLocalQuantity(id, before);
        render(true);
        if (!uncertainOwnership.has(id)) toast(caughtError, "error");

        try {
          const count = await readQuantity(uid, id);
          if (current() && Number.isInteger(count) && count >= 0 && count <= 1000000) {
            setLocalQuantity(id, count);
            if (!window.CARD_QUANTITY_RECOVERY.pending(uid,operationID)) uncertainOwnership.delete(id);
          }
        } catch {}
        if (uncertainOwnership.has(id)) {
          ownershipCheckedAt = 0;
          toast("保存結果を確認中です。通信復旧後に照合します。同じカードの操作は一時保留します。", "warning");
        }
      } finally {
        if (session?.user.id === uid && generation === loadGeneration) {
          ownershipMutation++;
          saving.delete(id);
          render(true);
        }
        document.dispatchEvent(
          new CustomEvent("card-album-operation-finished", {
            detail: { userId: uid },
          }),
        );
      }
    }

    async function toggle(id) {
      return saveQuantity(id, 1, owned.has(id));
    }
    let detailCardIds = [];
    function openDetail(id, trigger, navigating = false) {
      if (!navigating) {
        const candidates = trigger?.closest("#coordinate-panel")
          ? [
              ...document.querySelectorAll(
                "#coordinate-list [data-coordinate-card]",
              ),
            ].map((button) => button.dataset.coordinateCard)
          : trigger?.closest("#auth-art")
            ? [
                ...document.querySelectorAll(
                  ".marquee-group:first-child [data-detail]",
                ),
              ].map((b) => b.dataset.detail)
            : game
              ? filtered().map((c) => c.id)
              : catalog.cards.map((c) => c.id);
        detailCardIds = [...new Set(candidates)];
        if (!detailCardIds.includes(id)) detailCardIds = [id];
      }
      selected =
        catalog.cards.find((c) => c.id === id) ||
        window.CARD_VISIBILITY.mask(
          window.CARD_STARTUP_PREVIEW?.cards || [],
        ).find((c) => c.id === id);
      if (!selected) return;
      if (!navigating) lastFocus = trigger;
      side = window.CARD_ADVANCED_SETTINGS.initialSide(selected.id, !!selected.back);
      const c = selected;
      $("modal-code").textContent = c.code;
      $("modal-name").textContent = name(c);
      $("modal-rarity").textContent = displayRarity(c);
      if (c.id.startsWith("aikatsu-all:")) {
        $("modal-fields").innerHTML = Object.entries({
          だん数: c.series,
          ...c.details,
        })
          .map(
            ([key, value]) =>
              `<dt>${esc(window.CARD_UI.label(key))}</dt><dd>${esc(window.CARD_UI.value(key, values(value).join(" ／ ") || "未取得"))}</dd>`,
          )
          .join("");
      } else {
        $("modal-fields").innerHTML = cardFields(c.game, c.family)
          .map(([k, label]) => {
            const entries = values(c[k]);
            const text = (k === "series"
              ? entries.filter(
                  (value) => value !== "アイプリカード♪コレクショングミ（すべて）",
                )
              : entries
            ).join(" ／ ") || "未取得";
            return `<dt>${c.game === "aipri" && k === "family" ? "シリーズ" : label}</dt><dd>${esc(k === "series" ? window.CARD_MULTI_FILTER.edition(text) : text)}</dd>`;
          })
          .join("");
      }
      if (c.game === "aikatsu") {
        $("modal-fields").innerHTML +=
          `<dt>AP</dt><dd>${cardAP(c) === null ? "未確認" : cardAP(c).toLocaleString("ja-JP") + " AP"}</dd>`;
      }
      $("metadata-note").hidden = true;
      $("modal-source").href = c.source;
      showSide();
      window.CARD_DETAIL_PRELOAD?.prepare($("detail"), c.back, c.id);
      updateModalOwnership();
      updateDetailNavigation();
      if (!$("detail").open) $("detail").showModal();
      if (window.innerWidth <= 760) {
        $("detail").querySelector(".modal-body").scrollTop = 0;
        $("detail").scrollTop = 0;
      }
      window.CARD_MODAL_SCROLL?.refresh($("detail"));
    }
    function updateDetailNavigation() {
      document.querySelector(".detail-navigation").hidden =
        !session || !$("auth").hidden;
      const index = detailCardIds.indexOf(selected?.id);
      $("card-prev").disabled = index <= 0;
      $("card-next").disabled = index < 0 || index >= detailCardIds.length - 1;
      syncModalSideControls();
    }
    function moveDetail(delta) {
      window.CARD_MODAL_QUANTITY.cancel();
      if (!$("detail").open || !selected || !session || !$("auth").hidden)
        return;
      const index = detailCardIds.indexOf(selected.id);
      if (index < 0 || (delta !== -1 && delta !== 1)) return;
      const id = detailCardIds[index + delta];
      if (!id || !catalog.cards.some((card) => card.id === id)) return false;
      openDetail(id, lastFocus, true);
      return true;
    }
    $("card-prev").onclick = () => moveDetail(-1);
    $("card-next").onclick = () => moveDetail(1);
    function showSide() {
      if (selected) window.CARD_ADVANCED_SETTINGS.rememberSide(selected.id, side);
      const c = selected;
      const url = side ? c.back : c.front;
      $("modal-image").hidden = !url;
      $("image-failure").hidden = !!url;
      $("image-failure").textContent = url
        ? "画像を読み込めませんでした。"
        : "裏面画像は未登録です。";
      window.CARD_IMAGE_TRANSFORM.apply(
        $("modal-image"),
        side ? null : c.frontTransform,
      );
      $("modal-image").src = url || "";
      $("modal-image").alt = `${name(c)} ${side ? "裏面" : "表面"}`;
      $("side-label").textContent = side ? "裏面" : "表面";
      syncModalSideControls();
    }
    function updateModalOwnership() {
      updateModalFavorite();
      let tradeControls = $("card-trade-controls");
      if (!tradeControls) {
        tradeControls = document.createElement("div");
        tradeControls.id = "card-trade-controls";
        $("quantity-controls").after(tradeControls);
      }
      tradeControls.innerHTML =
        selected && session
          ? `<div class="qr-action-row">${window.CARD_TRADE?.markup("card", selected.id) || ""}${window.CARD_QR?.button("card", selected.id, name(selected)) || ""}</div>`
          : "";
      if (!selected) return;
      $("modal-owned").hidden = !session;
      $("quantity-controls").hidden = !session || !owned.has(selected.id);
      $("quantity-value").textContent = quantityOf(selected.id) + "枚";
      const blocked = !ownershipReady || uncertainOwnership.has(selected.id);
      $("quantity-minus").disabled = blocked;
      $("quantity-minus").setAttribute(
        "aria-disabled",
        String(saving.has(selected.id)),
      );
      $("quantity-plus").disabled =
        blocked || quantityOf(selected.id) >= 1000000;
      $("quantity-plus").setAttribute(
        "aria-disabled",
        String(saving.has(selected.id)),
      );
      $("modal-owned").textContent = owned.has(selected.id)
        ? "✓ 持っている"
        : "＋ 持っていない";
      $("modal-owned").classList.toggle("is-owned", owned.has(selected.id));
      $("modal-owned").setAttribute(
        "aria-pressed",
        String(owned.has(selected.id)),
      );
      $("modal-owned").disabled = blocked;
      $("modal-owned").setAttribute(
        "aria-disabled",
        String(saving.has(selected.id)),
      );
    }
    let loginRequiredAt = 0;
    let accountRequestEpoch = 0;
    const accountRequests = new Set();
    function stopAccountRequests() {
      accountRequestEpoch++;
      albumSessionRecoveryCooldown = 0;
      for (const controller of accountRequests) controller.abort();
      accountRequests.clear();
    }
    let albumSessionRecovery = null;
    let albumSessionRecoveryCooldown = 0;
    function albumSessionExpiresSoon(seconds = 0) {
      return !!session?.expires_at && session.expires_at * 1000 <= Date.now() + seconds * 1000;
    }
    function recoverAlbumSession(interactive = false) {
      const client = db;
      const uid = session?.user?.id;
      const epoch = accountRequestEpoch;
      const isCurrent = () => db === client && session?.user?.id === uid &&
        epoch === accountRequestEpoch && !maintenanceActive &&
        !accountPresenceLoggingOut;
      if (!client || !uid || !isCurrent()) return;
      const pending = albumSessionRecovery;
      if (pending?.client === client && pending.epoch === epoch) {
        pending.interactive ||= interactive;
        return;
      }
      if (navigator.onLine === false || Date.now() < albumSessionRecoveryCooldown) {
        if (interactive) toast("通信状態を確認し、少し待ってからもう一度お試しください。");
        return;
      }
      const recovery = { client, epoch, interactive };
      albumSessionRecovery = recovery;
      void Promise.resolve().then(async () => {
        if (!isCurrent()) return;
        const { data, error } = await window.CARD_NETWORK.refreshSession(client, window.APP_CONFIG.supabaseUrl, session, () => storedAlbumSession(albumAuthOptions), isCurrent);
        if (!isCurrent()) return;
        if (error || !data?.session) {
          if (terminalRefreshCodes.has(error?.code) ||
              error?.name === "AuthSessionMissingError") {
            showLoginRequired("ログインの有効期限が切れました。もう一度ログインしてください。");
            return;
          }
          throw error || new Error("Session refresh returned no session");
        }
        if (data.session.user?.id !== uid) return;
        if (data.session.access_token !== session?.access_token) await authChanged("TOKEN_REFRESHED",data.session);
        albumSessionRecoveryCooldown = 0;
        if (recovery.interactive && isCurrent()) toast("接続を更新しました。もう一度操作してください。");
      }).catch(() => {
        if (!isCurrent()) return;
        albumSessionRecoveryCooldown = Date.now() + 3000;
        if (recovery.interactive)
          toast("通信状態を確認し、少し待ってからもう一度お試しください。");
      }).finally(() => {
        if (albumSessionRecovery === recovery) albumSessionRecovery = null;
      });
    }
    function refreshAlbumSessionOnResume() {
      if (!document.hidden && session?.user?.id && albumSessionExpiresSoon(30))
        recoverAlbumSession();
    }
    document.addEventListener("visibilitychange", refreshAlbumSessionOnResume);
    window.addEventListener("pageshow", refreshAlbumSessionOnResume);
    window.addEventListener("online", refreshAlbumSessionOnResume);
    function requireEditingSession() {
      if (!session?.user?.id) {
        showLoginRequired();
        return false;
      }
      if (session.access_token && !albumSessionExpiresSoon()) return true;
      recoverAlbumSession(true);
      return false;
    }
    function showLoginRequired(message = "ログインしてください") {
      if (maintenanceActive) return;
      const now = Date.now();
      if (now - loginRequiredAt < 800) return;
      loginRequiredAt = now;
      for (const dialog of document.querySelectorAll("dialog[open]"))
        dialog.close();
      authResultShowing = false;
      callbackPending = false;
      void authChanged("SIGNED_OUT", null);
      authMode("login");
      screen("auth");
      history.replaceState(null, "", location.pathname + location.search);
      toast(message, "error");
      setTimeout(() => toast(message, "error"), 0);
    }
    function isAccountEditRequest(input, options = {}) {
      const url = new URL(
        typeof input === "string" || input instanceof URL ? input : input.url,
        location.href,
      );
      if (url.origin !== new URL(window.APP_CONFIG.supabaseUrl).origin)
        return false;
      const method = String(
        options.method || (input instanceof Request ? input.method : "GET"),
      ).toUpperCase();
      if (
        ["GET", "HEAD", "OPTIONS"].includes(method) ||
        !url.pathname.startsWith("/rest/v1/")
      )
        return false;
      if (!url.pathname.startsWith("/rest/v1/rpc/")) return true;
      const name = decodeURIComponent(url.pathname.split("/").pop());
      return (
        /^card_admin_/.test(name) ||
        /^card_(?:album|verse|all)_(?:set_|change_|clear_|delete_|share_(?:issue|delete|restore|set_))/.test(
          name,
        )
      );
    }
    function isPrivateAccountRequest(input, options = {}) {
      if (isAccountEditRequest(input, options)) return true;
      const url = new URL(
        typeof input === "string" || input instanceof URL ? input : input.url,
        location.href,
      );
      if (
        url.origin !== new URL(window.APP_CONFIG.supabaseUrl).origin ||
        !url.pathname.startsWith("/rest/v1/")
      )
        return false;
      const name = decodeURIComponent(url.pathname.split("/").pop());
      if (url.pathname.startsWith("/rest/v1/rpc/"))
        return (
          /^(?:card_account_presence_touch|card_album_touch_activity|card_verse_my_inventory)$/.test(
            name,
          ) || /^card_(?:qr_|save_code_|contact_reply_)/.test(name)
        );
      return new Set([
        "card_ownership",
        "card_favorites",
        "card_all_ownership",
        "card_all_favorites",
        "card_trade_requests",
        "card_album_ids",
        "card_personal_metadata",
        "card_verse_ownership",
        "card_verse_coordinate_ownership",
        "card_verse_favorites",
        "card_contacts",
        "card_contact_replies",
        "card_qr_limit_notices",
        "card_album_shares",
        "card_private_qr",
        "card_save_codes",
      ]).has(name);
    }
    function accountLoginResponse() {
      return Response.json(
        { code: "PGRST301", message: "ログインしてください" },
        { status: 401 },
      );
    }
    const terminalRefreshCodes = new Set([
      "session_expired", "session_not_found", "refresh_token_not_found",
      "user_not_found",
    ]);
    function storedAlbumSession(authOptions) {
      try {
        return JSON.parse(authOptions.storage.getItem(authOptions.storageKey));
      } catch {
        return null;
      }
    }
    function retryableRefreshResponse() {
      return Response.json({ message: "Session refresh temporarily unavailable" }, { status: 503 });
    }
    async function accountGuardFetch(input, options, authOptions, isCurrentClient) {
      const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, location.href);
      if (url.origin === new URL(window.APP_CONFIG.supabaseUrl).origin &&
          url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token") {
        const storedToken = storedAlbumSession(authOptions)?.refresh_token;
        let sentToken;
        try { sentToken = JSON.parse(options.body || "{}").refresh_token; } catch { return retryableRefreshResponse(); }
        const stillCurrent = () => isCurrentClient() &&
          storedAlbumSession(authOptions)?.refresh_token === storedToken;
        if (!storedToken || storedToken !== sentToken || !stillCurrent())
          return retryableRefreshResponse();
        // The SDK owns refresh retries. Bound the transport so a stalled
        // request cannot hold its session lock indefinitely.
        const controller = new AbortController();
        const callerSignal = options.signal || (input instanceof Request ? input.signal : null);
        const abort = () => controller.abort(callerSignal.reason);
        if (callerSignal?.aborted) abort();
        else callerSignal?.addEventListener("abort", abort, { once: true });
        const timeoutMs = 12000;
        const timer = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), {timeoutMs})), timeoutMs);
        window.CARD_NETWORK?.trackDeadline(controller.signal, timeoutMs);
        let response;
        try {
          response = await window.CARD_NETWORK.raceAbort(window.CARD_MAINTENANCE.fetch(input, {...options, signal:controller.signal}),controller.signal);
          if (controller.signal.aborted || !stillCurrent()) return retryableRefreshResponse();
          // The SDK consumes the real response only after our deadline has
          // covered its body; a stalled body must not hold the auth lock.
          const bytes=await window.CARD_NETWORK.raceAbort(response.arrayBuffer(),controller.signal);
          if (controller.signal.aborted || !stillCurrent()) return retryableRefreshResponse();
          response=new Response(bytes.byteLength ? bytes : null,{status:response.status,statusText:response.statusText,headers:response.headers});
        } catch (error) {
          if (controller.signal.aborted || error?.name === "TypeError" || error?.name === "TimeoutError") return retryableRefreshResponse();
          throw error;
        } finally {
          clearTimeout(timer);
          callerSignal?.removeEventListener("abort", abort);
        }
        if (!stillCurrent()) return retryableRefreshResponse();
        if (response.ok || [502, 503, 504].includes(response.status)) return response;
        const body = await response.clone().json().catch(() => null);
        if (stillCurrent() && terminalRefreshCodes.has(body?.code || body?.error_code))
          return response;
        // Keep the SDK's stored refresh token for transient/unclassified failures.
        return retryableRefreshResponse();
      }
      const editing = isAccountEditRequest(input, options);
      const privateRequest = isPrivateAccountRequest(input, options);
      if (!privateRequest) return window.CARD_MAINTENANCE.fetch(input, options);
      if (!session?.user?.id) {
        if (editing) showLoginRequired();
        return accountLoginResponse();
      }
      const headers = new Headers(
        options.headers ?? (input instanceof Request ? input.headers : undefined),
      );
      const authorization = headers.get("Authorization");
      const uid = session.user.id;
      const hasCurrentBearer = () => {
        const stored = storedAlbumSession(authOptions);
        return isCurrentClient() && stored?.user?.id === uid &&
          !!stored.access_token && authorization === "Bearer " + stored.access_token;
      };
      if (!hasCurrentBearer()) return accountLoginResponse();
      const epoch = accountRequestEpoch, token = session.access_token;
      const controller = new AbortController();
      const callerSignal =
        options.signal || (input instanceof Request ? input.signal : null);
      const abort = () => controller.abort(callerSignal.reason);
      if (callerSignal?.aborted) abort();
      else callerSignal?.addEventListener("abort", abort, { once: true });
      accountRequests.add(controller);
      let response;
      try {
        await window.CARD_MAINTENANCE.check();
        if (controller.signal.aborted)
          throw controller.signal.reason;
        if (epoch !== accountRequestEpoch || session?.user?.id !== uid || !hasCurrentBearer())
          return accountLoginResponse();
        window.CARD_NETWORK.inheritDeadline(callerSignal, controller.signal);
        response = await window.CARD_MAINTENANCE.fetch(input, {
          ...options,
          signal: controller.signal,
        });
      } finally {
        accountRequests.delete(controller);
        callerSignal?.removeEventListener("abort", abort);
      }
      if (epoch !== accountRequestEpoch || session?.user?.id !== uid)
        return accountLoginResponse();
      if (
        response.status === 401 &&
        session?.access_token === token &&
        !maintenanceActive
      ) {
        if (authorization === "Bearer " + token) recoverAlbumSession();
      }
      return response;
    }
    const editingControls =
      "[data-all-own] [data-list-delta], [data-all-favorite], #all-modal-owned, #all-minus, #all-plus, [data-toggle], [data-favorite], [data-verse-own], [data-verse-adjust], [data-verse-favorite], [data-trade-side], #modal-owned, #modal-favorite, #quantity-minus, #quantity-plus, #edit-nickname, #account-delete-confirm";
    document.addEventListener(
      "click",
      (event) => {
        const ownershipControl = event.target.closest(
          "[data-toggle], [data-all-own], #modal-owned, #all-modal-owned, #quantity, #all-quantity, #quantity-minus, #quantity-plus, #all-minus, #all-plus, [data-verse-own], .verse-quantity",
        );
        if (ownershipControl && !window.CARD_OWNERSHIP_MODE.editing()) {
          event.preventDefault();
          event.stopImmediatePropagation();
          toast(window.CARD_OWNERSHIP_MODE.current?.() === "play" ? "プレイモード中の所持数変更は、詳細設定で許可してください。" : "閲覧モード中です。編集モードに切り替えてください。", "warning");
          return;
        }
        if (event.target.closest(editingControls) && !requireEditingSession()) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true,
    );
    document.addEventListener(
      "submit",
      (event) => {
        if (event.target.id === "nickname-form" && !requireEditingSession()) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true,
    );

    // Ordinary startup can be retried; one-time confirmation and invitation
    // flows retain their existing single-use semantics.
    const normalStartup = !invitationPage && !callbackPayload && !callbackError &&
      !confirmationCallback && callbackType !== "recovery";
    let startupReady = !normalStartup, startupFlight = null,
      startupRetryTimer = null, startupFailures = 0, startupRetryAt = 0,
      startupSessionRead = null;
    let albumAuthSubscription = null;
    let albumAuthOptions = null;
    let albumRememberSession = albumSessionStorage.remembered();
    function configureAlbumAuth(remember = albumRememberSession) {
      albumAuthSubscription?.unsubscribe();
      db?.auth.stopAutoRefresh();
      albumRememberSession = remember;
      const c = window.APP_CONFIG;
      if (typeof window.CARD_DB?.createClient !== "function") {
        throw Error(
          "表示ファイルを更新してください。ページを再読み込みして、もう一度お試しください。",
        );
      }
      const authOptions = {
        ...albumSessionStorage.options(remember),
        detectSessionInUrl: true,
        flowType: "implicit",
      };
      albumAuthOptions = authOptions;
      let client;
      client = window.CARD_DB.createClient(c.supabaseUrl, c.supabaseKey, {
        auth: authOptions,
        global: {
          fetch: (input, options = {}) =>
            accountGuardFetch(input, options, authOptions, () => !client || db === client),
        },
      });
      db = client;
      if (mode === "signup") {
        void refreshSignupRegistrationStatus();
        if (signupIssueState === "unknown") void checkSignupIssue();
      }
      const startupOwnsInitialSession = normalStartup && !startupReady;
      albumAuthSubscription = client.auth.onAuthStateChange(
        (event, next) => {
          setTimeout(() => {
            if (db !== client) return;
            // The startup read is authoritative for this client's initial
            // session. Do not apply a queued stale event before the gate opens.
            if (startupOwnsInitialSession && event === "INITIAL_SESSION") return;
            if (normalStartup && !startupReady) return;
            const stored = storedAlbumSession(authOptions);
            if (event === "TOKEN_REFRESHED" &&
                (accountPresenceLoggingOut || stored?.access_token !== next?.access_token)) return;
            if (event === "SIGNED_OUT" && stored?.access_token) return;
            if (event === "SIGNED_IN" && next?.access_token && stored?.access_token &&
                stored.access_token !== next.access_token) return;
            void authChanged(event, next);
          }, 0);
        },
      ).data.subscription;
    }
    const rememberSessionLabel = document.createElement("label");
    rememberSessionLabel.className = "remember-session";
    rememberSessionLabel.innerHTML =
      '<input id="remember-session" type="checkbox"><span>ログイン状態を保持する</span>';
    const loginActionsRow = document.createElement("div");
    loginActionsRow.className = "login-actions-row";
    $("forgot").type = "button";
    loginActionsRow.append(rememberSessionLabel, $("forgot"));
    $("auth-submit").after(loginActionsRow);
    $("remember-session").checked = albumRememberSession;
    const loginSeriesLayout = matchMedia("(max-width: 760px)");
    function placeLoginSeriesList() {
      const link = $("login-catalog-series"),
        auth = $("auth");
      if (!link || !auth) return;
      const parent = loginSeriesLayout.matches
        ? auth
        : auth.querySelector(".intro");
      if (parent && link.parentElement !== parent) parent.append(link);
    }
    placeLoginSeriesList();
    loginSeriesLayout.addEventListener("change", placeLoginSeriesList);

    $("remember-session").addEventListener("change", () => {
      const remember = $("remember-session").checked;
      albumSessionStorage.choose(remember);
      if (db && remember !== albumRememberSession) configureAlbumAuth(remember);
    });

    const reloadViewKey = "card-album:reload-view:v1:" + window.CARD_DB.key;
    let restoringReloadView = false, pendingReloadView = null, reloadRestoreAttempts = 0;
    const reloadViews = ["selection", "collection", "all-collection", "probabilities", "verse", "trade-page", "command-page"];
    function clearReloadView() {
      pendingReloadView = null;
      try { sessionStorage.removeItem(reloadViewKey); } catch {}
    }
    window.addEventListener("pagehide", () => {
      if (restoringReloadView || !session || maintenanceActive) return;
      if (pendingReloadView?.user === session.user.id) return;
      const view = ["selection", "collection", "all-collection", "probabilities", "verse", "trade-page", "command-page"]
        .find(id => $(id) && !$(id).hidden);
      if (!view) return;
      const state = {
        user: session.user.id, build: window.CARD_BUILD, at:Date.now(), view, game, family: aipriFamily,
        page, pageSize, scroll: window.scrollY,
        controls: ["card-sort", "verse-sort"].map(id => [id, $(id)?.value]),
        verse: window.CARD_VERSE?.reloadState(),
        archive: window.CARD_ALL?.reloadState(),
        trade: window.CARD_TRADE?.reloadState(),
      };
      try { sessionStorage.setItem(reloadViewKey, JSON.stringify(state)); } catch {}
    });
    async function restoreReloadView() {
      if (restoringReloadView) return;
      let saved = pendingReloadView;
      try { saved ||= JSON.parse(sessionStorage.getItem(reloadViewKey) || "null"); } catch { clearReloadView(); return; }
      // Older update notices used location.replace(), which is a navigation.
      // Accept that one-time transition only on the same path and target build.
      let updateNavigation = false;
      try {
        const target = new URL(location.href), previous = new URL(document.referrer);
        updateNavigation = performance.getEntriesByType("navigation")[0]?.type === "navigate" &&
          target.searchParams.get("_build") === window.CARD_BUILD &&
          previous.origin === target.origin && previous.pathname === target.pathname &&
          previous.searchParams.get("_build") !== target.searchParams.get("_build") &&
          (!saved?.build || saved.build !== window.CARD_BUILD);
      } catch {}
      if (performance.getEntriesByType("navigation")[0]?.type !== "reload" && !updateNavigation ||
          !saved || saved.user !== session?.user.id || maintenanceActive ||
          callbackPending || authResultShowing || recovering) { clearReloadView(); return; }
      if (!reloadViews.includes(saved.view) || saved.at !== undefined &&
          (!Number.isFinite(saved.at) || Date.now()-saved.at < 0 || Date.now()-saved.at > 1800000)) { clearReloadView(); return; }
      pendingReloadView = saved;
      reloadRestoreAttempts++;
      const user = session.user.id;
      restoringReloadView = true;
      try {
        if (["おねがい", "ひみつ"].includes(saved.family)) aipriFamily = saved.family;
        if (saved.view === "all-collection") {
          await loadModule("aikatsu-all.js");
          if (session?.user.id !== user || maintenanceActive || pendingReloadView !== saved) return;
          await window.CARD_ALL.restoreReloadState(saved.archive);
        } else if (saved.view === "verse") {
          await requireShareVerse();
          if (session?.user.id !== user || maintenanceActive || pendingReloadView !== saved) return;
          await window.CARD_VERSE.restoreReloadState(saved.verse);
        } else if (saved.view === "trade-page" && saved.trade?.kind === "coordinate") {
          await requireShareVerse();
          if (session?.user.id !== user || maintenanceActive || pendingReloadView !== saved) return;
          await window.CARD_VERSE.restoreReloadState(saved.verse);
          await window.CARD_TRADE.open();
        } else if (saved.view === "command-page") {
          await loadModule("settings-commands.js");
          if (session?.user.id !== user || maintenanceActive || pendingReloadView !== saved) return;
          document.querySelector(".command-entry")?.click();
        } else if (["collection", "probabilities", "trade-page"].includes(saved.view) &&
                   ["aikatsu", "aipri"].includes(saved.game)) {
          chooseGame(saved.game);
          pageSize = [20, 50, 100, "all"].includes(saved.pageSize) ? saved.pageSize : pageSize;
          page = Number.isSafeInteger(saved.page) && saved.page > 0 ? saved.page : 1;
          render();
          if (saved.view === "probabilities") openProbabilities();
          if (saved.view === "trade-page") await window.CARD_TRADE?.open();
        }
        if (session?.user.id !== user || maintenanceActive || pendingReloadView !== saved) return;
        for (const [id, value] of saved.controls || []) {
          const input = $(id);
          if (["card-sort", "verse-sort"].includes(id) &&
              input?.options && [...input.options].some(option => option.value === value)) {
            input.value = value;
          }
        }
        if (saved.view === "collection") render();
        if (saved.view === "verse") window.CARD_VERSE.renderReloadState(saved.verse);
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (session?.user.id !== user || maintenanceActive || pendingReloadView !== saved) return;
        window.scrollTo({top: Number.isFinite(saved.scroll) ? Math.max(0, saved.scroll) : 0, behavior: "instant"});
        clearReloadView();
      } catch {
        if (pendingReloadView !== saved) return;
        if (session?.user.id === user && !maintenanceActive) {
          screen("selection");
          toast("前の画面を開けませんでした。通信が復旧すると再確認します。再読み込みでもやり直せます。", "error");
        } else clearReloadView();
      } finally {
        restoringReloadView = false;
      }
    }

    document.addEventListener("click", event => {
      if (pendingReloadView && event.isTrusted && event.target?.closest?.("button,a,input,select")) clearReloadView();
    }, true);
    function retryReloadView() {
      if (!pendingReloadView || restoringReloadView || reloadRestoreAttempts >= 3 || document.hidden || navigator.onLine === false || !$("selection") || $("selection").hidden) return;
      if (pendingReloadView.user !== session?.user.id) return clearReloadView();
      void restoreReloadView();
    }
    window.addEventListener("online", retryReloadView);
    document.addEventListener("visibilitychange", retryReloadView);
    document.addEventListener("card-album-session-changed", () => {
      if (pendingReloadView && pendingReloadView.user !== session?.user.id) clearReloadView();
    });
    document.addEventListener("card-album-view-changed", () => {
      if (pendingReloadView && !restoringReloadView && $("selection")?.hidden) clearReloadView();
    });
    const startupPanel = document.createElement("div");
    startupPanel.id = "startup-retry-panel";
    startupPanel.hidden = true;
    startupPanel.innerHTML = '<p role="status" aria-live="polite"></p><button type="button">再試行</button>';
    $("auth-message").before(startupPanel);
    const startupText = startupPanel.querySelector("p"), startupButton = startupPanel.querySelector("button");
    function showStartupRetry(message, busy = false) {
      startupPanel.hidden = !message;
      startupText.textContent = message;
      startupButton.disabled = busy;
      startupButton.textContent = busy ? "接続を確認中…" : "再試行";
    }
    function scheduleStartupRetry() {
      clearTimeout(startupRetryTimer);
      if (startupReady || document.hidden || navigator.onLine === false) return;
      startupRetryTimer = setTimeout(() => {
        if (!document.hidden && navigator.onLine !== false) void runNormalStartup();
      }, Math.max(1000, startupRetryAt - Date.now()));
    }
    function clearStartupRetry() {
      clearTimeout(startupRetryTimer);
      startupFailures = 0;
      startupRetryAt = 0;
      showStartupRetry("");
    }
    function readStartupSession(client) {
      let read = startupSessionRead;
      if (!read || read.client !== client) {
        read = {client, promise:null};
        const entry = read;
        read.promise = Promise.resolve().then(() => client.auth.getSession()).finally(() => {
          if (startupSessionRead === entry) startupSessionRead = null;
        });
        startupSessionRead = read;
      }
      // A slow SDK session lock must not leave the startup UI spinning forever.
      // Keep the underlying read single-flight even after the UI deadline.
      let timer;
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(Error("ログイン状態の確認に時間がかかっています。"), {name:"TimeoutError"})), 25000);
      });
      return Promise.race([read.promise, deadline]).finally(() => clearTimeout(timer));
    }
    async function openRegistrationTarget() {
      const target = registrationTarget;
      if (!target || !normalStartup || maintenanceActive || callbackPending || authResultShowing || recovering) return false;
      if (!session) {
        // Called only after the normal startup read definitively resolved no session.
        registrationTarget = null;
        const url = new URL(siteBase);
        url.searchParams.set("view", "browse");
        url.searchParams.set("type", target.type);
        url.searchParams.set("q", target.query);
        location.replace(url.href);
        return true;
      }
      const user = session.user.id;
      const consume = () => {
        if (registrationTarget !== target) return;
        registrationTarget = null;
        const url = new URL(location.href);
        url.searchParams.delete("registrationType");
        url.searchParams.delete("registrationQuery");
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
        clearReloadView();
      };
      const stillOpening = () => registrationTarget === target && session?.user.id === user &&
        !maintenanceActive && !$("selection").hidden;
      if ($("selection").hidden) {
        consume(); // The visitor has already navigated manually.
      } else {
        if (target.type.startsWith("verse-")) {
          const verse = await requireShareVerse();
          if (!stillOpening()) { consume(); return true; }
          const family = target.type.slice(6);
          game = family === "primagi" ? "primagi" : "aipri";
          if (family !== "primagi") aipriFamily = family === "himitsu" ? "ひみつ" : "おねがい";
          await verse.open(family, {query: target.query, latest: false});
        } else if (target.type.startsWith("all-")) {
          await loadModule("aikatsu-all.js");
          if (!stillOpening()) { consume(); return true; }
          await window.CARD_ALL.openSystem(target.type.slice(4), {query: target.query});
        } else {
          if (target.type !== "aikatsu") aipriFamily = target.type === "himitsu" ? "ひみつ" : "おねがい";
          chooseGame(target.type === "aikatsu" ? "aikatsu" : "aipri", {query: target.query});
        }
        consume();
      }
      return true;
    }
    function runNormalStartup(force = false) {
      if (!normalStartup || startupReady) return Promise.resolve(true);
      if (startupFlight) return startupFlight;
      if (document.hidden || navigator.onLine === false) {
        showStartupRetry("通信が復旧すると、自動で接続を確認します。");
        finishAuthCheck();
        return Promise.resolve(false);
      }
      if (!force && Date.now() < startupRetryAt) {
        scheduleStartupRetry();
        return Promise.resolve(false);
      }
      clearTimeout(startupRetryTimer);
      showStartupRetry("ログイン状態と利用状況を確認しています。", true);
      let succeeded = false;
      const pending = Promise.resolve().then(async () => {
        if (!db) configureAlbumAuth();
        const client = db;
        const status = await window.CARD_MAINTENANCE.check({ force });
        if (startupReady) { succeeded = true; return true; }
        if (db !== client) return false;
        if (status.maintenance) {
          startupReady = succeeded = true;
          clearStartupRetry();
          return true;
        }
        const { data, error } = await readStartupSession(client);
        if (startupReady) { succeeded = true; return true; }
        if (db !== client || maintenanceActive) return false;
        let next = data?.session || null;
        if (error) {
          // Only a definitively absent/expired session may become logged
          // out; transient refresh failures never clear the saved credentials.
          if (!storedAlbumSession(albumAuthOptions) &&
              (terminalRefreshCodes.has(error.code) || error.name === "AuthSessionMissingError")) next = null;
          else throw error;
        }
        if (!error && !next && storedAlbumSession(albumAuthOptions)?.refresh_token)
          throw Object.assign(Error("ログイン状態を確認中です。"), {name:"TimeoutError"});
        // Permit later auth events before the optional personal reads settle.
        // The synchronous portion of authChanged installs the confirmed session.
        startupReady = succeeded = true;
        clearStartupRetry();
        const catalogStartup = Promise.resolve().then(() => fetchCatalog()).catch(error => {
          window.CARD_DIAGNOSTICS?.report(error, {operation:"runtime",stage:"runtime"});
          return false;
        });
        const applied = authChanged("INITIAL_SESSION", next);
        await applied;
        if (db !== client || maintenanceActive) return true;
        if (!session && registrationTarget && await openRegistrationTarget()) return true;
        // Card catalog and restoring the previous view are not prerequisites
        // of authentication. A failure here cannot turn login into startup failure.
        void Promise.resolve().then(async () => {
          await catalogStartup;
          if (!session || db !== client || maintenanceActive) return;
          if (registrationTarget && await openRegistrationTarget()) return;
          if (startupProbabilityRoute) {
            chooseGame(startupProbabilityRoute === "aikatsu" ? "aikatsu" : "aipri");
            if (startupProbabilityRoute !== "aikatsu")
              chooseFamily(startupProbabilityRoute === "onegai" ? "おねがい" : "ひみつ");
            openProbabilities();
          }
          await restoreReloadView();
        }).catch(error => window.CARD_DIAGNOSTICS?.report(error, {operation:"runtime",stage:"runtime"}));
        return true;
      }).catch(error => {
        if (succeeded || startupReady) {
          // Do not report a successful initialization when critical UI setup threw.
          window.CARD_DIAGNOSTICS?.report(error, {operation:"runtime",stage:"runtime"});
          showStartupRetry("画面の初期化を完了できませんでした。ページを再読み込みしてください。");
          startupButton.textContent="再読み込み";
          startupButton.onclick=()=>location.reload();
          window.CARD_SYSTEM_NOTICE?.show({id:"startup-ui-error",title:"画面の初期化を完了できませんでした",message:"ページを再読み込みしてください。",reload:true,priority:2});
          return false;
        }
        startupFailures = Math.min(startupFailures + 1, 5);
        startupRetryAt = Date.now() + Math.min(120000, 15000 * 2 ** (startupFailures - 1));
        const detail = translatedError(error);
        showStartupRetry("接続を確認できませんでした。通信が復旧すると自動で再試行します。" +
          (detail ? " " + detail : ""));
        return false;
      }).finally(() => {
        if (startupFlight === pending) startupFlight = null;
        finishAuthCheck();
        if (!succeeded && !startupReady) {
          if (startupButton.disabled) showStartupRetry("接続を再確認します。");
          scheduleStartupRetry();
        }
      });
      startupFlight = pending;
      return pending;
    }
    startupButton.onclick = () => void runNormalStartup(true);
    function resumeNormalStartup() {
      if (!normalStartup || startupReady || document.hidden || navigator.onLine === false) return;
      void runNormalStartup(true);
    }
    window.addEventListener("online", resumeNormalStartup);
    window.addEventListener("pageshow", event => { if (event.persisted) resumeNormalStartup(); });
    document.addEventListener("visibilitychange", resumeNormalStartup);
    async function init() {
      try {
        // Decorative cached catalog data cannot block initial authentication.
        try {
          loadInitialCatalog();
          if (!invitationPage) buildMarquee();
        } catch (error) {
          window.CARD_DIAGNOSTICS?.report(error, {operation:"runtime",stage:"runtime"});
        }
        if (normalStartup) {
          await runNormalStartup();
          return;
        }
        configureAlbumAuth();
        const catalogStartup = invitationPage ? null : fetchCatalog().catch(error => {
          window.CARD_DIAGNOSTICS?.report(error, {operation:"runtime",stage:"runtime"});
          return false;
        });
        await window.CARD_MAINTENANCE.check();
        if (invitationPage) {
          const { data, error } = await db.auth.getSession();
          if (error) throw error;
          await startInvitationRegistration(data.session);
          return;
        }
        if (callbackError) {
          authResult(
            false,
            /expired|otp_expired|invalid/i.test(callbackError)
              ? "確認リンクの有効期限が切れているか、すでに使用されています。確認済みの場合はログインしてください。未確認の場合は確認メールを再送してください。"
              : "確認リンクを利用できませんでした。ログイン画面から確認メールを再送してください。",
          );
        }
        if (callbackQuery.has("token_hash") && !callbackError) {
          const type = callbackType;
          if (!["signup", "email", "recovery"].includes(type))
            throw Error("確認リンクの種類が正しくありません");
          const verified = await db.auth.verifyOtp({
            token_hash: callbackQuery.get("token_hash"),
            type,
          });
          if (verified.error) throw verified.error;
        }
        const { data, error } = await db.auth.getSession();
        if (error) throw error;
        await authChanged("INITIAL_SESSION", data.session);
        if (!callbackError && confirmationCallback) {
          const checked = await db.auth.getUser();
          if (checked.error) throw checked.error;
          if (!checked.data.user?.email_confirmed_at)
            throw Error("メールの確認が完了していません");
          authResult(
            true,
            "メールアドレスの確認が完了しました。カードアルバムを使い始められます。",
          );
        }
        if (session && startupProbabilityRoute) {
          await catalogStartup;
          if (!session) return;
          chooseGame(
            startupProbabilityRoute === "aikatsu" ? "aikatsu" : "aipri",
          );
          if (startupProbabilityRoute !== "aikatsu")
            chooseFamily(
              startupProbabilityRoute === "onegai" ? "おねがい" : "ひみつ",
            );
          openProbabilities();
        }
        if (session && !confirmationCallback && !callbackError) {
          await catalogStartup;
          await restoreReloadView();
        }
      } catch (e) {
        if (invitationPage) {
          invitationEnded = true;
          $("signup-registration-status").hidden = false;
          setSignupRegistrationStatus("招待登録を開始できませんでした。" + translatedError(e));
        } else if (confirmationCallback || callbackError)
          authResult(
            false,
            "確認を完了できませんでした。" +
              translatedError(e) +
              " ログインできない場合は確認メールを再送してください。",
          );
        else
          $("auth-message").textContent =
            "初期化できませんでした。" + translatedError(e);
      } finally {
        finishAuthCheck();
      }
    }
    $("auth-result-next").onclick = () => {
      authResultShowing = false;
      if (session) screen("selection");
      else {
        authMode("login");
        screen("auth");
      }
    };
    document
      .querySelectorAll("[data-family]")
      .forEach((b) => (b.onclick = () => chooseFamily(b.dataset.family)));
    $("resend").onclick = async () => {
      const email = pendingSignupEmail;
      if (!email) {
        $("auth-message").textContent =
          "新規登録手続きをしてから再送してください。";
        return;
      }
      if (!db || $("resend").disabled) return;
      const client = db;
      const key = window.CARD_DB.key;
      $("resend").disabled = true;
      try {
        const captcha = await window.CARD_CAPTCHA.options(key, $("resend"));
        if (client !== db || pendingSignupEmail !== email) return;
        const { error } = await client.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: authRedirect("confirm"), ...captcha },
        });
        if (error) throw error;
        $("auth-message").textContent = "確認メールを再送しました。最新のメール内のリンクを開いてください。";
      } catch (error) {
        $("auth-message").textContent = translatedError(error);
      } finally {
        $("resend").disabled = false;
      }
    };
    $("login-tab").onclick = () => authMode("login");
    $("signup-tab").onclick = () => authMode("signup");
    function validAlbumID(value) {
      try {
        window.CARD_DB.parse(value);
        return true;
      } catch {
        return false;
      }
    }
    function validateAuthForm() {
      const identifier = $("email").value.trim();
      const isEmail = identifier.includes("@");
      const emailError = !identifier
        ? "アルバムIDを入力してください。"
        : isEmail
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)
            ? ""
            : "メールアドレスの形式を確認してください。"
          : !validAlbumID(identifier)
            ? "アルバムIDを確認してください。"
            : "";
      const passwordError = !$("password").value
        ? "パスワードを入力してください。"
        : $("password").value.length < 8
          ? "パスワードは8文字以上で入力してください。"
          : "";
      for (const [id, message] of [
        ["email", emailError],
        ["password", passwordError],
      ]) {
        $(id + "-error").textContent = message;
        $(id + "-error").hidden = !message;
        $(id).setAttribute("aria-invalid", String(!!message));
      }
      if (emailError || passwordError) {
        $(emailError ? "email" : "password").focus();
        return false;
      }
      return true;
    }
    for (const id of ["nickname", "email", "password"])
      $(id).addEventListener("input", () => {
        $(id + "-error").hidden = true;
        $(id).removeAttribute("aria-invalid");
      });
    async function albumAuth(body) {
      if ((await window.CARD_MAINTENANCE.check()).maintenance)
        throw Error("ただ今メンテナンス中です。");
      if (body.action === "login" || body.action === "legacy") {
        let email;
        if (body.action === "legacy")
          email = String(body.email || "")
            .trim()
            .toLowerCase();
        else {
          const { data, error } = await db.rpc("card_album_login_identifier", {
            p_id: body.album_id,
            p_password: body.password,
          });
          if (error) throw error;
          if (data === "__CARD_ALBUM_DELETED__") {
            $("auth-message").style.whiteSpace = "pre-line";
            throw Error(
              "このアルバムは削除されています\n新規登録より新しいアルバムを作成してください",
            );
          }
          if (typeof data !== "string" || !data.includes("@"))
            throw Error("IDまたはパスワードが異なります。");
          email = data;
        }
        const loginClient = db;
        const captcha = await window.CARD_CAPTCHA.options(window.CARD_DB.key, $("auth-submit"));
        if (db !== loginClient) throw Error("ログイン画面を再度開いてください。");
        const { data, error } = await loginClient.auth.signInWithPassword({
          email,
          password: body.password,
          options: captcha,
        });
        if (error) throw error;
        if (
          !data.session?.access_token ||
          !data.user?.id ||
          data.session.user?.id !== data.user.id ||
          db !== loginClient
        )
          throw Error(
            "ログイン状態を確認できませんでした。もう一度お試しください。",
          );
        // Auth has already verified the session, while the deferred UI callback
        // may not have run yet. Resolve only this authenticated user's ID via RPC.
        const identity = await loginClient.rpc("card_album_my_id");
        if (identity.error) throw identity.error;
        if (
          typeof identity.data !== "string" ||
          !identity.data ||
          (body.action === "login" && identity.data !== body.album_id)
        )
          throw Error("アルバムIDを確認できませんでした。");
        const current = await loginClient.auth.getSession();
        if (
          current.error ||
          db !== loginClient ||
          current.data.session?.user?.id !== data.user.id
        )
          throw Error(
            "ログイン状態を確認できませんでした。もう一度お試しください。",
          );
        return { album_id: identity.data, session: current.data.session };
      }
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(body.reservation_token),
      );
      const reservationHash = [...new Uint8Array(bytes)]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const signupClient = db;
      const captcha = await window.CARD_CAPTCHA.options(window.CARD_DB.key, $("album-create"));
      if (db !== signupClient || signupReservation?.reservation_token !== body.reservation_token)
        throw Error("新規登録画面を再度開いてください。");
      const { data, error } = await signupClient.auth.signUp({
        email: body.album_id.toLowerCase() + "@album.card-album.invalid",
        password: body.password,
        options: {
          ...captcha,
          data: {
            nickname: body.nickname,
            album_registration_hash: reservationHash,
            personal_info_ack: body.personal_info_ack,
          },
        },
      });
      if (error) throw error;
      if (!data.session)
        throw Error(
          "登録を完了できませんでした。時間をおいて再度お試しください。改善しない場合はお問い合わせください。",
        );
      return { album_id: body.album_id, session: data.session };
    }
    async function applyAlbumSession(result) {
      await authChanged("SIGNED_IN", result.session);
      if (session?.user?.id !== result.session.user.id) return;
      albumIdentity = result.album_id;
      renderOwnerAlbumId();
      renderAlbumOwnerSummary();
      if (registrationTarget && normalStartup && !maintenanceActive) {
        try { await fetchCatalog(); await openRegistrationTarget(); }
        catch (error) { toast(error, "error"); }
      }
    }
    $("auth-form").onsubmit = async (event) => {
      event.preventDefault();
      if (!db || $("auth-submit").disabled || !validateAuthForm()) return;
      const password = $("password").value;
      const identifier = $("email").value.normalize("NFKC").trim();
      const remember = $("remember-session").checked;
      $("auth-submit").disabled = true;
      $("auth-message").textContent = "";
      try {
        // An explicit login may supersede a failed saved-session read, but
        // never bypasses the authoritative maintenance check.
        if (normalStartup && !startupReady) {
          const status = await window.CARD_MAINTENANCE.check({force:true});
          if (status.maintenance || maintenanceActive || session) return;
          startupReady = true;
          clearStartupRetry();
        }
        const target = identifier.includes("@")
          ? "main"
          : window.CARD_DB.parse(identifier).database.key;
        if (target !== window.CARD_DB.key) {
          if ((await window.CARD_MAINTENANCE.check()).maintenance)
            throw Error("ただ今メンテナンス中です。");
          await window.CARD_DB.signIn(identifier, password, {
            remember,
            captchaAnchor: $("auth-submit"),
          });
          $("password").value = "";
          window.CARD_DB.navigate(target);
          return;
        }
        albumSessionStorage.choose(remember);
        if (remember !== albumRememberSession) configureAlbumAuth(remember);
        const result = await albumAuth({
          action: identifier.includes("@") ? "legacy" : "login",
          album_id: identifier.includes("@")
            ? ""
            : window.CARD_DB.parse(identifier).id,
          email: identifier,
          password,
        });
        await applyAlbumSession(result);
        $("password").value = "";
      } catch (error) {
        $("auth-message").textContent = translatedError(error);
      } finally {
        $("auth-submit").disabled = false;
      }
    };
    function updateLoginIdentifier() {
      const isEmail = $("email").value.includes("@");
      $("forgot").hidden = invitationPage || mode !== "login";
      $("resend").hidden =
        invitationPage || mode !== "login" || !isEmail || !pendingSignupEmail;
    }
    $("email").addEventListener("input", updateLoginIdentifier);
    function renderSignupStep(step) {
      resetPasswordVisibility();
      signupStep = step;
      $("signup-id-step").hidden = step !== "id";
      $("signup-password-form").hidden = step !== "password";
      $("signup-nickname-form").hidden = step !== "nickname";
      document
        .querySelectorAll("[data-signup-marker]")
        .forEach((el) =>
          el.classList.toggle("active", el.dataset.signupMarker === step),
        );
      renderSignupRegistrationAvailability();
      $("signup-password-start").hidden = !signupReservation;
      $("issued-id-panel").hidden = !signupReservation;
      $("issued-album-id").textContent = window.CARD_DB.display(
        signupReservation?.album_id,
      );
      $("signup-password-start").disabled = !signupReservation || signupBusy;
      document
        .querySelectorAll(".signup-id-reference")
        .forEach(
          (el) =>
            (el.textContent =
              "アルバムID：" +
              window.CARD_DB.display(signupReservation?.album_id)),
        );
      $("signup-message").textContent = "";
    }
    async function copyAlbumID(id, button) {
      if (!id) return;
      try {
        await navigator.clipboard.writeText(window.CARD_DB.display(id));
        window.CARD_UI_MOTION?.copied(button);
        toast("アルバムIDをコピーしました");
      } catch {
        toast("コピーできませんでした。表示されたIDを保存してください。");
      }
    }
    $("issue-album-id").onclick = async () => {
      if (
        !db ||
        session ||
        signupBusy ||
        signupIssueFlight ||
        invitationPage ||
        signupIssueState !== "unissued"
      )
        return;
      signupBusy = signupIssueBusy = true;
      $("signup-message").textContent = "";
      renderSignupRegistrationAvailability();
      try {
        const before = await readSignupReservation();
        applySignupIssueState(before);
        if (before.state !== "unissued") return;
        await refreshSignupRegistrationStatus({ force: true });
        if (signupRegistrationAllowed !== true || window.CARD_DB.isNavigating())
          return;
        if ((await window.CARD_MAINTENANCE.check()).maintenance)
          throw Error("ただ今メンテナンス中です。");
        const result = await signupIssueRPC(true);
        applySignupIssueState(result);
        if (result.error) {
          if (result.capacity_limited)
            await refreshSignupRegistrationStatus({ force: true });
          if (signupRegistrationAllowed !== false)
            $("signup-message").textContent = result.error;
        }
      } catch (error) {
        // A timeout does not tell us whether the database committed. Read by the same key.
        // Until a successful check, do not offer another issuance attempt.
        signupIssueState = "unavailable";
        try {
          applySignupIssueState(await readSignupReservation());
        } catch {}
        if (signupIssueState === "unavailable")
          $("signup-message").textContent = "発行状況を確認できませんでした。通信復旧後に発行状況をご確認ください。";
        else if (signupIssueState === "unissued")
          $("signup-message").textContent = window.CARD_ERROR.message(error);
      } finally {
        signupBusy = signupIssueBusy = false;
        renderSignupRegistrationAvailability();
        $("signup-password-start").disabled = !signupReservation;
      }
    };
    $("album-id-copy").onclick = () => copyAlbumID(signupReservation?.album_id, $("album-id-copy"));
    $("signup-password-start").onclick = () => {
      if (signupReservation) renderSignupStep("password");
    };
    $("signup-back-id")?.remove();

    $("signup-password-form").onsubmit = (event) => {
      event.preventDefault();
      const password = $("signup-password").value,
        confirm = $("signup-password-confirm").value;
      const error =
        password.length < 8 || password.length > 128
          ? "パスワードを8〜128文字で入力してください。"
          : password !== confirm
            ? "パスワードが一致していません。"
            : "";
      $("signup-password-error").textContent = error;
      $("signup-password-error").hidden = !error;
      if (!error) renderSignupStep("nickname");
    };
    $("signup-terms-ack").addEventListener("change", () => {
      if ($("signup-terms-ack").checked) {
        $("signup-terms-error").hidden = true;
        $("signup-terms-error").textContent = "";
      }
    });
    $("signup-nickname-form").onsubmit = async (event) => {
      event.preventDefault();
      if (!db || signupBusy || !signupReservation) return;
      const nick = $("nickname").value.trim();
      const error =
        [...nick].length < 2 || [...nick].length > 8
          ? "ニックネームを2〜8文字で入力してください。"
          : /@|https?:\/\/|(?:\d[\s-]*){7,}/i.test(nick) ||
              !$("nickname-privacy-ack").checked
            ? "個人情報を含まないことを確認してください。"
            : "";
      $("nickname-error").textContent = error;
      $("nickname-error").hidden = !error;
      if (error) return;
      const termsAccepted = $("signup-terms-ack").checked;
      $("signup-terms-error").textContent = termsAccepted ? "" : "利用規約を確認し、同意してください。";
      $("signup-terms-error").hidden = termsAccepted;
      if (!termsAccepted) {
        $("signup-terms-ack").focus({ preventScroll: true });
        return;
      }
      signupBusy = true;
      $("album-create").disabled = true;
      authResultShowing = true;
      try {
        if (!invitationPage) {
          await refreshSignupRegistrationStatus({ force: true });
          if (
            signupRegistrationAllowed !== true &&
            !(signupCapacityLimited && !signupCapacityFetchFailed)
          ) {
            authResultShowing = false;
            if (!signupCapacityLimited)
              $("signup-message").textContent = signupRegistrationMessage;
            return;
          }
        }
        const result = await albumAuth({
          action: "create",
          album_id: signupReservation.album_id,
          reservation_token: signupReservation.reservation_token,
          password: $("signup-password").value,
          nickname: nick,
          personal_info_ack: true,
        });
        await applyAlbumSession(result);
        if (!invitationPage) {
          try {
            localStorage.removeItem(signupIssueStorageKey);
          } catch {}
          signupIssueState = "unknown";
        }
        signupReservation = null;
        if (invitationPage) {
          invitationPage = false;
          invitationEnded = true;
          const url = new URL(location.href);
          url.searchParams.delete("view");
          history.replaceState(null, "", url.pathname + url.search);
          $("login-tab").parentElement.hidden = false;
          $("invitation-notice")?.remove();
          document.body.classList.remove("invitation-route");
          document.title = "カードアルバム";
          document.querySelector(".wordmark").setAttribute("href", "./");
          document
            .querySelector(".wordmark")
            .setAttribute("aria-label", "カードアルバムのトップへ");
          document.querySelector('[data-signup-marker="id"]').textContent =
            "ID発行";
          $("guest-browse-link").hidden =
            !!session || window.CARD_GUEST_ACCESS?.enabled !== true;
          document.querySelector(".id-expiry-note").textContent =
            "このままパスワード設定に進んでください。このページを離れると登録手続きを引き継げません。戻った際はIDを発行し直してください。";
          $("auth-normal-panel").querySelector("h2").textContent =
            "カードアルバムへようこそ";
        }
        try {
          localStorage.removeItem("card-album-id-reservation");
        } catch {}
        $("signup-password").value = $("signup-password-confirm").value = "";
        authResult(
          true,
          "アルバムIDを保存してください。\nこれからは、保存したIDとパスワードでログインできます。",
        );
        $("auth-result-title").textContent =
          nick + "のアルバムを作成しました！";
        $("auth-result-album-id").textContent = window.CARD_DB.display(
          result.album_id,
        );
        $("auth-result-album-id").hidden = false;
        $("auth-result-retention").hidden = false;
        $("auth-result-next").textContent = "アルバムを開く";
      } catch (error) {
        authResultShowing = false;
        if (!invitationPage)
          await refreshSignupRegistrationStatus({ force: true });
        $("signup-message").textContent = signupCapacityLimited
          ? ""
          : window.CARD_ERROR.message(error);
      } finally {
        signupBusy = false;
        $("album-create").disabled = false;
        renderSignupRegistrationAvailability();
      }
    };
    let albumIdentityRequest = null;
    function loadAlbumIdentity() {
      const uid = session?.user.id;
      if (!uid || albumIdentity) return Promise.resolve();
      if (albumIdentityRequest?.uid === uid)
        return albumIdentityRequest.promise;
      const request = { uid, promise: null };
      request.promise = readAlbumIdentity().finally(() => {
        if (albumIdentityRequest === request) albumIdentityRequest = null;
      });
      albumIdentityRequest = request;
      return request.promise;
    }
    async function readAlbumIdentity() {
      const uid = session?.user.id;
      if (!uid) return;
      const identity = await db
        .from("card_album_ids")
        .select("album_id")
        .eq("user_id", uid)
        .maybeSingle();
      const data = identity.data?.album_id,
        error = identity.error;
      if (uid !== session?.user.id) return;
      if (error) {
        $("account-id-message").textContent =
          "アルバムIDの設定を確認できませんでした。時間をおいて再度お試しください。";
        return;
      }
      albumIdentity = data;
      $("account-id-value").textContent = window.CARD_DB.display(data);
      renderOwnerAlbumId();
      renderAlbumOwnerSummary();
    }
    $("account-id-copy").onclick = () => copyAlbumID(albumIdentity, $("account-id-copy"));
    $("forgot").onclick = () => $("id-password-help").showModal();
    $("id-password-help-close").onclick = () => $("id-password-help").close();
    $("password-form").onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await db.auth.updateUser({
        password: $("new-password").value,
      });
      if (error) {
        $("auth-message").textContent = translatedError(error);
        return;
      }
      recovering = false;
      $("password-form").hidden = true;
      $("auth-form").hidden = false;
      $("new-password").value = "";
      if (!callbackPending && !authResultShowing) screen("selection");
      await loadOwnership();
      await loadPersonalMetadata();
      toast("パスワードを変更しました");
    };
    let accountActionBusy = false;
    function setAccountBusy(busy) {
      accountActionBusy = busy;
      for (const button of $("logout-dialog").querySelectorAll("button"))
        button.disabled = busy;

    }
    function accountDeleteView(show) {
      $("logout-normal").hidden = show;
      $("account-delete-panel").hidden = !show;
      $("logout-title").textContent = show
        ? "アカウント情報を削除"
        : "ログアウトしますか？";
      $("account-action-message").textContent = "";
      cancelAccountDeleteHold();
      $("account-delete-confirm").disabled = accountActionBusy;
    }
    function openAccountActionDialog(deleting = false) {
      if (!session || accountActionBusy) return;
      closeMenu();
      setAccountBusy(false);
      accountDeleteView(deleting);
      $("logout-account").textContent =
        session.user.user_metadata?.nickname || session.user.email || "";
      $("account-id-message").textContent = "";
      $("account-id-value").textContent =
        window.CARD_DB.display(albumIdentity) || "確認中…";
      $("account-id-copy").disabled = !albumIdentity;
      $("logout-confirm").textContent = "ログアウト";
      $("logout-scope-description").textContent = "この端末のログインを解除します。保存済みの所持記録は残ります。";
      $("logout-dialog").showModal();
      if (deleting) $("account-delete-back").focus({ preventScroll: true });
      if (!albumIdentity)
        loadAlbumIdentity()
          .catch(() => {
            $("account-id-message").textContent =
              "IDを取得できませんでした。時間をおいてお試しください。";
          })
          .finally(() => {
            $("account-id-copy").disabled = !albumIdentity;
          });
    }
    $("logout").onclick = () => openAccountActionDialog();
    for (const id of ["logout-close", "logout-cancel"])
      $(id).onclick = () => {
        if (!accountActionBusy) $("logout-dialog").close();
      };
    $("logout-dialog").addEventListener("cancel", (event) => {
      if (accountActionBusy) event.preventDefault();
    });
    $("account-delete-open").onclick = () => openAccountActionDialog(true);
    $("account-delete-back").onclick = () => {
      if (!accountActionBusy) $("logout-dialog").close();
    };
    $("logout-confirm").onclick = async () => {
      if (accountActionBusy || !session) return;
      setAccountBusy(true);
      try {
        const logoutSession = session, logoutClient = db, logoutOptions = albumAuthOptions, scope = "local";
        const sameLogoutContext = () => {
          const matches = value => !value || value.user?.id === logoutSession.user.id &&
            value.access_token === logoutSession.access_token;
          return db === logoutClient && albumAuthOptions === logoutOptions &&
            matches(session) && matches(storedAlbumSession(logoutOptions));
        };
        accountPresenceLoggingOut = true;
        await accountPresencePending.catch(() => {});
        if (!sameLogoutContext() || !session)
          throw Error("ログイン状態が変わりました。もう一度お試しください。");
        const { error } = await logoutClient.auth.signOut({ scope });
        if (!sameLogoutContext()) return;
        let localOnly = false;
        if (error) {
          // Verify local removal; do not report uncertain server revocation as success.
          if (storedAlbumSession(logoutOptions)) throw error;
          const checked = await logoutClient.auth.getSession();
          if (!sameLogoutContext()) return;
          if (checked.error || checked.data?.session) throw error;
          localOnly = true;
        } else {
          await recordConfirmedLogout(logoutSession, scope === "global");
          if (!sameLogoutContext()) return;
        }
        if ($("logout-dialog").open) $("logout-dialog").close();
        if (session) await authChanged("SIGNED_OUT", null);
        if (localOnly) toast("この端末のログインを解除しました。サーバー側の解除結果は確認できませんでした。");
      } catch (error) {
        accountPresenceLoggingOut = false;
        accountPresenceSent = accountPresenceRetryAt = accountPresenceFailures = 0;
        recordAccountPresence();
        $("account-action-message").textContent = translatedError(error);
      } finally {
        accountPresenceLoggingOut = false;
        setAccountBusy(false);
      }
    };
    async function deleteOwnAccount(confirmed) {
      if (accountActionBusy || !session || confirmed.user !== session.user.id ||
          confirmed.client !== db || !$("logout-dialog").open || $("account-delete-panel").hidden)
        return;
      setAccountBusy(true);
      $("account-action-message").textContent = "アカウントを削除しています…";
      try {
        const { data, error } = await confirmed.client.rpc("card_album_delete_self", {
          p_confirmation: "DELETE_MY_ACCOUNT",
        });
        if (session?.user.id !== confirmed.user || db !== confirmed.client) return;
        if (error || data !== true)
          throw error || Error("削除できませんでした。");
        authMode("login");
        const loginURL = new URL(location.href);
        if (loginURL.hash === "#signup") {
          loginURL.hash = "";
          history.replaceState(history.state, "", loginURL);
        }
        await confirmed.client.auth.signOut({ scope: "local" }).catch(() => {});
        $("logout-dialog").close();
        await authChanged("SIGNED_OUT", null);
        toast("アカウントを削除しました");
      } catch (error) {
        $("account-action-message").textContent = translatedError(error);
      } finally {
        setAccountBusy(false);
      }
    }
    let accountDeleteHold = null;
    function cancelAccountDeleteHold() {
      if (accountDeleteHold) cancelAnimationFrame(accountDeleteHold.frame);
      accountDeleteHold = null;
      $("account-delete-confirm").style.removeProperty("--delete-hold-progress");
      $("account-delete-confirm").textContent = "5秒長押しして削除";
      $("account-delete-progress").textContent = "";
    }
    function beginAccountDeleteHold(input) {
      if (accountActionBusy || maintenanceActive || $("account-delete-confirm").disabled || accountDeleteHold || !session || !$("logout-dialog").open || $("account-delete-panel").hidden) return;
      const hold = { user:session.user.id, client:db, input, start:performance.now(), frame:0, seconds:null };
      accountDeleteHold = hold;
      const advance = () => {
        if (accountDeleteHold !== hold) return;
        if (!session || session.user.id !== hold.user || db !== hold.client || document.hidden ||
            !$("logout-dialog").open || $("account-delete-panel").hidden || accountActionBusy) {
          cancelAccountDeleteHold(); return;
        }
        const elapsed = performance.now() - hold.start;
        $("account-delete-confirm").style.setProperty("--delete-hold-progress", String(Math.min(1, elapsed / 5000)));
        const seconds = Math.max(0, Math.ceil((5000 - elapsed) / 1000));
        if (seconds !== hold.seconds) {
          hold.seconds = seconds;
          $("account-delete-progress").textContent = "削除まであと" + seconds + "秒。離すと中止します。";
        }
        if (elapsed >= 5000) {
          cancelAccountDeleteHold();
          void deleteOwnAccount(hold);
          return;
        }
        hold.frame = requestAnimationFrame(advance);
      };
      advance();
    }
    const deleteHoldButton = $("account-delete-confirm");
    deleteHoldButton.onclick = event => event.preventDefault();
    deleteHoldButton.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      deleteHoldButton.setPointerCapture?.(event.pointerId);
      beginAccountDeleteHold(event.pointerId);
    });
    deleteHoldButton.addEventListener("pointermove", event => {
      if (accountDeleteHold?.input !== event.pointerId) return;
      const rect = deleteHoldButton.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) cancelAccountDeleteHold();
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture", "blur"])
      deleteHoldButton.addEventListener(event, cancelAccountDeleteHold);
    deleteHoldButton.addEventListener("keydown", event => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (!event.repeat) beginAccountDeleteHold(event.key);
    });
    deleteHoldButton.addEventListener("keyup", event => {
      if (event.key === " " || event.key === "Enter") { event.preventDefault(); cancelAccountDeleteHold(); }
    });
    $("logout-dialog").addEventListener("close", cancelAccountDeleteHold);
    document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAccountDeleteHold(); });
    window.addEventListener("blur", cancelAccountDeleteHold);
    document
      .querySelectorAll("[data-game]")
      .forEach((b) => (b.onclick = () => chooseGameFromButton(b)));
    document.querySelectorAll("[data-top-verse]").forEach(button => {
      button.onclick = async () => {
        if (!session || maintenanceActive || button.disabled) return;
        const user = session.user.id;
        button.disabled = true;
        try {
          const verse = await requireShareVerse();
          if (session?.user.id !== user || maintenanceActive) return;
          const target = button.dataset.topVerse;
          game = target === "primagi" ? "primagi" : "aipri";
          if (target !== "primagi") aipriFamily = "おねがい";
          await verse.open(target);
        } catch (error) {
          toast(error, "error");
        } finally {
          button.disabled = false;
        }
      };
    });
    $("filters").onchange = (e) => {
      if (e.target.matches("[data-duplicate-filter]")) {
        duplicateFilter = e.target.value === "only";
        page = 1;
        render();
        return;
      }
      if (e.target.matches("[data-favorite-filter]")) {
        favoriteFilter = e.target.value === "only";
        page = 1;
        render();
        return;
      }
      if (e.target.dataset.filter) {
        const key = e.target.dataset.filter;
        filters[key] = e.target.value;
        if (key === "series") refreshCardSeriesOptions();
        page = 1;
        render();
      }
    };
    $("filters").onclick = (e) => {
      if (e.target.closest("[data-clear-duplicates]")) {
        duplicateFilter = false;
        page = 1;
        fillFilters();
        render();
        return;
      }
      if (e.target.closest("[data-clear-favorites]")) {
        favoriteFilter = false;
        page = 1;
        fillFilters();
        render();
        return;
      }
      const button = e.target.closest("[data-clear-filter]");
      if (!button) return;
      delete filters[button.dataset.clearFilter];
      page = 1;
      fillFilters();
      render();
    };
    $("active-filters").onclick = (event) => {
      const button = event.target.closest("[data-remove-condition]");
      if (!button) return;
      const key = button.dataset.removeCondition;
      if (key === "query") $("query").value = "";
      else if (key === "ownership") ownershipFilter = "all";
      else if (key === "favorites") favoriteFilter = false;
      else if (key === "duplicates") duplicateFilter = false;
      else if (key === "trade") window.CARD_TRADE?.clear("card");
      else if (key === "qr") window.CARD_QR?.clear("card");
      else delete filters[key];
      page = 1;
      fillFilters();
      render();
    };
    $("clear-query").onclick = () => {
      $("query").value = "";
      page = 1;
      render();
    };
    $("progress-details").onclick = () => {
      const expanded = !(
        revealStates.get($("series-progress"))?.expanded ??
        !$("series-progress").hidden
      );
      $("progress-details").setAttribute("aria-expanded", String(expanded));
      $("progress-details").innerHTML =
        '<span class="progress-chevron" aria-hidden="true"></span>';
      $("progress-details").setAttribute(
        "aria-label",
        expanded ? "弾ごとの取得率を閉じる" : "弾ごとの取得率を表示",
      );
      if (expanded) renderSeriesProgress();
      animateReveal($("series-progress"), expanded);
    };
    $("query").oninput = () => {
      page = 1;
      render();
    };
    document.querySelectorAll("[data-owned]").forEach(
      (b) =>
        (b.onclick = () => {
          ownershipFilter = b.dataset.owned;
          page = 1;
          render();
        }),
    );
    $("reset").onclick = () => {
      filters = {};
      ownershipFilter = "all";
      favoriteFilter = duplicateFilter = false;
      window.CARD_TRADE?.clear("card");
      $("query").value = "";
      page = 1;
      fillFilters();
      render();
    };
    $("cards").addEventListener(
      "load",
      (event) => {
        const image = event.target;
        if (!image.matches?.("img[data-card-image]")) return;
        const id = image.closest("[data-detail]")?.dataset.detail;
        const card = catalog.cards.find((c) => c.id === id);
        image.parentElement.classList.toggle(
          "landscape",
          card?.game === "aikatsu" && image.naturalWidth > image.naturalHeight,
        );
      },
      true,
    );
    $("cards").onclick = (e) => {
      const favorite = e.target.closest("[data-favorite]");
      if (favorite) {
        saveFavorite(favorite.dataset.favorite);
        return;
      }
      const detail = e.target.closest("[data-detail]"),
        toggleButton = e.target.closest("[data-toggle]");
      if (detail) openDetail(detail.dataset.detail, detail);
      if (toggleButton) {
        const control = e.target.closest("[data-list-delta]");
        if (control && !control.disabled) saveQuantity(toggleButton.dataset.toggle, Number(control.dataset.listDelta));
      }
    };
    $("card-sort").onchange = () => {
      page = 1;
      render();
    };
    $("page-size").onchange = () => {
      const value = $("page-size").value;
      if (!["20", "50", "100", "all"].includes(value)) return;
      pageSize = value === "all" ? "all" : Number(value);
      page = 1;
      render();
    };
    $("page-numbers").onclick = (event) => {
      const button = event.target.closest("[data-page]");
      if (!button) return;
      page = Number(button.dataset.page);
      render();
      $("cards").scrollIntoView({ block: "start" });
    };
    $("prev").onclick = () => {
      page--;
      render();
      $("cards").scrollIntoView({ block: "start" });
    };
    $("next").onclick = () => {
      page++;
      render();
      $("cards").scrollIntoView({ block: "start" });
    };
    $("close").onclick = () => $("detail").close();
    $("detail").onclose = () => {
      selected = null;
      lastFocus?.focus({ preventScroll: true });
      if (lastFocus?.closest("#auth-art")) setMarqueePaused(false);
    };
    $("detail").onclick = (e) => {
      if (e.target === $("detail")) {
        const r = $("detail").getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          $("detail").close();
      }
    };
    const modalSideSwitch = document.createElement("div");
    modalSideSwitch.id = "modal-side-switch";
    modalSideSwitch.className = "modal-side-switch";
    modalSideSwitch.setAttribute("role", "group");
    modalSideSwitch.setAttribute("aria-label", "カードの表面・裏面");
    modalSideSwitch.innerHTML =
      '<button type="button" data-modal-side="0">表面</button><button type="button" data-modal-side="1">裏面</button>';
    $("side-label").after(modalSideSwitch);
    function syncModalSideControls() {
      if (!selected) return;
      modalSideSwitch.hidden = false;
      modalSideSwitch.dataset.side = String(side);
      $("side-label").hidden = true;
      modalSideSwitch
        .querySelectorAll("[data-modal-side]")
        .forEach((button) => {
          button.setAttribute(
            "aria-pressed",
            String(Number(button.dataset.modalSide) === side),
          );
          button.disabled = button.dataset.modalSide === "1" && !selected.back;
        });
    }
    modalSideSwitch.addEventListener("click", (event) => {
      const button = event.target.closest("[data-modal-side]");
      if (!button || button.disabled || !selected) return;
      side = Number(button.dataset.modalSide);
      showSide();
    });
    $("flip-prev")?.remove();
    $("flip-next")?.remove();
    $("detail").onkeydown = (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key) || !selected) return;
      if (event.target.matches("input,textarea,select")) return;
      if (window.innerWidth <= 760 && session && $("auth").hidden) {
        event.preventDefault();
        moveDetail(event.key === "ArrowLeft" ? -1 : 1);
      } else if (selected.back) {
        event.preventDefault();
        side = 1 - side;
        showSide();
      }
    };
    $("modal-image").onerror = () => {
      $("modal-image").hidden = true;
      $("image-failure").hidden = false;
    };
    $("modal-owned").onclick = () => selected && toggle(selected.id);
    window.addEventListener("focus", () => {
      if (session && !document.hidden) {
        loadOwnership();
        loadFavorites();
      }
    });

    function nickname() {
      const n = session?.user.user_metadata?.nickname;
      return typeof n === "string" && n.trim()
        ? n.trim().slice(0, 20)
        : "あなた";
    }
    function cancelSeriesMenuClose() {
      clearTimeout(seriesMenuCloseTimer);
      seriesMenuCloseTimer = null;
    }
    function chooseGameFromButton(button) {
      cancelSeriesMenuClose();
      const keepMenuOpen = !!session &&
        !!button.closest("#game-switch") && $("nav").classList.contains("open");
      if (keepMenuOpen) seriesMenuCloseTimer = setTimeout(() => {
        seriesMenuCloseTimer = null;
        if (!document.querySelector("dialog[open]")) closeMenu();
      }, 500);
      // Route immediately; only dismissal of the mobile menu is delayed.
      chooseGame(button.dataset.game, { keepMenuOpen });
    }
    function closeMenu() {
      cancelSeriesMenuClose();
      if ($("header-other")) $("header-other").open = false;
      $("nav").classList.remove("open");
      $("menu-toggle").setAttribute("aria-expanded", "false");
      $("menu-toggle").setAttribute("aria-label", "メニューを開く");
      window.CARD_MENU_MOTION?.menuChanged();
    }
    function updateHeader() {
      const onTop = !$("selection").hidden;
      document.body.classList.toggle("album-menu-top", !!session && onTop);
      window.CARD_TRADE?.sync();
      window.CARD_SHARE?.sync();
      window.CARD_UI_SETTINGS?.sync();
      window.CARD_ACCOUNT?.sync();
      if ($("album-menu-home")) $("album-menu-home").hidden = !session || !$("selection").hidden;
      const probabilitiesOpen = !$("probabilities").hidden;
      const verseOpen = $("verse") ? !$("verse").hidden : false;
      window.CARD_VERSE?.syncNavigation();
      $("ownership-export-open").hidden = !session || !game || onTop;
      $("probability-open").hidden = !session || !game || verseOpen || onTop;
      $("probability-back").hidden = !session || !game || !probabilitiesOpen;
      $("header-title").textContent = session
        ? $("selection").hidden
          ? nickname() + "のアルバム"
          : "カードアルバム"
        : "カードアルバム";
      const selectedGame = game || "aikatsu";
      $("game-switch").classList.toggle("is-aipri", selectedGame === "aipri");
      $("game-switch").classList.toggle(
        "is-primagi",
        selectedGame === "primagi",
      );
      document
        .querySelectorAll("#game-switch [data-game]")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            String(b.dataset.game === selectedGame),
          ),
        );
      $("header-card").hidden = true;
      $("header-card").removeAttribute("src");
      window.CARD_ALL?.syncNavigation();
      renderAlbumOwnerSummary();
    }
    function updateSyncIndicator() {
      const busy = catalogLoading || !!catalog.sync?.running;
      catalogRefreshButton.disabled = busy || !session || maintenanceActive;
      catalogRefreshButton.classList.toggle("is-refreshing", busy);
      catalogRefreshButton.setAttribute("aria-busy", String(busy));
      $("sync-indicator").classList.toggle("is-updating", busy);
      $("sync-indicator").setAttribute("aria-busy", String(busy));
      document.querySelector(".sync-spinner").hidden = !busy;
      if (catalogLoading) $("sync-status").textContent = "カード情報を確認中";
    }
    $("menu-toggle").onclick = () => {
      cancelSeriesMenuClose();
      const open = $("nav").classList.toggle("open");
      $("menu-toggle").setAttribute("aria-expanded", String(open));
      $("menu-toggle").setAttribute(
        "aria-label",
        open ? "メニューを閉じる" : "メニューを開く",
      );
      window.CARD_MENU_MOTION?.menuChanged();
    };
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) closeMenu();
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest("header, dialog")) closeMenu();
    });
    $("header-card").onerror = () => {
      $("header-card").hidden = true;
    };
    function closeNicknameEditor() {
      if ($("nickname-dialog").open) $("nickname-dialog").close();
    }
    $("edit-nickname").onclick = () => {
      if (!session || maintenanceActive) return;
      if (!$("account-settings-dialog")?.open) closeMenu();
      $("profile-nickname").value = session.user.user_metadata?.nickname || "";
      $("nickname-message").textContent = "";
      $("nickname-dialog").showModal();
      $("profile-nickname").focus({ preventScroll: true });
    };
    $("nickname-top-close").onclick = closeNicknameEditor;
    $("nickname-cancel").onclick = closeNicknameEditor;
    $("nickname-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!requireEditingSession() || !db) return;
      const value = $("profile-nickname").value.trim();
      if ([...value].length < 2 || [...value].length > 8) {
        $("nickname-message").textContent = "2〜8文字で入力してください。";
        return;
      }
      if (/@|https?:\/\/|(?:\d[\s-]*){7,}/i.test(value)) {
        $("nickname-message").textContent =
          "個人情報を含まないニックネームにしてください。";
        return;
      }
      const nicknameUser = session.user.id, nicknameClient = db;
      $("nickname-save").disabled = true;
      try {
        const { data, error } = await nicknameClient.auth.updateUser({
          data: { nickname: value },
        });
        if (session?.user.id !== nicknameUser || db !== nicknameClient) return;
        if (error) throw error;
        session = { ...session, user: data.user };
        updateHeader();
        $("account").textContent = "";
        loadAlbumIdentity().catch(() => {});
        closeNicknameEditor();
        Promise.resolve(db.rpc("card_album_share_notify")).catch(() => {});
        toast("ニックネームを保存しました");
      } catch (e) {
        if (session?.user.id === nicknameUser && db === nicknameClient)
          $("nickname-message").textContent = translatedError(e);
      } finally {
        $("nickname-save").disabled = false;
      }
    };

    $("resend").hidden = !pendingSignupEmail;

    function scheduleOCR() {}
    function shuffleCards(cards) {
      const a = [...cards];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    const marqueePools = {};
    const marqueePositions = {};
    function marqueeCards() {
      const cards = new Map(
        (window.CARD_STARTUP_PREVIEW?.cards || []).map((c) => [c.id, c]),
      );
      for (const c of catalog.cards) cards.set(c.id, c);
      return window.CARD_VISIBILITY.mask([...cards.values()]);
    }
    const marqueeGroup = (card) =>
      window.CARD_STARTUP_PREVIEW?.group(card) || "";
    const marqueePending = new Map();
    let marqueeBootstrapped = false;
    let marqueeTimer;
    function isOfficialMarqueeCard(card) {
      if (!card?.front || !card.source || card._visibility?.image) return false;

      if (
        card.game === "aipri" &&
        (/^[A-Z0-9]+-\d+P$/i.test(card.code || "") ||
          card.parallel === true ||
          card.variant === "パラレル" ||
          /サイン|パラレル/.test(card.rarity || ""))
      )
        return false;
      if (
        card.manual === true ||
        card.unofficial === true ||
        /非公式|推測|ネット上|追加収集/.test(card.metadataSource || "")
      )
        return false;
      try {
        const front = new URL(card.front),
          source = new URL(card.source);
        if (front.protocol !== "https:" || source.protocol !== "https:")
          return false;
        if (
          card.game === "aikatsu" &&
          /^aikatsu-all:(cardlist|stars|friends|onparade|planet|academy):[a-f0-9]{20}$/.test(
            card.id || "",
          )
        )
          return (
            front.hostname === "card.aikatsu.net" &&
            source.hostname === "card.aikatsu.net"
          );
        if (card.game === "aikatsu")
          return (
            front.hostname === "dcd.aikatsu.com" &&
            source.hostname === "dcd.aikatsu.com" &&
            front.pathname.startsWith("/encore/") &&
            source.pathname.startsWith("/encore/cardlist")
          );
        if (card.game === "aipri")
          return (
            front.hostname === "aipri.jp" &&
            source.hostname === "aipri.jp" &&
            /^\/(?:himitsu\/)?card\//.test(front.pathname) &&
            /^\/(?:himitsu\/)?card\//.test(source.pathname)
          );
      } catch {
        return false;
      }
      return false;
    }
    function nextMarqueeCard(group) {
      const available = marqueeCards().filter(
        (c) => marqueeGroup(c) === group && isOfficialMarqueeCard(c),
      );
      if (!available.length) return null;
      const availableIds = new Set(available.map((c) => c.id));
      if (
        !marqueePools[group] ||
        marqueePools[group].length !== available.length ||
        marqueePools[group].some((c) => !availableIds.has(c.id)) ||
        marqueePositions[group] >= marqueePools[group].length
      ) {
        marqueePools[group] = shuffleCards(available);
        marqueePositions[group] = 0;
      }
      const candidate = marqueePools[group][marqueePositions[group]++];
      const current = available.find((c) => c.id === candidate.id);
      return current && isOfficialMarqueeCard(current) ? current : null;
    }
    function marqueePair(index) {
      return [...$("auth-art").querySelectorAll(".marquee-group")]
        .map((group) => group.children[index])
        .filter(Boolean);
    }
    function marqueeOutside(pair) {
      const bounds = $("auth-art").getBoundingClientRect();
      if (!bounds.width || pair.length !== 2) return false;
      return pair.every((button) => {
        const box = button.getBoundingClientRect();
        return box.right <= bounds.left - 48 || box.left >= bounds.right + 48;
      });
    }
    function commitMarqueeCard(index, entry) {
      if (
        !entry.ready ||
        !isOfficialMarqueeCard(
          catalog.cards.find((c) => c.id === entry.card.id) || entry.card,
        ) ||
        marqueePaused ||
        $("auth-art").classList.contains("is-dragging") ||
        $("detail").open ||
        $("auth").hidden ||
        document.hidden
      )
        return false;
      const pair = marqueePair(index);
      if (!marqueeOutside(pair)) return false;
      if (
        !entry.images ||
        entry.images.length !== pair.length ||
        pair.some((button) => !button.querySelector("img"))
      )
        return false;
      for (const button of pair) {
        button.dataset.preview = entry.card.id;
        button.dataset.game = entry.card.game;
        button.dataset.marqueeGroup = marqueeGroup(entry.card);
        button.setAttribute(
          "aria-label",
          (entry.card.name || entry.card.code) + "の詳細",
        );
        const oldImage = button.querySelector("img");
        const image = entry.images[pair.indexOf(button)];
        if (!oldImage || !image) return false;
        const frame = oldImage.closest(".marquee-image-frame");
        image.alt = entry.card.name || entry.card.code;
        // Both incoming nodes are already loaded and decoded. Keep the old image
        // until this offscreen, synchronous swap; do not restart a visible img load.
        oldImage.replaceWith(image);
        frame
          .querySelectorAll("canvas.low-resolution-image")
          .forEach((canvas) => canvas.remove());
        prepareMarqueeImage(image, entry.card);
        image
          .closest(".marquee-image-frame")
          .classList.toggle(
            "landscape",
            entry.card.game === "aikatsu" &&
              entry.image.naturalWidth > entry.image.naturalHeight,
          );
        const isLandscape =
          entry.card.game === "aikatsu" &&
          entry.image.naturalWidth > entry.image.naturalHeight;
        const width = isLandscape
          ? entry.image.naturalHeight
          : entry.image.naturalWidth;
        const height = isLandscape
          ? entry.image.naturalWidth
          : entry.image.naturalHeight;
        if (width && height) {
          frame.style.aspectRatio = width + " / " + height;
          frame.style.setProperty("--image-ratio", String(height / width));
        }
        image.removeAttribute("fetchpriority");
      }

      marqueePending.set(index, { shown: false });
      return true;
    }
    function pumpMarquee() {
      if (
        !catalogFallback ||
        marqueePaused ||
        $("auth-art").classList.contains("is-dragging") ||
        $("detail").open ||
        $("auth").hidden ||
        document.hidden
      )
        return;
      const groups = $("auth-art").querySelectorAll(".marquee-group");
      if (groups.length !== 2) return;
      let loading = [...marqueePending.values()].filter(
        (entry) => entry.image && !entry.ready,
      ).length;
      for (let index = 0; index < groups[0].children.length; index++) {
        const pair = marqueePair(index);
        let entry = marqueePending.get(index);
        if (entry && !entry.card) {
          if (!marqueeOutside(pair)) entry.shown = true;
          if (entry.shown && marqueeOutside(pair)) {
            marqueePending.delete(index);
            entry = null;
          } else continue;
        }
        if (entry) {
          commitMarqueeCard(index, entry);
          continue;
        }
        if (loading >= 6 || !marqueeOutside(pair)) continue;
        const primary = pair[0].dataset.marqueeGroup;
        let card = nextMarqueeCard(primary);
        if (!card) continue;
        if (pair[0].dataset.preview === card.id)
          card = nextMarqueeCard(primary) || card;
        entry = { card, image: true, images: null, ready: false };
        marqueePending.set(index, entry);
        loading++;
        const preload = () =>
          new Promise((resolve, reject) => {
            const image = new Image();
            image.decoding = "async";
            image.loading = "eager";
            image.onload = async () => {
              try {
                if (image.decode) await image.decode();
                if (!image.naturalWidth || !image.naturalHeight)
                  throw Error("empty image");
                image.onload = image.onerror = null;
                resolve(image);
              } catch (error) {
                reject(error);
              }
            };
            image.onerror = reject;
            image.src = card.front;
          });
        Promise.all([preload(), preload()])
          .then((images) => {
            if (marqueePending.get(index) !== entry) return;
            entry.images = images;
            entry.image = images[0];
            entry.ready = true;
            commitMarqueeCard(index, entry);
          })
          .catch(() => {
            // A failed or cancelled replacement leaves the current two images intact.
            if (marqueePending.get(index) === entry)
              marqueePending.delete(index);
          });
      }
    }
    function prepareMarqueeImage(image, card) {
      let frame = image.closest(".marquee-image-frame");
      if (!frame) {
        frame = document.createElement("span");
        frame.className = "marquee-image-frame";
        image.replaceWith(frame);
        frame.append(image);
      }
      const landscape =
        card?.game === "aikatsu" && image.naturalWidth > image.naturalHeight;
      frame.classList.toggle("landscape", landscape);
      if (image.naturalWidth && image.naturalHeight) {
        const width = landscape ? image.naturalHeight : image.naturalWidth;
        const height = landscape ? image.naturalWidth : image.naturalHeight;
        frame.style.aspectRatio = width + " / " + height;
        frame.style.setProperty("--image-ratio", String(height / width));
      }
    }
    $("auth-art").addEventListener(
      "load",
      (event) => {
        const image = event.target;
        if (!image.matches?.(".marquee-card img")) return;
        const card =
          catalog.cards.find(
            (c) => c.id === image.closest(".marquee-card").dataset.preview,
          ) ||
          window.CARD_VISIBILITY.mask(
            window.CARD_STARTUP_PREVIEW?.cards || [],
          ).find(
            (c) => c.id === image.closest(".marquee-card").dataset.preview,
          );
        prepareMarqueeImage(image, card);
      },
      true,
    );
    function buildMarquee() {
      if (invitationPage) return;
      const groups = $("auth-art").querySelectorAll(".marquee-group");
      if (groups.length !== 2) return;
      const signature = catalog.cards
        .map((c) => c.id + "|" + c.front + "|" + !!c._visibility?.image)
        .join(";");
      if (
        marqueeBootstrapped &&
        $("auth-art").dataset.catalogSignature !== signature
      ) {
        // Refresh candidate pools without removing the running track or its cards.
        // Rebuilding both groups here briefly empties the entire strip and changes
        // its animation width on every catalog update.
        marqueePending.clear();
        for (const key of Object.keys(marqueePools)) delete marqueePools[key];
        for (const key of Object.keys(marqueePositions))
          delete marqueePositions[key];
        const currentCards = new Map(
          marqueeCards().map((card) => [card.id, card]),
        );
        for (const button of $("auth-art").querySelectorAll(".marquee-card")) {
          const card = currentCards.get(button.dataset.preview);
          if (!card?._visibility?.image) continue;
          // Newly restricted artwork must be removed immediately, even on screen.
          const image = button.querySelector("img");
          const frame = image?.closest(".marquee-image-frame");
          frame
            ?.querySelectorAll("canvas.low-resolution-image")
            .forEach((canvas) => canvas.remove());
          if (image && image.getAttribute("src") !== card.front)
            image.src = card.front || "";
        }
      }
      $("auth-art").dataset.catalogSignature = signature;
      if (!marqueeBootstrapped) {
        const displayCards = marqueeCards().filter(isOfficialMarqueeCard);
        const initial =
          window.CARD_STARTUP_PREVIEW?.sequence(displayCards) || [];
        if (!initial.length) return;
        if (
          !groups[0].childElementCount ||
          !groups[0].querySelector("[data-marquee-group]")
        )
          groups[0].innerHTML = shuffleCards(initial)
            .map(
              (c) =>
                `<button class="marquee-card" data-preview="${esc(c.id)}" data-game="${esc(c.game)}" data-marquee-group="${esc(marqueeGroup(c))}" aria-label="${esc(c.name || c.code)}の詳細"><span class="marquee-image-frame"><img src="${esc(c.front)}" alt="${esc(c.name || c.code)}" decoding="async"></span></button>`,
            )
            .join("");
        const cards = [...groups[0].children];
        // The startup preview already owns a matching, decoded pair of groups.
        // Keep these nodes and the animation's width unchanged during handover.
        if (
          groups[1].children.length !== cards.length ||
          cards.some(
            (button, index) =>
              groups[1].children[index]?.dataset.preview !==
              button.dataset.preview,
          )
        ) {
          groups[1].replaceChildren(
            ...cards.map((button) => {
              const clone = button.cloneNode(true);
              clone.tabIndex = -1;
              return clone;
            }),
          );
        }
        marqueeBootstrapped = true;
        marqueeTimer = window.CARD_PAGE_LIFECYCLE.repeat(pumpMarquee, 500);
      }
      $("auth-art")
        .querySelectorAll(".marquee-card img")
        .forEach((image) => {
          const card =
            catalog.cards.find(
              (c) => c.id === image.closest(".marquee-card").dataset.preview,
            ) ||
            window.CARD_VISIBILITY.mask(
              window.CARD_STARTUP_PREVIEW?.cards || [],
            ).find(
              (c) => c.id === image.closest(".marquee-card").dataset.preview,
            );
          prepareMarqueeImage(image, card);
        });

      pumpMarquee();
    }
    function setMarqueePaused(paused) {
      marqueePaused = paused;
      $("auth-art").classList.toggle("paused", paused);
    }
    // Scrub the existing infinite animation instead of creating a second track.
    (() => {
      const rail = $("auth-art");
      const track = rail.querySelector(".marquee-track");
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      );
      let gesture,
        frame = 0,
        suppressUntil = 0;

      function resume() {
        cancelAnimationFrame(frame);
        frame = 0;
        rail.classList.remove("is-dragging");
      }
      function setPhase(state, pixels) {
        const raw = state.phase - (pixels * state.duration) / state.width;
        state.animation.currentTime =
          ((raw % state.duration) + state.duration) % state.duration;
      }
      rail.addEventListener("pointerdown", (e) => {
        if (
          e.pointerType !== "touch" ||
          reducedMotion.matches ||
          $("detail").open
        )
          return;
        if (!e.isPrimary) {
          if (gesture?.dragging) suppressUntil = performance.now() + 400;
          gesture = null;
          resume();
          return;
        }
        suppressUntil = 0;
        resume();
        gesture = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          time: performance.now(),
          dx: 0,
        };
      });
      rail.addEventListener("pointermove", (e) => {
        const state = gesture;
        if (state?.id !== e.pointerId) return;
        const dx = e.clientX - state.x,
          dy = e.clientY - state.y;
        if (!state.dragging) {
          if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) {
            gesture = null;
            return;
          }
          if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
          const animation = track
            .getAnimations?.()
            .find((a) => a.animationName === "card-ticker");
          const duration = animation?.effect?.getComputedTiming().duration;
          const width = track.getBoundingClientRect().width / 2;
          const phase = animation?.currentTime;
          if (
            !Number.isFinite(phase) ||
            !Number.isFinite(duration) ||
            duration <= 0 ||
            width <= 0
          ) {
            gesture = null;
            return;
          }
          Object.assign(state, {
            dragging: true,
            animation,
            duration,
            width,
            phase,
          });
          rail.classList.add("is-dragging");
          rail.setPointerCapture(e.pointerId);
        }
        const now = performance.now();
        const elapsed = now - state.time;
        const speed = Math.max(
          -3.2,
          Math.min(3.2, (dx - state.dx) / Math.max(elapsed, 8)),
        );
        const previous = state.velocity;
        state.velocity =
          previous == null ||
          elapsed > 95 ||
          Math.sign(previous) !== Math.sign(speed)
            ? speed
            : previous * 0.3 + speed * 0.7;
        state.time = now;
        state.dx = dx;
        setPhase(state, dx);
      });
      function finish(e, glide) {
        const state = gesture;
        if (state?.id !== e.pointerId) return;
        gesture = null;
        if (!state.dragging) return;
        const start = performance.now();
        suppressUntil = start + 400;
        const pause = start - state.time;
        const releaseSpeed = glide
          ? state.velocity * Math.max(0, 1 - Math.max(0, pause - 40) / 95)
          : 0;
        const strength = Math.abs(releaseSpeed);
        if (strength < 0.085) {
          resume();
          return;
        }
        const duration = Math.min(820, 300 + strength * 165);
        // Match the initial velocity of the cubic ease-out, with a travel cap.
        const distance =
          Math.sign(releaseSpeed) * Math.min(760, (strength * duration) / 3);
        const tick = (now) => {
          const t = Math.min(1, (now - start) / duration);
          setPhase(state, state.dx + distance * (1 - (1 - t) ** 3));
          if (t < 1) frame = requestAnimationFrame(tick);
          else resume();
        };
        frame = requestAnimationFrame(tick);
      }
      rail.addEventListener("pointerup", (e) => finish(e, true));
      rail.addEventListener("pointercancel", (e) => finish(e, false));
      rail.addEventListener("lostpointercapture", (e) => {
        if (e.target === rail) finish(e, false);
      });
      rail.addEventListener(
        "click",
        (e) => {
          if (e.detail && performance.now() < suppressUntil) {
            e.preventDefault();
            e.stopImmediatePropagation();
          }
        },
        true,
      );
    })();

    $("auth-art").onclick = (e) => {
      const button = e.target.closest("[data-preview]");
      if (!button) return;
      setMarqueePaused(true);
      openDetail(button.dataset.preview, button);
    };
    $("auth-art").addEventListener("focusin", () => setMarqueePaused(true));
    $("auth-art").addEventListener("focusout", () => {
      if (!$("detail").open) setMarqueePaused(false);
    });
    $("legal-close").onclick = () => $("info-dialog").close();
    document.querySelectorAll("[data-info]").forEach(
      (button) =>
        (button.onclick = () => {
          const info = window.SITE_INFO[button.dataset.info];
          closeMenu();
          $("info-dialog").classList.toggle(
            "help-dialog",
            button.dataset.info === "help",
          );
          $("info-title").textContent = info.title;
          $("info-body").innerHTML = info.body;
          for (const contact of $("info-body").querySelectorAll(
            "[data-contact]",
          )) {
            const link = document.createElement("a");
            link.href = new URL("contact/", siteBase).href;
            link.textContent = "お問い合わせフォームへ";
            contact.replaceChildren(link);
          }
          $("info-dialog").showModal();
        }),
    );

    function regularSeries(card) {
      if (
        /^(?:EP|P)-/i.test(card.code || "") ||
        /\/(?:special|promo)(?:[/.?]|$)/i.test(card.source || "")
      )
        return [];
      return values(card.series).filter(
        (label) =>
          seriesRank(label) >= 0 &&
          !/special|スペシャル|プロモ|promo|グミ|ミルフィ|メモリアル/i.test(
            label,
          ),
      );
    }
    function rarityOrder(rare) {
      rare = window.CARD_VISIBILITY.rarityCode(rare);
      const order =
        game === "aikatsu"
          ? ["ER", "PR", "R", "N", "パラレル"]
          : ["パラレル", "ミラクル", "★4", "★3", "★2", "★1"];
      return order.includes(rare) ? order.indexOf(rare) : 99;
    }
    function displayRarity(c) {
      return window.CARD_VISIBILITY.inferredRarity(c, true) || window.CARD_VISIBILITY.rarity(c.rarity || "記載なし");
    }

    function probabilitySummary(cards) {
      const counts = new Map([["パラレル", 0]]);
      for (const card of cards) {
        const parallel =
          card.parallel === true ||
          card.variant === "パラレル" ||
          card.rarity === "パラレル" ||
          (card.game === "aipri" &&
            /^[A-Z0-9]+-\d+P$/i.test(card.code || "")) ||
          /(^|:)parallel:/.test(card.id || "");
        const rarity = parallel
          ? "パラレル"
          : displayRarity(card) === "記載なし"
            ? "未分類"
            : displayRarity(card);
        counts.set(rarity, (counts.get(rarity) || 0) + quantityOf(card.id));
      }
      const total = [...counts.values()].reduce((sum, value) => sum + value, 0);
      return {
        total,
        rows: [...counts]
          .sort(
            ([a], [b]) =>
              rarityOrder(a) - rarityOrder(b) || a.localeCompare(b, "ja"),
          )
          .map(([rarity, count]) => ({
            rarity,
            count,
            rate: total ? (count / total) * 100 : 0,
          })),
      };
    }
    function rarityColor(rarity) {
      rarity = window.CARD_VISIBILITY.rarityCode(rarity);
      return (
        {
          ER: "#ef88b1",
          PR: "#efb96f",
          R: "#74c2d3",
          N: "#a3b9c9",
          パラレル: "#b393e7",
          ミラクル: "#e2ba51",
          "★4": "#78bcec",
          "★3": "#80c79d",
          "★2": "#f49a86",
          "★1": "#a8b8c5",
        }[rarity] || "#b7bbc1"
      );
    }
    function probabilityMarkup(summary) {
      const label = summary.total
        ? summary.rows
            .map((row) => `${row.rarity} ${row.rate.toFixed(1)}%`)
            .join("、")
        : "所持枚数が未登録です";
      return `<div class="distribution-bar" role="img" aria-label="${esc(label)}">${summary.rows.map((row) => `<span class="distribution-segment" style="width:${row.rate}%;background:${rarityColor(row.rarity)}" title="${esc(row.rarity)} ${row.rate.toFixed(1)}%"><span class="segment-label">${row.count ? esc(row.rarity === "パラレル" ? "☆" : row.rarity === "ミラクル" ? "M" : row.rarity) : ""}</span></span>`).join("")}</div><table class="probability-table"><thead><tr><th scope="col">レアリティ</th><th scope="col">所持数</th><th scope="col">割合</th></tr></thead><tbody>${summary.rows.map((row) => `<tr><th scope="row"><span class="rarity-dot" style="background:${rarityColor(row.rarity)}" aria-hidden="true"></span>${esc(row.rarity)}</th><td>${row.count.toLocaleString("ja-JP")}枚</td><td>${summary.total ? row.rate.toFixed(1) + "%" : "—"}</td></tr>`).join("")}</tbody></table>`;
    }
    function renderProbabilities() {
      if (!session || !game) return;
      const cards = albumCards().filter((card) => regularSeries(card).length);
      const series = [...new Set(cards.flatMap(regularSeries))].sort(
        (a, b) =>
          seriesRank(b) - seriesRank(a) ||
          a.localeCompare(b, "ja", { numeric: true }),
      );
      const current = $("probability-series").value;
      $("probability-series").innerHTML = series
        .map((label) => `<option value="${esc(label)}">${esc(label)}</option>`)
        .join("");
      if (series.includes(current)) $("probability-series").value = current;
      const label = $("probability-series").value;
      const overall = probabilitySummary(cards);
      const detail = probabilitySummary(
        cards.filter((card) => regularSeries(card).includes(label)),
      );
      $("probability-title").textContent =
        (game === "aikatsu"
          ? "アイカツ！アンコール"
          : aipriFamily === "おねがい"
            ? "おねがいアイプリ"
            : "ひみつのアイプリ") + "の確率確認";
      $("probability-overall").innerHTML = probabilityMarkup(overall);
      $("probability-detail-cards").innerHTML = probabilityMarkup(detail);
      $("probability-total").textContent = ownershipReady
        ? `集計した所持数 ${overall.total.toLocaleString("ja-JP")}枚`
        : "所持データを読み込み中";
      $("probability-detail-total").textContent = ownershipReady
        ? `${label || "対象の弾数なし"} · 所持数 ${detail.total.toLocaleString("ja-JP")}枚`
        : "所持データを読み込み中";
      const showCost = $("show-cost").checked && ownershipReady;
      $("probability-overall-cost").hidden = $(
        "probability-detail-cost",
      ).hidden = !showCost;
      $("probability-overall-cost").textContent =
        `シリーズ総合の利用金額目安 ${(overall.total * 100).toLocaleString("ja-JP")}円`;
      $("probability-detail-cost").textContent =
        `選択した弾の利用金額目安 ${(detail.total * 100).toLocaleString("ja-JP")}円`;
    }
    function openProbabilities() {
      if (!session || !game) return;
      if (!$("probabilities").hidden) return;
      $("show-cost").checked = false;
      $("probability-series").value = "";
      probabilityModal.open();
      updateHeader();
      renderProbabilities();
      history.replaceState(
        null,
        "",
        "#probabilities-" +
          (game === "aikatsu"
            ? "aikatsu"
            : aipriFamily === "おねがい"
              ? "onegai"
              : "himitsu"),
      );
    }
    $("probability-open").onclick = openProbabilities;
    const probabilityModal = window.CARD_TRADE_TOOLS.modal(
      $("probabilities"),
      "確率確認",
      () => {
        if (location.hash.startsWith("#probabilities-"))
          history.replaceState(null, "", "#" + (game || ""));
        updateHeader();
      },
    );
    $("probability-back").onclick = () => probabilityModal.close();
    $("probability-series").onchange = renderProbabilities;
    $("show-cost").onchange = renderProbabilities;
    window.CARD_MODAL_QUANTITY.bind($("quantity-value"), {
      max: 1000000,
      identity: () => session?.user.id + ':' + loadGeneration + ':' + selected?.id,
      read: () => selected ? quantityOf(selected.id) : null,
      valid: () => !!session && !!selected && ownershipReady && !maintenanceActive && !saving.has(selected.id) && !uncertainOwnership.has(selected.id),
      save: value => saveQuantity(selected.id, 0, false, value),
    });
    $("quantity-plus").onclick = () => selected && saveQuantity(selected.id, 1);
    $("quantity-minus").onclick = () =>
      selected && saveQuantity(selected.id, -1);
    document.addEventListener("click", (event) => {
      const button = event.target.closest("dialog button");
      if (!button || button.disabled) return;
      button.classList.remove("tap-feedback");
      void button.offsetWidth;
      button.classList.add("tap-feedback");
      setTimeout(() => button.classList.remove("tap-feedback"), 220);
    });
    window
      .matchMedia?.("(max-width: 760px)")
      .addEventListener?.("change", () => {
        if (game) render();
      });
    function passwordEyeIcon(visible) {
      const slash = visible ? '<path d="m3 3 18 18" />' : "";
      return (
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>' +
        slash +
        "</svg>"
      );
    }
    function resetPasswordVisibility() {
      document.querySelectorAll(".password-visibility").forEach((button) => {
        const input = $(button.getAttribute("aria-controls"));
        input.type = "password";
        button.innerHTML = passwordEyeIcon(false);
        button.setAttribute("aria-pressed", "false");
        button.setAttribute("aria-label", "パスワードを表示");
      });
    }
    for (const input of document.querySelectorAll('input[type="password"]')) {
      const wrapper = document.createElement("span");
      wrapper.className = "password-input-wrap";
      input.parentNode.insertBefore(wrapper, input);
      wrapper.append(input);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "password-visibility";
      button.innerHTML = passwordEyeIcon(false);
      button.setAttribute("aria-controls", input.id);
      button.setAttribute("aria-label", "パスワードを表示");
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("pointerdown", (e) => e.preventDefault());
      button.addEventListener("click", (e) => {
        e.preventDefault();
        const start = input.selectionStart,
          end = input.selectionEnd;
        const reveal = input.type === "password";
        input.type = reveal ? "text" : "password";
        button.innerHTML = passwordEyeIcon(reveal);
        button.setAttribute("aria-pressed", String(reveal));
        button.setAttribute(
          "aria-label",
          reveal ? "パスワードを隠す" : "パスワードを表示",
        );
        input.focus({ preventScroll: true });
        if (start !== null && end !== null) input.setSelectionRange(start, end);
      });
      wrapper.append(button);
    }
    authMode(
      invitationPage || location.hash === "#signup" ? "signup" : "login",
    );
    let maintenanceActive = false;
    let maintenanceSigningOut = false;
    async function applyMaintenance(status) {
      const wasActive = maintenanceActive;
      maintenanceActive = status.maintenance;
      $("maintenance-panel").hidden = !maintenanceActive;
      $("auth-normal-panel").hidden = maintenanceActive;
      $("maintenance-message").textContent =
        status.message ||
        "ただ今システムのメンテナンスをしていますので、アルバムを開けません。";
      const end = status.ends_at ? new Date(status.ends_at) : null;
      $("maintenance-end").textContent =
        end && !Number.isNaN(end.getTime())
          ? new Intl.DateTimeFormat("ja-JP", {
              timeZone: "Asia/Tokyo",
              month: "long",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }).format(end) + "（予定）"
          : "未定";
      if (!maintenanceActive) return;
      screen("auth");
      for (const dialog of document.querySelectorAll("dialog[open]"))
        dialog.close();
      signupReservation = null;
      $("password").value = "";
      $("signup-password").value = "";
      $("signup-password-confirm").value = "";
      const shouldSignOut =
        db && !maintenanceSigningOut && (!wasActive || session);
      await authChanged("SIGNED_OUT", null);
      if (shouldSignOut) {
        maintenanceSigningOut = true;
        try {
          await db.auth.signOut({ scope: "local" });
        } finally {
          maintenanceSigningOut = false;
        }
      }
      screen("auth");
    }
    window.CARD_MAINTENANCE?.subscribe((status) => {
      applyMaintenance(status).catch(() => screen("auth"));
    });
    $("maintenance-refresh").onclick = async () => {
      $("maintenance-refresh").disabled = true;
      try {
        const status = await window.CARD_MAINTENANCE.check({force: true});
        $("maintenance-check-message").textContent = status.maintenance
          ? "現在もメンテナンス中です。"
          : "メンテナンスが終了しました。";
      } catch (error) {
        $("maintenance-check-message").textContent =
          window.CARD_ERROR.message(error);
      } finally {
        $("maintenance-refresh").disabled = false;
      }
    };

    let albumNewsFetchedAt = 0;
    let albumNewsFlight = null;
    const albumNewsPanel = document.createElement("div");
    albumNewsPanel.className = "album-news";
    albumNewsPanel.innerHTML =
      '<section class="album-news-box"><h2><span class="news-dot"></span>お知らせ</h2><div id="album-contact-replies"></div><div id="album-notices"></div><a class="album-news-history-link" data-history-kind="notice" href="./?view=news&amp;kind=notice">過去の情報も確認する ›</a></section><section class="album-news-box updates"><h2><span class="news-dot"></span>更新情報</h2><div id="album-updates"></div><a class="album-news-history-link" data-history-kind="update" href="./?view=news&amp;kind=update">過去の情報も確認する ›</a></section>';
    // There must be exactly one public history link per panel.
    for (const old of $("selection").querySelectorAll(".album-news")) old.remove();
    $("selection").append(albumNewsPanel);
    function cleanLegacyNewsHistory() {
      for (const box of albumNewsPanel.querySelectorAll(".album-news-box")) {
        for (const node of box.querySelectorAll("button,a")) {
          if (node.matches("[data-history-kind]") || node.closest("#album-combined-notices") ||
              node.closest("#album-contact-replies") && !/過去の情報/.test(node.textContent)) continue;
          if (/過去の情報|さらに過去の情報/.test(node.textContent)) node.remove();
        }
        for (const old of box.querySelectorAll("#album-notices-history,#album-updates-history")) old.remove();
      }
    }
    function reconcileAlbumNewsEmpty() {
      for (const panel of albumNewsPanel.querySelectorAll(".album-news-box")) {
        const isNotice = !panel.classList.contains("updates");
        const sources = isNotice
          ? [panel.querySelector("#album-notices"), panel.querySelector("#album-contact-replies")]
          : [panel.querySelector("#album-updates")];
        const populated = !!panel.querySelector(".album-news-item");
        const ready = sources.every(source => source?.dataset.newsState === "ready");
        for (const node of panel.querySelectorAll(".album-news-empty")) {
          if (node.textContent.trim().replace(/。$/, "") === "現在、掲載情報はありません") {
            if (node.hidden !== (populated || !ready)) node.hidden = populated || !ready;
          }
        }
      }
    }
    new MutationObserver(() => {
      cleanLegacyNewsHistory();
      reconcileAlbumNewsEmpty();
    }).observe(albumNewsPanel,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["data-news-state"]});
    cleanLegacyNewsHistory();
    for (const link of albumNewsPanel.querySelectorAll("[data-history-kind]")) {
      const url = new URL("./", location.href);
      url.searchParams.set("view", "news");
      url.searchParams.set("kind", link.dataset.historyKind);
      url.searchParams.set("db", window.CARD_DB.key);
      link.href = url.href;
    }
    function albumNewsHTML(rows) {
      return rows
        .map(
          (row) =>
            `<details class="album-news-item"><summary><time datetime="${esc(row.posted_at)}">${esc(new Date(row.posted_at).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" }))}</time><span>${row.reply ? '<small class="contact-reply-tag">返信</small>' : ""}${row.important ? '<small class="important-tag">重要</small>' : ""}${esc(row.title)}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg></summary><p>${esc(row.body)}</p></details>`,
        )
        .join("");
    }
    function renderAlbumNews(rows, target) {
      const box = $(target);
      const latest = rows.slice(0, 5);
      box.innerHTML = latest.length
        ? albumNewsHTML(latest)
        : '<p class="album-news-empty" hidden>現在、掲載情報はありません</p>';
      box.dataset.newsState = "ready";
      reconcileAlbumNewsEmpty();

    }
    async function loadAlbumNews() {
      if (!db || !session || maintenanceActive || $("selection").hidden) return;
      void loadContactReplyNews();
      if (albumNewsFetchedAt && Date.now() - albumNewsFetchedAt < 300000)
        return;
      if (albumNewsFlight) return albumNewsFlight;
      const client = window.CARD_DB.catalogClient();
      const flight = Promise.all(["notice","update"].map(async kind => {
        const id = kind === "notice" ? "album-notices" : "album-updates";
        const box = $(id);
        if (box.dataset.newsState === "ready" && Date.now() - Number(box.dataset.fetchedAt || 0) < 300000) return;
        box.setAttribute("aria-busy","true");
        box.dataset.newsState = "loading";
        try {
          const r = await window.CARD_NETWORK.readResult(() => client.from("card_announcements")
            .select("id,title,body,posted_at,important").eq("published",true).eq("kind",kind)
            .order("posted_at",{ascending:false}).order("id",{ascending:false}).limit(5));
          if (r.error) throw r.error;
          renderAlbumNews(r.data || [],id);
          box.dataset.fetchedAt = String(Date.now());
        } catch {
          box.dataset.newsState = "error";
          if (!box.querySelector(".album-news-item")) box.textContent = "現在、掲載情報を読み込めません。";
        } finally { box.removeAttribute("aria-busy"); reconcileAlbumNewsEmpty(); }
      })).then(() => {
        if (["album-notices","album-updates"].every(id=>$(id).dataset.newsState==="ready")) albumNewsFetchedAt = Date.now();
      });
      albumNewsFlight = flight;
      try {
        await flight;
      } finally {
        if (albumNewsFlight === flight) albumNewsFlight = null;
      }
    }

    // 返信は公開お知らせとは別に取得し、ログイン中の本人のお知らせ欄に表示する。
    function resetContactReplyNews() {
      const previous = loadContactReplyNews.state;
      if (previous) previous.cancelled = true;
      loadContactReplyNews.state = null;
      const box = document.getElementById("album-contact-replies");
      box?.replaceChildren();
      if (box) { delete box.dataset.noticeOwner; delete box.dataset.newsState; }
    }
    function loadContactReplyNews() {
      const box = document.getElementById("album-contact-replies");
      const user = session?.user.id;
      if (!box || !db || !user || maintenanceActive) {
        resetContactReplyNews();
        return Promise.resolve();
      }
      const previous = loadContactReplyNews.state;
      const client = db;
      if (document.hidden || navigator.onLine === false) return Promise.resolve();
      if (previous?.owner === user && previous.client === client) {
        if (previous.flight) return previous.flight;
        if (Date.now() - previous.fetchedAt < 60000) return Promise.resolve();
      }
      if (previous) previous.cancelled = true;
      box.dataset.noticeOwner = user;
      box.dataset.newsState = "loading";
      const state = { owner: user, client, cancelled: false, flight: null, fetchedAt: 0 };
      loadContactReplyNews.state = state;
      const current = () =>
        !state.cancelled &&
        loadContactReplyNews.state === state &&
        session?.user.id === user && db === client &&
        !maintenanceActive;
      const list = document.createElement("div");
      const more = document.createElement("button");
      more.type = "button";
      more.className = "album-news-history";
      more.textContent = "過去のお問い合わせ返信を表示";
      more.hidden = true;
      const status = document.createElement("p");
      status.className = "album-news-empty";
      status.setAttribute("role", "status");
      status.textContent = "返信を確認中…";
      if (previous?.owner === user && previous.client === client && previous.list) list.append(...[...previous.list.children].map(n=>n.cloneNode(true)));
      state.list = list;
      box.replaceChildren(list, status, more);
      let cursor = null,
        busy = false;
      async function page() {
        if (busy || !current()) return;
        busy = true;
        more.disabled = true;
        status.textContent = "返信を確認中…";
        try {
          const { data, error } = await window.CARD_NETWORK.readResult(() => {
          let query = client
            .from("card_contact_replies")
            .select("contact_id,body,created_at,updated_at")
            .eq("recipient_id", user)
            .order("created_at", { ascending: false })
            .order("contact_id", { ascending: false })
            .limit(5);
          if (cursor)
            query = query.or(
              `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},contact_id.lt.${cursor.contact_id})`,
            );
          return query;
          }, current);
          if (!current()) return;
          if (error) throw error;
          if (!cursor) list.replaceChildren();
          const rows = (data || []).slice(0, 5);
          state.fetchedAt = Date.now();
          list.insertAdjacentHTML(
            "beforeend",
            albumNewsHTML(
              rows.map((row) => ({
                id: row.contact_id,
                title: "お問い合わせへの返信",
                body: "受付番号：" + row.contact_id + "\n\n" + row.body,
                posted_at: row.created_at,
                reply: true,
              })),
            ),
          );
          if (rows.length) cursor = rows[rows.length - 1];
          more.hidden = true;
          status.textContent = "";
          box.dataset.newsState = "ready";
        } catch {
          if (current()) {
            box.dataset.newsState = "error";
            status.textContent =
              "返信を読み込めませんでした。再度お試しください。";
            more.textContent = "返信を再読み込み";
            more.hidden = false;
          }
        } finally {
          busy = false;
          if (current()) more.disabled = false;
        }
      }
      more.onclick = page;
      state.flight = page().finally(() => {
        state.flight = null;
      });
      return state.flight;
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !document.getElementById("selection")?.hidden)
        void loadAlbumNews();
    });
    window.addEventListener("online", () => { void loadAlbumNews(); });
    window.CARD_PAGE_LIFECYCLE.repeat(() => loadAlbumNews(),60000);

    let ownerPreviewUser = null, ownerPreviewId = "", ownerPreviewSequence = 0;
    let ownerPreviewFlight = null, ownerPreviewDrawn = "", ownerPreviewResolved = null, ownerPreviewFailures = new Set();
    function resetOwnerCardPreview() {
      ownerPreviewSequence++;
      ownerPreviewUser = null;
      ownerPreviewId = ownerPreviewDrawn = "";
      ownerPreviewFlight = null;
      ownerPreviewResolved = null;
      ownerPreviewFailures.clear();
      const avatar = $("owner-avatar");
      if (avatar) {
        avatar.textContent = "確認中";
        avatar.classList.remove("has-owner-card");
        avatar.removeAttribute("aria-hidden");
        avatar.removeAttribute("title");
      }
    }
    function ownerPreviewCandidates() {
      const user = session?.user?.id;
      if (!user) return [];
      const candidates = [];
      if (ownershipReady && ownershipLoadedUser === user) {
        for (const card of catalog.cards) {
          if (Number(ownedCounts.get(card.id)) > 0 && card.front &&
              !card._visibility?.image && /^https:\/\//i.test(card.front) &&
              !ownerPreviewFailures.has(card.id))
            candidates.push({id:card.id, card, weight:1});
        }
      }
      if (ownerSummaryUser === user && ownerSummary) {
        for (const value of Object.values(ownerSummary)) {
          if (value.types > 0 && value.preview_card_id && !ownerPreviewFailures.has(value.preview_card_id))
            candidates.push({id:value.preview_card_id, card:null, weight:value.types});
        }
      }
      return candidates;
    }
    function chooseOwnerPreview(candidates) {
      const total = candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
      let n = Math.random() * total;
      for (const candidate of candidates) {
        n -= candidate.weight;
        if (n < 0) return candidate;
      }
      return candidates.at(-1) || null;
    }
    function renderOwnerCardPreview() {
      const avatar = $("owner-avatar"), user = session?.user?.id;
      if (!avatar || $("selection").hidden) return;
      if (ownerPreviewUser !== user) { resetOwnerCardPreview(); ownerPreviewUser = user; }
      const candidates = ownerPreviewCandidates();
      const complete = ownershipReady && ownershipLoadedUser === user && ownerSummaryUser === user && !!ownerSummary;
      if (!complete && !ownerSummaryError) return;
      let candidate = candidates.find(item => item.id === ownerPreviewId);
      if (!candidate) {
        ownerPreviewSequence++;
        ownerPreviewId = ownerPreviewDrawn = "";
        ownerPreviewFlight = null;
        ownerPreviewResolved = null;
        candidate = ownerPreviewFailures.size < 2 ? chooseOwnerPreview(candidates) : null;
      }
      if (!candidate) {
        avatar.classList.remove("has-owner-card");
        const anyOwned = [...ownedCounts.values()].some(n => Number(n) > 0) ||
          (ownerSummaryUser === user && Object.values(ownerSummary || {}).some(row => row.quantity > 0));
        avatar.textContent = complete && !anyOwned ? "未所持" : "画像なし";
        avatar.removeAttribute("title");
        return;
      }
      ownerPreviewId = candidate.id;
      const sequence = ownerPreviewSequence;
      const current = () => user === session?.user?.id && sequence === ownerPreviewSequence && ownerPreviewId === candidate.id;
      const fail = () => {
        if (!current()) return;
        ownerPreviewFailures.add(candidate.id);
        ownerPreviewId = ownerPreviewDrawn = "";
        ownerPreviewFlight = null;
        renderOwnerCardPreview();
      };
      const draw = (source) => {
        if (!current() || $("selection").hidden) return;
        const card = window.CARD_VISIBILITY?.mask([source])?.[0] || source;
        if (!card?.front || card._visibility?.image || !/^https:\/\//i.test(card.front)) return fail();
        const key = card.id + "|" + card.front + "|" + JSON.stringify(card.frontTransform || null);
        if (ownerPreviewDrawn === key) return;
        ownerPreviewDrawn = key;
        ownerPreviewResolved = {id:candidate.id, card:source};
        avatar.classList.add("has-owner-card");
        avatar.title = `${card.code || ""} ${card.name || "所持カード"}`.trim();
        avatar.innerHTML = window.CARD_IMAGE_TRANSFORM.wrap(
          `<img src="${esc(card.front)}" alt="所持カード：${esc(card.name || card.code || "カード")}" decoding="async">`, card.frontTransform);
        avatar.querySelector("img").onerror = fail;
      };
      if (candidate.card || ownerPreviewResolved?.id === candidate.id)
        draw(candidate.card || ownerPreviewResolved.card);
      else if (!ownerPreviewFlight) {
        avatar.textContent = "確認中";
        const flight = (async () => {
          if (!window.CARD_ALL) await window.CARD_RUNTIME.loadModule("aikatsu-all.js");
          const card = await window.CARD_ALL.resolve(candidate.id);
          if (!card) throw Error("Preview unavailable");
          draw(card);
        })().catch(fail).finally(() => {
          if (ownerPreviewFlight === flight) ownerPreviewFlight = null;
        });
        ownerPreviewFlight = flight;
      }
    }
    document.addEventListener("card-visibility-updated", () => {
      resetOwnerCardPreview();
      renderOwnerCardPreview();
    });
    // Album-owner overview: reuse the loaded card inventory; aggregate only the archive on the DB.
    const ownerSeries = [
      ["encore", "アイカツ！アンコール"],
      ["onegai", "おねがいアイプリ"],
      ["himitsu", "ひみつのアイプリ"],
      ["cardlist", "アイカツ！"],
      ["stars", "アイカツスターズ！"],
      ["friends", "アイカツフレンズ！"],
      ["onparade", "アイカツオンパレード！"],
      ["planet", "アイカツプラネット！"],
      ["academy", "アイカツアカデミー！"],
    ];
    const ownerCoordinateSeries = [
      ["onegai", "おねがいアイプリバース"],
      ["himitsu", "ひみつのアイプリバース"],
      ["primagi", "ワッチャプリマジ！"],
    ];
    let ownerMode = "card", ownerToggleUntil = 0, ownerToggleTimer = null;
    const ownerModeButtons = () => [$("owner-summary-card"), $("owner-summary-coordinate")];
    const lastOwnerRetry = {card:0, coordinate:0};
    let ownerCoordinateSummary = null, ownerCoordinateUser = null, ownerCoordinateClient = null;
    let ownerCoordinateFlight = null, ownerCoordinateError = false, ownerCoordinateRetryAt = 0;
    let ownerSummary = null, ownerSummaryUser = null, ownerSummaryAt = 0;
    let ownerSummaryFlight = null, ownerSummaryEpoch = 0, ownerSummaryError = false;
    let ownerSummaryRetryAt = 0;
    function resetAlbumOwnerSummary() {
      resetOwnerCardPreview();
      ownerSummaryEpoch++;
      ownerMode = "card";
      ownerToggleUntil = 0;
      clearTimeout(ownerToggleTimer);
      ownerModeButtons().forEach(button => button.removeAttribute("aria-disabled"));
      $("owner-summary-card").closest(".owner-total").classList.remove("is-switching");
      ownerCoordinateSummary = ownerCoordinateUser = ownerCoordinateClient = ownerCoordinateFlight = null;
      ownerCoordinateError = false;
      ownerCoordinateRetryAt = 0;
      lastOwnerRetry.card = lastOwnerRetry.coordinate = 0;
      ownerSummaryFlight?.controller.abort(new DOMException("CardAlbumSuperseded", "AbortError"));
      ownerSummaryFlight = null;
      ownerSummary = null;
      ownerSummaryUser = null;
      ownerSummaryAt = ownerSummaryRetryAt = 0;
      ownerSummaryError = false;
      $("owner-breakdown").open = false;
      renderAlbumOwnerSummary();
    }
    function ownerCardTotals(cards, quantities) {
      const index = new Map(cards.map(card => [card.id, card]));
      const totals = Object.fromEntries(["encore", "onegai", "himitsu", "other"].map(key => [key, {quantity:0, types:0}]));
      for (const [id, value] of quantities) {
        const n = Number(value);
        if (!Number.isSafeInteger(n) || n <= 0) continue;
        const card = index.get(id);
        const key = card?.game === "aikatsu" ? "encore" :
          card?.game === "aipri" && card.family === "おねがい" ? "onegai" :
          card?.game === "aipri" && card.family === "ひみつ" ? "himitsu" : "other";
        totals[key].quantity += n;
        totals[key].types++;
      }
      return totals;
    }
    function ownerSeriesRow(key, label, value, ready, unit, parts = false) {
      const count = `<div class="owner-series-count"><strong>${ready ? value.quantity.toLocaleString("ja-JP") : "—"}</strong><span>${unit}</span><small>${ready ? value.types.toLocaleString("ja-JP") + "種類" : "未取得"}</small></div>`;
      return `<div class="owner-series-item" data-owner-series="${esc(key)}"><span class="owner-series-name">${esc(label)}</span>${parts ? `<div class="owner-series-coordinate-count">${count}<span class="owner-series-part-count">パーツ ${ready && Number.isSafeInteger(value.partQuantity) ? value.partQuantity.toLocaleString("ja-JP") : "—"} 点</span></div>` : count}</div>`;
    }
    function setOwnerTotalQuantity(value) {
      const total = $("owner-total-quantity");
      total.textContent = value;
      if (value.length > 6) total.setAttribute("data-long-quantity", "");
      else total.removeAttribute("data-long-quantity");
    }
    function renderOwnerCoordinateSummary(profile, user) {
      const confirmed = !!user && ownerCoordinateUser === user && ownerCoordinateClient === db && ownerCoordinateSummary;
      const rows = ownerCoordinateSeries.map(([key,label]) =>
        ownerSeriesRow(key, label, confirmed?.systems?.[key], !!confirmed, "着", true));
      if (confirmed?.unclassifiedPartQuantity > 0)
        rows.push(`<div class="owner-series-item" data-owner-series="other"><span class="owner-series-name">その他・分類確認中</span><span class="owner-series-part-count">パーツ ${confirmed.unclassifiedPartQuantity.toLocaleString("ja-JP")} 点</span></div>`);
      const partsReady = !!confirmed && Number.isSafeInteger(confirmed.partQuantity);
      $("owner-total-parts").textContent = `パーツ総所持数 ${partsReady ? confirmed.partQuantity.toLocaleString("ja-JP") : "—"} 点`;
      const grid = $("owner-series-grid"), html = rows.join("");
      if (grid.innerHTML !== html) grid.innerHTML = html;
      setOwnerTotalQuantity(confirmed ? confirmed.quantity.toLocaleString("ja-JP") : "—");
      $("owner-total-types").textContent = confirmed ? `${confirmed.types.toLocaleString("ja-JP")}種類のコーデ` :
        ownerCoordinateError ? "所持状況を確認できませんでした" : "所持状況を確認中";
      $("owner-profile-status").textContent = ownerCoordinateError ?
        confirmed ? "コーデ集計を更新できませんでした。前回確認時の数値を表示しています。" :
          ownerCoordinateError === "classification" ? "分類を確認できないコーデがあります。集計を再確認してください。" : "コーデ集計を確認できませんでした。" :
        ownerCoordinateFlight ? "" :
          confirmed && !partsReady ? "パーツの所持状況を確認できませんでした。" : "";
      $("owner-profile-retry").hidden = !ownerCoordinateError && !(confirmed && !partsReady);
      $("owner-profile-retry").disabled = !!ownerCoordinateFlight;
      profile.setAttribute("aria-busy", String(!!ownerCoordinateFlight));
    }
    function refreshOwnerCoordinateSummary(force = false) {
      const user = session?.user?.id, client = db, epoch = ownerSummaryEpoch;
      if (!user || !client || maintenanceActive || document.hidden || $("selection").hidden) return Promise.resolve();
      if (ownerCoordinateFlight?.user === user && ownerCoordinateFlight.client === client) return ownerCoordinateFlight.promise;
      if (!force && Date.now() < ownerCoordinateRetryAt) return Promise.resolve();
      const current = () => user === session?.user?.id && db === client && epoch === ownerSummaryEpoch;
      const task = {user, client, promise:null};
      ownerCoordinateFlight = task;
      task.promise = Promise.resolve().then(async () => {
        try {
          if (!current()) return;
          const snapshot = await window.CARD_VERSE.ownerTotals(force);
          if (!current()) return;
          ownerCoordinateSummary = snapshot;
          ownerCoordinateUser = user;
          ownerCoordinateClient = client;
          ownerCoordinateError = false;
          ownerCoordinateRetryAt = 0;
        } catch (error) {
          if (current()) {
            ownerCoordinateError = error?.code === "OWNER_COORDINATE_CLASSIFICATION" ? "classification" : true;
            ownerCoordinateRetryAt = Date.now() + 15000;
          }
        } finally {
          if (ownerCoordinateFlight === task) ownerCoordinateFlight = null;
          if (current()) renderAlbumOwnerSummary();
        }
      });
      renderAlbumOwnerSummary();
      return task.promise;
    }
    function renderAlbumOwnerSummary() {
      const profile = $("album-owner-profile");
      if (!profile || $("selection").hidden) return;
      const user = session?.user?.id;
      const name = user ? nickname() : "あなた";
      $("owner-profile-name").textContent = name;
      renderOwnerCardPreview();
      const coordinate = ownerMode === "coordinate";
      const [cardButton, coordinateButton] = ownerModeButtons();
      for (const [button, active, label] of [[cardButton, !coordinate, "カード"], [coordinateButton, coordinate, "コーデ"]]) {
        button.disabled = !user || !!maintenanceActive;
        button.setAttribute("aria-pressed", String(active));
        button.firstElementChild.textContent = active ? label + "総所持数" : label;
      }
      $("owner-total-unit").textContent = coordinate ? "着" : "枚";
      $("owner-total-parts").hidden = !coordinate;
      if (!coordinate) $("owner-total-parts").textContent = "パーツ総所持数 — 点";
      $("owner-count-note").textContent = coordinate ?
        "コーデはフルコーデ登録数、パーツは個別登録数です。いずれも重複分を含み、フルコーデに含まれるパーツは加算しません。" :
        "枚数は重複分を含みます。カードの所持記録を集計しています。";
      if (coordinate) {
        renderOwnerCoordinateSummary(profile, user);
        return;
      }
      const mainReady = !!user && ownershipReady && ownershipLoadedUser === user;
      const archiveReady = !!user && ownerSummaryUser === user && !!ownerSummary;
      const totals = ownerCardTotals(catalog.cards, mainReady ? ownedCounts : new Map());
      const archive = archiveReady ? ownerSummary : {};
      let quantity = 0, types = 0;
      const grid = $("owner-series-grid");
      const rows = [];
      for (const [key, label] of ownerSeries) {
        const regular = ["encore", "onegai", "himitsu"].includes(key);
        const ready = regular ? mainReady : archiveReady;
        const value = (regular ? totals[key] : archive[key]) || {quantity:0, types:0};
        if (ready) { quantity += value.quantity; types += value.types; }
        rows.push(ownerSeriesRow(key, label, value, ready, "枚"));
      }
      const other = { quantity: totals.other.quantity + (archive.other?.quantity || 0),
        types: totals.other.types + (archive.other?.types || 0) };
      if (other.quantity) {
        quantity += other.quantity; types += other.types;
        rows.push(ownerSeriesRow("other", "その他・分類確認中", other, true, "枚"));
      }
      const html = rows.join("");
      if (grid.innerHTML !== html) grid.innerHTML = html;
      const complete = mainReady && archiveReady;
      setOwnerTotalQuantity(complete ? quantity.toLocaleString("ja-JP") : "—");
      $("owner-total-types").textContent = complete ? `${types.toLocaleString("ja-JP")}種類のカード` :
        mainReady || archiveReady ? `取得できた分：${quantity.toLocaleString("ja-JP")}枚` : "所持状況を確認中";
      $("owner-profile-status").textContent = ownerSummaryError ? "一部の所持状況を確認できませんでした。" : "";
      $("owner-profile-retry").hidden = !ownerSummaryError;
      $("owner-profile-retry").disabled = !!ownerSummaryFlight;
      profile.setAttribute("aria-busy", String(!!ownerSummaryFlight));
    }
    function refreshAlbumOwnerSummary(force = false) {
      const user = session?.user?.id;
      if (!user || !db || maintenanceActive || document.hidden || $("selection").hidden) return Promise.resolve();
      if (ownerMode === "coordinate") void refreshOwnerCoordinateSummary(force);
      if (navigator.onLine === false) {
        ownerSummaryError = true;
        renderAlbumOwnerSummary();
        return Promise.resolve();
      }
      if (ownerSummaryFlight?.user === user) return ownerSummaryFlight.promise;
      renderAlbumOwnerSummary();
      if (Date.now() < ownerSummaryRetryAt && !force) return Promise.resolve();
      const epoch = ownerSummaryEpoch, client = db;
      const controller = new AbortController();
      const flight = { user, controller, promise: null };
      const current = () => user === session?.user?.id && epoch === ownerSummaryEpoch && db === client;
      const timer = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), {timeoutMs:12000})), 12000);
      window.CARD_NETWORK?.trackDeadline(controller.signal, 12000);
      flight.promise = (async () => {
        try {
          const startedAt = Date.now();
          const reads = [loadOwnership(force).then(() => {
            if (current() && force && ownershipCheckedAt < startedAt)
              throw Error("所持状況を確認できませんでした。");
          }), loadAlbumIdentity()];
          if (force || ownerSummaryUser !== user || !ownerSummary || Date.now() - ownerSummaryAt >= 300000) {
            reads.push((async () => {
              const result = await window.CARD_READ_RETRY(() => {
                let request = client.rpc("card_album_archive_summary_v181");
                if (typeof request.abortSignal === "function") request = request.abortSignal(controller.signal);
                return request;
              }, () => current() && !document.hidden && !controller.signal.aborted);
              if (!current()) return;
              if (result.error) throw result.error;
              const systems = result.data?.systems;
              if (!systems || typeof systems !== "object" || Array.isArray(systems)) throw Error("所持状況を確認できませんでした。");
              const clean = {};
              for (const [key, value] of Object.entries(systems)) {
                if (!["cardlist","stars","friends","onparade","planet","academy","other"].includes(key) ||
                    !Number.isSafeInteger(value?.quantity) || value.quantity < 0 ||
                    !Number.isSafeInteger(value?.types) || value.types < 0 || value.types > value.quantity)
                  throw Error("所持状況を確認できませんでした。");
                const previewID = typeof value.preview_card_id === "string" &&
                  /^aikatsu-all:(cardlist|stars|friends|onparade|planet|academy):[a-f0-9]{20}$/.test(value.preview_card_id) &&
                  value.preview_card_id.split(":")[1] === key ? value.preview_card_id : "";
                clean[key] = {quantity:value.quantity, types:value.types, preview_card_id:previewID};
              }
              ownerSummary = clean; ownerSummaryUser = user; ownerSummaryAt = Date.now();
            })());
          }
          const results = await Promise.allSettled(reads);
          if (!current()) return;
          ownerSummaryError = results.some(result => result.status === "rejected") ||
            !ownershipReady || ownershipLoadedUser !== user;
          ownerSummaryRetryAt = ownerSummaryError ? Date.now() + 30000 : 0;
        } finally {
          clearTimeout(timer);
          if (ownerSummaryFlight === flight) ownerSummaryFlight = null;
          if (current()) renderAlbumOwnerSummary();
        }
      })();
      ownerSummaryFlight = flight;
      renderAlbumOwnerSummary();
      return flight.promise;
    }
    function renderOwnerAlbumId() {
      const button = $("account-album-id");
      const available = !!session?.user?.id && !!albumIdentity;
      const revealed = available && revealedOwnerAlbumId === albumIdentity;
      const value = available
        ? revealed ? window.CARD_DB.display(albumIdentity) : "••••••••••••"
        : "—";
      button.textContent = `アルバムID：${value}`;
      button.disabled = !available;
      if (available) {
        button.setAttribute("aria-label", revealed
          ? `アルバムID：${value}。コピーする`
          : "アルバムIDを表示する");
      } else {
        button.removeAttribute("aria-label");
      }
    }
    $("account-album-id").onclick = () => {
      if (!session?.user?.id || !albumIdentity) return;
      if (revealedOwnerAlbumId === albumIdentity) {
        void copyAlbumID(albumIdentity, $("account-album-id"));
        return;
      }
      revealedOwnerAlbumId = albumIdentity;
      renderOwnerAlbumId();
    };
    function selectOwnerMode(mode) {
      const button = $(mode === "card" ? "owner-summary-card" : "owner-summary-coordinate");
      if (button.disabled || !session?.user?.id || maintenanceActive || ownerMode === mode || Date.now() < ownerToggleUntil) return;
      const total = button.closest(".owner-total");
      ownerMode = mode;
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        ownerToggleUntil = Date.now() + 250;
        ownerModeButtons().forEach(item => item.setAttribute("aria-disabled", "true"));
        total.classList.add("is-switching");
        clearTimeout(ownerToggleTimer);
        ownerToggleTimer = setTimeout(() => {
          total.classList.remove("is-switching");
          ownerModeButtons().forEach(item => item.removeAttribute("aria-disabled"));
          ownerToggleUntil = 0;
        }, 250);
      }
      if (ownerMode === "coordinate") void refreshOwnerCoordinateSummary();
      renderAlbumOwnerSummary();
    }
    $("owner-summary-card").onclick = () => selectOwnerMode("card");
    $("owner-summary-coordinate").onclick = () => selectOwnerMode("coordinate");
    $("owner-profile-retry").onclick = () => {
      if (Date.now() - lastOwnerRetry[ownerMode] < 10000) return;
      lastOwnerRetry[ownerMode] = Date.now();
      if (ownerMode === "coordinate") void refreshOwnerCoordinateSummary(true);
      else void refreshAlbumOwnerSummary(true);
    };
    document.addEventListener("card-verse-owner-inventory-updated", () => {
      if (ownerMode !== "coordinate" || $("selection").hidden || ownerCoordinateFlight) return;
      try {
        const snapshot = window.CARD_VERSE?.peekOwnerTotals();
        if (!snapshot) {
          void refreshOwnerCoordinateSummary();
          return;
        }
        ownerCoordinateSummary = snapshot;
        ownerCoordinateUser = session?.user?.id;
        ownerCoordinateClient = db;
        ownerCoordinateError = false;
        ownerCoordinateRetryAt = 0;
      } catch (error) { ownerCoordinateError = error?.code === "OWNER_COORDINATE_CLASSIFICATION" ? "classification" : true; }
      renderAlbumOwnerSummary();
    });
    function refreshVisibleOwnerCoordinates() {
      if (ownerMode === "coordinate" && !$("selection").hidden)
        void refreshOwnerCoordinateSummary();
    }
    window.addEventListener("online", refreshVisibleOwnerCoordinates);
    document.addEventListener("card-visibility-updated", refreshVisibleOwnerCoordinates);
    document.addEventListener("card-album-archive-changed", event => {
      if (event.detail?.userId !== session?.user?.id) return;
      ownerSummaryAt = -Infinity;
      if (!$("selection").hidden) void refreshAlbumOwnerSummary();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !$("selection").hidden) void refreshAlbumOwnerSummary();
    });

    const displaySettingsButton = document.createElement("button");
    displaySettingsButton.id = "display-settings-open";
    displaySettingsButton.type = "button";
    displaySettingsButton.textContent = "詳細設定";
    $("nav").append(displaySettingsButton);
    const menuHomeButton = document.createElement("button");
    menuHomeButton.id = "album-menu-home";
    menuHomeButton.type = "button";
    menuHomeButton.className = "album-menu-action album-menu-home";
    menuHomeButton.hidden = !session || !$("selection").hidden;
    menuHomeButton.innerHTML = '<span class="album-menu-symbol" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9"/></svg></span><span>トップに戻る</span>';
    const accountButton = document.createElement("button");
    accountButton.id = "account-settings-open";
    accountButton.type = "button";
    accountButton.hidden = !session;
    accountButton.textContent = "アカウント";
    $("nav").append(accountButton, menuHomeButton);

    const headerOther = document.createElement("details");
    headerOther.id = "header-other";
    headerOther.innerHTML =
      '<summary>メニュー<span class="header-other-chevron" aria-hidden="true"></span></summary><div class="header-other-options"></div>';
    headerOther
      .querySelector("div")
      .append(
        $("ownership-export-open"),
        $("probability-open"),
        $("display-settings-open"),
      );
    $("nav").append($("game-switch"), headerOther);
    function placeHeaderOther() {
      const target = $("nav"), series = $("game-switch");
      if (target.firstElementChild !== series) target.prepend(series);
      let previous = series;
      for (const id of ["ownership-export-open", "probability-open", "trade-open", "display-settings-open", "account-settings-open", "album-menu-home"]) {
        const node = $(id);
        if (!node) continue;
        if (previous.nextElementSibling !== node) previous.after(node);
        previous = node;
      }
      headerOther.hidden = true;
      headerOther.open = false;
      window.CARD_MENU_MOTION?.decorate();
    }
    window.CARD_HEADER_LAYOUT = () => placeHeaderOther(true);
    placeHeaderOther();

    const totalProgressCard = document.querySelector(
      "#collection > .progress-card",
    );
    if (totalProgressCard) {
      totalProgressCard.querySelector("div > span").textContent = "総取得率";
      totalProgressCard.insertBefore($("series-progress"), $("filtered-rate"));
    }

    const albumHomeLink = $("header-title").closest("a");
    menuHomeButton.onclick = () => albumHomeLink?.click();
    if (albumHomeLink)
      albumHomeLink.addEventListener("click", (event) => {
        if (
          event.button !== 0 ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        closeMenu();
        if (session && !maintenanceActive) {
          screen("selection");
          history.replaceState(null, "", location.pathname + location.search);
        } else screen("auth");
      });
    const animatedFilterPanel = $("filter-panel");
    animatedFilterPanel
      .querySelector("summary")
      .addEventListener("click", (event) => {
        event.preventDefault();
        const content = animatedFilterPanel.querySelector(".filter-content");
        const expanded = !(
          revealStates.get(content)?.expanded ?? animatedFilterPanel.open
        );
        if (expanded) animatedFilterPanel.open = true;
        animateReveal(content, expanded, () => {
          if (!expanded) animatedFilterPanel.open = false;
          content.hidden = false;
        });
      });

    normalizeAlbumArt();
    randomizeAuthTheme();
    $("auth")
      .querySelectorAll(".account-retention-note")
      .forEach((note) => {
        note.hidden = true;
      });
    const confirmPasswordButton = $("signup-password-form").querySelector(
      'button[type="submit"]',
    );
    if (confirmPasswordButton)
      confirmPasswordButton.textContent = "パスワードを確定する";
    // ログイン画面は再読み込みし、ログイン後は表示中の情報を更新する。
    (() => {
      if (!("ontouchstart" in window) && !navigator.maxTouchPoints) return;
      const style = document.createElement("style");
      style.textContent = `
        html.card-pull-refresh { overscroll-behavior-y:none; }
        html.card-pull-active { overflow-anchor:none; }
        #card-pull-status { display:flex;flex-direction:column;justify-content:center;align-items:center;
          gap:7px;height:0;max-width:850px;margin:0 auto;padding:0;box-sizing:border-box;
          overflow:hidden;color:var(--accent,#a36389);background:transparent;text-align:center;
          pointer-events:none;user-select:none;transition:height 200ms ease,opacity 180ms ease; }
        #card-pull-status[hidden] { display:none!important; }
        #card-pull-status[data-dragging] { transition:none; }
        #card-pull-status .card-pull-wheel { display:block;flex:0 0 32px;width:32px;height:32px; }
        #card-pull-status svg { display:block;width:32px;height:32px;overflow:visible; }
        #card-pull-status .card-pull-track { stroke:var(--line,#eadfe7); }
        #card-pull-status .card-pull-arc { stroke:currentColor;stroke-linecap:round; }
        #card-pull-status .card-pull-label { margin:0;font-size:11px;font-weight:600;line-height:1.5;
          color:var(--muted,#8c7787);letter-spacing:.02em;white-space:nowrap; }
        #card-pull-status[data-state="ready"] .card-pull-label { color:var(--accent,#a36389); }
        #card-pull-status[data-state="busy"] .card-pull-wheel { animation:card-pull-spin .85s linear infinite; }
        @keyframes card-pull-spin { to {transform:rotate(360deg);} }
        @media(prefers-reduced-motion:reduce) {
          #card-pull-status {transition:none;}
          #card-pull-status[data-state="busy"] .card-pull-wheel {animation:none;}
        }
      `;
      document.head.append(style);
      const root = document.documentElement;
      root.classList.add("card-pull-refresh");
      const indicator = document.createElement("div");
      indicator.id = "card-pull-status";
      indicator.hidden = true;
      indicator.setAttribute("role", "status");
      indicator.setAttribute("aria-live", "polite");
      indicator.setAttribute("aria-atomic", "true");
      indicator.innerHTML = `<span class="card-pull-wheel" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><circle class="card-pull-track" cx="20" cy="20" r="15" stroke-width="3"/><circle class="card-pull-arc" cx="20" cy="20" r="15" stroke-width="3" stroke-dasharray="94.248" stroke-dashoffset="94.248" transform="rotate(-90 20 20)"/></svg></span><span class="card-pull-label"></span>`;
      const wheel = indicator.querySelector(".card-pull-wheel");
      const arc = indicator.querySelector(".card-pull-arc");
      const label = indicator.querySelector(".card-pull-label");
      let gesture = null, refreshing = false, lastRefresh = 0;
      let frame = null, closeTimer = null, busyView = null, busyUser = null;
      const threshold = 110;
      const top = () => (document.scrollingElement?.scrollTop || window.scrollY || 0) <= 1;
      const visible = (id) => $(id) && !$(id).hidden;
      const viewIds = ["auth", "selection", "collection", "all-collection", "verse"];
      const currentView = () => viewIds.find(visible);
      function available() {
        if (refreshing || document.hidden ||
            document.querySelector("dialog[open], #nav.open") ||
            (window.visualViewport && Math.abs(window.visualViewport.scale - 1) > 0.05)) return false;
        const view = currentView();
        if (view === "auth")
          return !session && mode === "login" && !invitationPage &&
            !callbackPending && !$("auth-submit").disabled &&
            !document.body.classList.contains("auth-checking");
        if (!session || !db || maintenanceActive || catalogLoading ||
            saving.size || favoriteSaving.size) return false;
        if (view === "all-collection") return !!window.CARD_ALL?.canPullRefresh();
        if (view === "verse") return !!window.CARD_VERSE?.canPullRefresh();
        return !!view;
      }
      function nestedScroll(target) {
        for (let el = target; el && el !== document.body; el = el.parentElement) {
          if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
        }
        return false;
      }
      function mount(view) { $(view)?.before(indicator); }
      function clearFrame() { if (frame !== null) cancelAnimationFrame(frame); frame = null; }
      function hide(immediate = false) {
        clearFrame(); clearTimeout(closeTimer);
        indicator.removeAttribute("data-dragging");
        indicator.removeAttribute("aria-busy");
        indicator.style.height = "0px";
        if (immediate) { indicator.hidden = true; root.classList.remove("card-pull-active"); }
        else closeTimer = setTimeout(() => {
          indicator.hidden = true;
          root.classList.remove("card-pull-active");
          label.textContent = "";
        },220);
      }
      function paint(distance) {
        clearTimeout(closeTimer);
        const progress = Math.min(1, Math.max(0, distance / threshold));
        const height = Math.min(112, distance <= threshold ? distance * .72 : threshold * .72 + (distance-threshold) * .18);
        indicator.hidden = false;
        indicator.setAttribute("data-dragging", "");
        indicator.dataset.state = progress >= 1 ? "ready" : "pull";
        root.classList.add("card-pull-active");
        indicator.style.height = height + "px";
        arc.style.strokeDashoffset = String(94.248 * (1 - progress * .86));
        wheel.style.transform = `rotate(${progress * 130}deg)`;
        const text = progress >= 1 ? "離すと更新" : "下に引いて更新";
        if (label.textContent !== text) label.textContent = text;
      }
      function showBusy(view) {
        clearFrame(); clearTimeout(closeTimer); mount(view);
        indicator.removeAttribute("data-dragging");
        indicator.dataset.state = "busy";
        indicator.setAttribute("aria-busy", "true");
        indicator.hidden = false;
        root.classList.add("card-pull-active");
        wheel.style.transform = "";
        arc.style.strokeDashoffset = String(94.248 * .25);
        indicator.style.height = "78px";
        label.textContent = "更新中…";
      }
      function cancel(immediate = false) { gesture = null; if (!refreshing) hide(immediate); }
      document.addEventListener("touchstart", (event) => {
        cancel(true);
        if (event.touches.length !== 1 || !top() || !available() ||
            event.target.closest("input,textarea,select,button,a,label,summary,[contenteditable]:not([contenteditable='false'])") ||
            nestedScroll(event.target)) return;
        const touch = event.touches[0];
        gesture = { x:touch.clientX, y:touch.clientY, id:touch.identifier, view:currentView(), distance:0 };
        mount(gesture.view);
      }, {passive:true});
      document.addEventListener("touchmove", (event) => {
        if (!gesture) return;
        const touch = event.touches[0];
        if (event.touches.length !== 1 || touch.identifier !== gesture.id ||
            !top() || !available() || currentView() !== gesture.view) return cancel();
        const dy = touch.clientY - gesture.y, dx = Math.abs(touch.clientX - gesture.x);
        if (dy < -4 || dx > Math.max(12, dy * .7)) return cancel();
        if (dy <= 8) { gesture.distance = 0; hide(); return; }
        if (!event.cancelable) return cancel();
        event.preventDefault(); gesture.distance = dy;
        if (frame === null) frame = requestAnimationFrame(() => {
          frame = null;
          if (gesture) paint(gesture.distance);
        });
      }, {passive:false});
      document.addEventListener("touchend", async (event) => {
        if (!gesture) return;
        const pull = gesture; gesture = null;
        const released = Array.from(event.changedTouches).some(t => t.identifier === pull.id);
        if (!released || event.touches.length || pull.distance < threshold || !top() ||
            !available() || currentView() !== pull.view) { hide(); return; }
        if (lastRefresh && Date.now() - lastRefresh < 10000) {
          hide();toast("少し待ってから更新してください");return;
        }
        if (pull.view !== "auth" && navigator.onLine === false) { hide();toast("インターネット接続を確認してください");return; }
        lastRefresh = Date.now(); refreshing = true; busyView = pull.view; busyUser = session?.user?.id;
        showBusy(pull.view);
        try {
          if (pull.view === "auth") {
            location.reload();
          } else if (pull.view === "selection") {
            albumNewsFetchedAt = 0;
            for (const id of ["album-notices","album-updates"]) delete $(id).dataset.fetchedAt;
            await Promise.all([loadAlbumNews(), refreshAlbumOwnerSummary(true),
              ownerMode === "coordinate" ? refreshOwnerCoordinateSummary(true) : Promise.resolve()]);
          } else if (pull.view === "all-collection") await window.CARD_ALL.pullRefresh();
          else if (pull.view === "verse") await window.CARD_VERSE.pullRefresh();
          else {
            await Promise.all([loadOwnership(true), loadFavorites(true)]);
            if (currentView() === pull.view) await catalogRefreshButton.onclick();
          }
        } catch (error) { toast(window.CARD_ERROR.message(error)); }
        finally { refreshing = false; busyView = busyUser = null; hide(); }
      }, {passive:true});
      document.addEventListener("touchcancel", () => cancel(), {passive:true});
      document.addEventListener("visibilitychange", () => {
        gesture = null;
        if (document.hidden) hide(true);
        else if (refreshing && busyView === currentView() && busyUser === session?.user?.id) showBusy(busyView);
      });
      window.addEventListener("pagehide", () => { gesture = null; hide(true); });
      const viewObserver = new MutationObserver(records => {
        if (!records.some(record => viewIds.includes(record.target.id))) return;
        if ((gesture && currentView() !== gesture.view) || (busyView && currentView() !== busyView)) {
          gesture = null; hide(true);
        }
      });
      viewObserver.observe(document.querySelector("main") || document.body,
        {attributes:true, subtree:true, attributeFilter:["hidden"]});
    })();
    window.CARD_ALL_HOST = {
      client: () => db,
      session: () => session,
      game: () => game,
      maintenance: () => maintenanceActive,
      toast,
      open(id) {
        if (!session || maintenanceActive) return;
        game = "aikatsu";
        document.body.classList.remove("game-aipri", "game-primagi");
        screen(id);
      },
      back: () => chooseGame("aikatsu"),
    };
    window.CARD_VERSE_HOST = {
      cardInformation(card) {
        const info = card.id.startsWith("aikatsu-all:")
          ? Object.entries({ だん数: card.series, ...card.details })
          : cardFields(card.game, card.family).map(([key, label]) => [
              key === "family" ? "シリーズ" : label,
              key === "rarity" ? displayRarity(card) : card[key],
            ]);
        if (card.game === "aikatsu" && !card.id.startsWith("aikatsu-all:"))
          info.push([
            "AP",
            cardAP(card) === null
              ? "未確認"
              : cardAP(card).toLocaleString("ja-JP") + " AP",
          ]);
        return {
          name: name(card),
          fields: info,
          rarity: card.id.startsWith("aikatsu-all:")
            ? values(card.details?.["レアリティ"]).join(" ／ ") ||
              "レアリティ未取得"
            : displayRarity(card),
        };
      },
      cardCharacter: (id) =>
        window.CARD_ALL?.character(id) ||
        catalog.cards.find((c) => c.id === id)?.character ||
        "",
      client: () => db,
      session: () => session,
      family: () => aipriFamily,
      game: () => game,
      maintenance: () => maintenanceActive,
      screen,
      toast,
      reveal: animateReveal,
      star: favoriteStar,
      representativeCard: (family) => {
        const candidates = catalog.cards.filter(
          (c) => c.game === "aipri" && c.family === family && c.front,
        );
        return (
          (
            candidates.find(
              (c) =>
                c.code === (family === "おねがい" ? "OA4-001" : "APR6-001"),
            ) || candidates[0]
          )?.front || ""
        );
      },
      cards: (family) => {
        if (family === "primagi") {
          game = null;
          screen("selection");
          updateHeader();
          history.replaceState(null, "", location.pathname);
          return;
        }
        aipriFamily = family;
        chooseGame("aipri");
      },
    };
    const verseScript = document.createElement("script");
    window.CARD_TRADE_HOST = {
      async refreshCommandData() {
        ownerSummaryAt = -Infinity;
        await Promise.all([loadOwnership(true), loadFavorites(true)]);
        window.CARD_VERSE?.reset();
        window.CARD_TRADE?.reset();
        if (game) render();
      },
      client: () => db,
      session: () => session,
      maintenance: () => maintenanceActive,
      game: () => game,
      family: () => aipriFamily,
      cards: () => catalog.cards,
      ownershipImage: (isVerse) =>
        isVerse ? window.CARD_VERSE?.ownershipImage() : cardOwnershipImage(),
      verse: () => window.CARD_VERSE?.tradeData(),
      quantity: (kind, id) =>
        kind === "card"
          ? quantityOf(id)
          : (window.CARD_VERSE?.tradeQuantity(kind, id) ?? 0),
      isVerse: () => !!$("verse") && !$("verse").hidden,
      screen,
      toast,
      back: () => {
        if (game === "primagi") {
          window.CARD_VERSE.open("primagi");
          return;
        }
        if (!game) {
          screen("selection");
          return;
        }
        screen("collection");
        render();
      },
      changed: (resetPage = false) => {
        if (resetPage) page = 1;
        if (game) {
          fillFilters();
          render(true);
        }
        window.CARD_VERSE?.refreshTrade(resetPage);
        if (selected) updateModalOwnership();
      },
    };

    let shareVerseWaiting = null;
    function requireShareVerse() {
      if (window.CARD_VERSE) return Promise.resolve(window.CARD_VERSE);
      if (!shareVerseWaiting) {
        shareVerseWaiting = new Promise((resolve, reject) => {
          const finish = () => {
            clearTimeout(timer);
            verseScript.removeEventListener("load", finish);
            verseScript.removeEventListener("error", finish);
            if (window.CARD_VERSE) resolve(window.CARD_VERSE);
            else
              reject(
                Error(
                  "コーデ機能を読み込めませんでした。ページを再読み込みしてください。",
                ),
              );
          };
          const timer = setTimeout(finish, 15000);
          verseScript.addEventListener("load", finish);
          verseScript.addEventListener("error", finish);
        }).catch((error) => {
          shareVerseWaiting = null;
          throw error;
        });
      }
      return shareVerseWaiting;
    }
    const allShareLabels = Object.freeze({
      "all-cardlist": "アイカツ！",
      "all-stars": "アイカツスターズ！",
      "all-friends": "アイカツフレンズ！",
      "all-onparade": "アイカツオンパレード！",
      "all-planet": "アイカツプラネット！",
      "all-academy": "アイカツアカデミー！",
    });
    window.CARD_SHARE_HOST = {
      async scopeItems(scope) {
        if (Object.hasOwn(allShareLabels, scope))
          return window.CARD_ALL.shareCatalog(scope);
        if (scope.startsWith("verse-"))
          return (await requireShareVerse()).shareCatalog(scope.slice(6));
        return catalog.cards.filter((c) =>
          scope === "aikatsu"
            ? c.game === "aikatsu"
            : c.game === "aipri" &&
              [scope, scope === "onegai" ? "おねがい" : "ひみつ"].includes(
                c.family,
              ),
        );
      },
      async rates(scopes, seriesFilters = {}) {
        const uid = session?.user.id;
        if (!uid) throw Error("再ログインしてください。");
        const result = {};
        const cardScopes = scopes.filter(
          (scope) =>
            !scope.startsWith("verse-") &&
            !Object.hasOwn(allShareLabels, scope),
        );
        if (cardScopes.length) {
          if (!ownershipReady) await loadOwnership();
          if (!ownershipReady || uid !== session?.user.id)
            throw Error("所持状況を確認できませんでした。");
          for (const scope of cardScopes) {
            const cards = catalog.cards.filter((c) =>
              scope === "aikatsu"
                ? c.game === "aikatsu"
                : c.game === "aipri" &&
                  [scope, scope === "onegai" ? "おねがい" : "ひみつ"].includes(
                    c.family,
                  ),
            );
            if (!cards.length)
              throw Error("カード情報の読み込み後にもう一度開いてください。");
            const visible = Array.isArray(seriesFilters[scope])
              ? cards.filter((c) =>
                  values(c.series).some((label) =>
                    seriesFilters[scope].includes(label),
                  ),
                )
              : cards;
            result[scope] = (
              visible.length
                ? (visible.filter((c) => owned.has(c.id)).length /
                    visible.length) *
                  100
                : 0
            ).toFixed(1);
          }
        }
        if (scopes.some((scope) => scope.startsWith("verse-"))) {
          const verse = await requireShareVerse();
          Object.assign(result, await verse.shareRates(scopes, seriesFilters));
        }
        const allScopes = scopes.filter((scope) =>
          Object.hasOwn(allShareLabels, scope),
        );
        if (allScopes.length)
          Object.assign(
            result,
            await window.CARD_ALL.shareRates(allScopes, seriesFilters),
          );
        if (uid !== session?.user.id) throw Error("再ログインしてください。");
        return result;
      },
      client: () => db,
      session: () => session,
      maintenance: () => maintenanceActive,
      closeMenu,
      toast,
      base: () => siteBase.href,
    };

    window.CARD_NOTICE_CONTEXT = () => ({ ready: !document.body.classList.contains("auth-checking"), signedIn: !!session?.user?.id, busy: saving.size > 0 || favoriteSaving.size > 0 || accountActionBusy || signupBusy || signupIssueBusy || window.CARD_UI_SETTINGS?.busy?.() || window.CARD_ADVANCED_SETTINGS?.busy?.(), database: window.CARD_DB?.key, series: document.querySelector("#verse:not([hidden])") ? "verse-" + window.CARD_VERSE?.family?.() : document.querySelector("#all-collection:not([hidden])") ? "all" : document.querySelector("#collection:not([hidden])") ? game === "aikatsu" ? "encore" : game === "aipri" ? aipriFamily === "おねがい" ? "onegai" : "aipri" : game : null });
    init();

    /* dropdowns.js */

    /* card-columns.js */
    (() => {
      "use strict";
      const grid = document.getElementById("cards");
      const control = document.querySelector(".mobile-column-control");
      if (!grid || !control) return;
      const key = "card-album-mobile-columns";
      let columns = "3";
      try {
        const saved = localStorage.getItem(key);
        if (saved === "2" || saved === "3") columns = saved;
      } catch {}
      function apply(value) {
        columns = value === "3" ? "3" : "2";
        grid.dataset.mobileColumns = columns;
        control.querySelectorAll("[data-card-columns]").forEach((button) => {
          button.setAttribute(
            "aria-pressed",
            String(button.dataset.cardColumns === columns),
          );
        });
      }
      control.addEventListener("click", (event) => {
        const button = event.target.closest("[data-card-columns]");
        if (!button || !control.contains(button)) return;
        apply(button.dataset.cardColumns);
        try {
          localStorage.setItem(key, columns);
        } catch {}
      });
      apply(columns);
    })();

    /* ui-settings.js */
    (() => {
      "use strict";
      const $ = (id) => document.getElementById(id);
      const key = "card-display-preferences-v1";
      const options = [
        ["grayscale", "非所持カードを白黒にする", "一覧の画像に適用します"],
        ["playQuantity", "プレイモード中の所持数変更", "OFFでは画像と情報だけを表示します。"],
        ["showCourtesyCards", "配慮非表示カードを表示する", "パラレル（サプライズ）カードやシークレット、発売前などの事情により非表示になっているものを表示します。"],
        ["fadeUnowned", "非所持カードを薄くする", "一覧の画像を半透明で表示します"],
        [
          "hideText",
          "一覧の文字情報を非表示にする",
          "画像と所持ボタンを中心に表示します",
        ],
        ["hideRates", "取得率を非表示にする", "取得率と、その内訳を隠します"],
        [
          "versePartsAsOwned",
          "持っているにパーツコンプを含める",
          "バースの所持状態の絞り込みに適用します。OFFではパーツコンプは「一部持っている」に含まれます。色・タグ・収集率は変わりません。",
        ],
      ];
      const textOptions = [
        ["hideName", "カード名・コーデ名"],
        ["hideCode", "カード番号・コーデ番号"],
        ["hideCharacter", "キャラ名"],
        ["hideRarity", "レアリティ"],
        ["hideSong", "曲名"],
        ["hideVariant", "パラレル表記"],
      ];
      const textKeys = new Set(textOptions.map(([id]) => id));
      let prefs = {};
      const dialog = document.createElement("dialog");
      dialog.id = "display-settings-dialog";
      dialog.setAttribute("aria-labelledby", "display-settings-title");
      dialog.innerHTML = `<div class="modal-top"><h2 id="display-settings-title">詳細設定</h2><button type="button" id="display-settings-close" aria-label="閉じる">×</button></div><h3 class="display-settings-section-title">表示</h3><div class="display-settings-options">${options.map(([id, label, help]) => `<div><span class="display-setting-label"><span>${label}</span><small>${help}</small></span><button type="button" role="switch" data-display-setting="${id}" aria-label="${label}" aria-checked="false"><span aria-hidden="true"></span></button></div>`).join("")}</div><p class="display-settings-note">表示設定はアカウントに保存され、別の端末でも引き継がれます。</p><p role="status" id="display-settings-status"></p>`;
      document.body.append(dialog);
      window.CARD_MENU_MOTION?.bind(dialog, "display-settings-open", dialog.querySelector(".modal-top"), $("display-settings-title"), $("display-settings-close"));
      const textSettings = document.createElement("section");
      textSettings.className = "display-text-settings";
      textSettings.setAttribute("role", "group");
      textSettings.setAttribute("aria-labelledby", "display-text-settings-title");
      textSettings.hidden = true;
      textSettings.innerHTML = `<h4 id="display-text-settings-title">非表示にする文字情報</h4><p>チェックした項目を一覧から隠します。</p><div>${textOptions.map(([id, label]) => `<label><input type="checkbox" data-text-setting="${id}"><span>${label}</span></label>`).join("")}</div>`;
      dialog
        .querySelector('[data-display-setting="hideText"]')
        .closest("div")
        .after(textSettings);
      dialog
        .querySelector('[data-display-setting="hideText"]')
        .setAttribute("aria-controls", "display-text-options");
      textSettings.id = "display-text-options";
      const normalize = (value) =>
        Object.fromEntries(
          [...options, ...textOptions].map(([id]) => [
            id,
            id === "versePartsAsOwned" || textKeys.has(id)
              ? value?.[id] !== false
              : value?.[id] === true,
          ]),
        );
      let owner = null,
        ready = false,
        generation = 0;
      let loading = null,
        saving = false,
        saveTimer = null;
      let pending = {}, unresolved = {}, unresolvedErrors={}, loadedGroups = new Set(), settingsClient = null;
      const currentUser = () => window.CARD_SHARE_HOST?.session()?.user.id || null;
      const client = () => window.CARD_SHARE_HOST.client();
      const localKey = (user) => key + ":" + (window.CARD_DB?.key || "main") + ":" + user;
      function storeLocal() {
        if (!owner || loadedGroups.size!==2 || Object.keys(pending).length || Object.keys(unresolved).length) return;
        try { localStorage.setItem(localKey(owner), JSON.stringify(prefs)); } catch {}
      }
      function initialFor(user) {
        try {
          const cached = localStorage.getItem(localKey(user)) || localStorage.getItem(key + ":" + user);
          if (cached) return normalize(JSON.parse(cached));
          const migrated = localStorage.getItem(key + ":migrated-user");
          if (!migrated || migrated === user) return normalize(JSON.parse(localStorage.getItem(key) || "{}"));
        } catch {}
        return normalize({});
      }
      const groupOf = id => textKeys.has(id) ? "text" : "base";
      const pick = (obj, group) => Object.fromEntries(Object.entries(obj).filter(([id])=>groupOf(id)===group));
      const message = text => { $("display-settings-status").textContent = text; };
      async function readTextSnapshot(c,user,current,initial) {
        const r=await window.CARD_NETWORK.readResult(()=>c.from("card_album_list_text_preferences").select("settings").eq("user_id",user).maybeSingle(),current);
        if(r.error)throw r.error;
        const raw=r.data?.settings ?? null;
        if(r.data && (!raw || typeof raw!=="object" || Array.isArray(raw)))throw Error("Invalid display settings");
        return {raw,values:pick(normalize(raw||initial),"text")};
      }
      async function readGroup(group,c,user,current,initial) {
        if(group==="base"){
          const r=await window.CARD_NETWORK.readResult(()=>c.rpc("card_album_display_load",{p_initial:pick(initial,"base")}),current);
          if(r.error||!r.data)throw r.error||Error("response");
          return pick(normalize(r.data),"base");
        }
        return (await readTextSnapshot(c,user,current,initial)).values;
      }
      async function writeTextPatch(c,user,snapshot,patch) {
        const table=c.from("card_album_list_text_preferences");
        const settings={...(snapshot.raw||snapshot.values),...patch};
        // Compare the entire original JSONB value atomically. A concurrent
        // update returns no row; the caller rereads instead of overwriting.
        const query=snapshot.raw===null
          ? table.insert({user_id:user,settings})
          : table.update({settings}).eq("user_id",user).eq("settings",JSON.stringify(snapshot.raw));
        const result=await query.select("settings").maybeSingle();
        if(result.error||!result.data?.settings)throw result.error||Error("Display settings changed");
        return result;
      }
      async function flushSettings() {
        clearTimeout(saveTimer); saveTimer=null;
        if(saving||!owner||owner!==currentUser()||document.hidden||navigator.onLine===false||
          (!Object.keys(pending).length&&!Object.keys(unresolved).length))return;
        const user=owner,g=generation,c=settingsClient;
        const current=()=>g===generation&&user===currentUser()&&c===client();
        saving=true;
        let conflict=false,failed=false;
        const adopt=(group,remote)=>{prefs={...prefs,...remote,...pending};loadedGroups.add(group);};
        try {
          for(const group of ["base","text"]){
            if(!current()||!loadedGroups.has(group))continue;
            const old=pick(unresolved,group);
            if(Object.keys(old).length){
              try{
                const remote=await readGroup(group,c,user,current,initialFor(user));
                if(!current())return;
                const matched=Object.entries(old).every(([k,v])=>remote[k]===v);
                conflict ||= !matched;
                if(matched)window.CARD_DIAGNOSTICS?.saveOutcome?.(unresolvedErrors[group],"saved");delete unresolvedErrors[group];
                for(const k of Object.keys(old))delete unresolved[k];
                adopt(group,remote);
              }catch{failed=true;continue;}
            }
            const patch=pick(pending,group);
            if(!Object.keys(patch).length)continue;
            let snapshot;
            try{
              if(group==="text"){
                // Snapshot the original JSONB, including fields from newer clients.
                snapshot=await readTextSnapshot(c,user,current,initialFor(user));
                if(!current())return;
              }
              for(const k of Object.keys(patch))if(pending[k]===patch[k])delete pending[k];
              Object.assign(unresolved,patch);
              const r=group==="base" ? await c.rpc("card_album_display_save",{p_patch:patch}) :
                await writeTextPatch(c,user,snapshot,patch);
              if(!current())return;
              if(r.error||(group==="base"&&!r.data))throw r.error||Error("response");
              for(const k of Object.keys(patch))delete unresolved[k];
              adopt(group,pick(normalize(group==="base"?r.data:r.data.settings),group));
            }catch(error){
              if(!current())return;
              if(!Object.keys(pick(unresolved,group)).length){failed=true;continue;}
              unresolvedErrors[group]=error;
              try{
                const confirmed=await readGroup(group,c,user,current,initialFor(user));
                if(!current())return;
                const matched=Object.entries(patch).every(([k,v])=>confirmed[k]===v);
                conflict ||= !matched;
                if(matched)window.CARD_DIAGNOSTICS?.saveOutcome?.(error,"saved");delete unresolvedErrors[group];
                for(const k of Object.keys(patch))delete unresolved[k];
                adopt(group,confirmed);
              }catch{failed=true;}
            }
          }
          if(!current())return;
          storeLocal();apply();
          if(failed)message("設定の保存結果を確認できません。再接続時に確認します。");
          else if(conflict)message("サーバーの最新設定を反映しました。必要に応じて設定し直してください。");
          else if(!Object.keys(pending).length&&!Object.keys(unresolved).length){message("");window.CARD_UI_MOTION?.saved($("display-settings-status"));}
        }finally{if(g===generation)saving=false;}
        if(current()&&!failed&&Object.keys(pending).some(k=>loadedGroups.has(groupOf(k))))void flushSettings();
      }
      async function loadSettings() {
        if(!owner||loading||currentUser()!==owner||document.hidden||navigator.onLine===false)return;
        const user=owner,g=generation,c=settingsClient,initial=initialFor(user);
        const current=()=>g===generation&&user===currentUser()&&c===client();
        const task=(async()=>{
          const results=await Promise.allSettled(["base","text"].map(async group=>{
            if(loadedGroups.has(group))return;
            const remote=await readGroup(group,c,user,current,initial);
            if(!current())return;
            prefs={...prefs,...remote,...pending};loadedGroups.add(group);
          }));
          if(!current())return;
          ready=loadedGroups.size===2;
          if(ready){
            storeLocal();
            try{localStorage.setItem(key+":migrated-user",user);}catch{}
          }
          message(results.some(r=>r.status==="rejected")?"一部の表示設定を取得できませんでした。再接続時に確認します。":"");
        })().finally(()=>{if(g===generation){loading=null;apply();}});
        loading=task;return task;
      }
      let appliedPartsAsOwned = true;
      function compactListText() {
        const active = prefs.hideText === true;
        const fields = [
          [".card-name", "hideName"],
          [".card-meta", "hideCharacter"],
          [".card-song", "hideSong"],
          [".parallel-tag", "hideVariant"],
        ];
        for (const card of document.querySelectorAll(
          "#cards .card, #all-cards .card",
        )) {
          const text = card.querySelector(".card-text-trigger");
          const visible = fields.some(([selector, setting]) => {
            const node = text?.querySelector(selector);
            return (
              node?.textContent.trim() && (!active || prefs[setting] === false)
            );
          });
          text?.classList.toggle("is-text-empty", active && !visible);
          const row = card.querySelector(".card-code-row");
          const code = row?.querySelector(".card-code-link");
          const rarity = row?.querySelector(".card-rarity");
          const hasCode =
            code?.textContent.trim() && (!active || prefs.hideCode === false);
          const hasRarity =
            rarity?.textContent.trim() &&
            (!active || prefs.hideRarity === false);
          row?.classList.toggle(
            "is-code-empty",
            active && !hasCode && !hasRarity,
          );
        }
      }
      const listTextObserver = new MutationObserver((records) => {
        if (
          records.some(
            (record) =>
              record.target.nodeType === 1 &&
              record.target.closest("#cards, #all-cards"),
          )
        )
          compactListText();
      });
      listTextObserver.observe(document.body, {
        childList: true,
        subtree: true,
      });
      function apply() {
        textSettings.hidden = prefs.hideText !== true;
        dialog
          .querySelector('[data-display-setting="hideText"]')
          .setAttribute("aria-expanded", String(!textSettings.hidden));
        for (const [id] of textOptions) {
          document.body.classList.toggle(
            "display-" + id,
            prefs.hideText === true && prefs[id] !== false,
          );
          const input = textSettings.querySelector(
            `[data-text-setting="${id}"]`,
          );
          input.checked = prefs[id] !== false;
          input.disabled = !loadedGroups.has("text");
        }
        const includeParts = prefs.versePartsAsOwned !== false;
        if (includeParts !== appliedPartsAsOwned) {
          appliedPartsAsOwned = includeParts;
          window.CARD_VERSE?.refreshOwnershipFilter();
        }
        for (const [id] of options) {
          document.body.classList.toggle("display-" + id, prefs[id] === true);
          dialog
            .querySelector(`[data-display-setting="${id}"]`)
            .setAttribute("aria-checked", String(prefs[id] === true));
          dialog.querySelector(`[data-display-setting="${id}"]`).disabled =
            !loadedGroups.has("base");
        }
        compactListText();
        document.dispatchEvent(new Event("card-ui-settings-changed"));
      }
      dialog.addEventListener("click", (event) => {
        const button = event.target.closest("[data-display-setting]");
        if (!button) return;
        if (!loadedGroups.has("base") || owner !== currentUser()) return;
        const setting = button.dataset.displaySetting;
        prefs[setting] = !prefs[setting];
        pending[setting] = prefs[setting];
        apply();
        storeLocal();
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flushSettings, 250);
      });
      textSettings.addEventListener("change", (event) => {
        const input = event.target.closest("[data-text-setting]");
        if (!input || !loadedGroups.has("text") || owner !== currentUser()) return;
        prefs[input.dataset.textSetting] = input.checked;
        pending[input.dataset.textSetting] = input.checked;
        apply();
        storeLocal();
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flushSettings, 250);
      });
      $("display-settings-open").onclick = () => {
        if (
          !window.CARD_SHARE_HOST?.session() ||
          window.CARD_SHARE_HOST.maintenance()
        )
          return;
        if (!ready) loadSettings();
        if (Object.keys(pending).length || Object.keys(unresolved).length) flushSettings();
        dialog.showModal();
        $("display-settings-close").focus({ preventScroll: true });
      };
      dialog.addEventListener("close", () => {
        flushSettings();
      });
      $("display-settings-close").onclick = () => dialog.close();
      const resumeSettings=()=>{if(!document.hidden&&owner){if(!ready)void loadSettings();void flushSettings();}};
      window.addEventListener("online",resumeSettings);
      document.addEventListener("visibilitychange",resumeSettings);
      window.CARD_UI_SETTINGS = {
        busy:()=>saving||Object.keys(pending).length>0,
        get(id) {
          return id === "versePartsAsOwned"
            ? prefs[id] !== false
            : prefs[id] === true;
        },
        sync() {
          const user = currentUser();
          if (user !== owner || (user && settingsClient!==client())) {
            generation++;
            clearTimeout(saveTimer);
            owner = user; settingsClient=user?client():null; loadedGroups.clear(); unresolved={};unresolvedErrors={};
            ready = false;
            loading = null;
            saving = false;
            pending = {};
            prefs = user ? initialFor(user) : {};
            $("display-settings-status").textContent = "";
            apply();
            if (user) loadSettings();
          }
          const active = !!user;
          $("display-settings-open").hidden = !active;
          if (!active && dialog.open) dialog.close();
        },
      };
      function theme() {
        try {
          sessionStorage.setItem(
            "card-active-theme",
            document.body.classList.contains("game-primagi")
              ? "primagi"
              : document.body.classList.contains("game-aipri")
                ? "aipri"
                : "aikatsu",
          );
        } catch {}
      }
      theme();
      new MutationObserver(theme).observe(document.body, {
        attributes: true,
        attributeFilter: ["class"],
      });
      function contactLink(event) {
        const link = event.target.closest("a[href]");
        if (!link) return;
        const url = new URL(link.href, location.href);
        if (
          url.origin === location.origin &&
          /\/contact\/?$/.test(url.pathname)
        ) {
          url.searchParams.set(
            "theme",
            document.body.classList.contains("game-primagi")
              ? "primagi"
              : document.body.classList.contains("game-aipri")
                ? "aipri"
                : "aikatsu",
          );
          link.href = url.href;
        }
      }
      document.addEventListener("pointerdown", contactLink, true);
      document.addEventListener("click", contactLink, true);
      apply();
      window.CARD_UI_SETTINGS.sync();
    })();

    /* Account tools live independently from display preferences. */
    (() => {
      const userIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg>';
      const dialog = document.createElement("dialog");
      dialog.id = "account-settings-dialog";
      dialog.setAttribute("aria-labelledby", "account-settings-title");
      dialog.innerHTML = `<div class="modal-top"><h2 id="account-settings-title">アカウント</h2><button type="button" id="account-settings-close" aria-label="閉じる">×</button></div>
        <div class="account-settings-body">
          <div class="account-profile"><span class="account-avatar">${userIcon}</span><div class="account-profile-text"><strong id="account-profile-name"></strong><small>ログイン中</small></div></div>
          <section id="account-identity-section" aria-label="アルバムID"></section>
          <div class="account-quota"></div>
          <div class="account-direct-actions" aria-label="アカウント操作"></div>
        </div>`;
      document.body.append(dialog);
      const edit = $("edit-nickname");
      edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4 5 5M4 20l1-6L16 3a2 2 0 0 1 5 5L10 19z"/></svg><span>変更</span>';
      edit.className = "account-edit-button";
      edit.setAttribute("aria-label", "ニックネーム変更");
      edit.setAttribute("aria-haspopup", "dialog");
      dialog.querySelector(".account-profile").append(edit);
      $("nickname-heading").textContent = "ニックネーム変更";
      $("nickname-cancel").textContent = "キャンセル";
      $("nickname-save").textContent = "変更を保存";
      $("profile-nickname").maxLength = 16;
      $("account-identity-section").append(document.querySelector(".logout-identity"));
      dialog.querySelector(".logout-identity-label").textContent = "アルバムID";
      const actions = dialog.querySelector(".account-direct-actions");
      actions.append($("logout"), $("account-delete-open"));
      $("logout").innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v16h5M10 12h11m-4-4 4 4-4 4"/></svg><span>ログアウト</span>';
      $("account-delete-open").innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/></svg><span>アカウント削除</span>';
      for (const button of actions.querySelectorAll("button")) button.setAttribute("aria-haspopup", "dialog");
      window.CARD_MENU_MOTION?.bind(dialog, "account-settings-open", dialog.querySelector(".modal-top"), $("account-settings-title"), $("account-settings-close"));
      let owner = null;
      function sync() {
        const next = session?.user.id || null;
        accountButton.hidden = !next;
        if (owner !== next) {
          owner = next;
          dialog.close();
          $("logout-dialog").close();
          closeNicknameEditor();
          $("account-id-value").textContent = "";
          $("account-id-copy").disabled = true;
          $("account-id-message").textContent = "";
          $("profile-nickname").value = "";
          $("nickname-message").textContent = "";
          dialog.querySelector(".account-quota [data-qr-remaining]")?.replaceChildren(document.createTextNode("読み込み中…"));
        }
        $("account-profile-name").textContent = next ? nickname() : "";
      }
      accountButton.onclick = () => {
        if (!session || maintenanceActive) return;
        sync();
        const user = session.user.id;
        $("account-id-value").textContent = window.CARD_DB.display(albumIdentity) || "確認中…";
        $("account-id-copy").disabled = !albumIdentity;
        $("account-id-message").textContent = "";
        dialog.showModal();
        if (!albumIdentity) loadAlbumIdentity().catch(() => {
          if (session?.user.id === user) $("account-id-message").textContent = "IDを取得できませんでした。時間をおいてお試しください。";
        }).finally(() => {
          if (session?.user.id === user) $("account-id-copy").disabled = !albumIdentity;
        });
      };
      $("account-settings-close").onclick = () => dialog.close();
      window.CARD_ACCOUNT = { sync };
      sync();
      window.CARD_MENU_MOTION?.decorate();
    })();

    /* modal-scrollbar.js */

    /* ownership-export.js */
    (() => {
      "use strict";
      const host = window.CARD_SHARE_HOST;
      if (!host) return;
      const $ = (id) => document.getElementById(id),
        labels = {
          aikatsu: "アイカツアンコール",
          onegai: "おねがいアイプリ",
          himitsu: "ひみつのアイプリ",
          "verse-onegai": "おねがいアイプリバース",
          "verse-himitsu": "ひみつのアイプリバース",
          "verse-primagi": "ワッチャプリマジ！",
          ...allShareLabels,
        };
      let owner = null,
        scopes = [],
        hasLink = false,
        token = null,
        busy = false,
        generation = 0,
        rateGeneration = 0,
        rates = null,
        sharing = false,
        seriesFilters = {},
        confirmedScopes = [],
        confirmedFilters = {},
        confirmedOptions = { favorites: false, trade: false },
        shareOptions = { favorites: false, trade: false },
        mutations = [],
        savingSettings = false,
        settingsLoaded = false,
        settingsCheck = null;
      const seriesOptions = new Map();
      const dialog = document.createElement("dialog");
      dialog.id = "ownership-share-dialog";
      dialog.className = "ownership-share-dialog";
      dialog.setAttribute("aria-labelledby", "share-settings-title");
      dialog.innerHTML = `
    <button type="button" class="share-close" id="share-settings-close" aria-label="閉じる">×</button>
    <h2 id="share-settings-title">所持状況を共有</h2>
    <section class="share-method share-method-image" aria-labelledby="share-image-heading">
      <h3 id="share-image-heading">画像で共有</h3>
      <p class="share-method-description">表示中の作品と絞り込みをもとに、所持状況の一覧画像を作れます。</p>
      <button class="share-send" id="share-ownership-image" type="button">共有用画像を作成</button>
    </section>
    <section class="share-method share-method-url" aria-labelledby="share-url-heading">
      <h3 id="share-url-heading">URLで共有</h3>
      <p class="share-method-description">公開するアルバムを選んで、閲覧用URLを発行できます。</p>
      <details class="share-help"><summary>公開する情報・URLの取り扱い</summary><div><dl><dt>表示される情報</dt><dd>ニックネーム、「〇〇のカードアルバム」、公開をONにしたアルバムの、選択した弾数の所持状況・所持数。お気に入り・譲渡・交換希望は、それぞれ共有をONにした場合に公開されます。</dd><dt>表示されない情報</dt><dd>アルバムID・メールアドレス・登録QRコード。URLにもアルバムIDは含まれません。</dd><dt>公開範囲と有効期間</dt><dd>URLを知っている方は登録・ログインなしで閲覧できます。URLは削除するまで有効で、ログアウト後も継続します。</dd><dt>変更の反映</dt><dd>公開設定と所持状況は同じURLへ反映されます。閲覧中も通信がつながっている間は自動更新されます。共有文の所持率は公開範囲に対して計算した値で、送信後は自動更新されません。</dd><dt>公開をやめるとき</dt><dd>種類ごとにOFFにするか、共有URLを削除してください。既に閲覧・保存・送信された情報は取り消せません。</dd></dl></div></details><div class="share-scope-settings">${Object.entries(
        labels,
      )
        .map(
          ([id, label]) =>
            `<div class="share-scope-row"><div class="share-scope-label"><span>${label}</span><small class="share-scope-state" id="share-scope-state-${id}" data-share-state="${id}"></small><button type="button" class="share-series-toggle" data-share-details="${id}" aria-expanded="false" aria-controls="share-series-${id}"><span class="share-details-chevron" aria-hidden="true"></span>細かく設定</button></div><button type="button" role="switch" aria-checked="false" data-share-scope="${id}" aria-describedby="share-scope-state-${id}" aria-label="${label}を公開"><span aria-hidden="true"></span></button><div class="share-series-panel" id="share-series-${id}" data-series-panel="${id}" hidden><p>公開する${id === "all-academy" ? "収録区分" : "弾数・プロモ"}にチェックを入れてください。</p><div class="share-series-list"></div><button type="button" class="share-series-all" data-share-series-all="${id}">すべて公開（今後の追加分も含む）</button></div></div>`,
        )
        .join(
          "",
        )}</div><div class="share-optional-settings share-scope-settings">
      <p>共有先で表示・絞り込みできる情報</p>
      <div class="share-scope-row">
        <span>お気に入りを共有</span>
        <button type="button" role="switch" aria-checked="false" data-share-option="favorites" aria-label="お気に入りを共有"><span aria-hidden="true"></span></button>
      </div>
      <div class="share-scope-row">
        <span>譲渡・交換希望を共有</span>
        <button type="button" role="switch" aria-checked="false" data-share-option="trade" aria-label="譲渡・交換希望を共有"><span aria-hidden="true"></span></button>
      </div>
    </div><p class="share-live-note">公開設定・所持状況は、発行済みのURLへ自動で反映されます。</p><p id="share-settings-status" role="status"></p><button type="button" id="share-issue" class="share-issue">所持状況を公開する</button><div id="share-link-area" hidden><label>閲覧用URL<input id="share-link-value" readonly type="text"></label><button type="button" id="share-send" class="share-send">所持率とURLを共有</button><div class="share-link-actions"><button type="button" id="share-link-copy">URLをコピー</button><a id="share-link-open" target="_blank" rel="noopener noreferrer">閲覧画面を開く</a></div></div><div id="share-restore-area" hidden><label>以前の共有URL<input id="share-restore-input" type="url" placeholder="発行済みのURLを貼り付け" autocomplete="off"></label><button type="button" id="share-restore">このURLを引き継ぐ</button></div><button type="button" id="share-delete" hidden>このURLの公開を終了</button>
    </section>
    <div id="share-delete-confirm" hidden role="group" aria-labelledby="share-delete-title"><strong id="share-delete-title">共有URLを削除しますか？</strong><p>今のURLは無効になり、閲覧できなくなります。カードや所持記録は残ります。再び公開する場合は、新しいURLを発行できます。</p><div><button type="button" id="share-delete-cancel">キャンセル</button><button type="button" id="share-delete-yes">URLを削除</button></div></div>`;
      document.body.append(dialog);
      const previousConfirm = $("share-delete-confirm");
      const deleteDialog = document.createElement("dialog");
      deleteDialog.id = "share-delete-confirm";
      deleteDialog.className = "share-delete-dialog";
      deleteDialog.setAttribute("role", "alertdialog");
      deleteDialog.setAttribute("aria-labelledby", "share-delete-title");
      deleteDialog.setAttribute("aria-describedby", "share-delete-description");
      deleteDialog.append(...previousConfirm.childNodes);
      previousConfirm.remove();
      deleteDialog.querySelector("p").id = "share-delete-description";
      const deleteClose = document.createElement("button");
      deleteClose.type = "button";
      deleteClose.className = "share-delete-close";
      deleteClose.setAttribute("aria-label", "閉じる");
      deleteClose.textContent = "×";
      deleteDialog.prepend(deleteClose);
      const deleteStatus = document.createElement("p");
      deleteStatus.id = "share-delete-status";
      deleteStatus.setAttribute("role", "alert");
      deleteDialog.querySelector("div").before(deleteStatus);
      document.body.append(deleteDialog);
      $("ownership-export-dialog")?.remove();
      window.CARD_MENU_MOTION?.decorate();
      const current = () => host.session()?.user.id || null;
      function shareURL() {
        if (!hasLink || !/^[0-9a-f]{64}$/.test(token || "")) return null;
        const url = new URL("./?view=shared", host.base());
        url.hash = token;
        return window.CARD_DB.shareURL(url);
      }
      async function publicPageURL(requiredScope) {
        await settingsCheck;
        if (
          !settingsLoaded ||
          !owner ||
          owner !== current() ||
          host.maintenance()
        )
          return null;
        return confirmedScopes.some(
          (scope) =>
            (!requiredScope || scope === requiredScope) &&
            (!Array.isArray(confirmedFilters[scope]) ||
              confirmedFilters[scope].length),
        )
          ? shareURL()
          : null;
      }
      function update() {
        dialog.querySelectorAll("[data-share-option]").forEach(button => {
          button.setAttribute("aria-checked", String(shareOptions[button.dataset.shareOption]));
          button.disabled = !settingsLoaded || busy;
        });
        dialog.querySelectorAll("[data-share-scope]").forEach((b) => {
          b.setAttribute(
            "aria-checked",
            String(scopes.includes(b.dataset.shareScope)),
          );
          b.disabled = !settingsLoaded || busy;
          const state = dialog.querySelector(
            `[data-share-state="${b.dataset.shareScope}"]`,
          );
          const selected = seriesFilters[b.dataset.shareScope];
          if (state)
            state.textContent = !settingsLoaded
              ? "確認中…"
              : !scopes.includes(b.dataset.shareScope)
                ? "非公開"
                : Array.isArray(selected)
                  ? selected.length
                    ? `公開中 · ${selected.length}項目`
                    : "選択なし（表示なし）"
                  : "公開中 · すべて";
        });
        dialog
          .querySelectorAll("[data-share-details], [data-share-series-all]")
          .forEach((b) => {
            b.disabled = !settingsLoaded || busy;
          });
        $("share-issue").hidden = hasLink;
        $("share-issue").disabled =
          busy || mutations.length > 0 || !scopes.length;
        $("share-restore-area").hidden = !hasLink || !!token;
        $("share-restore").disabled = busy;
        $("share-delete").hidden = !hasLink;
        $("share-delete").disabled = busy || mutations.length > 0;
        $("share-send").disabled =
          busy ||
          mutations.length > 0 ||
          sharing ||
          !rates ||
          !token ||
          !scopes.length;
        $("share-delete-yes").disabled = busy || mutations.length > 0;
        $("share-delete-cancel").disabled = busy;
        deleteClose.disabled = busy;
        syncSeriesChecks();
        const url = shareURL();
        $("share-link-area").hidden = !url;
        if (url) {
          $("share-link-value").value = url;
          $("share-link-open").href = url;
        } else {
          $("share-link-value").value = "";
          $("share-link-open").removeAttribute("href");
        }
      }
      async function prepareRates() {
        const revision = ++rateGeneration,
          g = generation,
          uid = current();
        rates = null;
        update();
        if (!uid || !scopes.length || mutations.length) return;
        try {
          const result = await host.rates([...scopes], seriesFilters);
          if (
            revision !== rateGeneration ||
            g !== generation ||
            uid !== current()
          )
            return;
          if (scopes.some((scope) => !Number.isFinite(Number(result[scope]))))
            throw Error("所持率を確認できませんでした。");
          rates = result;
        } catch (error) {
          if (
            revision === rateGeneration &&
            g === generation &&
            uid === current()
          )
            $("share-settings-status").textContent =
              window.CARD_ERROR.message(error);
        } finally {
          if (revision === rateGeneration && g === generation) update();
        }
      }
      const shortLabels = {
        aikatsu: "アイカツ",
        onegai: "おねがい",
        himitsu: "ひみつ",
        "verse-onegai": "おねがいバース",
        "verse-himitsu": "ひみつバース",
        "verse-primagi": "プリマジ",
        ...allShareLabels,
      };
      $("share-send").onclick = async () => {
        if (
          busy ||
          sharing ||
          mutations.length ||
          !rates ||
          !token ||
          !scopes.length ||
          current() !== owner ||
          host.maintenance()
        )
          return;
        const g = generation,
          uid = current();
        const text = [
          "カードアルバム所持率",
          "",
          ...Object.keys(labels)
            .filter((scope) => scopes.includes(scope))
            .map(
              (scope) =>
                shortLabels[scope] +
                "：" +
                Number(rates[scope]).toFixed(1) +
                "%",
            ),
          "",
          "詳しくはこちらから（登録不要）↓",
          $("share-link-value").value,
        ].join("\n");
        sharing = true;
        update();
        try {
          if (navigator.share) await navigator.share({ text });
          else {
            await navigator.clipboard.writeText(text);
            if (g === generation && uid === current()) window.CARD_UI_MOTION?.copied($("share-send"));
            if (g === generation && uid === current())
              host.toast("共有用文章をコピーしました");
          }
        } catch (error) {
          if (
            error.name !== "AbortError" &&
            g === generation &&
            uid === current()
          )
            $("share-settings-status").textContent =
              "共有できませんでした。通信やブラウザーの設定を確認してください。";
        } finally {
          if (g === generation && uid === current()) {
            sharing = false;
            update();
          }
        }
      };
      function apply(data) {
        confirmedScopes = data.scopes.filter((s) => s in labels);
        confirmedFilters =
          data.series_filters && typeof data.series_filters === "object"
            ? data.series_filters
            : {};
        confirmedOptions = {
          favorites: data.share_favorites === true,
          trade: data.share_trade === true,
        };
        optimisticState();
        hasLink = data.has_link === true;
        token = data.token || null;
        rates = null;
        update();
        prepareRates();
      }
      function reset() {
        window.CARD_OWNERSHIP_IMAGE?.close();
        generation++;
        rateGeneration++;
        mutations = [];
        savingSettings = false;
        settingsLoaded = false;
        settingsCheck = null;
        confirmedScopes = [];
        confirmedFilters = {};
        confirmedOptions = { favorites: false, trade: false };
        shareOptions = { ...confirmedOptions };
        seriesFilters = {};
        dialog.querySelectorAll("[data-series-panel]").forEach((panel) => {
          panel.hidden = true;
        });
        dialog
          .querySelectorAll("[data-share-details]")
          .forEach((button) => button.setAttribute("aria-expanded", "false"));
        rates = null;
        sharing = false;
        owner = null;
        scopes = [];
        hasLink = false;
        token = null;
        busy = false;
        if (deleteDialog.open) deleteDialog.close();
        $("share-restore-input").value = "";
        update();
        if (dialog.open) dialog.close();
      }
      function sync() {
        if (owner && owner !== current()) reset();
      }
      async function run(name, args, onSuccess) {
        if (busy || mutations.length || !current() || host.maintenance())
          return;
        const g = generation,
          user = current();
        busy = true;
        update();
        try {
          const r = await host.client().rpc(name, args);
          if (g !== generation || user !== current()) return;
          if (r.error) throw r.error;
          onSuccess(r.data);
        } catch (error) {
          if (g === generation && user === current()) {
            $("share-settings-status").textContent =
              window.CARD_ERROR.message(error);
            if (deleteDialog.open)
              deleteStatus.textContent = window.CARD_ERROR.message(error);
          }
        } finally {
          if (g === generation && user === current()) {
            busy = false;
            update();
          }
        }
      }
      async function open() {
        if (!current() || host.maintenance()) return;
        if (
          owner === current() &&
          (busy || savingSettings || mutations.length)
        ) {
          if (!dialog.open) dialog.showModal();
          return;
        }
        reset();
        owner = current();
        dialog.showModal();
        dialog.tabIndex = -1;
        dialog.focus({ preventScroll: true });
        $("share-settings-status").textContent = "公開設定を確認中…";
        settingsCheck = run("card_album_share_settings", {}, (data) => {
          if (!Array.isArray(data?.scopes))
            throw Error("公開設定用SQLをご確認ください。");
          settingsLoaded = true;
          apply(data);
          $("share-settings-status").textContent =
            hasLink && !token
              ? "以前のURLはこの画面に再表示できません。以前のURLを貼り付けると、同じURLを引き継げます。"
              : "URLは削除するまで継続します。再ログイン後もここで確認できます。";
        });
        await settingsCheck;
      }
      function optimisticState() {
        const active = new Set(confirmedScopes);
        seriesFilters = { ...confirmedFilters };
        shareOptions = { ...confirmedOptions };
        for (const change of mutations) {
          if (change.kind === "option") {
            shareOptions[change.option] = change.value;
          } else if (change.kind === "scope") {
            if (change.value) active.add(change.scope);
            else active.delete(change.scope);
          } else if (change.value === null) delete seriesFilters[change.scope];
          else seriesFilters[change.scope] = [...change.value];
        }
        scopes = Object.keys(labels).filter((scope) => active.has(scope));
      }
      function syncSeriesChecks() {
        dialog.querySelectorAll("[data-share-series]").forEach((input) => {
          input.disabled = !settingsLoaded || busy;
          input.checked =
            !Array.isArray(seriesFilters[input.dataset.shareSeries]) ||
            seriesFilters[input.dataset.shareSeries].includes(input.value);
        });
      }
      function queueChange(change) {
        if (
          !settingsLoaded ||
          busy ||
          !current() ||
          current() !== owner ||
          host.maintenance()
        ) {
          update();
          return;
        }
        mutations.push(change);
        $("share-settings-status").textContent = "";
        optimisticState();
        rates = null;
        rateGeneration++;
        update();
        saveChanges();
      }
      async function saveChanges() {
        if (savingSettings || !mutations.length) return;
        savingSettings = true;
        const g = generation,
          uid = current();
        while (mutations.length && g === generation && uid === current()) {
          const change = mutations[0];
          try {
            const result = await host
              .client()
              .rpc(
                change.kind === "option" ? "card_album_share_set_options"
                  : change.kind === "scope" ? "card_album_share_set_scope" : "card_album_share_set_series",
                change.kind === "option" ? { p_option: change.option, p_enabled: change.value }
                  : change.kind === "scope" ? { p_scope: change.scope, p_enabled: change.value }
                    : { p_scope: change.scope, p_series: change.value },
              );
            if (g !== generation || uid !== current()) return;
            if (result.error) throw result.error;
            if (!Array.isArray(result.data?.scopes)) throw Error();
            if (
              change.kind === "scope" &&
              result.data.scopes.includes(change.scope) !== change.value
            )
              throw Error("公開状態を確認できませんでした。");
            let data = result.data;
            if (change.kind === "option" &&
                data[change.option === "favorites" ? "share_favorites" : "share_trade"] !== change.value)
              throw Error("公開設定を確認できませんでした。");
            confirmedOptions = {
              favorites: data.share_favorites === true,
              trade: data.share_trade === true,
            };
            if (
              change.kind === "series" &&
              !Object.prototype.hasOwnProperty.call(data, "series_filters")
            ) {
              const check = await host
                .client()
                .rpc("card_album_share_settings", {});
              if (g !== generation || uid !== current()) return;
              if (check.error) throw check.error;
              if (!Array.isArray(check.data?.scopes)) throw Error();
              data = check.data;
            }
            if (change.kind === "series") {
              const stored = data.series_filters?.[change.scope];
              if (
                change.value === null
                  ? Array.isArray(stored)
                  : !Array.isArray(stored) ||
                    JSON.stringify([...stored].sort()) !==
                      JSON.stringify([...change.value].sort())
              )
                throw Error("公開するだん数を確認できませんでした。");
            }
            confirmedScopes = data.scopes.filter((scope) => scope in labels);
            if (data.series_filters && typeof data.series_filters === "object")
              confirmedFilters = data.series_filters;
            if (mutations.length === 1) window.CARD_UI_MOTION?.saved($("share-settings-status"));
          } catch (error) {
            if (g !== generation || uid !== current()) return;
            $("share-settings-status").textContent =
              window.CARD_ERROR.message(error);
            host.toast(error, "error");
          }
          mutations.shift();
          optimisticState();
          update();
        }
        if (g === generation && uid === current()) {
          savingSettings = false;
          prepareRates();
        }
      }
      async function openSeries(scope) {
        const panel = $("share-series-" + scope),
          button = dialog.querySelector('[data-share-details="' + scope + '"]');
        if (!settingsLoaded || busy || current() !== owner) return;
        const expanded = window.CARD_UI_MOTION ? window.CARD_UI_MOTION.toggle(panel) : (panel.hidden = !panel.hidden, !panel.hidden);
        button.setAttribute("aria-expanded", String(expanded));
        if (!expanded || seriesOptions.has(scope)) return;
        const g = generation,
          uid = current();
        const list = panel.querySelector(".share-series-list");
        list.textContent = "弾数を読み込み中…";
        panel.setAttribute("aria-busy", "true");
        try {
          const rows = await host.scopeItems(scope);
          if (g !== generation || uid !== current()) return;
          const options = [
            ...new Set(
              rows.flatMap((row) =>
                scope.startsWith("verse-")
                  ? (row.appearances || []).map((a) => a.series)
                  : Array.isArray(row.series)
                    ? row.series
                    : row.series
                      ? [row.series]
                      : [],
              ),
            ),
          ]
            .filter(Boolean)
            .sort((a, b) =>
              scope === "verse-primagi"
                ? window.CARD_PRIMAGI.chapterRank(b) -
                    window.CARD_PRIMAGI.chapterRank(a) ||
                  b.localeCompare(a, "ja", { numeric: true })
                : b.localeCompare(a, "ja", { numeric: true }),
            );
          if (!options.length) throw Error();
          seriesOptions.set(scope, options);
          list.replaceChildren(
            ...options.map((value) => {
              const label = document.createElement("label"),
                input = document.createElement("input");
              input.type = "checkbox";
              input.dataset.shareSeries = scope;
              input.value = value;
              label.append(
                input,
                document.createTextNode(
                  window.CARD_MULTI_FILTER.edition(
                    (scope === "verse-primagi"
                      ? window.CARD_PRIMAGI.chapterLabel(value)
                      : value
                    ).replaceAll("弾", "だん"),
                  ),
                ),
              );
              return label;
            }),
          );
          syncSeriesChecks();
        } catch {
          if (g === generation && uid === current()) {
            panel.hidden = true;
            button.setAttribute("aria-expanded", "false");
            host.toast("弾数を読み込めませんでした", "error");
          }
        } finally {
          if (g === generation && uid === current())
            panel.removeAttribute("aria-busy");
        }
      }
      dialog.addEventListener("click", (event) => {
        const toggle = event.target.closest("[data-share-scope]"),
          detail = event.target.closest("[data-share-details]"),
          all = event.target.closest("[data-share-series-all]");
        if (toggle)
          queueChange({
            kind: "scope",
            scope: toggle.dataset.shareScope,
            value: !scopes.includes(toggle.dataset.shareScope),
          });
        else if (detail) openSeries(detail.dataset.shareDetails);
        else if (all)
          queueChange({
            kind: "series",
            scope: all.dataset.shareSeriesAll,
            value: null,
          });
      });
      dialog.addEventListener("change", (event) => {
        const input = event.target.closest("[data-share-series]");
        if (!input) return;
        const scope = input.dataset.shareSeries;
        const selected = new Set(
          Array.isArray(seriesFilters[scope])
            ? seriesFilters[scope]
            : seriesOptions.get(scope) || [],
        );
        if (input.checked) selected.add(input.value);
        else selected.delete(input.value);
        queueChange({ kind: "series", scope, value: [...selected] });
      });
      $("share-issue").onclick = () => {
        if (hasLink || !scopes.length) return;
        run("card_album_share_issue", {}, (data) => {
          if (!/^[0-9a-f]{64}$/.test(data?.token || ""))
            throw Error("URLを発行できませんでした。");
          token = data.token;
          hasLink = true;
          prepareRates();
          $("share-settings-status").textContent =
            "共有URLを発行しました。削除するまで同じURLを使用できます。";
        });
      };
      $("share-restore").onclick = () => {
        let previous;
        try {
          const url = new URL($("share-restore-input").value.trim());
          const base = new URL("./", host.base());
          const aliases = [
            "share/",
            "shared/",
            "share/index.html",
            "shared/index.html",
          ].map((path) => new URL(path, base).pathname);
          const rootPaths = [
            base.pathname,
            new URL("index.html", base).pathname,
          ];
          const validPath =
            aliases.includes(url.pathname) ||
            (rootPaths.includes(url.pathname) &&
              url.searchParams.get("view") === "shared");
          if (
            url.origin !== base.origin ||
            !validPath ||
            (url.searchParams.get("db") || "main") !== window.CARD_DB.key
          )
            throw Error();
          previous = url.hash.slice(1);
          if (!/^[0-9a-f]{64}$/.test(previous)) throw Error();
        } catch {
          $("share-settings-status").textContent =
            "以前の共有URLを貼り付けてください。";
          return;
        }
        run("card_album_share_restore", { p_token: previous }, (data) => {
          apply(data);
          $("share-settings-status").textContent =
            "同じ共有URLを引き継ぎました。";
          $("share-restore-input").value = "";
        });
      };
      $("share-delete").onclick = () => {
        if (busy || mutations.length || !hasLink || current() !== owner) return;
        deleteStatus.textContent = "";
        if (!deleteDialog.open) deleteDialog.showModal();
        deleteDialog.tabIndex = -1;
        deleteDialog.focus({ preventScroll: true });
      };
      function cancelDelete() {
        if (!busy) deleteDialog.close();
      }
      $("share-delete-cancel").onclick = cancelDelete;
      deleteClose.onclick = cancelDelete;
      deleteDialog.addEventListener("cancel", (event) => {
        if (busy) event.preventDefault();
      });
      deleteDialog.addEventListener("close", () => {
        if (dialog.open && hasLink && current() === owner)
          dialog.focus({ preventScroll: true });
      });
      dialog.addEventListener("close", () => {
        if (deleteDialog.open) deleteDialog.close();
      });
      $("share-delete-yes").onclick = () =>
        run("card_album_share_delete", {}, () => {
          token = null;
          hasLink = false;
          deleteDialog.close();
          $("share-settings-status").textContent =
            "共有URLを削除しました。以前のURLは使用できません。";
        });
      $("share-link-copy").onclick = async () => {
        if (!current() || current() !== owner || !token) return;
        try {
          await navigator.clipboard.writeText($("share-link-value").value);
          window.CARD_UI_MOTION?.copied($("share-link-copy"));
          host.toast("URLをコピーしました");
        } catch {
          $("share-link-value").focus();
          $("share-link-value").select();
          $("share-settings-status").textContent =
            "URLを選択してコピーしてください。";
        }
      };
      $("share-ownership-image").onclick = async () => {
        const uid = current();
        if (!uid || host.maintenance()) return;
        try {
          await loadModule("ownership-image-share.js");
        } catch (error) {
          host.toast(window.CARD_ERROR.message(error), "error");
          return;
        }
        if (current() !== uid || host.maintenance() || !dialog.open) return;
        if (window.CARD_ALL?.active()) {
          window.CARD_ALL.openOwnershipImage();
          return;
        }
        const inVerse = Boolean($("verse") && !$("verse").hidden);
        const snapshot = inVerse
          ? window.CARD_VERSE?.ownershipImage()
          : cardOwnershipImage();
        if (!snapshot) {
          host.toast("所持状況を読み込み中です。", "error");
          return;
        }
        window.CARD_OWNERSHIP_IMAGE.open(
          snapshot,
          () => current() === uid && !host.maintenance(),
          publicPageURL,
        );
      };
      dialog.querySelectorAll("[data-share-option]").forEach(button => {
        button.onclick = () => queueChange({
          kind: "option",
          option: button.dataset.shareOption,
          value: !shareOptions[button.dataset.shareOption],
        });
      });
      window.CARD_MENU_MOTION?.bind(dialog, "ownership-export-open", null, $("share-settings-title"), $("share-settings-close"));
      $("share-settings-close").onclick = () => dialog.close();
      $("ownership-export-open").onclick = open;
      window.CARD_SHARE = { sync, reset, open, publicPageURL };
    })();

    window.CARD_DETAIL_SWIPE($("detail"), ".viewer", moveDetail);

    /* app-shortcut.js */
    (() => {
      "use strict";
      let installPrompt = null;
      let installing = false;
      const standalone = () =>
        window.matchMedia?.("(display-mode: standalone)").matches ||
        navigator.standalone === true;
      window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        installPrompt = event;
      });
      window.addEventListener("appinstalled", () => {
        installPrompt = null;
        const status = document.getElementById("shortcut-status");
        if (status) status.textContent = "カードアルバムを追加しました。";
      });
      function mount() {
        const settings = document.getElementById("display-settings-dialog");
        if (!settings || document.getElementById("shortcut-add")) return false;
        const section = document.createElement("section");
        section.className = "shortcut-settings";
        const icon = new URL("./assets/images/icon.png", document.baseURI).href;
        section.innerHTML = `<h3 class="display-settings-section-title">ショートカット</h3><button type="button" id="shortcut-add" class="shortcut-setting-row"><img src="${icon}" width="36" height="36" alt=""><span class="shortcut-setting-label"><span>ホーム画面・デスクトップに追加</span><small>カードアルバムをすぐに開けます</small></span><svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true"><path d="m8 5 5 5-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><p id="shortcut-status" role="status" aria-live="polite"></p><div id="shortcut-guide" hidden></div>`;
        const accountTitle = [...settings.querySelectorAll("h3")].find(
          (el) => el.textContent === "アカウント",
        );
        settings.insertBefore(section, accountTitle || null);
        const button = section.querySelector("button");
        const status = section.querySelector("#shortcut-status");
        const guide = section.querySelector("#shortcut-guide");
        button.onclick = async () => {
          if (installing) return;
          guide.hidden = true;
          if (standalone()) {
            status.textContent = "現在、追加済みのアプリで開いています。";
            return;
          }
          if (installPrompt) {
            const prompt = installPrompt;
            installPrompt = null;
            installing = true;
            button.disabled = true;
            try {
              await prompt.prompt();
              const choice = await prompt.userChoice;
              status.textContent =
                choice.outcome === "accepted"
                  ? "追加を受け付けました。端末の画面をご確認ください。"
                  : "追加をキャンセルしました。ブラウザーのメニューからも追加できます。";
            } catch {
              showGuide();
            } finally {
              installing = false;
              button.disabled = false;
            }
          } else {
            showGuide();
          }
        };
        function showGuide() {
          status.textContent = "ブラウザーのメニューから追加してください。";
          const appleMobile =
            /iPhone|iPad|iPod/.test(navigator.userAgent) ||
            (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
          if (appleMobile) {
            guide.textContent =
              "Safariでこのサイトを開き、共有ボタン →「ホーム画面に追加」を選んでください。名前は「カードアルバム」です。";
          } else if (/Android/.test(navigator.userAgent)) {
            guide.textContent =
              "ブラウザーのメニュー（︙など）→「アプリをインストール」または「ホーム画面に追加」を選んでください。名前は「カードアルバム」です。";
          } else {
            guide.textContent =
              "Chrome・Edgeなどのブラウザーのメニューから「このサイトをアプリとしてインストール」などを選んでください。MacのSafariでは「ファイル」→「Dockに追加」から追加できます。表示される項目はブラウザーによって異なります。名前は「カードアルバム」です。";
          }
          guide.hidden = false;
        }
        return true;
      }

      if (!mount()) {
        const observer = new MutationObserver(() => {
          if (mount()) observer.disconnect();
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    })();

    /* image-resolution.js */
    (() => {
      "use strict";
      // Keep the original image available when a mobile canvas loses its backing store.

      const MAX_EDGE = 560;
      const LIST_MAX_EDGE = 420;
      // Keep native images in the touch-driven Verse view. Creating and removing
      // canvas overlays at the viewport edge must not compete with a slow pan.
      const touchImages = matchMedia("(pointer: coarse)").matches;
      const nativeVerseImage = (image) =>
        touchImages && !!image.closest("#verse, #cards, #all-cards, #public-cards, #verse-collection-list");
      function restoreNativeListImage(image) {
        clear(image);
        if (image.complete && image.naturalWidth && !image.closest(".card-crop-frame") &&
            image.parentElement?.matches(".card-image-frame")) {
          image.parentElement.classList.toggle("landscape", image.naturalWidth > image.naturalHeight);
        }
      }
      const normalizedFrames =
        ".family-card-image,.coordinate-card-image,.card-image-frame,.marquee-image-frame,.album-card-frame,.verse-full-image,.verse-family-image,.verse-nav-image,.verse-part-image-frame,.verse-collage-item,.public-image,.public-banner-image,.public-modal-image";
      function orientedFrame(image) {
        return (
          image.parentElement?.matches(normalizedFrames) &&
          !image.closest("dialog")
        );
      }
      const entries = new WeakMap();
      const canvasOwners = new WeakMap();
      function removeOrphans(image) {
        for (const canvas of image.parentElement?.querySelectorAll(
          ":scope > canvas.low-resolution-image",
        ) || []) {
          if (!canvasOwners.has(canvas)) canvas.remove();
        }
        if (!entries.has(image)) image.removeAttribute("data-low-resolution");
      }
      const pending = new Set();
      let frame = null;
      const inView = new WeakSet();
      const visibility =
        typeof IntersectionObserver === "function"
          ? new IntersectionObserver(
              (records) => {
                for (const record of records) {
                  if (record.isIntersecting) {
                    inView.add(record.target);
                    schedule(record.target);
                  } else {
                    inView.delete(record.target);
                    clear(record.target);
                  }
                }
              },
              { rootMargin: "240px 0px" },
            )
          : null;
      function official(image) {
        if (image.closest(".trade-shot-image")) return false;
        try {
          const host = new URL(image.getAttribute("src") || "", location.href)
            .hostname;
          return (
            host === "aipri.jp" ||
            host === "dcd.aikatsu.com" ||
            host === "www.takaratomy-arts.co.jp"
          );
        } catch {
          return false;
        }
      }
      function clear(image) {
        const entry = entries.get(image);
        if (entry) {
          entry.canvas.remove();
          entry.canvas.width = 0;
          entry.canvas.height = 0;
        }
        image.removeAttribute("data-low-resolution");
        entries.delete(image);
      }
      function draw(image) {
        if (image.matches("#modal-image,#all-modal-image") || image.closest("#public-detail .public-modal-image") || image.closest("#selection [data-top-verse]") || nativeVerseImage(image) || image.closest(".card-crop-frame")) {
          restoreNativeListImage(image);
          return;
        }
        if (
          !image.isConnected ||
          !image.complete ||
          !image.naturalWidth ||
          !image.naturalHeight
        ) {
          clear(image);
          return;
        }
        const maxEdge =
          image.closest("#cards, #verse-cards, #public-cards") &&
          !image.closest("dialog")
            ? LIST_MAX_EDGE
            : MAX_EDGE;
        const parent = image.parentElement;
        const normalizedFrame = !!parent?.matches(normalizedFrames);
        const rotated =
          !!orientedFrame(image) && image.naturalWidth > image.naturalHeight;
        if (
          orientedFrame(image) &&
          parent.classList.contains("landscape") !== rotated
        )
          parent.classList.toggle("landscape", rotated);
        if (!official(image) && !rotated) {
          clear(image);
          return;
        }
        if (
          !rotated &&
          Math.max(image.naturalWidth, image.naturalHeight) <= maxEdge
        ) {
          clear(image);
          return;
        }
        if (!parent || image.hidden) {
          clear(image);
          return;
        }

        const savedTransition = image.style.getPropertyValue("transition");
        const savedTransitionPriority =
          image.style.getPropertyPriority("transition");
        image.style.setProperty("transition", "none", "important");
        image.removeAttribute("data-low-resolution");
        const style = getComputedStyle(image);
        const properties = {
          width: style.width,
          height: style.height,
          boxSizing: style.boxSizing,
          border: style.border,
          borderRadius: style.borderRadius,
          boxShadow: style.boxShadow,
          background: style.background,
          padding: style.padding,
          transform: style.transform,
          transformOrigin: style.transformOrigin,
          filter: style.filter,
          opacity: style.opacity,
          objectFit: style.objectFit,
          objectPosition: style.objectPosition,
          zIndex: style.zIndex,
        };
        if (savedTransition)
          image.style.setProperty(
            "transition",
            savedTransition,
            savedTransitionPriority,
          );
        else image.style.removeProperty("transition");
        if (
          !image.getClientRects().length ||
          image.clientWidth === 0 ||
          image.clientHeight === 0 ||
          style.display === "none"
        ) {
          clear(image);
          return;
        }
        if (getComputedStyle(parent).position === "static")
          parent.style.position = "relative";
        let entry = entries.get(image);
        if (!entry || entry.parent !== parent || !entry.canvas.isConnected) {
          clear(image);
          removeOrphans(image);
          const canvas = document.createElement("canvas");
          canvas.className = "low-resolution-image";
          canvas.setAttribute("aria-hidden", "true");
          canvas.style.pointerEvents = "none";
          image.after(canvas);
          entry = { canvas, parent, src: "", width: 0, height: 0 };
          entries.set(image, entry);
          canvasOwners.set(canvas, image);
          canvas.addEventListener("contextlost", () => {
            if (entries.get(image)?.canvas === canvas) clear(image);
          });
        }
        const ratio = Math.min(
          1,
          maxEdge / Math.max(image.naturalWidth, image.naturalHeight),
        );
        const scaledWidth = Math.max(1, Math.round(image.naturalWidth * ratio));
        const scaledHeight = Math.max(
          1,
          Math.round(image.naturalHeight * ratio),
        );
        const width = rotated ? scaledHeight : scaledWidth;
        const height = rotated ? scaledWidth : scaledHeight;
        if (
          entry.src !== image.currentSrc ||
          entry.width !== width ||
          entry.height !== height ||
          entry.rotated !== rotated ||
          !entry.canvas.isConnected
        ) {
          entry.canvas.width = width;
          entry.canvas.height = height;
          let context;
          try {
            context = entry.canvas.getContext("2d");
          } catch {
            clear(image);
            return;
          }
          if (!context) {
            clear(image);
            return;
          }
          try {
            context.imageSmoothingEnabled = true;
            context.imageSmoothingQuality = "high";

            if (rotated) {
              context.translate(width / 2, height / 2);
              context.rotate(Math.PI / 2);
              context.drawImage(
                image,
                -scaledWidth / 2,
                -scaledHeight / 2,
                scaledWidth,
                scaledHeight,
              );
            } else context.drawImage(image, 0, 0, width, height);
          } catch {
            clear(image);
            return;
          }
          entry.src = image.currentSrc;
          entry.width = width;
          entry.height = height;
          entry.rotated = rotated;
        }
        Object.assign(entry.canvas.style, properties, {
          position: "absolute",
          left: image.offsetLeft + "px",
          top: image.offsetTop + "px",
          right: "auto",
          bottom: "auto",
          margin: "0",
          display: "block",
          maxWidth: "none",
          maxHeight: "none",
          pointerEvents: "none",
        });
        if (normalizedFrame) {
          Object.assign(entry.canvas.style, {
            left: "0px",
            top: "0px",
            right: "auto",
            bottom: "auto",
            width: "100%",
            height: "100%",
            margin: "0",
            padding: "0",
            border: "0",
            borderRadius: "inherit",
            boxShadow: "none",
            background: "transparent",
            transform: "none",
            transformOrigin: "center",
            objectFit: "contain",
            objectPosition: "center",
            zIndex: "1",
          });
        }
        if (!entry.canvas.isConnected) {
          clear(image);
          return;
        }
        image.setAttribute("data-low-resolution", "true");
      }
      function schedule(image) {
        if (!(image instanceof HTMLImageElement) || !image.isConnected) return;
        if (nativeVerseImage(image)) {
          restoreNativeListImage(image);
          return;
        }
        if (image.hidden) {
          clear(image);
          return;
        }
        if (visibility && !inView.has(image)) return;
        pending.add(image);
        queueFrame();
      }
      function queueFrame() {
        if (frame !== null || !pending.size) return;
        frame = requestAnimationFrame(() => {
          frame = null;
          const started = performance.now();
          let count = 0;

          for (const image of pending) {
            pending.delete(image);
            if (!image.isConnected || (visibility && !inView.has(image)))
              continue;
            draw(image);
            if (++count >= 2 || performance.now() - started >= 4) break;
          }
          queueFrame();
        });
      }
      const resize =
        typeof ResizeObserver === "function"
          ? new ResizeObserver((records) => {
              for (const record of records) schedule(record.target);
            })
          : null;
      const watched = new WeakSet();
      function scan(root) {
        const images =
          root instanceof HTMLImageElement
            ? [root]
            : root.querySelectorAll?.("img") || [];
        for (const image of images) {
          removeOrphans(image);
          if (nativeVerseImage(image)) {
            restoreNativeListImage(image);
            continue;
          }
          if (!watched.has(image)) {
            watched.add(image);
            resize?.observe(image);
            visibility?.observe(image);
          }
          if (
            official(image) ||
            (orientedFrame(image) && image.naturalWidth > image.naturalHeight)
          )
            schedule(image);
          else clear(image);
        }
      }
      document.addEventListener(
        "load",
        (event) => {
          if (event.target instanceof HTMLImageElement) schedule(event.target);
        },
        true,
      );
      document.addEventListener(
        "error",
        (event) => {
          if (event.target instanceof HTMLImageElement) clear(event.target);
        },
        true,
      );
      window.addEventListener("resize", () => scan(document));
      function restoreVisibleImages() {
        document
          .querySelectorAll('img[data-low-resolution="true"]')
          .forEach(clear);
        scan(document);
      }
      window.addEventListener("pageshow", restoreVisibleImages);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) restoreVisibleImages();
      });

      const observer = new MutationObserver((records) => {
        const roots = new Set();
        for (const record of records) {
          if (record.type === "childList") {
            for (const node of record.removedNodes) {
              if (node.nodeType !== 1) continue;
              if (node.matches?.("canvas.low-resolution-image")) {
                const owner = canvasOwners.get(node);
                if (
                  owner &&
                  entries.get(owner)?.canvas === node &&
                  !node.isConnected
                )
                  clear(owner);
              }
              const images =
                node instanceof HTMLImageElement
                  ? [node]
                  : node.querySelectorAll?.("img") || [];
              for (const image of images) {
                resize?.unobserve(image);
                visibility?.unobserve(image);
                inView.delete(image);
                watched.delete(image);
                pending.delete(image);
                clear(image);
              }
            }
            for (const node of record.addedNodes)
              if (
                node.nodeType === 1 &&
                !node.matches?.("canvas.low-resolution-image")
              )
                roots.add(node);
          } else if (
            record.target instanceof HTMLImageElement &&
            record.attributeName === "src"
          ) {
            clear(record.target);
            removeOrphans(record.target);
            schedule(record.target);
          } else roots.add(record.target);
        }
        for (const root of roots) {
          if (!root.isConnected) continue;
          if (
            [...roots].some((other) => other !== root && other.contains(root))
          )
            continue;
          scan(root);
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["src", "class", "hidden", "open"],
      });
      scan(document);
    })();

    /* aipri-verse.js */
    (() => {
      "use strict";
      const host = window.CARD_VERSE_HOST;
      const $ = (id) => document.getElementById(id);
      const esc = (value) =>
        String(value ?? "").replace(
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
      const familyName = (value) =>
        value === "primagi"
          ? "ワッチャプリマジ！"
          : value === "onegai"
            ? "おねがい"
            : "ひみつの";
      const seriesName = (value) =>
        value === "primagi"
          ? "ワッチャプリマジ！"
          : familyName(value) + "アイプリ";
      const displayLabel = (value) =>
        String(value || "").replaceAll("弾", "だん");
      const chapterDisplayLabel = (selection) =>
        window.CARD_MULTI_FILTER.text(selection, (value) =>
          displayLabel(
            family === "primagi"
              ? window.CARD_PRIMAGI.chapterLabel(value)
              : value,
          ),
        );
      const cacheKey =
        "card-verse-public:" +
        new URL(
          (window.CARD_DB.catalogConfig || window.CARD_DB.primaryConfig)
            .supabaseUrl,
        ).hostname;
      let catalog = null,
        parts = new Map(),
        owned = new Set(),
        owner = null;
      let inventoryOwnerClient = null;
      let partQuantities = new Map(),
        fullQuantities = new Map();
      const quantityQueues = new Map();
      const quantityKey = (id, part) => part === null ? "full:" + id : "part:" + part;
      const quantityUnconfirmed = (id, part) =>
        !!quantityQueues.get(quantityKey(id, part))?.unconfirmed;
      let inventoryRevision = 0;
      const inventoryChanges = new Map();
      function markInventoryChange(key) {
        inventoryChanges.set(key, ++inventoryRevision);
      }
      function preserveInventoryChanges(
        nextParts,
        nextFull,
        nextFavorites,
        revision,
      ) {
        for (const [key, changedAt] of inventoryChanges) {
          if (
            changedAt <= revision &&
            !quantityQueues.has(key) &&
            !(key.startsWith("favorite:") && favoriteBusy.has(key.slice(9)))
          )
            continue;
          if (key.startsWith("favorite:")) {
            const id = key.slice(9);
            if (favorites.has(id)) nextFavorites.add(id);
            else nextFavorites.delete(id);
            continue;
          }
          const isPart = key.startsWith("part:");
          const id = isPart ? Number(key.slice(5)) : key.slice(5);
          const source = isPart ? partQuantities : fullQuantities;
          const target = isPart ? nextParts : nextFull;
          if (source.has(id)) target.set(id, source.get(id));
          else target.delete(id);
        }
      }
      let primagiRarity = "";
      let primagiVerseCompatibility = "";
      let family = "onegai",
        series = "",
        group = "",
        query = "",
        collectionSeries = "",
        collectionFilter = "all",
        ownershipView = "all",
        favoriteOnly = false,
        duplicateOnly = false;
      let favorites = new Set();
      const favoriteBusy = new Set(), favoriteUnconfirmed = new Set();
      let page = 1,
        maxPage = 1,
        columns = "3",
        size = 20,
        selected = null,
        loading = null,
        checkedAt = 0;
      let collectionKey = "",
        cardListKey = "";
      let generation = 0,
        viewGeneration = 0,
        ownedCheckedAt = 0,
        ready = false;
      let inventoryLoading = null,
        lastWarmAt = 0;
      const busy = new Set();
      const button = document.createElement("button");
      button.id = "verse-enter";
      button.type = "button";
      button.className = "text-button";
      button.textContent = "バースへ";
      button.hidden = true;
      $("total").before(button);
      const mobileRoute = document.createElement("button");
      mobileRoute.id = "verse-mobile-route";
      mobileRoute.type = "button";
      mobileRoute.hidden = true;
      mobileRoute.className = "verse-nav-link verse-mobile-route";
      function placeRoute() {
        // Keep the shortcut beside the hamburger at every viewport width.
        const anchor = $("menu-toggle");
        if (anchor.previousElementSibling !== mobileRoute) anchor.before(mobileRoute);
      }
      placeRoute();
      const panel = document.createElement("section");
      panel.id = "verse";
      panel.hidden = true;
      panel.innerHTML = `
    <div class="verse-heading"><div><span class="eyebrow">AIPRI VERSE</span><h1 id="verse-title">アイプリバース</h1></div><button id="verse-back" class="verse-nav-link" type="button">カード一覧へ</button><span id="verse-total" class="pill"></span></div>
    <div class="verse-families" role="group" aria-label="アイプリのシリーズ"><button type="button" data-verse-family="onegai"></button><button type="button" data-verse-family="himitsu"></button></div>
    <div class="progress-card verse-progress"><div><span>コーデ総取得率</span><strong id="verse-percent">—</strong></div><div class="progress-track"><span id="verse-progress-bar"></span></div><div class="progress-bottom"><p id="verse-count"></p><button id="verse-progress-details" class="text-button" type="button" aria-expanded="false" aria-controls="verse-series-progress" aria-label="弾ごとの取得率を表示"><span class="progress-chevron" aria-hidden="true"></span></button></div><div id="verse-series-progress" hidden></div><div id="verse-filtered-rate"></div></div>
    <details id="verse-collection"><summary><span>コーデ収集状況</span><span id="verse-collection-count"></span><span class="verse-chevron" aria-hidden="true"></span></summary><div class="verse-disclosure"><label class="verse-collection-select">弾数<select id="verse-collection-series"></select></label><div class="verse-collection-options"><button type="button" data-verse-collection="complete" aria-pressed="false">収集済のみ</button><button type="button" data-verse-collection="one-away" aria-pressed="false">あと1つで完成</button></div><div id="verse-collection-list"></div><p id="verse-collection-empty" hidden>該当するコーデがありません</p></div></details>
    <div class="catalog-search-layout">
<label class="verse-search catalog-search-field"><span>フリーワード検索</span><input aria-label="フリーワード検索" id="verse-query" type="search" placeholder="コーデ名・コード・キャンペーン名" autocomplete="off"><button type="button" class="filter-clear catalog-query-clear" data-verse-clear="query" aria-label="フリーワード検索を解除" disabled>×</button></label>
<details id="verse-filters"><summary><span class="catalog-filter-title">絞り込み</span><span id="verse-filter-summary" class="filter-summary"></span><span class="verse-chevron" aria-hidden="true"></span></summary><div class="verse-disclosure"><div class="verse-filter-grid"><label id="primagi-verse-compat-field" hidden><span>アイプリバース対応<button type="button" class="filter-clear" data-verse-clear="primagi-verse-compat">解除</button></span><select id="primagi-verse-compat"><option value="">すべて</option><option value="supported">対応コーデ（全パーツ）</option><option value="partial">一部パーツのみ対応</option><option value="unlisted">公式一覧に掲載なし・未確認</option></select></label><label id="primagi-rarity-field" hidden><span>レアリティ<button type="button" class="filter-clear" data-verse-clear="primagi-rarity">解除</button></span><select id="primagi-rarity"></select></label><label><span>弾数<button type="button" class="filter-clear" data-verse-clear="series">解除</button></span><select id="verse-series"></select></label><label><span>ガチャ・キャンペーン<button type="button" class="filter-clear" data-verse-clear="group">解除</button></span><select id="verse-group"></select></label><label><span>お気に入り<button type="button" class="filter-clear" data-verse-clear="favorite">解除</button></span><select id="verse-favorite-filter"><option value="all">すべて</option><option value="only">お気に入りのみ</option></select></label><label><span>重複<button type="button" class="filter-clear" data-verse-clear="duplicate">解除</button></span><select id="verse-duplicate-filter"><option value="all">すべて</option><option value="only">重複あり</option></select></label><label id="verse-qr-filter" for="verse-qr-select"><span class="filter-label">QRコード<button type="button" class="filter-clear" data-qr-clear="coordinate">解除</button></span><select id="verse-qr-select" data-qr-filter="coordinate" disabled><option value="all">すべて</option><option value="yes">QR登録済み</option><option value="no">QR未登録</option></select></label></div><p id="primagi-verse-compat-source" hidden class="primagi-verse-compat-source">対応状況は公式の対象一覧（2026年10月30日確認）に基づきます。<a href="https://aipri.jp/verse/howto/6.html" target="_blank" rel="noopener noreferrer">公式情報</a></p><div class="verse-clear-row"><button id="verse-clear" type="button" class="text-button">すべての絞り込みを解除</button></div></div></details>
</div>
    <div id="verse-active-filters" class="verse-active-filters"></div>
    <div class="verse-owned-tabs owned-tabs" role="group" aria-label="コーデの所持状態"><span class="verse-owned-slider owned-tabs-slider" aria-hidden="true"></span><button type="button" data-verse-view="all">すべて</button><button type="button" data-verse-view="full">持っている</button><button type="button" data-verse-view="partial">一部持っている</button><button type="button" data-verse-view="none">持っていない</button></div>
    <p id="verse-message" role="status"></p><div class="verse-list-toolbar"><h2 id="verse-found"></h2><div class="verse-display-controls"><label class="verse-display-count display-count"><span>並び順</span><select id="verse-sort" aria-label="コーデ一覧の並び順"><option value="official">標準順（降）</option><option value="official-asc">標準順（昇）</option><option value="code">番号順</option><option value="name">コーデ名順</option><option value="character">キャラ順</option><option value="quantity">所持数順</option></select></label><label class="verse-display-count display-count"><span>表示件数</span><select id="verse-size"><option value="20">20件</option><option value="50">50件</option><option value="100">100件</option><option value="all">すべて</option></select></label><div class="verse-column-control"><span>コーデの並び</span><div class="verse-column-segment" role="group" aria-label="スマホのコーデ列数"><button type="button" data-verse-columns="2">2列</button><button type="button" data-verse-columns="3">3列</button></div></div></div></div>
    <div id="verse-cards" class="verse-cards"></div><p id="verse-empty" hidden><strong>見つかりませんでした</strong><span>条件を変えて探してみてください</span></p>
    <section id="verse-related-search" class="verse-related-search" aria-label="別シリーズの検索結果" hidden><div class="verse-related-heading"><span>ほかのシリーズでも見つかりました</span></div><span class="verse-related-announcement" data-related-message role="status"></span><button type="button" data-verse-related-family><span class="verse-related-button-label"></span><span class="verse-related-button-count" data-related-count></span><span class="verse-related-arrow" aria-hidden="true">›</span></button><small>フリーワードは引き継ぎ、ほかの絞り込みは解除します。</small></section>
    <nav id="verse-pages" class="verse-pages" aria-label="コーデ一覧のページ"></nav>
    <div class="verse-sync"><button id="verse-sync" type="button" class="catalog-update-text" aria-label="コーデ情報を更新する">コーデ情報の更新</button></div>`;
      $("collection").after(panel);
      window.CARD_QR?.mountFilters?.();
      const dialog = document.createElement("dialog");
      dialog.id = "verse-detail";
      dialog.innerHTML = `<button id="verse-close" class="verse-close" type="button" aria-label="閉じる">×</button><div id="verse-detail-content"></div>`;
      document.body.append(dialog);
      function currentUser() {
        return host.session()?.user.id || null;
      }
      const trade = () => window.CARD_TRADE;
      function full(c) {
        return (fullQuantities.get(c.id) || 0) > 0;
      }
      function partsComplete(c) {
        return c.part_ids.length > 0 && c.part_ids.every((id) => owned.has(id));
      }
      function collected(c) {
        return full(c) || partsComplete(c);
      }
      function ownershipClass(c) {
        return full(c)
          ? "is-owned"
          : partsComplete(c)
            ? "is-parts-complete"
            : got(c)
              ? "is-partial"
              : "";
      }
      function quantity(c, part = null) {
        return (
          (part === null
            ? fullQuantities.get(c.id)
            : partQuantities.get(part)) || 0
        );
      }
      function duplicate(c) {
        return (
          quantity(c) >= 2 ||
          c.part_ids.some((id) => (partQuantities.get(id) || 0) >= 2)
        );
      }
      function refreshEffectiveOwnership() {
        owned = new Set(
          [...partQuantities].filter(([, q]) => q > 0).map(([id]) => id),
        );
      }
      function duplicateBadge(c) {
        return duplicate(c)
          ? '<span class="verse-duplicate-tag">重複あり</span>'
          : "";
      }
      function quantityControls(c, part = null) {
        const q = quantity(c, part),
          blocked = !ready || quantityUnconfirmed(c.id, part),
          target = part === null ? "" : `data-verse-part="${part}"`;
        return `<div class="verse-quantity" role="group" aria-label="${part === null ? "フルコーデ" : esc(parts.get(part)?.slot)}の所持数"><button type="button" data-verse-adjust="-1" data-verse-own="${esc(c.id)}" ${target} aria-label="所持数を1減らす" ${blocked || q === 0 ? "disabled" : ""}>−</button><span class="verse-quantity-value" role="button" tabindex="0" title="タップして枚数を入力" aria-label="所持枚数を入力" data-verse-quantity="${esc(c.id)}" ${target} aria-live="polite">${q}枚</span><button type="button" data-verse-adjust="1" data-verse-own="${esc(c.id)}" ${target} aria-label="所持数を1増やす" ${blocked || q >= 9999 ? "disabled" : ""}>＋</button></div>`;
      }
      function ownControl(c, part = null) {
        return `<div class="verse-own-control">${ownedButton(c, part, true)}${quantityControls(c, part)}</div>`;
      }
      function pool() {
        return catalog?.coordinates.filter((c) => c.family === family) || [];
      }
      function appearances(c) {
        return c.appearances || [];
      }
      function got(c) {
        return c.part_ids.filter((id) => owned.has(id)).length;
      }
      function state(c) {
        return full(c) ||
          (window.CARD_UI_SETTINGS?.get("versePartsAsOwned") !== false &&
            partsComplete(c))
          ? "full"
          : got(c)
            ? "partial"
            : "none";
      }
      const compact = (value) =>
        String(value || "")
          .normalize("NFKC")
          .toLowerCase()
          .replaceAll("だん", "弾")
          .replace(/[\s_-]/g, "");
      function matchesQuery(c, needle = compact(query)) {
        return (
          !needle ||
          compact(
            [
              c.name,
              c.code,
              ...(c.part_ids || []).map(
                (id) => parts.get(id)?.metadata?.name || "",
              ),
              ...appearances(c).map((a) => a.group),
            ].join(" "),
          ).includes(needle)
        );
      }
      let relatedSequence = 0,
        relatedTimer = null,
        relatedController = null;
      const relatedCounts = new Map();
      const relatedRetryAt = new Map();
      let relatedKey = "";
      function renderRelatedSearch() {
        const needle = compact(query), source = family;
        const target = family === "onegai" ? "himitsu" : "onegai";
        const key = [catalog?.version, target, needle].join(":");
        const eligible = family !== "primagi" && !panel.hidden &&
          !!needle && query.length <= 500 && !!window.CARD_VERSE_CATALOG.peek(family);
        if (eligible && relatedKey === key && (relatedTimer || relatedController)) return;
        const ticket = ++relatedSequence;
        clearTimeout(relatedTimer);
        relatedTimer = null;
        relatedController?.abort(new DOMException("CardAlbumSuperseded", "AbortError"));
        relatedController = null;
        relatedKey = key;
        const hint = $("verse-related-search");
        if (!hint || !hint.isConnected) return;
        hint.hidden = true;
        if (!eligible || navigator.onLine === false || document.hidden) return;
        function show(count) {
          if (
            ticket !== relatedSequence ||
            family !== source ||
            compact(query) !== needle ||
            panel.hidden || !hint.isConnected ||
            $("verse-related-search") !== hint
          )
            return;
          if (!count) { hint.hidden = true; return; }
          const message = hint.querySelector("[data-related-message]");
          const link = hint.querySelector("[data-verse-related-family]");
          const buttonLabel = link?.querySelector(".verse-related-button-label");
          const countLabel = link?.querySelector("[data-related-count]");
          // A replaced view or old cached markup must not raise an exception.
          if (!message || !link || !buttonLabel || !countLabel) { hint.hidden = true; return; }
          const label =
            target === "himitsu"
              ? "ひみつのアイプリバース"
              : "おねがいアイプリバース";
          message.textContent = `${label}で${count}件見つかりました。`;
          link.dataset.verseRelatedFamily = target;
          buttonLabel.textContent = label;
          countLabel.textContent = `${count}件`;
          link.setAttribute("aria-label", `${label}の検索結果を見る（${count}件）`);
          hint.hidden = false;
        }
        if (relatedCounts.has(key)) {
          show(relatedCounts.get(key));
          return;
        }
        if (Date.now() < (relatedRetryAt.get(key) || 0)) return;
        relatedTimer = setTimeout(async () => {
          relatedTimer = null;
          const controller = new AbortController();
          relatedController = controller;
          const timeout = setTimeout(() => controller.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 10000 })), 10000);
          window.CARD_NETWORK?.trackDeadline(controller.signal, 10000);
          try {
            const search = query;
            const { data, error } = await window.CARD_READ_RETRY(
              () => {
                let call = window.CARD_DB.catalogClient().rpc("card_verse_catalog_related_count", {
                  p_family: target,
                  p_query: search,
                });
                if (typeof call.abortSignal === "function")
                  call = call.abortSignal(controller.signal);
                return call;
              },
              () => !controller.signal.aborted && ticket === relatedSequence && !panel.hidden,
            );
            if (
              error ||
              !Number.isInteger(data?.count) ||
              data.count < 0 ||
              controller.signal.aborted
            ) {
              if (controller.signal.reason?.message !== "CardAlbumSuperseded") {
                if (relatedRetryAt.size > 30) relatedRetryAt.clear();
                relatedRetryAt.set(key, Date.now() + 60000);
              }
              return;
            }
            relatedRetryAt.delete(key);
            if (relatedCounts.size > 30) relatedCounts.clear();
            relatedCounts.set(key, data.count);
            show(data.count);
          } catch {
            if (controller.signal.reason?.message !== "CardAlbumSuperseded") {
              if (relatedRetryAt.size > 30) relatedRetryAt.clear();
              relatedRetryAt.set(key, Date.now() + 60000);
            }
          } finally {
            clearTimeout(timeout);
            if (relatedController === controller) relatedController = null;
          }
        }, 600);
      }
      function filtered(includeOwnership = true, local = null) {
        const needle = compact(local?.query ?? query);
        const selectedSeries = local?.series ?? series;
        const selectedGroup = local?.group ?? group;
        const selectedRarity = local?.rarity ?? primagiRarity;
        const selectedOwnership = local?.ownership ?? ownershipView;
        const compatibility = family === "primagi"
          ? window.CARD_MULTI_FILTER.values(
              local?.compatibility ?? primagiVerseCompatibility,
            )
          : [];
        const rows = pool().filter(
          (c) =>
            (family !== "primagi" ||
              !selectedRarity ||
              window.CARD_MULTI_FILTER.matches(
                c.rarity.split(" ／ "),
                selectedRarity,
              )) &&
            (!compatibility.length ||
              compatibility.some((value) =>
                window.CARD_PRIMAGI_VERSE_COMPAT.matches(c, parts, value),
              )) &&
            (!(local ? local.favorite === "only" : favoriteOnly) ||
              favorites.has(c.id)) &&
            (!(local ? local.duplicate === "only" : duplicateOnly) ||
              duplicate(c)) &&
            (trade()?.matches("coordinate", c.id, local?.trade) ?? true) &&
            imageQRMatches("coordinate", c.id, c.part_ids, local?.qr) &&
            appearances(c).some(
              (a) =>
                window.CARD_MULTI_FILTER.matches(a.series, selectedSeries) &&
                window.CARD_MULTI_FILTER.matches(a.group, selectedGroup),
            ) &&
            matchesQuery(c, needle) &&
            (!includeOwnership ||
              selectedOwnership === "all" ||
              state(c) === selectedOwnership),
        );
        return window.CARD_ADVANCED_SETTINGS.order(sortCatalogList(rows, $("verse-sort").value, (coordinate) => ready ? quantity(coordinate) : 0), coordinate => favorites.has(coordinate.id));
      }
      function representative(value) {
        const all =
          catalog?.coordinates.filter((c) => c.family === value && c.image) ||
          [];
        return (
          (
            all.find(
              (c) => c.code === (value === "onegai" ? "OA4-001" : "APR6-001"),
            ) || all[0]
          )?.image ||
          (value === "onegai"
            ? "https://aipri.jp/verse/item/img/oa4/OA4-001.webp"
            : "https://aipri.jp/verse/item/img/ring6/APR6-001.webp")
        );
      }
      function syncImages() {
        const showPanel = !panel.hidden;
        $("verse-back").hidden = family === "primagi";
        $("verse-progress-details").setAttribute(
          "aria-label",
          (family === "primagi" ? "章" : "弾") + "ごとの取得率を表示",
        );
        panel.querySelector(".verse-families").hidden = family === "primagi";
        panel.querySelector(
          '[data-verse-clear="series"]',
        ).parentElement.firstChild.textContent =
          family === "primagi" ? "章" : "弾数";
        panel.querySelector(
          '[data-verse-clear="group"]',
        ).parentElement.firstChild.textContent =
          family === "primagi" ? "入手方法" : "ガチャ・キャンペーン";
        panel.querySelector(".verse-collection-select").firstChild.textContent =
          family === "primagi" ? "章" : "弾数";
        panel.querySelector(".eyebrow").textContent =
          family === "primagi" ? "PRIMAGI COORDINATES" : "AIPRI VERSE";
        if (showPanel)
          panel.querySelectorAll("[data-verse-family]").forEach((b) => {
            const url = representative(b.dataset.verseFamily);
            if (b.dataset.imageKey === url) return;
            b.dataset.imageKey = url;
            b.innerHTML = `<span class="verse-family-image" aria-hidden="true"><img src="${esc(window.CARD_PRIMAGI.verseImage(url))}" alt="" loading="eager" decoding="async"></span><span class="verse-family-label"><strong>${familyName(b.dataset.verseFamily)}アイプリ</strong></span>`;
          });
        const backImage =
          host.representativeCard?.(
            family === "onegai" ? "おねがい" : "ひみつ",
          ) || "https://aipri.jp/card/img/oa4/OA4-001_O.webp";
        const links = [];
        if (!button.hidden)
          links.push([
            button,
            representative(host.family() === "ひみつ" ? "himitsu" : "onegai"),
            "バースへ",
          ]);
        if (showPanel && family !== "primagi")
          links.push([$("verse-back"), backImage, "カード一覧へ"]);
        if (!mobileRoute.hidden)
          links.push([
            mobileRoute,
            showPanel
              ? backImage
              : representative(
                  host.family() === "ひみつ" ? "himitsu" : "onegai",
                ),
            showPanel ? "カードへ" : "バースへ",
          ]);
        for (const [node, url, label] of links) {
          if (node === mobileRoute) node.dataset.routeKind = showPanel ? "cards" : "verse";
          if (node.dataset.imageKey === url + "|" + label) continue;
          node.dataset.imageKey = url + "|" + label;
          node.className =
            node === mobileRoute
              ? "verse-nav-link verse-mobile-route"
              : "verse-nav-link";
          node.innerHTML = `<span class="verse-nav-image" aria-hidden="true"><img src="${esc(window.CARD_PRIMAGI.verseImage(url))}" alt="" loading="eager" decoding="async"></span><span>${label}</span><span class="verse-nav-chevron" aria-hidden="true">›</span>`;
        }
      }
      function options(id, values, value, label) {
        $(id).innerHTML =
          `<option value="">${label}</option>` +
          [...new Set(values)]
            .map(
              (v) =>
                `<option value="${esc(v)}">${esc(id === "verse-series" || id === "verse-collection-series" ? chapterDisplayLabel(v) : displayLabel(v))}</option>`,
            )
            .join("");
        if (
          $(id).matches(
            "#verse-series, #verse-group, #primagi-rarity, #verse-collection-series",
          )
        )
          window.CARD_MULTI_FILTER.enhance($(id));
        $(id).value = value;
      }
      function fillFilters(latest = false) {
        const all = pool();
        $("primagi-rarity-field").hidden = family !== "primagi";
        $("primagi-verse-compat-field").hidden = family !== "primagi";
        $("primagi-verse-compat-source").hidden = family !== "primagi";
        $("primagi-verse-compat").value = primagiVerseCompatibility;
        options(
          "primagi-rarity",
          all.flatMap((c) => c.rarity.split(" ／ ")),
          primagiRarity,
          "すべて",
        );
        const labels = [
          ...new Set(all.flatMap((c) => appearances(c).map((a) => a.series))),
        ].sort((a, b) => compareCatalogEditions(a, b));
        if (latest) {
          const beforeOA5 = Date.now() < Date.parse("2026-12-03T00:00:00+09:00");
          const eligibleRank = (label) => {
            const match = String(label).normalize("NFKC").match(/^おねがい\s*(\d+)\s*(?:弾|だん)/);
            return match ? Number(match[1]) : -1;
          };
          series = family === "onegai" && beforeOA5
            ? labels.filter((label) => eligibleRank(label) >= 0 && eligibleRank(label) <= 4)
                .sort((a, b) => eligibleRank(b) - eligibleRank(a))[0] || ""
            : labels[0] || "";
        }
        series = window.CARD_MULTI_FILTER.retain(series, labels);
        options("verse-series", labels, series, "すべて");
        options("verse-collection-series", labels, collectionSeries, "すべて");
        const matching = all.filter((c) =>
          appearances(c).some((a) =>
            window.CARD_MULTI_FILTER.matches(a.series, series),
          ),
        );
        const starRank = (label) =>
          Math.max(
            0,
            ...(String(label).match(/[★☆]+/g) || []).map((v) => v.length),
          );
        const groups = [
          ...new Set(
            matching.flatMap((c) =>
              appearances(c)
                .filter((a) =>
                  window.CARD_MULTI_FILTER.matches(a.series, series),
                )
                .map((a) => a.group),
            ),
          ),
        ].sort((a, b) => starRank(b) - starRank(a) || a.localeCompare(b, "ja"));
        group = window.CARD_MULTI_FILTER.retain(group, groups);
        options("verse-group", groups, group, "すべて");
      }

      function image(c, large = false, eager = false) {
        const fullImage = large
          ? window.CARD_PRIMAGI.verseImage(c.image) ||
            window.CARD_PRIMAGI.verseImage(c.thumbnail)
          : window.CARD_PRIMAGI.verseImage(c.thumbnail) ||
            window.CARD_PRIMAGI.verseImage(c.image);
        if (fullImage)
          return `<span class="verse-full-image"><img src="${esc(fullImage)}" alt="${esc(c.name)}" loading="${large || eager ? "eager" : "lazy"}" decoding="async"></span>`;

        const images = c.part_ids
          .map((id) => parts.get(id))
          .filter((part) => window.CARD_PRIMAGI.verseImage(part?.image));
        if (!images.length)
          return `<span class="verse-full-image">${window.CARD_UI.coordinatePlaceholder("full")}</span>`;
        return `<span class="verse-image-collage">${images.map((part) => `<span class="verse-collage-item"><img src="${esc(window.CARD_PRIMAGI.verseImage(part.image))}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="async"></span>`).join("")}</span>`;
      }
      function ownedButton(c, part = null, modal = false) {
        const active = part === null ? full(c) : owned.has(part);
        const repeated = modal && quantity(c, part) >= 2;
        const hint =
          quantity(c, part) > 0
            ? "この項目の所持数を0枚にします"
            : active
              ? "他の登録で取得済みです。この項目の所持数を1枚にします"
              : "この項目を1枚登録します";
        return `<button type="button" title="${hint}" class="verse-owned ${active ? "is-owned" : ""} ${repeated ? "is-duplicate" : ""}" data-verse-own="${esc(c.id)}" ${part === null ? "" : `data-verse-part="${part}"`} aria-pressed="${active}" ${ready && !quantityUnconfirmed(c.id, part) ? "" : "disabled"}>${repeated ? "重複して所有" : part === null ? (active ? "✓ フルコーデ持ってる" : "フルコーデ未獲得") : active ? "✓ 持っている" : "＋ 持っていない"}</button>`;
      }
      function renderCollection() {
        const base = pool().filter(
          (c) =>
            !collectionSeries ||
            appearances(c).some((a) =>
              window.CARD_MULTI_FILTER.matches(a.series, collectionSeries),
            ),
        );
        const completed = base.filter(collected).length;
        $("verse-collection-count").textContent =
          `収集済 ${window.CARD_UI.number(completed)} ／ 未収集 ${window.CARD_UI.number(base.length - completed)}`;
        if (!$("verse-collection").open) return;
        const all = base.filter(
          (c) =>
            collectionFilter === "all" ||
            (collectionFilter === "complete"
              ? collected(c)
              : got(c) > 0 && c.part_ids.length - got(c) === 1),
        );
        const key = JSON.stringify([
          catalog?.version,
          family,
          collectionSeries,
          collectionFilter,
          all.map((c) => [
            c.id,
            full(c),
            c.part_ids.map((id) => owned.has(id)),
          ]),
        ]);
        if (key === collectionKey) return;
        collectionKey = key;
        $("verse-collection-list").innerHTML = all
          .map(
            (c) =>
              `<article class="verse-coordinate ${collected(c) ? "is-complete" : ""} ${!full(c) && partsComplete(c) ? "is-parts-complete" : ""}"><h3>${esc(c.name)}</h3><div class="verse-coordinate-images"><button type="button" class="verse-character ${full(c) ? "is-owned" : ""}" data-verse-detail="${esc(c.id)}" aria-label="${esc(c.name)}の詳細">${image(c)}</button>${c.part_ids.map((id) => `<button type="button" class="verse-part-image ${owned.has(id) ? "is-owned" : ""}" data-verse-detail="${esc(c.id)}" aria-label="${esc(c.name)} ${esc(parts.get(id)?.slot)}の詳細"><span class="verse-part-image-frame">${window.CARD_PRIMAGI.verseImage(parts.get(id)?.image) ? `<img src="${esc(window.CARD_PRIMAGI.verseImage(parts.get(id)?.image))}" alt="${esc(parts.get(id)?.slot)}" loading="lazy" decoding="async">` : window.CARD_UI.coordinatePlaceholder(parts.get(id)?.slot || "part")}</span></button>`).join("")}</div></article>`,
          )
          .join("");
        $("verse-collection-empty").hidden = all.length > 0;
      }
      function activeVerseFilters() {
        const entries = [
          ["query", "検索", query],
          [
            "series",
            family === "primagi" ? "章" : "弾数",
            chapterDisplayLabel(series),
          ],
          [
            "primagi-rarity",
            "レアリティ",
            family === "primagi"
              ? window.CARD_MULTI_FILTER.text(primagiRarity)
              : "",
          ],
          [
            "primagi-verse-compat",
            "アイプリバース対応",
            family === "primagi" && primagiVerseCompatibility
              ? window.CARD_MULTI_FILTER.text(
                  primagiVerseCompatibility,
                  (v) => window.CARD_PRIMAGI_VERSE_COMPAT.labels[v],
                )
              : "",
          ],
          [
            "group",
            "ガチャ・キャンペーン",
            window.CARD_MULTI_FILTER.text(group),
          ],
          ["favorite", "お気に入り", favoriteOnly ? "登録済み" : ""],
          ["duplicate", "重複", duplicateOnly ? "重複あり" : ""],
        ].filter((x) => x[2]);
        const qr = window.CARD_QR?.entry("coordinate");
        if (qr) entries.push([qr.key, qr.label, qr.value]);
        const item = trade()?.entry("coordinate");
        if (item) entries.push(["trade", item.label, item.value]);
        return entries;
      }
      function renderActiveFilters() {
        const entries = activeVerseFilters();
        $("verse-filter-summary").textContent = entries.length
          ? String(entries.length)
          : "";
        $("verse-active-filters").innerHTML = entries.length
          ? '<span class="active-filters-label">適用中</span>' +
            entries
              .map(
                ([key, label, value]) =>
                  `<button type="button" class="filter-chip" data-verse-clear="${key}" aria-label="${esc(label)}を解除"><span>${esc(label)}：<strong>${esc(key === "series" ? chapterDisplayLabel(value) : displayLabel(value))}</strong></span><span class="filter-chip-close" aria-hidden="true">×</span></button>`,
              )
              .join("")
          : '<span class="no-active-filters">絞り込みなし</span>';
        panel
          .querySelectorAll(".filter-clear[data-verse-clear]")
          .forEach(
            (b) =>
              (b.disabled = !entries.some(
                (x) => x[0] === b.dataset.verseClear,
              )),
          );
      }
      function renderProgress() {
        const all = window.CARD_ADVANCED_SETTINGS.rates(pool()),
          complete = all.filter(collected).length;
        $("verse-total").textContent =
          `全${window.CARD_UI.number(pool().length)}コーデ`;
        $("verse-percent").textContent = ready
          ? (all.length ? ((complete / all.length) * 100).toFixed(1) : "0.0") +
            "%"
          : "—";
        $("verse-progress-bar").style.width =
          ready && all.length ? (complete / all.length) * 100 + "%" : "0%";
        $("verse-count").textContent = ready
          ? `収集済 ${window.CARD_UI.number(complete)}コーデ ／ 未収集 ${window.CARD_UI.number(all.length - complete)}コーデ`
          : "読み込み中…";
        const base = window.CARD_ADVANCED_SETTINGS.rates(filtered(false)),
          n = base.filter(collected).length;
        $("verse-filtered-rate").innerHTML = ready
          ? `<span class="rate-caption">絞り込み内の取得率</span><strong>${base.length ? ((n / base.length) * 100).toFixed(1) : "0.0"}%</strong><span class="rate-fraction">収集済 ${window.CARD_UI.number(n)}コーデ ／ 未収集 ${window.CARD_UI.number(base.length - n)}コーデ</span>`
          : "";
        if (!$("verse-series-progress").hidden) renderSeriesProgress();
      }
      function renderSeriesProgress() {
        const labels = [...$("verse-series").options]
          .map((o) => o.value)
          .filter(Boolean);
        $("verse-series-progress").innerHTML = labels
          .map((label) => {
            const rows = window.CARD_ADVANCED_SETTINGS.rates(pool()).filter((c) =>
                appearances(c).some((a) => a.series === label),
              ),
              n = rows.filter(collected).length,
              rate = rows.length ? (n / rows.length) * 100 : 0;
            return `<div class="progress-card progress-card-small"><div><span>${esc(chapterDisplayLabel(label))}</span><strong>${rate.toFixed(1)}%</strong></div><div class="progress-track"><span style="width:${rate}%"></span></div><p>収集済 ${window.CARD_UI.number(n)}コーデ ／ 未収集 ${rows.length - n}コーデ</p></div>`;
          })
          .join("");
      }
      function favoriteButton(c, modal = false) {
        const active = favorites.has(c.id);
        return `<button type="button" class="${modal ? "verse-modal-favorite" : "verse-favorite"} ${active ? "is-favorite" : ""}" data-verse-favorite="${esc(c.id)}" aria-pressed="${active}" aria-label="${active ? "お気に入りを解除" : "お気に入りに登録"}" ${ready ? "" : "disabled"}>${host.star}${modal ? `<span>${active ? "お気に入り登録済み" : "お気に入りに登録"}</span>` : ""}</button>`;
      }
      function partialBadge(c) {
        const count = got(c);
        if (!count) return "";
        const complete = partsComplete(c);
        return `<span class="verse-partial ${complete ? "is-parts-complete" : ""}" aria-label="パーツ所持 ${count}／${c.part_ids.length}">${complete ? "パーツコンプ" : "パーツ一部獲得"}</span>`;
      }
      function syncUpdateText() {
        const button = $("verse-sync");
        if (button.disabled) {
          button.textContent = "コーデ情報を確認中";
          return;
        }
        const snapshot = window.CARD_VERSE_CATALOG.peek(family);
        const updated = Date.parse(snapshot?.updated_at);
        const confirmed = Date.parse(snapshot?.server_time);
        button.textContent = Number.isFinite(updated)
          ? `コーデ情報の更新：${new Date(updated).toLocaleString("ja-JP")}`
          : Number.isFinite(confirmed)
            ? `コーデ情報の更新：${new Date(confirmed).toLocaleString("ja-JP")}（確認日時）`
            : "コーデ情報の更新";
      }
      let paginationMarkup = "";
      function renderPages(count) {
        maxPage = count;
        const width =
          $("verse-pages").clientWidth || Math.max(200, window.innerWidth - 48);
        const budget = width < 310 ? 1 : width < 420 ? 3 : width < 560 ? 5 : 7;
        const selected = new Set([page]);
        if (budget >= 3) {
          selected.add(1);
          selected.add(count);
        }
        if (count <= budget) {
          for (let i = 1; i <= count; i++) selected.add(i);
        } else
          for (
            let distance = 1;
            selected.size < budget && distance < count;
            distance++
          ) {
            for (const n of [page - distance, page + distance])
              if (n >= 1 && n <= count && selected.size < budget)
                selected.add(n);
          }
        let previous = 0;
        const markup =
          `<button class="verse-page-prev" type="button" data-verse-page="${page - 1}" ${page === 1 ? "disabled" : ""}>前のページ</button>` +
          [...selected]
            .filter((n) => n >= 1 && n <= count)
            .sort((a, b) => a - b)
            .map((n) => {
              const gap =
                previous && n > previous + 1
                  ? '<span aria-hidden="true">…</span>'
                  : "";
              previous = n;
              return (
                gap +
                `<button class="verse-page-number" type="button" data-verse-page="${n}" ${n === page ? 'aria-current="page"' : ""}>${n}</button>`
              );
            })
            .join("") +
          `<button class="verse-page-next" type="button" data-verse-page="${page + 1}" ${page === count ? "disabled" : ""}>次のページ</button>`;
        // Keep the existing buttons (and focus) when the visible page range is unchanged.
        if (markup !== paginationMarkup) {
          paginationMarkup = markup;
          $("verse-pages").innerHTML = markup;
        }
      }
      function applyColumns() {
        try {
          const saved = localStorage.getItem("card-album-mobile-columns");
          if (saved === "2" || saved === "3") columns = saved;
        } catch {}
        $("verse-cards").dataset.mobileColumns = columns;
        panel
          .querySelectorAll("[data-verse-columns]")
          .forEach((b) =>
            b.setAttribute(
              "aria-pressed",
              String(b.dataset.verseColumns === columns),
            ),
          );
      }
      function render() {
        rememberVerseFilters();
        let control = $("verse-trade-filter");
        if (!control) {
          control = document.createElement("div");
          control.id = "verse-trade-filter";
          panel.querySelector(".verse-filter-grid").append(control);
        }
        control.innerHTML = trade()?.filterMarkup("coordinate") || "";
        $("verse-title").textContent =
          family === "primagi"
            ? "ワッチャプリマジ！"
            : (family === "himitsu" ? "ひみつの" : "おねがい") +
              "アイプリバース";
        panel.querySelectorAll("[data-verse-family]").forEach((b) => {
          const active = b.dataset.verseFamily === family;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        syncImages();
        applyColumns();
        renderProgress();
        renderActiveFilters();
        const index = ["all", "full", "partial", "none"].indexOf(ownershipView);
        panel
          .querySelector(".verse-owned-tabs")
          .style.setProperty("--verse-owned-index", index);
        panel.querySelectorAll("[data-verse-view]").forEach((b) => {
          const active = b.dataset.verseView === ownershipView;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        const rows = filtered();
        const perPage =
          size === "all" ? Math.max(1, rows.length) : Number(size);
        const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
        page = Math.min(page, pageCount);
        $("verse-found").textContent =
          `見つかったコーデ ${window.CARD_UI.number(rows.length)}件`;
        const visible = rows.slice((page - 1) * perPage, page * perPage);
        window.CARD_ADVANCED_SETTINGS.prefetch(rows.slice(page * perPage), c => c.image);
        const listKey = JSON.stringify([
          window.CARD_ADVANCED_SETTINGS.get("groupSeries"),
          catalog?.version,
          ready,
          family,
          visible.map((c) => [
            c.id,
            full(c),
            got(c),
            state(c),
            duplicate(c),
            quantityUnconfirmed(c.id, null),
            favorites.has(c.id),
          ]),
        ]);
        if (listKey !== cardListKey) {
          cardListKey = listKey;
          $("verse-cards").innerHTML = rows
            .slice((page - 1) * perPage, page * perPage)
            .map(
              (c, index) =>
                window.CARD_ADVANCED_SETTINGS.heading(c, index, visible) + `<article class="verse-card ${ownershipClass(c)}" data-verse-card="${esc(c.id)}">${window.CARD_QR?.badge("coordinate", c.id, c.part_ids.map((id) => ({ id, name: parts.get(id)?.slot || "" })) ) || ""}${favoriteButton(c)}${partialBadge(c)}<button type="button" class="verse-card-detail" data-verse-detail="${esc(c.id)}"><span class="verse-card-picture">${image(c, false, index < 6)}${duplicateBadge(c)}</span><span class="verse-code">${esc(String(c.code || "").trim() || "コード未確定")}</span><strong>${esc(c.name)}</strong></button>${ownedButton(c)}</article>`,
            )
            .join("");
        }
        $("verse-empty").hidden = rows.length > 0;
        renderRelatedSearch();
        renderPages(pageCount);
        renderCollection();
        renderDetail();
        syncUpdateText();
        trade()?.patchBadges?.();
      }
      function coordinatePartCodes(part) {
        return (Array.isArray(part?.codes) ? part.codes : []).map((code) => String(code || "").trim()).filter(Boolean);
      }
      function coordinateVerificationNotice(c, registeredParts) {
        const pending = [];
        const expectedCount = Array.isArray(c.part_ids) ? c.part_ids.length : 0;
        const status = String(c.metadata?.part_structure_status || "");
        const verifiedStructure = status === "supported_structure" || status.startsWith("confirmed_") ||
          (c.family === "primagi" && !status && !!c.metadata?.source_url && registeredParts.length > 0 &&
            registeredParts.every((part) => coordinatePartCodes(part).length && Number(part.buzz) > 0));
        const missingRefs = Math.max(0, expectedCount - registeredParts.length);
        if (!String(c.code || "").trim()) pending.push({ label: "コーデコード", detail: "未確定" });
        const missingCodes = registeredParts.filter((part) => !coordinatePartCodes(part).length).length + missingRefs;
        const missingBP = registeredParts.filter((part) => !(Number(part.buzz) > 0)).length + missingRefs;
        if (missingCodes) pending.push({ label: "パーツコード", detail: missingCodes + "部位" });
        if (missingBP) pending.push({ label: c.family === "primagi" ? "ワッチャ" : "BP", detail: missingBP + "部位" });
        const uncertainStructure = !verifiedStructure || !expectedCount || missingRefs > 0;
        if (uncertainStructure) pending.push({ label: "パーツ構成", detail: "未確定" });
        if (!pending.length) return "";
        const slots = registeredParts.map((part) => String(part.slot || "").trim()).filter(Boolean);
        const structureNote = uncertainStructure
          ? '<p class="verse-verification-description">登録されている部位は、実際の構成と異なる場合があります。</p>' +
            (slots.length ? '<p class="verse-verification-structure"><strong>登録部位</strong><span>' + esc(slots.join("・")) + '</span></p>' : "")
          : '<p class="verse-verification-description">情報を確認でき次第、更新します。</p>';
        return '<aside class="verse-verification-notice" aria-label="コーデ情報の未確定項目">' +
          '<div class="verse-verification-heading"><span class="verse-verification-icon" aria-hidden="true">i</span><strong>未確定の情報</strong></div>' +
          '<ul class="verse-verification-fields">' + pending.map((item) => '<li>' + esc(item.label + (item.detail === "未確定" ? "" : "（" + item.detail + "）")) + '</li>').join("") + '</ul>' +
          structureNote + '<div class="verse-verification-footer"><p>正しい情報をご存じの方は、コーデ情報の修正・追加依頼をお送りください。</p><a href="./?view=contact"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg><span>お問い合わせへ</span><span class="verse-verification-arrow" aria-hidden="true">›</span></a></div></aside>';
      }
      function renderDetail() {
        if (!selected || !dialog.open) return;
        const c = catalog.coordinates.find((c) => c.id === selected);
        if (!c) return;
        const registeredParts = c.part_ids.map((id) => parts.get(id)).filter(Boolean);
        $("verse-detail-content").innerHTML =
          `<div class="verse-modal-heading"><div class="verse-modal-full">${image(c, true)}</div><div class="verse-modal-info"><span class="verse-code">${esc(String(c.code || "").trim() || "コード未確定")}</span><h2>${esc(c.name)}</h2><dl><dt>シリーズ</dt><dd>${seriesName(c.family)}</dd><dt>レアリティ</dt><dd>${esc(c.rarity)}</dd><dt>${c.family === "primagi" ? "章" : "弾数"}</dt><dd>${esc(chapterDisplayLabel([...new Set(appearances(c).map((a) => a.series))].join(" ／ ")))}</dd><dt>${c.family === "primagi" ? "入手方法" : "ガチャ・キャンペーン"}</dt><dd>${esc(displayLabel([...new Set(appearances(c).map((a) => a.group))].join(" ／ ")))}</dd></dl><div class="verse-modal-total">${favoriteButton(c, true)}${ownControl(c)}<div class="qr-action-row">${trade()?.markup("coordinate", c.id) || ""}${window.CARD_QR?.button("coordinate", c.id, c.name, [], c.family) || ""}</div></div></div></div><h3 class="verse-parts-heading">パーツごとに管理</h3><div class="verse-modal-parts">${
            c.part_ids
              .map((id) => {
                const p = parts.get(id);
                if (!p) return "";
                const displayedCodes = coordinatePartCodes(p).join(" ／ ");
                return `<article><span class="verse-part-image-frame">${window.CARD_PRIMAGI.verseImage(p.image) ? `<img src="${esc(window.CARD_PRIMAGI.verseImage(p.image))}" alt="${esc(p.slot)}" loading="eager" decoding="async">` : window.CARD_UI.coordinatePlaceholder(p.slot || "part")}</span><div class="verse-part-stats"><span class="verse-slot-tag">${esc(p.slot)}</span><strong>${!(Number(p.buzz) > 0) ? (c.family === "primagi" ? "ワッチャ未確定" : "BP未確定") : p.buzz + (c.family === "primagi" ? " ワッチャ" : " バズパワー")}</strong></div>${c.family === "primagi" ? `<p class="primagi-part-name">${esc(p.metadata?.name || "未取得")}</p><p class="primagi-part-code">${esc(displayedCodes || "コード未確定")} · ${esc(p.metadata?.rarity || "未取得")}</p>` : `<p class="verse-part-code${displayedCodes ? "" : " is-unconfirmed"}">${esc(displayedCodes || "コード未確定")}</p>`}${ownControl(c, id)}<div class="qr-action-row">${trade()?.markup("part", id) || ""}${
                  window.CARD_QR?.button(
                    "part",
                    id,
                    c.name + " ／ " + p.slot,
                    c.part_ids.map((pid) => ({
                      kind: "part",
                      id: String(pid),
                      name: c.name + " ／ " + (parts.get(pid)?.slot || pid),
                      family: c.family,
                    })),
                    c.family,
                  ) || ""
                }</div></article>`;
              })
              .join("") ||
            '<p class="verse-data-unavailable">構成パーツ未取得。部位・番号・BPは確認でき次第追加します。</p>'
          }</div>${coordinateVerificationNotice(c, registeredParts)}`;
      }
      let coordinateDetailIds = [];
      function openDetail(id, trigger) {
        if (!catalog?.coordinates.some((c) => c.id === id)) return;
        const collection = trigger?.closest("#verse-collection-list");
        const ids = collection
          ? [...collection.querySelectorAll("[data-verse-detail]")].map(
              (node) => node.dataset.verseDetail,
            )
          : filtered().map((c) => c.id);
        coordinateDetailIds = ids.includes(id) ? [...new Set(ids)] : [id];
        selected = id;
        if (!dialog.open) dialog.showModal();
        renderDetail();
      }
      window.CARD_DETAIL_SWIPE(dialog, ".verse-modal-full", (direction) => {
        const index = coordinateDetailIds.indexOf(selected);
        const id = index < 0 ? null : coordinateDetailIds[index + direction];
        if (!id || !catalog?.coordinates.some((c) => c.id === id)) return false;
        selected = id;
        renderDetail();
        dialog.scrollTop = 0;
        $("verse-detail-content").scrollTop = 0;
        window.CARD_MODAL_SCROLL?.refresh(dialog);
        return true;
      });
      function patchOwnership() {
        if (ownershipView !== "all" || duplicateOnly) {
          render();
          return;
        }
        panel.querySelectorAll("[data-verse-card]").forEach((a) => {
          const c = catalog.coordinates.find(
            (c) => c.id === a.dataset.verseCard,
          );
          if (!c) return;
          a.classList.toggle("is-owned", full(c));
          a.classList.toggle("is-parts-complete", !full(c) && partsComplete(c));
          a.classList.toggle(
            "is-partial",
            !full(c) && !partsComplete(c) && got(c) > 0,
          );
          const badge = a.querySelector(".verse-partial");
          const markup = partialBadge(c);
          if (badge) {
            if (markup) badge.outerHTML = markup;
            else badge.remove();
          } else if (markup) a.insertAdjacentHTML("afterbegin", markup);
          const old = a.querySelector(".verse-duplicate-tag");
          if (duplicate(c)) {
            if (!old)
              a.querySelector(".verse-card-picture")?.insertAdjacentHTML(
                "beforeend",
                duplicateBadge(c),
              );
          } else old?.remove();
        });
        document
          .querySelectorAll("button.verse-owned[data-verse-own]")
          .forEach((b) => {
            const c = catalog.coordinates.find(
              (c) => c.id === b.dataset.verseOwn,
            );
            if (!c) return;
            const isPart = !!b.dataset.versePart,
              active = isPart
                ? owned.has(Number(b.dataset.versePart))
                : full(c);
            b.disabled = !ready || quantityUnconfirmed(c.id, isPart ? Number(b.dataset.versePart) : null);
            b.classList.toggle("is-owned", active);
            b.setAttribute("aria-pressed", String(active));
            b.title =
              quantity(c, isPart ? Number(b.dataset.versePart) : null) > 0
                ? "この項目の所持数を0枚にします"
                : active
                  ? "他の登録で取得済みです。この項目の所持数を1枚にします"
                  : "この項目を1枚登録します";
            const repeated =
              !!b.closest("#verse-detail") &&
              quantity(c, isPart ? Number(b.dataset.versePart) : null) >= 2;
            b.classList.toggle("is-duplicate", repeated);
            b.textContent = repeated
              ? "重複して所有"
              : isPart
                ? active
                  ? "✓ 持っている"
                  : "＋ 持っていない"
                : active
                  ? "✓ フルコーデ持ってる"
                  : "フルコーデ未獲得";
          });
        document.querySelectorAll("[data-verse-quantity]").forEach((value) => {
          const c = catalog.coordinates.find(
            (c) => c.id === value.dataset.verseQuantity,
          );
          if (!c) return;
          const part = value.dataset.versePart
              ? Number(value.dataset.versePart)
              : null,
            q = quantity(c, part);
          value.textContent = q + "枚";
          const group = value.parentElement;
          const blocked = !ready || quantityUnconfirmed(c.id, part);
          group.querySelector('[data-verse-adjust="-1"]').disabled = blocked || q === 0;
          group.querySelector('[data-verse-adjust="1"]').disabled = blocked || q >= 9999;
        });
        renderProgress();
        const base = pool().filter(
            (c) =>
              !collectionSeries ||
              appearances(c).some((a) =>
                window.CARD_MULTI_FILTER.matches(a.series, collectionSeries),
              ),
          ),
          n = base.filter(collected).length;
        $("verse-collection-count").textContent =
          `収集済 ${n} ／ 未収集 ${base.length - n}`;
        if (collectionFilter !== "all") {
          renderCollection();
          return;
        }
        panel.querySelectorAll(".verse-coordinate").forEach((a) => {
          const b = a.querySelector("[data-verse-detail]"),
            c = catalog.coordinates.find(
              (c) => c.id === b?.dataset.verseDetail,
            );
          if (!c) return;
          a.classList.toggle("is-complete", collected(c));
          a.classList.toggle("is-parts-complete", !full(c) && partsComplete(c));
          a.querySelector(".verse-character").classList.toggle(
            "is-owned",
            full(c),
          );
          a.querySelectorAll(".verse-part-image").forEach((b, i) =>
            b.classList.toggle("is-owned", owned.has(c.part_ids[i])),
          );
        });
      }
      function patchFavorite(id) {
        document.querySelectorAll("[data-verse-favorite]").forEach((b) => {
          if (b.dataset.verseFavorite !== id) return;
          const active = favorites.has(id);
          b.classList.toggle("is-favorite", active);
          b.setAttribute("aria-pressed", String(active));
          b.setAttribute(
            "aria-label",
            active ? "お気に入りを解除" : "お気に入りに登録",
          );
          const label = b.querySelector("span");
          if (label)
            label.textContent = active
              ? "お気に入り登録済み"
              : "お気に入りに登録";
        });
        if (favoriteOnly || window.CARD_ADVANCED_SETTINGS.get("favoriteFirst")) render();
      }
      async function saveFavorite(id) {
        if (
          !ready ||
          !currentUser() ||
          host.maintenance() ||
          (favoriteBusy.has(id) || favoriteUnconfirmed.has(id))
        )
          return;
        const uid = currentUser(),
          g = generation,
          before = favorites.has(id),
          enabled = !before;
        favoriteBusy.add(id);
        markInventoryChange("favorite:" + id);
        if (enabled) favorites.add(id);
        else favorites.delete(id);
        patchFavorite(id);
        try {
          const r = await host.client().rpc("card_verse_set_favorite", {
            p_coordinate_id: id,
            p_enabled: enabled,
          });
          if (uid !== currentUser() || g !== generation) return;
          if (r.error) throw r.error;
          if (r.data !== enabled) throw Error("Favorite failed");
        } catch (caughtError) {
          if (uid !== currentUser() || g !== generation) return;
          if (before) favorites.add(id);
          else favorites.delete(id);
          patchFavorite(id);
          ownedCheckedAt = 0; recoveryInventoryPending = true; favoriteUnconfirmed.add(id);
          const client = host.client();
          const current = () => uid === currentUser() && g === generation && client === host.client();
          try {
            const r = await window.CARD_NETWORK.readResult(() => client.from("card_verse_favorites").select("coordinate_id").eq("user_id",uid).eq("coordinate_id",id).maybeSingle(), current);
            if (!r.error && current()) {
              favoriteUnconfirmed.delete(id);
              if (r.data) favorites.add(id); else favorites.delete(id);
              patchFavorite(id);
              if (Boolean(r.data) === enabled) return;
            }
          } catch {}
          if (current()) host.toast("お気に入りの保存結果を確認できませんでした。再取得します。", "error");
        } finally {
          if (uid === currentUser() && g === generation) {
            markInventoryChange("favorite:" + id);
            favoriteBusy.delete(id);
            void refreshRecoveredInventory();
          }
        }
      }
      function save(coordinateID, partID = null, delta = null, absolute = null) {
        if (!window.CARD_OWNERSHIP_MODE.editing()) return;
        if (!ready || !currentUser() || host.maintenance()) return;
        const c = catalog.coordinates.find((c) => c.id === coordinateID);
        if (!c || (partID !== null && !c.part_ids.includes(partID))) return;
        if (navigator.onLine === false || quantityUnconfirmed(coordinateID, partID)) return;
        const key = quantityKey(coordinateID, partID);
        // 所持ボタンの再タップで、保存中の登録を解除しない。枚数の±は従来通りキューへ追加。
        if ((delta === null || absolute !== null) && busy.has(key)) return;
        const q = quantity(c, partID),
          operation =
            absolute !== null ? {clear:false,delta:absolute-q,absolute,before:q} : delta === null
              ? { clear: q > 0, delta: q > 0 ? null : 1 }
              : { clear: false, delta };
        if (
          absolute === null && !operation.clear &&
          ((operation.delta !== 1 && operation.delta !== -1) ||
            (operation.delta === -1 && q === 0) ||
            (operation.delta === 1 && q >= 9999))
        )
          return;
        if (absolute !== null && (!Number.isInteger(absolute) || absolute < 0 || absolute > 9999 || absolute === q)) return;
        let queue = quantityQueues.get(key);
        if (!queue) {
          queue = {
            key,
            coordinateID,
            partID,
            base: q,
            operations: [],
            uid: currentUser(),
            generation,
            running: false,
          };
          quantityQueues.set(key, queue);
        }
        markInventoryChange(key);
        operation.id = window.CARD_QUANTITY_OPERATION.createID();
        queue.operations.push(operation);
        busy.add(key);
        showQueuedQuantity(queue);
        if (!queue.running) processQuantity(queue);
      }
      function showQueuedQuantity(queue) {
        let value = queue.base;
        for (const op of queue.unconfirmed ? [] : queue.operations)
          value = op.clear ? 0 : Math.min(9999, Math.max(0, value + op.delta));
        const map = queue.partID === null ? fullQuantities : partQuantities,
          id = queue.partID === null ? queue.coordinateID : queue.partID;
        if (value > 0) map.set(id, value);
        else map.delete(id);
        refreshEffectiveOwnership();
        if (catalog && !panel.hidden) patchOwnership();
        document.dispatchEvent(new Event("card-verse-owner-inventory-updated"));
      }
      async function reconcileQuantity(queue) {
        const full = queue.partID === null;
        const result = await host.client()
          .from(full ? "card_verse_coordinate_ownership" : "card_verse_ownership")
          .select("quantity")
          .eq("user_id", queue.uid)
          .eq(full ? "coordinate_id" : "part_id", full ? queue.coordinateID : queue.partID)
          .maybeSingle();
        if (result.error) throw result.error;
        const quantity = result.data ? Number(result.data.quantity) : 0;
        if (!Number.isInteger(quantity) || quantity < 0 || quantity > 9999)
          throw Error("Unexpected ownership quantity");
        return quantity;
      }
      async function resumeQuantities() {
        const paused = [...quantityQueues.values()].filter(q => q.unconfirmed && !q.running);
        await Promise.all(paused.map(processQuantity));
        if (paused.some(q => quantityQueues.get(q.key) === q && q.unconfirmed))
          throw Object.assign(
            Error("所持数の保存結果を確認できませんでした。通信が復旧してから更新してください。"),
            { code: "CARD_QUANTITY_UNCONFIRMED" },
          );
      }
      window.addEventListener("online", () => { void resumeQuantities().catch(() => {}); });
      let recoveryInventoryPending = false, recoveryInventoryBusy = false;
      async function refreshRecoveredInventory() {
        if (recoveryInventoryBusy || !recoveryInventoryPending || document.hidden || navigator.onLine === false || !currentUser() || panel.hidden || host.maintenance() || busy.size || favoriteBusy.size) return;
        const user = currentUser(), g = generation;
        recoveryInventoryBusy = true;
        ownedCheckedAt = 0;
        try {
          await resumeQuantities();
          await ensureInventory();
          if (user === currentUser() && g === generation) {
            recoveryInventoryPending = false;
            if (!panel.hidden) patchOwnership();
          }
        } catch {} finally { recoveryInventoryBusy = false; }
      }
      document.addEventListener("card-album-quantity-reconciled", e => {
        if (e.detail?.userId !== currentUser() || e.detail?.database !== window.CARD_DB.key) return;
        ownedCheckedAt = 0; recoveryInventoryPending = true;
        void refreshRecoveredInventory();
      });
      document.addEventListener("visibilitychange", refreshRecoveredInventory);
      document.addEventListener("card-album-operation-finished", refreshRecoveredInventory);
      window.addEventListener("online", refreshRecoveredInventory);
      async function processQuantity(queue) {
        queue.running = true;
        busy.add(queue.key);
        const current = () =>
          queue.uid === currentUser() &&
          queue.generation === generation &&
          quantityQueues.get(queue.key) === queue;
        try {
          while (current()) {
            if (queue.unconfirmed) {
              if (queue.pendingOperation && window.CARD_QUANTITY_RECOVERY.pending(queue.uid,queue.pendingOperation)) return;
              try {
                const value = await reconcileQuantity(queue);
                if (!current()) return;
                queue.base = value;
                queue.unconfirmed = false; queue.pendingOperation = null;
                markInventoryChange(queue.key);
                showQueuedQuantity(queue);
              } catch {
                if (current())
                  host.toast("保存結果を確認できません。同じ項目の操作を保留しました。", "error");
                return;
              }
            }
            const operation = queue.operations[0];
            if (!operation || host.maintenance()) return;
            try {
              const result = await window.CARD_QUANTITY_OPERATION.send(
                host.client(), operation.absolute !== undefined ? "card_quantity_set_once" : "card_verse_change_quantity_once", operation.absolute !== undefined ? {p_kind:"verse",p_target:queue.coordinateID,p_part:queue.partID,p_before:operation.before,p_quantity:operation.absolute} : {
                  p_coordinate_id: queue.coordinateID,
                  p_part_id: queue.partID,
                  p_delta: operation.delta,
                  p_clear: operation.clear,
                }, queue.uid, operation.id, current,
              );
              if (!current()) return;
              if (result.error) throw result.error;
              const value = result.quantityReplayed ? await reconcileQuantity(queue) : operation.absolute !== undefined ? result.data : result.data?.quantity;
              if (!current()) return;
              if (!Number.isInteger(value) || value < 0 || value > 9999)
                throw Error("Quantity save failed");
              queue.base = value;
              ownedCheckedAt = Date.now();
            } catch (caughtError) {
              if (!current()) return;
              queue.pendingOperation = operation.id;
              queue.unconfirmed = true;
              if (window.CARD_QUANTITY_RECOVERY.pending(queue.uid,operation.id)) {
                if (queue.operations.length > 1) host.toast("確認できない操作があるため、未送信の追加操作を取り消しました。", "warning");
                queue.operations.splice(1);
                host.toast("保存結果を確認中です。通信復旧後に照合します。", "warning");
              } else host.toast(caughtError, "error");
            }
            // A sent operation always leaves the queue, including when its response is lost.
            queue.operations.shift();
            markInventoryChange(queue.key);
            showQueuedQuantity(queue);
          }
        } finally {
          queue.running = false;
          if (current()) {
            busy.delete(queue.key);
            if (!queue.unconfirmed) quantityQueues.delete(queue.key);
            void refreshRecoveredInventory();
          }
        }
      }
      function adoptCatalog(data) {
        catalog = window.CARD_VERSE_CATALOG.peek() || data;
        if (!catalog) return;
        parts = new Map(catalog.parts.map((p) => [p.id, p]));
      }
      function hydrateCatalog() {
        const data = window.CARD_VERSE_CATALOG.peek();
        if (data) adoptCatalog(data);
      }
      async function readCatalog(force = false, targetFamily = family) {
        const data = await window.CARD_VERSE_CATALOG.load(host.client(), {
          family: targetFamily,
          force,
        });
        adoptCatalog(data);
        checkedAt = Date.now();
        return data;
      }
      function ensureCatalog(targetFamily = family) {
        return readCatalog(false, targetFamily);
      }
      function ensureInventory(force = false) {
        const uid = currentUser(),
          g = generation;
        if (!uid || host.maintenance()) return Promise.resolve();
        if (
          owner === uid &&
          inventoryOwnerClient === host.client() &&
          ready &&
          (busy.size ||
            favoriteBusy.size ||
            (!force && Date.now() - ownedCheckedAt < 300000))
        )
          return Promise.resolve();
        const c = host.client();
        if (inventoryLoading?.uid === uid && inventoryLoading.g === g && inventoryLoading.client === c)
          return inventoryLoading.promise;
        const task = { uid, g, client:c, revision: inventoryRevision, promise: null };
        task.promise = (async () => {
          const result = await window.CARD_NETWORK.readResult(()=>c.rpc("card_verse_my_inventory",{}),()=>uid===currentUser()&&g===generation&&c===host.client());
          if (uid !== currentUser() || g !== generation || c !== host.client()) return;
          if (result.error) throw result.error;
          if (
            !Array.isArray(result.data?.parts) ||
            !Array.isArray(result.data?.coordinates) ||
            !Array.isArray(result.data?.favorites)
          )
            throw Error("所持数用SQLと通信状態を確認してください。");
          const nextParts = new Map(
            result.data.parts.map((r) => [r.part_id, r.quantity]),
          );
          const nextFull = new Map(
            result.data.coordinates.map((r) => [r.coordinate_id, r.quantity]),
          );
          const nextFavorites = new Set(result.data.favorites);
          // 読み込み開始後に編集した項目は、古い応答で巻き戻さない。
          preserveInventoryChanges(
            nextParts,
            nextFull,
            nextFavorites,
            task.revision,
          );
          partQuantities = nextParts;
          fullQuantities = nextFull;
          favorites = nextFavorites; if(task.revision===inventoryRevision&&!favoriteBusy.size)favoriteUnconfirmed.clear();
          refreshEffectiveOwnership();
          owner = uid;
          inventoryOwnerClient = c;
          ready = true;
          ownedCheckedAt = Date.now();
          document.dispatchEvent(new Event("card-verse-owner-inventory-updated"));
        })();
        inventoryLoading = task;
        task.promise
          .finally(() => {
            if (inventoryLoading === task) inventoryLoading = null;
          })
          .catch(() => {});
        return task.promise;
      }
      function warm() {
        if (
          !currentUser() ||
          host.maintenance() ||
          !["aipri", "primagi"].includes(host.game()) ||
          Date.now() - lastWarmAt < 30000
        )
          return;
        lastWarmAt = Date.now();
        hydrateCatalog();
        Promise.all([ensureInventory()])
          .then(() => {
            if (
              currentUser() &&
              ["aipri", "primagi"].includes(host.game()) &&
              !host.maintenance()
            )
              syncImages();
          })
          .catch(() => {});
      }
      let verseFilterKey = "", verseFilterReady = false;
      function rememberVerseFilters() {
        if (!currentUser() || !verseFilterReady || panel.hidden || !pool().length) return;
        writeSessionFilter(verseFilterKey, {series, group, collectionSeries, query, primagiRarity, primagiVerseCompatibility, ownershipView, collectionFilter, favoriteOnly, duplicateOnly});
      }
      async function open(value, options = {}) {
        if (!currentUser() || host.maintenance()) return;
        family =
          value === "primagi"
            ? "primagi"
            : value === "himitsu"
              ? "himitsu"
              : "onegai";
        primagiRarity = "";
        primagiVerseCompatibility = "";
        series = group = collectionSeries = "";
        query = options.query || "";
        selected = null;
        if (dialog.open) dialog.close();
        collectionFilter = ownershipView = "all";
        favoriteOnly = duplicateOnly = false;
        trade()?.clear("coordinate");
        page = 1;
        $("verse-query").value = query;
        $("verse-favorite-filter").value = "all";
        $("verse-duplicate-filter").value = "all";
        verseFilterKey = sessionFilterPrefix + currentUser() + ":verse:" + family;
        verseFilterReady = false;
        const explicit = options.latest === false || Boolean(options.query);
        const saved = explicit ? null : readSessionFilter(verseFilterKey);
        if (saved) {
          for (const key of ["series", "group", "collectionSeries", "query", "primagiRarity", "primagiVerseCompatibility"]) {
            if (typeof saved[key] !== "string") saved[key] = "";
          }
          ({series, group, collectionSeries, query, primagiRarity, primagiVerseCompatibility} = saved);
          ownershipView = ["all","full","partial","none"].includes(saved.ownershipView) ? saved.ownershipView : "all";
          collectionFilter = typeof saved.collectionFilter === "string" ? saved.collectionFilter : "all";
          favoriteOnly = saved.favoriteOnly === true;
          duplicateOnly = saved.duplicateOnly === true;
          $("verse-query").value = query;
          $("verse-favorite-filter").value = favoriteOnly ? "only" : "all";
          $("verse-duplicate-filter").value = duplicateOnly ? "only" : "all";
        }
        host.screen("verse", options);
        document.body.classList.toggle("game-aipri", family !== "primagi");
        document.body.classList.toggle("game-primagi", family === "primagi");
        const uid = currentUser(),
          g = generation,
          view = ++viewGeneration;
        const current = () =>
          uid === currentUser() &&
          g === generation &&
          view === viewGeneration &&
          !host.maintenance();
        hydrateCatalog();
        const initializeFilters = () => {
          if (!verseFilterReady) {
            fillFilters(!saved && !explicit);
            verseFilterReady = true;
          } else fillFilters();
        };
        if (window.CARD_VERSE_CATALOG.peek(family) && pool().length) {
          initializeFilters();
          render();
          $("verse-message").textContent = "";
        } else {
          // Do not discard restored conditions against an empty catalog.
          if (!saved) fillFilters(false);
          render();
          $("verse-message").textContent = "コーデを読み込み中…";
        }
        try {
          await Promise.all([
            ensureCatalog().then(() => {
              if (current()) {
                initializeFilters();
                render();
                $("verse-message").textContent = "";
              }
            }),
            ensureInventory(),
            resumeQuantities(),
          ]);
          if (!current()) return;
          fillFilters();
          $("verse-message").textContent = "";
          render();
          return true;
        } catch (error) {
          if (current())
            $("verse-message").textContent = window.CARD_ERROR.message(error);
          if (options.restore) throw error;
        }
      }
      function reset() {
        recoveryInventoryPending = false;
        primagiVerseCompatibility = "";
        $("primagi-verse-compat").value = "";
        collectionKey = cardListKey = "";
        generation++;
        viewGeneration++;
        ownedCheckedAt = 0;
        inventoryLoading = null;
        lastWarmAt = 0;
        owner = null;
        inventoryOwnerClient = null;
        ready = false;
        owned.clear();
        partQuantities.clear();
        fullQuantities.clear();
        quantityQueues.clear();
        inventoryChanges.clear();
        inventoryRevision = 0;
        favorites.clear();
        favoriteBusy.clear(); favoriteUnconfirmed.clear();
        busy.clear();
        selected = null;
        if (dialog.open) dialog.close();
        $("verse-cards").replaceChildren();
        $("verse-related-search").hidden = true;
        $("verse-collection-list").replaceChildren();
        $("verse-detail-content").replaceChildren();
        $("verse-percent").textContent = "—";
        $("verse-count").textContent = "";
        $("verse-progress-bar").style.width = "0%";
      }
      button.onclick = () =>
        open(host.family() === "ひみつ" ? "himitsu" : "onegai");
      $("verse-back").onclick = () =>
        host.cards(
          family === "primagi"
            ? "primagi"
            : family === "himitsu"
              ? "ひみつ"
              : "おねがい",
        );
      mobileRoute.onclick = () =>
        panel.hidden
          ? open(host.family() === "ひみつ" ? "himitsu" : "onegai")
          : host.cards(
              family === "primagi"
                ? "primagi"
                : family === "himitsu"
                  ? "ひみつ"
                  : "おねがい",
            );
      $("verse-close").onclick = () => dialog.close();
      dialog.addEventListener("click", (e) => {
        if (e.target === dialog) {
          const r = dialog.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            dialog.close();
        }
      });
      panel.addEventListener("click", (e) => {
        const column = e.target.closest("[data-verse-columns]");
        if (column) {
          columns = column.dataset.verseColumns;
          try {
            localStorage.setItem("card-album-mobile-columns", columns);
          } catch {}
          applyColumns();
          if ($("cards")) $("cards").dataset.mobileColumns = columns;
          document
            .querySelectorAll(".mobile-column-control [data-card-columns]")
            .forEach((b) =>
              b.setAttribute(
                "aria-pressed",
                String(b.dataset.cardColumns === columns),
              ),
            );
          return;
        }
        const clear = e.target.closest("[data-verse-clear]");
        if (clear) {
          clearFilter(clear.dataset.verseClear);
          return;
        }
        const favorite = e.target.closest("[data-verse-favorite]");
        if (favorite) {
          saveFavorite(favorite.dataset.verseFavorite);
          return;
        }
        const view = e.target.closest("[data-verse-view]");
        if (view) {
          ownershipView = view.dataset.verseView;
          page = 1;
          render();
          return;
        }
        const collection = e.target.closest("[data-verse-collection]");
        if (collection) {
          collectionFilter =
            collectionFilter === collection.dataset.verseCollection
              ? "all"
              : collection.dataset.verseCollection;
          panel
            .querySelectorAll("[data-verse-collection]")
            .forEach((b) =>
              b.setAttribute(
                "aria-pressed",
                String(b.dataset.verseCollection === collectionFilter),
              ),
            );
          renderCollection();
          return;
        }
        const related = e.target.closest("[data-verse-related-family]");
        const f = e.target.closest("[data-verse-family]");
        if (f || related) {
          const target = related
            ? related.dataset.verseRelatedFamily
            : f.dataset.verseFamily;
          const inheritedQuery = related ? query : "";
          if (related) window.CARD_QR?.clear("coordinate");
          void open(target, { query: inheritedQuery, latest: !related });
          return;
        }
        const d = e.target.closest("[data-verse-detail]");
        if (d) {
          openDetail(d.dataset.verseDetail, d);
          return;
        }
        const o = e.target.closest("[data-verse-own]");
        if (o) {
          save(
            o.dataset.verseOwn,
            o.dataset.versePart ? Number(o.dataset.versePart) : null,
          );
          return;
        }
        const p = e.target.closest("[data-verse-page]");
        if (p) {
          const next = Number(p.dataset.versePage);
          if (
            p.disabled ||
            !Number.isInteger(next) ||
            next < 1 ||
            next > maxPage ||
            next === page
          )
            return;
          const kind = p.classList.contains("verse-page-next")
            ? "verse-page-next"
            : p.classList.contains("verse-page-prev")
              ? "verse-page-prev"
              : null;
          page = next;
          render();
          if (kind)
            $("verse-pages")
              .querySelector("." + kind)
              ?.focus({ preventScroll: true });
          $("verse-cards").scrollIntoView({
            block: "start",
            behavior: "instant",
          });
        }
      });
      function editModalQuantity(node) {
        const id = node.dataset.verseQuantity, part = node.dataset.versePart ? Number(node.dataset.versePart) : null;
        const c = catalog?.coordinates.find(c => c.id === id);
        if (!c) return;
        window.CARD_MODAL_QUANTITY.edit(node, {
          max:9999, identity:()=>currentUser()+':'+generation+':'+selected,
          read:()=>quantity(c,part),
          valid:()=>ready && !!currentUser() && !host.maintenance() && !busy.has(quantityKey(id,part)) && !quantityUnconfirmed(id,part),
          save:value=>save(id,part,0,value),
        });
      }
      dialog.addEventListener("keydown", e => {
        const node=e.target.closest('[data-verse-quantity]');
        if(node && e.target===node && ['Enter',' '].includes(e.key)){e.preventDefault();editModalQuantity(node);}
      });
      dialog.addEventListener("click", (e) => {
        const entry=e.target.closest('[data-verse-quantity]');
        if(entry && e.target===entry){editModalQuantity(entry);return;}
        const adjust = e.target.closest("[data-verse-adjust]");
        if (adjust) {
          if (!adjust.disabled)
            save(
              adjust.dataset.verseOwn,
              adjust.dataset.versePart
                ? Number(adjust.dataset.versePart)
                : null,
              Number(adjust.dataset.verseAdjust),
            );
          return;
        }
        const favorite = e.target.closest("[data-verse-favorite]");
        if (favorite) {
          saveFavorite(favorite.dataset.verseFavorite);
          return;
        }
        const b = e.target.closest("[data-verse-own]");
        if (b)
          save(
            b.dataset.verseOwn,
            b.dataset.versePart ? Number(b.dataset.versePart) : null,
          );
      });
      $("verse-series").onchange = () => {
        series = $("verse-series").value;
        group = "";
        page = 1;
        fillFilters();
        render();
      };

      $("verse-group").onchange = () => {
        group = $("verse-group").value;
        page = 1;
        render();
      };
      $("verse-collection-series").onchange = () => {
        collectionSeries = $("verse-collection-series").value;
        renderCollection();
      };
      $("verse-sort").onchange = () => {
        page = 1;
        render();
      };
      $("verse-size").onchange = () => {
        size = $("verse-size").value;
        page = 1;
        render();
      };
      $("verse-clear").onclick = () => {
        primagiRarity = "";
        primagiVerseCompatibility = "";
        series = group = query = "";
        favoriteOnly = duplicateOnly = false;
        trade()?.clear("coordinate");
        window.CARD_QR?.clear("coordinate");
        ownershipView = "all";
        page = 1;
        $("verse-query").value = "";
        $("verse-favorite-filter").value = "all";
        $("verse-duplicate-filter").value = "all";
        fillFilters();
        render();
      };
      $("primagi-verse-compat").onchange = () => {
        primagiVerseCompatibility = $("primagi-verse-compat").value;
        page = 1;
        render();
      };
      $("primagi-rarity").onchange = () => {
        primagiRarity = $("primagi-rarity").value;
        page = 1;
        render();
      };
      function clearFilter(key) {
        if (key === "primagi-verse-compat") {
          primagiVerseCompatibility = "";
          $("primagi-verse-compat").value = "";
        }
        if (key === "primagi-rarity") {
          primagiRarity = "";
          $("primagi-rarity").value = "";
        }
        if (key === "qr") window.CARD_QR?.clear("coordinate");
        if (key === "trade") trade()?.clear("coordinate");
        if (key === "query") {
          query = "";
          $("verse-query").value = "";
        }
        if (key === "series") series = "";
        if (key === "group") group = "";
        if (key === "favorite") {
          favoriteOnly = false;
          $("verse-favorite-filter").value = "all";
        }
        if (key === "duplicate") {
          duplicateOnly = false;
          $("verse-duplicate-filter").value = "all";
        }
        page = 1;
        fillFilters();
        render();
      }
      $("verse-query").oninput = () => {
        query = $("verse-query").value;
        page = 1;
        render();
      };
      $("verse-duplicate-filter").onchange = () => {
        duplicateOnly = $("verse-duplicate-filter").value === "only";
        page = 1;
        render();
      };
      $("verse-favorite-filter").onchange = () => {
        favoriteOnly = $("verse-favorite-filter").value === "only";
        page = 1;
        render();
      };
      const disclosures = new Map();
      for (const id of ["verse-collection", "verse-filters"]) {
        const details = $(id),
          body = details.querySelector(".verse-disclosure");
        details.querySelector("summary").addEventListener("click", (event) => {
          event.preventDefault();
          const expanded = !(disclosures.get(id) ?? details.open);
          disclosures.set(id, expanded);
          if (expanded) {
            details.open = true;
            if (id === "verse-collection") renderCollection();
          }
          host.reveal(body, expanded, () => {
            if (!expanded) details.open = false;
            body.hidden = false;
          });
        });
      }
      $("verse-collection").addEventListener("toggle", renderCollection);
      let progressExpanded = false;
      $("verse-progress-details").onclick = () => {
        progressExpanded = !progressExpanded;
        if (progressExpanded) renderSeriesProgress();
        $("verse-progress-details").setAttribute(
          "aria-expanded",
          String(progressExpanded),
        );
        host.reveal($("verse-series-progress"), progressExpanded);
      };
      let refreshing = false,
        lastRefresh = 0;
      $("verse-sync").onclick = async () => {
        if (refreshing || !currentUser() || !host.client() || host.maintenance()) return;
        if (lastRefresh && Date.now() - lastRefresh < 10000) {
          host.toast("少し待ってから更新してください");
          return;
        }
        refreshing = true;
        lastRefresh = Date.now();
        const uid = currentUser(), view = viewGeneration, targetFamily = family;
        const current = () => uid === currentUser() && view === viewGeneration &&
          targetFamily === family && !panel.hidden && !host.maintenance();
        $("verse-sync").disabled = true;
        syncUpdateText();
        try {
          await resumeQuantities();
          if (!current()) return;
          // Do not adopt a response for a screen the user has already left.
          const data = await window.CARD_VERSE_CATALOG.load(host.client(), {
            family: targetFamily, force: true,
          });
          if (!current()) return;
          adoptCatalog(data);
          checkedAt = Date.now();
          fillFilters();
          render();
          host.toast("最新のコーデ情報を確認しました");
        } catch (caughtError) {
          if (current()) host.toast(caughtError, "error");
        } finally {
          refreshing = false;
          $("verse-sync").disabled = false;
          syncUpdateText();
        }
      };
      // Refresh public pictures at a visibility boundary, keeping personal state and the current page.
      let visibilityPictureFlight = null;
      document.addEventListener("card-visibility-updated", () => {
        relatedCounts.clear();
        checkedAt = 0;
        if (
          (panel.hidden && !dialog.open) ||
          visibilityPictureFlight ||
          !host.client()
        )
          return;
        visibilityPictureFlight = (async () => {
          await readCatalog(true);
          if (panel.hidden && !dialog.open) return;
          const scroll = { x: window.scrollX, y: window.scrollY },
            ds = dialog.scrollTop;
          const content = $("verse-detail-content"),
            cs = content.scrollTop;
          fillFilters();
          render();
          dialog.scrollTop = ds;
          content.scrollTop = cs;
          window.scrollTo(scroll.x, scroll.y);
          window.CARD_TRADE?.renderOutput?.();
        })()
          .catch(() => {})
          .finally(() => {
            visibilityPictureFlight = null;
          });
      });
      // Full-coordinate and separately registered part quantities are independent totals.
      const ownerFamilies = ["onegai", "himitsu", "primagi"];
      function aggregateOwnerCoordinates(snapshots) {
        const systems = Object.fromEntries(ownerFamilies.map(key => [key, {quantity:0, types:0}]));
        const index = new Map();
        for (const snapshot of snapshots) {
          for (const row of snapshot.coordinates) {
            if (index.has(row.id) && index.get(row.id) !== row.family) throw Object.assign(Error("コーデの分類を確認できませんでした。"), {code:"OWNER_COORDINATE_CLASSIFICATION"});
            index.set(row.id, row.family);
          }
        }
        // Queues contain optimistic edits; the confirmed base is authoritative.
        const quantities = new Map(fullQuantities);
        for (const queue of quantityQueues.values()) {
          if (queue.partID !== null) continue;
          if (queue.unconfirmed) throw Error("コーデの保存結果を確認できませんでした。");
          quantities.set(queue.coordinateID, queue.base);
        }
        let quantity = 0, types = 0;
        for (const [id, value] of quantities) {
          const n = value;
          if (!Number.isSafeInteger(n) || n < 0) throw Error("コーデの所持数を確認できませんでした。");
          if (!n) continue;
          const key = index.get(id);
          if (!Object.hasOwn(systems, key)) throw Object.assign(Error("コーデの分類を確認できませんでした。"), {code:"OWNER_COORDINATE_CLASSIFICATION"});
          systems[key].quantity += n;
          systems[key].types++;
          quantity += n;
          types++;
        }
        if (!Number.isSafeInteger(quantity)) throw Error("コーデの所持数を確認できませんでした。");
        // Each part ID is counted once, independently of full-coordinate registrations.
        // Unknown/shared IDs remain in the total but not a guessed series. A failed part
        // check must not hide the independently confirmed full-coordinate totals.
        let partQuantity = 0, unclassifiedPartQuantity = 0;
        for (const key of ownerFamilies) systems[key].partQuantity = 0;
        try {
          const partIndex = new Map();
          for (const snapshot of snapshots) {
            for (const row of snapshot.parts) {
              const family = row.family === snapshot.family && Object.hasOwn(systems, row.family) ? row.family : null;
              partIndex.set(row.id, partIndex.has(row.id) && partIndex.get(row.id) !== family ? null : family);
            }
          }
          const parts = new Map(partQuantities);
          for (const queue of quantityQueues.values()) {
            if (queue.partID === null) continue;
            if (queue.unconfirmed) throw Error("パーツの保存結果を確認できませんでした。");
            parts.set(queue.partID, queue.base);
          }
          for (const [id, n] of parts) {
            if (!Number.isSafeInteger(n) || n < 0) throw Error("パーツの所持数を確認できませんでした。");
            if (!n) continue;
            const family = partIndex.get(id);
            if (Object.hasOwn(systems, family)) systems[family].partQuantity += n;
            else unclassifiedPartQuantity += n;
            partQuantity += n;
          }
          if (!Number.isSafeInteger(partQuantity)) throw Error("パーツの所持数を確認できませんでした。");
        } catch {
          partQuantity = unclassifiedPartQuantity = null;
          for (const key of ownerFamilies) systems[key].partQuantity = null;
        }
        return {quantity, types, systems, partQuantity, unclassifiedPartQuantity};
      }
      function peekOwnerTotals() {
        if (!currentUser() || owner !== currentUser() || inventoryOwnerClient !== host.client() || !ready) return null;
        const snapshots = ownerFamilies.map(key => window.CARD_VERSE_CATALOG.peek(key));
        if (snapshots.some(value => !value) || new Set(snapshots.map(value => value.version)).size !== 1) return null;
        return aggregateOwnerCoordinates(snapshots);
      }
      async function ownerTotals(force = false) {
        const uid = currentUser(), g = generation, client = host.client();
        const current = () => uid && uid === currentUser() && g === generation && client === host.client() && !host.maintenance();
        if (!current()) throw Error("コーデの所持状況を確認できませんでした。");
        // Reuse the existing public, versioned family cache and account inventory flight.
        const inventory = ensureInventory(force);
        const catalogs = (async () => {
          for (let attempt = 0; attempt < 3; attempt++) {
            const snapshots = [];
            for (const key of ownerFamilies) {
              if (!current()) throw Error("コーデの所持状況を確認できませんでした。");
              snapshots.push(await window.CARD_VERSE_CATALOG.load(client, {family:key}));
            }
            if (new Set(snapshots.map(value => value.version)).size === 1) return snapshots;
          }
          throw Error("コーデ情報が更新されています。もう一度お試しください。");
        })();
        const [, snapshots] = await Promise.all([inventory, catalogs]);
        if (!current() || owner !== uid || inventoryOwnerClient !== client || !ready) throw Error("コーデの所持状況を確認できませんでした。");
        return aggregateOwnerCoordinates(snapshots);
      }
      window.CARD_VERSE = {
        ownerTotals,
        peekOwnerTotals,
        reloadState() {
          return {family, page, size};
        },
        renderReloadState(state) {
          page = Number.isSafeInteger(state?.page) && state.page > 0 ? state.page : 1;
          render();
        },
        async restoreReloadState(state) {
          if (!["primagi", "onegai", "himitsu"].includes(state?.family)) return;
          if (!await open(state.family, {restore:true})) throw Error("コーデ情報を復元できませんでした");
          size = [20, 50, 100, "all"].map(String).includes(String(state.size)) ? state.size : 20;
          $("verse-size").value = String(size);
          page = Number.isSafeInteger(state.page) && state.page > 0 ? state.page : 1;
          render();
        },
        canPullRefresh() {
          return !refreshing && !busy.size && !favoriteBusy.size && !panel.hidden;
        },
        async pullRefresh() {
          if (!this.canPullRefresh()) return;
          await $("verse-sync").onclick();
        },
        refreshOwnershipFilter() {
          if (!panel.hidden) {
            page = 1;
            render();
          }
        },
        async shareCatalog(scopeFamily) {
          const data = await ensureCatalog(scopeFamily);
          return data.coordinates;
        },
        async shareRates(scopes, seriesFilters = {}) {
          const uid = currentUser();
          const wantedFamilies = [
            ...new Set(
              scopes
                .filter((value) => value.startsWith("verse-"))
                .map((value) => value.slice(6)),
            ),
          ];
          if (!wantedFamilies.length) return {};
          const snapshots = new Map();
          for (let attempt = 0; attempt < 3; attempt++) {
            snapshots.clear();
            for (const value of wantedFamilies)
              snapshots.set(value, await ensureCatalog(value));
            if (
              new Set([...snapshots.values()].map((data) => data.version))
                .size <= 1
            )
              break;
            if (attempt === 2)
              throw Error(
                "コーデ情報が更新されています。もう一度お試しください。",
              );
          }
          await ensureInventory();
          if (
            !uid ||
            uid !== currentUser() ||
            owner !== uid ||
            !ready ||
            !catalog
          )
            throw Error("コーデの所持状況を確認できませんでした。");
          const rates = {};
          for (const scope of scopes.filter((value) =>
            value.startsWith("verse-"),
          )) {
            const rows = (
              snapshots.get(scope.slice(6))?.coordinates || []
            ).filter(
              (c) =>
                !Array.isArray(seriesFilters[scope]) ||
                appearances(c).some((a) =>
                  seriesFilters[scope].includes(a.series),
                ),
            );

            rates[scope] = (
              rows.length
                ? (rows.filter(collected).length / rows.length) * 100
                : 0
            ).toFixed(1);
          }
          return rates;
        },
        open,
        reset,
        family: () => family,
        ownershipImage() {
          if (!ready || owner !== currentUser() || !catalog) return null;
          const toRow = (c) => ({
            id: c.id,
            partIds: c.part_ids,
            name: c.name,
            code: c.code,
            editions: [
              ...new Set(
                appearances(c)
                  .map((a) => a.series)
                  .filter(Boolean),
              ),
            ],
            character: values(c.character).join(" ／ "),
            rarity: c.rarity,
            image: c._visibility?.image
              ? ""
              : window.CARD_PRIMAGI.verseImage(c.image || c.thumbnail),
            quantity: quantity(c),
            collected: collected(c),
            duplicate: duplicate(c),
            ownedParts: full(c)
              ? []
              : [
                  ...new Set(
                    c.part_ids
                      .filter((id) => owned.has(id))
                      .map((id) => parts.get(id)?.slot || "部位不明"),
                  ),
                ],
          });
          const editionLabel = family === "primagi" ? "章" : "弾数";
          const controls = ownershipImageControls([
            ["query", "#verse-query", "検索"],
            ["series", "#verse-series", editionLabel],
            ["rarity", "#primagi-rarity", "レアリティ"],
            ["compatibility", "#primagi-verse-compat", "アイプリバース対応"],
            [
              "group",
              "#verse-group",
              family === "primagi" ? "入手方法" : "ガチャ・キャンペーン",
            ],
            ["favorite", "#verse-favorite-filter", "お気に入り"],
            ["duplicate", "#verse-duplicate-filter", "重複"],
            ["trade", '#verse [data-trade-filter="coordinate"]', "譲渡関係"],
            ["qr", '#verse [data-qr-filter="coordinate"]', "QRコード"],
          ]);
          const groupControl = controls.find((control) => control.key === "group");
          if (groupControl) {
            groupControl.optionsForSeries = (selectedSeries) => {
              const groups = [...new Set(pool().flatMap((coordinate) => appearances(coordinate)
                .filter((appearance) => window.CARD_MULTI_FILTER.matches(appearance.series, selectedSeries))
                .map((appearance) => appearance.group)).filter(Boolean))];
              const rank = (label) => Math.max(0, ...(String(label).match(/[★☆]+/g) || []).map((value) => value.length));
              groups.sort((a,b) => rank(b)-rank(a) || a.localeCompare(b,"ja"));
              return [{value:"",text:"すべて"}, ...groups.map((value) => ({value,text:value}))];
            };
            groupControl.options = groupControl.optionsForSeries("");
          }
          return {
            title: {
              onegai: "おねがいアイプリバース",
              himitsu: "ひみつのアイプリバース",
              primagi: "ワッチャプリマジ！",
            }[family],
            theme: family === "primagi" ? "yellow" : "blue",
            unit: "コーデ",
            editionLabel,
            controls,
            select: (local) => {
              const rows = filtered(false, local).map(toRow);
              return {
                edition: local.series ? chapterDisplayLabel(local.series) : "",
                filtered: rows,
                rateBase: rows,
                conditions: ownershipImageConditions(controls, local),
              };
            },
          };
        },
        tradeData: () => catalog,
        tradeQuantity(kind, id) {
          if (!ready || owner !== currentUser()) return 0;
          return (
            (kind === "part"
              ? partQuantities.get(Number(id))
              : fullQuantities.get(id)) || 0
          );
        },
        refreshTrade(resetPage = false) {
          if (resetPage) page = 1;
          if (catalog) render();
        },
        leave() {
          if (dialog.open) dialog.close();
        },
        syncNavigation() {
          const visible =
            !!currentUser() &&
            ["aipri", "primagi"].includes(host.game()) &&
            !host.maintenance();
          button.hidden = !visible || host.game() === "primagi";
          mobileRoute.hidden = !visible || host.game() === "primagi";
          syncImages();
          if (visible) warm();
        },
      };
      let resizeFrame = null;
      let layoutWidth = window.innerWidth;
      window.addEventListener(
        "resize",
        () => {
          // Mobile browser chrome changes height while a slow pan is in progress.
          // Only a width change requires navigation/pagination layout work.
          if (window.innerWidth === layoutWidth || resizeFrame !== null) return;
          resizeFrame = requestAnimationFrame(() => {
            resizeFrame = null;
            if (window.innerWidth === layoutWidth) return;
            layoutWidth = window.innerWidth;
            placeRoute();
            if (!panel.hidden && catalog) renderPages(maxPage);
          });
        },
        { passive: true },
      );
      window.CARD_VERSE.syncNavigation();
    })();

    /* verse-ready */
    verseScript.dispatchEvent(new Event("load"));

    /* trade.js */
    (() => {
      "use strict";
      const host = window.CARD_TRADE_HOST;
      let exportSheets = [],
        outputVersion = 0;
      if (!host) return;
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
      let owner = null,
        ready = false,
        loading = null,
        generation = 0,
        records = new Set(),
        priorities = new Map(),
        busy = new Set(),
        origin = null;
      let tradeSource = null;
      let tradeControls = [];
      const filters = { card: "all", coordinate: "all" };
      const uid = () => host.session()?.user.id || null;
      const key = (kind, id, side) => JSON.stringify([kind, String(id), side]);
      const targetKey = (kind, id) => JSON.stringify([kind, String(id)]);
      const has = (kind, id, side) => records.has(key(kind, id, side));
      const level = (kind, id, side) =>
        has(kind, id, side) ? priorities.get(key(kind, id, side)) || 1 : 0;
      const label = { offer: "譲れるもの", want: "求めるもの" };
      const button = document.createElement("button");
      button.id = "trade-open";
      button.type = "button";
      button.className = "text-button";
      button.textContent = "交換希望";
      button.hidden = true;
      document
        .querySelector("#header-other .header-other-options")
        .prepend(button);
      window.CARD_HEADER_LAYOUT?.();
      const panel = document.createElement("section");
      panel.id = "trade-page";
      panel.hidden = true;
      panel.innerHTML = `<div class="trade-heading"><div><span class="eyebrow">TRADE LIST</span><h1 id="trade-title">交換希望</h1><p class="trade-intro">登録した譲・求をまとめて、交換希望を作成できます。</p></div><button type="button" id="trade-back" class="album-tool-close" aria-label="交換希望を閉じる">×</button></div>
 <details id="trade-filter-panel" class="filter-panel trade-filter-panel"><summary>絞り込み<small id="trade-filter-count"></small></summary><div class="filter-content"><div id="trade-filter-search"></div><div class="filter-grid trade-filters" id="trade-filter-fields"></div></div></details><div id="trade-active-filters" class="active-filters" aria-label="適用中の絞り込み"></div><p id="trade-load-status" role="status"></p>
 <section class="trade-step trade-preview-step"><div class="trade-step-heading"><span class="trade-step-number">1</span><div><h2 id="trade-review-title">譲・求の画像プレビュー</h2><p id="trade-review-description">画像をタップすると拡大できます。画像下の番号でページを切り替えられます。</p></div></div><dl class="ownership-image-metrics" id="trade-output-count"></dl><p id="trade-overflow" class="trade-error" role="status"></p><div id="trade-sheets"></div><div id="trade-export-buttons" hidden></div>${window.CARD_TRADE_TOOLS.progressMarkup()}<p id="trade-export-status" role="status" aria-live="polite"></p>${window.CARD_TRADE_TOOLS.settingsMarkup()}</section>
 <section class="trade-step trade-message-step"><div class="trade-step-heading"><span class="trade-step-number">2</span><div><h2>交換希望を文章と画像で共有</h2><p>出力した画像と一緒に使える文章です。画像番号は自動で入ります。</p></div></div><label class="trade-method">交換方法（任意）<input id="trade-method" maxlength="200" placeholder="手渡し・郵送など、記載してください"></label><textarea id="trade-post" readonly aria-label="交換希望の文章"></textarea><div class="trade-actions"><button type="button" id="trade-copy-post">交換希望文をコピー</button><button type="button" id="trade-show-text" aria-expanded="false" aria-controls="trade-text-panel">文字情報を出力</button></div><div id="trade-text-panel" hidden><p class="trade-text-note">カード情報を文字で確認・コピーできます。</p><textarea id="trade-text" readonly aria-label="譲・求のカード情報"></textarea><button id="trade-copy-text" type="button">カード情報をコピー</button></div><div class="trade-share-area"><button id="trade-share" type="button" disabled>画像と文章を共有</button></div></section><p class="trade-disclaimer">※ 当サイトはこの機能の利用により生じたトラブルについて一切の責任を負いません。</p>`;
      $("collection").after(panel);
      const tradeModal = window.CARD_TRADE_TOOLS.modal(
        panel,
        "交換希望",
        () => {
          outputVersion++;
          clearTradePreviews();
          window.CARD_TRADE_IMAGE?.close();
        },
      );
      const previewStep = panel.querySelector(".trade-preview-step");
      const previewTotals = panel.querySelector("#trade-output-count");
      previewStep.insertBefore(
        panel.querySelector("#trade-filter-panel"),
        previewTotals,
      );
      previewStep.insertBefore(
        panel.querySelector("#trade-active-filters"),
        previewTotals,
      );
      previewStep.insertBefore(
        panel.querySelector("#trade-generation-progress"),
        panel.querySelector("#trade-sheets"),
      );
      previewStep.insertBefore(
        panel.querySelector("#trade-export-status"),
        panel.querySelector("#trade-sheets"),
      );
      window.CARD_TRADE_TOOLS.stage(panel);
      let tradeDisplay = { ...window.CARD_TRADE_TOOLS.defaults };
      panel
        .querySelector("#trade-image-settings")
        .addEventListener("change", () => {
          const anchor = panel
            .querySelector("#trade-image-settings")
            .getBoundingClientRect().top;
          tradeDisplay = window.CARD_TRADE_TOOLS.readSettings(panel);
          try {
            localStorage.setItem(
              "card-album:trade-image-options:" + uid(),
              JSON.stringify(tradeDisplay),
            );
          } catch {}
          renderOutput();
          tradeModal.dialog.scrollTop +=
            panel.querySelector("#trade-image-settings").getBoundingClientRect()
              .top - anchor;
        });
      function reset() {
        generation++;
        outputVersion++;
        exportSheets = [];
        window.CARD_TRADE_IMAGE?.close();
        owner = null;
        ready = false;
        loading = null;
        records.clear();
        priorities.clear();
        busy.clear();
        imageQueue.clear();
        filters.card = filters.coordinate = "all";
        origin = null;
        clearTradePreviews();
        tradeSource = null;
        tradeControls = [];
        tradeModal.close();
        panel.hidden = true;
        for (const id of ["trade-post", "trade-text", "trade-method"])
          $(id).value = "";
        $("trade-sheets").replaceChildren();
        $("trade-export-buttons").replaceChildren();
        $("trade-export-status").textContent = "";
      }
      async function load() {
        const user = uid();
        if (!user || host.maintenance()) return;
        if (owner === user && ready) return;
        if (loading?.uid === user) return loading.promise;
        if (owner !== user) {
          records = new Set();
          priorities = new Map();
          ready = false;
          owner = user;
        }
        const g = generation,
          task = { uid: user, promise: null };
        task.promise = (async () => {
          const rows = [];
          for (let offset = 0; ; offset += 1000) {
            const r = await host
              .client()
              .from("card_trade_requests")
              .select("kind,target_id,side,priority")
              .eq("user_id", user)
              .order("kind")
              .order("target_id")
              .order("side")
              .range(offset, offset + 999);
            if (r.error) throw r.error;
            if (!Array.isArray(r.data))
              throw Error("交換希望を取得できませんでした。");
            rows.push(...r.data);
            if (r.data.length < 1000) break;
          }
          if (user !== uid() || g !== generation) return;
          records = new Set(rows.map((r) => key(r.kind, r.target_id, r.side)));
          priorities = new Map(
            rows.map((r) => [
              key(r.kind, r.target_id, r.side),
              r.priority === 2 ? 2 : 1,
            ]),
          );
          ready = true;
          host.changed();
          patch();
        })();
        loading = task;
        task.promise
          .finally(() => {
            if (loading === task) loading = null;
          })
          .catch(() => {});
        return task.promise;
      }
      function sync() {
        if (!uid()) {
          if (owner) reset();
          button.hidden = true;
          patch();
          return;
        }
        if (owner && owner !== uid()) reset();
        button.hidden =
          !host.game() || !$("selection").hidden || host.maintenance() || !!window.CARD_ALL?.active();
        if (!button.hidden) load().catch(() => {});
      }
      function markup(kind, id) {
        if (!uid()) return "";
        return `<div class="trade-toggles" data-trade-control data-trade-kind="${esc(kind)}" data-trade-id="${esc(id)}" role="group" aria-label="交換希望">${["offer", "want"].map((side) => `<button type="button" data-trade-side="${side}" aria-pressed="${has(kind, id, side)}" data-priority="${level(kind, id, side) === 2}" title="タップで通常・優先・解除を切り替え" ${!ready ? "disabled" : ""}><strong>${level(kind, id, side) === 2 ? "優先" : ""}${side === "offer" ? "譲" : "求"}</strong><span>${kind === "card" ? label[side] : side === "offer" ? "譲れるコーデ" : "欲しいコーデ"}</span></button>`).join("")}</div>`;
      }
      function patch() {
        patchBadges();
        document.querySelectorAll("[data-trade-control]").forEach((node) => {
          for (const b of node.querySelectorAll("[data-trade-side]")) {
            b.setAttribute(
              "aria-pressed",
              String(
                has(
                  node.dataset.tradeKind,
                  node.dataset.tradeId,
                  b.dataset.tradeSide,
                ),
              ),
            );
            const priority =
              level(
                node.dataset.tradeKind,
                node.dataset.tradeId,
                b.dataset.tradeSide,
              ) === 2;
            b.dataset.priority = String(priority);
            b.querySelector("strong").textContent =
              (priority ? "優先" : "") +
              (b.dataset.tradeSide === "offer" ? "譲" : "求");
            b.disabled =
              !ready ||
              host.maintenance() ||
              busy.has(targetKey(node.dataset.tradeKind, node.dataset.tradeId));
          }
        });
      }
      function patchBadges() {
        document
          .querySelectorAll(
            "#cards article.card,#verse-cards [data-verse-card]",
          )
          .forEach((card) => {
            const kind = card.hasAttribute("data-verse-card")
              ? "coordinate"
              : "card";
            const id =
              kind === "coordinate"
                ? card.dataset.verseCard
                : card.querySelector("[data-detail]")?.dataset.detail;
            const frame = card.querySelector(
              kind === "coordinate"
                ? ".verse-card-picture"
                : ".card-image-frame",
            );
            if (!id || !frame) return;
            let tag = frame.querySelector(".card-trade-tag");
            const side =
              ready && owner === uid()
                ? has(kind, id, "offer")
                  ? "offer"
                  : has(kind, id, "want")
                    ? "want"
                    : null
                : null;
            if (!side) {
              tag?.remove();
              return;
            }
            if (!tag) {
              tag = document.createElement("span");
              tag.className = "card-trade-tag";
              frame.append(tag);
            }
            tag.dataset.side = side;
            tag.dataset.priority = String(level(kind, id, side) === 2);
            tag.textContent = side === "offer" ? "譲" : "求";
            tag.setAttribute(
              "aria-label",
              (level(kind, id, side) === 2 ? "優先" : "") +
                (side === "offer" ? "譲れるカード" : "求めるカード"),
            );
          });
      }
      async function toggle(kind, id, side) {
        if (!uid() || !ready || host.maintenance()) return;
        const target = targetKey(kind, id);
        if (busy.has(target)) return;
        const k = key(kind, id, side),
          other = key(kind, id, side === "offer" ? "want" : "offer");
        const user = uid(),
          g = generation,
          before = level(kind, id, side),
          beforeOther = level(kind, id, side === "offer" ? "want" : "offer"),
          next = (before + 1) % 3;
        const remove = () => {
          records.delete(k);
          records.delete(other);
          priorities.delete(k);
          priorities.delete(other);
        };
        busy.add(target);
        remove();
        if (next) {
          records.add(k);
          priorities.set(k, next);
        }
        host.changed();
        patch();
        document.dispatchEvent(
          new CustomEvent("card-album-operation-start", {
            detail: { userId: user },
          }),
        );
        try {
          const r = await host.client().rpc("card_album_set_trade_priority", {
            p_kind: kind,
            p_target_id: String(id),
            p_side: side,
            p_level: next,
          });
          if (user !== uid() || g !== generation) return;
          if (r.error) throw r.error;
          if (r.data !== next) throw Error("save");
          document.dispatchEvent(
            new CustomEvent("card-album-operation-saved", {
              detail: {
                kind: "trade",
                userId: user,
                targetId: id,
                targetType: kind,
                before: {
                  side: before
                    ? side
                    : beforeOther
                      ? side === "offer"
                        ? "want"
                        : "offer"
                      : null,
                  priority: before || beforeOther || 0,
                },
                after: { side: next ? side : null, priority: next },
                level: next,
              },
            }),
          );
        } catch (caughtError) {
          if (user !== uid() || g !== generation) return;
          remove();
          if (before) {
            records.add(k);
            priorities.set(k, before);
          }
          if (beforeOther) {
            records.add(other);
            priorities.set(other, beforeOther);
          }
          host.changed();
          host.toast(caughtError, "error");
          try {
            const r = await host
              .client()
              .from("card_trade_requests")
              .select("side,priority")
              .eq("user_id", user)
              .eq("kind", kind)
              .eq("target_id", String(id))
              .maybeSingle();
            if (!r.error && user === uid() && g === generation) {
              remove();
              if (r.data?.side) {
                const actual = key(kind, id, r.data.side);
                records.add(actual);
                priorities.set(actual, r.data.priority === 2 ? 2 : 1);
              }
              host.changed();
            }
          } catch {}
        } finally {
          if (user === uid() && g === generation) {
            busy.delete(target);
            patch();
          }
          document.dispatchEvent(
            new CustomEvent("card-album-operation-finished", {
              detail: { userId: user },
            }),
          );
        }
      }
      function filterMarkup(kind) {
        const value = filters[kind] || "all";
        return `<label class="trade-filter"><span class="filter-label">譲渡関係<button type="button" class="filter-clear" data-trade-clear="${kind}" ${value === "all" ? "disabled" : ""}>解除</button></span><select data-trade-filter="${kind}" ${!ready ? "disabled" : ""}><option value="all" ${value === "all" ? "selected" : ""}>すべて</option><option value="offer" ${value === "offer" ? "selected" : ""}>譲れるもの</option><option value="want" ${value === "want" ? "selected" : ""}>求めるもの</option></select></label>`;
      }
      function matches(kind, id, side = filters[kind]) {
        if (!side || side === "all") return true;
        if (!ready) return false;
        return (
          has(kind, id, side) ||
          (kind === "coordinate" &&
            (
              host.verse()?.coordinates.find((c) => c.id === id)?.part_ids || []
            ).some((p) => has("part", p, side)))
        );
      }
      function entry(kind) {
        return filters[kind] && filters[kind] !== "all"
          ? { key: "trade", label: "譲渡関係", value: label[filters[kind]] }
          : null;
      }
      function clear(kind) {
        filters[kind] = "all";
      }
      function items() {
        if (!origin) return [];
        if (origin.kind === "card")
          return host
            .cards()
            .filter(
              (c) =>
                c.game === origin.game &&
                (c.game !== "aipri" || c.family === origin.family),
            )
            .map((c) => ({
              kind: "card",
              id: c.id,
              code: c.code,
              name: c.name || "カード名未取得",
              image: c.front,
              transform: c.frontTransform,
              series: c.series || [],
              rarity: c.rarity || "",
              groups: [],
              songs: c.songs || [],
              character: c.character || "",
            }));
        const data = host.verse();
        if (!data) return [];
        const coords = data.coordinates.filter(
          (c) =>
            c.family ===
            (origin.family === "primagi"
              ? "primagi"
              : origin.family === "ひみつ"
                ? "himitsu"
                : "onegai"),
        );
        const partMap = new Map(data.parts.map((p) => [p.id, p])),
          parts = new Map();
        const full = coords.map((c) => {
          const series = [
              ...new Set((c.appearances || []).map((a) => a.series)),
            ],
            groups = [...new Set((c.appearances || []).map((a) => a.group))];
          for (const id of c.part_ids) {
            const p = partMap.get(id);
            if (!p) continue;
            const prev = parts.get(id);
            parts.set(id, {
              kind: "part",
              id,
              code:
                c.family === "primagi"
                  ? (p.codes || []).join(" / ")
                  : prev?.code || c.code || "",
              name: p.metadata?.name || p.name || c.name,
              image: window.CARD_PRIMAGI.verseImage(p.image),
              series: [...new Set([...(prev?.series || []), ...series])],
              groups: [...new Set([...(prev?.groups || []), ...groups])],
              rarity: p.rarity || c.rarity || "",
              slot: p.slot,
              buzz: p.buzz,
            });
          }
          return {
            kind: "coordinate",
            id: c.id,
            code: c.code,
            name: c.name,
            image:
              window.CARD_PRIMAGI.verseImage(c.image) ||
              window.CARD_PRIMAGI.verseImage(c.thumbnail),
            collage: c.part_ids
              .map((id) =>
                window.CARD_PRIMAGI.verseImage(partMap.get(id)?.image),
              )
              .filter(Boolean),
            series,
            groups,
            rarity: c.rarity || "",
          };
        });
        return [...full, ...parts.values()];
      }
      const values = (v) => (Array.isArray(v) ? v : v ? [v] : []);
      function tradeSelection() {
        return Object.fromEntries(
          tradeControls.map((control) => [
            control.key,
            $("trade-" + control.key).value,
          ]),
        );
      }
      function filtered() {
        if (!tradeSource) return [];
        const selected = tradeSource.select(tradeSelection()).filtered;
        const coordinates = new Set(selected.map((row) => row.id));
        const partIds = new Set(selected.flatMap((row) => row.partIds || []));
        return items().filter((row) =>
          row.kind === "part" ? partIds.has(row.id) : coordinates.has(row.id),
        );
      }
      function refreshTradeSeriesOptions() {
        const series = $("trade-series")?.value || "";
        for (const control of tradeControls) {
          if (!control.optionsForSeries) continue;
          const input = $("trade-" + control.key);
          if (input) window.CARD_MULTI_FILTER.setOptions(input, control.optionsForSeries(series), input.value);
        }
      }
      function mountTradeFilters() {
        $("trade-filter-search").replaceChildren();
        $("trade-filter-fields").replaceChildren();
        for (const control of tradeControls) {
          const id = "trade-" + control.key;
          const field = document.createElement("div");
          field.className = "ownership-image-filter-field";
          field.dataset.tradeFilterField = "";
          const heading = document.createElement("div");
          heading.className = "ownership-image-filter-heading";
          const label = document.createElement("label");
          label.htmlFor = id;
          label.textContent =
            control.key === "query" ? "フリーワード検索" : control.label;
          const input = document.createElement(
            control.options ? "select" : "input",
          );
          input.id = id;
          input.dataset.tradeLocalFilter = control.key;
          input.dataset.tradeDefault = control.options?.[0]?.value || "";
          input.disabled =
            control.key === "trade" ? !ready : Boolean(control.disabled);
          if (control.options) {
            input.replaceChildren(
              ...control.options.map(({ text, value, disabled }) =>
                Object.assign(new Option(text, value), {
                  disabled: Boolean(disabled),
                }),
              ),
            );
          } else {
            input.type = "search";
            input.placeholder = control.placeholder || "名前・コード";
          }
          const clearButton = document.createElement("button");
          clearButton.type = "button";
          clearButton.className = "filter-clear";
          clearButton.dataset.tradeClear = id;
          clearButton.textContent = "解除";
          clearButton.setAttribute(
            "aria-label",
            label.textContent + "の絞り込みを解除",
          );
          clearButton.disabled = true;
          heading.append(label);
          heading.append(clearButton);
          field.append(heading, input);
          $(
            control.options ? "trade-filter-fields" : "trade-filter-search",
          ).append(field);
          if (control.multiple) {
            input.dataset.tradeMultiple = "";
            window.CARD_MULTI_FILTER.enhance(input);
          }
          input.value = input.dataset.tradeDefault;
        }
        refreshTradeSeriesOptions();
      }
      function title() {
        if (origin?.game === "primagi") return "ワッチャプリマジ！";
        return origin.game === "aikatsu"
          ? "アイカツアンコール"
          : (origin.family === "ひみつ"
              ? "ひみつのアイプリ"
              : "おねがいアイプリ") +
              (origin.kind === "coordinate" ? "バース" : "");
      }
      const imageQueue = new Set();
      let imageFrame = null;
      function drawShotImage(img) {
        if (
          !img.isConnected ||
          !img.complete ||
          !img.naturalWidth ||
          !img.naturalHeight
        )
          return;
        const frame = img.closest(".trade-shot-image");
        if (!frame) return;
        const rotate =
          frame.dataset.rotate === "true" &&
          img.naturalWidth > img.naturalHeight;
        const ratio = Math.min(
          1,
          240 / Math.max(img.naturalWidth, img.naturalHeight),
        );
        const sw = Math.max(1, Math.round(img.naturalWidth * ratio)),
          sh = Math.max(1, Math.round(img.naturalHeight * ratio));
        let canvas = frame.querySelector("canvas");
        if (!canvas) {
          canvas = document.createElement("canvas");
          canvas.setAttribute("aria-hidden", "true");
          frame.append(canvas);
        }
        canvas.width = rotate ? sh : sw;
        canvas.height = rotate ? sw : sh;
        try {
          const context = canvas.getContext("2d");
          if (!context) throw Error("canvas");
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = "high";
          if (rotate) {
            context.translate(canvas.width / 2, canvas.height / 2);
            context.rotate(Math.PI / 2);
            context.drawImage(img, -sw / 2, -sh / 2, sw, sh);
          } else context.drawImage(img, 0, 0, sw, sh);
          img.dataset.tradeDrawn = "true";
        } catch {
          canvas.remove();
          img.removeAttribute("data-trade-drawn");
        }
      }
      function queueShotImage(img) {
        imageQueue.add(img);
        if (imageFrame !== null) return;
        imageFrame = requestAnimationFrame(function process() {
          imageFrame = null;
          let n = 0;
          for (const image of imageQueue) {
            imageQueue.delete(image);
            drawShotImage(image);
            if (++n >= 3) break;
          }
          if (imageQueue.size) imageFrame = requestAnimationFrame(process);
        });
      }
      panel.addEventListener(
        "load",
        (event) => {
          if (event.target.matches?.(".trade-shot-image>img"))
            queueShotImage(event.target);
        },
        true,
      );

      const previewPages = { offer: 0, want: 0 };
      const previewImages = new Map();
      const previewURLs = new Map();
      let previewTimer;
      function clearTradePreviews() {
        clearTimeout(previewTimer);
        for (const url of previewURLs.values()) URL.revokeObjectURL(url);
        previewURLs.clear();
        previewImages.clear();
        previewPages.offer = previewPages.want = 0;
        $("trade-generation-progress").hidden = true;
      }
      function paintTradePreview(side) {
        const sheets = exportSheets
          .map((sheet, index) => ({ sheet, index }))
          .filter((row) => row.sheet.side === side);
        const container = $("trade-sheets").querySelector(
          '[data-trade-preview-side="' + side + '"]',
        );
        if (!container) return;
        const selected = sheets[previewPages[side]];
        const button = container.querySelector("[data-trade-preview]");
        const picture = container.querySelector("img");
        const status = container.querySelector("[data-preview-note]");
        const url = selected && previewURLs.get(selected.index);
        button.disabled = !url;
        button.dataset.tradePreview = selected?.index ?? "";
        window.CARD_TRADE_TOOLS.paintImage(picture, url, (state) => {
          status.hidden = state === "ready";
          if (state !== "ready")
            status.textContent =
              state === "error"
                ? "プレビューを読み込めません。タップすると画像を確認できます。"
                : "画像を表示しています…";
        });
        if (!url) status.hidden = false;
        container.classList.toggle("is-empty", !sheets.length);
        status.classList.toggle("trade-empty", !sheets.length);
        if (sheets.length) {
          if (!url) status.textContent = "画像作成中…";
        } else
          status.innerHTML =
            "<strong>登録なし</strong><span>一覧から「" +
            (side === "offer" ? "譲" : "求") +
            "」を登録すると<br>ここに画像が表示されます</span>";
        const nav = container.querySelector("[data-preview-pages]");
        nav.hidden = sheets.length < 2;
        const width = container.clientWidth || 300;
        const budget = width < 260 ? 1 : width < 360 ? 3 : 5;
        const selectedPage = previewPages[side];
        const selectedPages = new Set([selectedPage]);
        if (budget >= 3) {
          selectedPages.add(0);
          selectedPages.add(sheets.length - 1);
        }
        for (
          let distance = 1;
          selectedPages.size < Math.min(budget, sheets.length);
          distance++
        ) {
          for (const n of [selectedPage - distance, selectedPage + distance]) {
            if (n >= 0 && n < sheets.length && selectedPages.size < budget)
              selectedPages.add(n);
          }
        }
        const controls = [];
        const makeButton = (page, label, disabled, direction) => {
          const number = document.createElement("button");
          number.type = "button";
          number.textContent = label;
          number.disabled = disabled;
          number.dataset.tradePreviewPage = page;
          number.dataset.tradePreviewSide = side;
          number.setAttribute(
            "aria-label",
            (side === "offer" ? "譲" : "求") +
              " " +
              (direction || page + 1 + "枚目"),
          );
          if (!direction && page === selectedPage)
            number.setAttribute("aria-current", "page");
          return number;
        };
        controls.push(
          makeButton(
            selectedPage - 1,
            width < 420 ? "前へ" : "前のページ",
            selectedPage === 0,
            "前のページ",
          ),
        );
        let previous = -1;
        for (const page of [...selectedPages].sort((a, b) => a - b)) {
          if (budget >= 3 && previous >= 0 && page > previous + 1) {
            const gap = document.createElement("span");
            gap.textContent = "…";
            gap.setAttribute("aria-hidden", "true");
            controls.push(gap);
          }
          controls.push(makeButton(page, String(page + 1), false));
          previous = page;
        }
        controls.push(
          makeButton(
            selectedPage + 1,
            width < 420 ? "次へ" : "次のページ",
            selectedPage === sheets.length - 1,
            "次のページ",
          ),
        );
        nav.replaceChildren(...controls);
      }
      async function prepareTradePreviews(version, user, generationAtStart) {
        const current = () =>
          version === outputVersion &&
          user === uid() &&
          generationAtStart === generation &&
          !panel.hidden &&
          !host.maintenance();
        try {
          const exporter = await ensureExporter();
          if (!current()) return;
          const sheets = exportSheets;
          for (let index = 0; index < sheets.length; index++) {
            if (!current()) return;
            $("trade-export-status").textContent = "";
            window.CARD_TRADE_TOOLS.progress(
              panel,
              index / sheets.length,
              index + 1,
              sheets.length,
            );
            const sheet = sheets[index];
            const blob = await exporter.create(
              sheet,
              sheet.heading,
              (value, maximum) => {
                if (current() && maximum > 0 && value === maximum && sheets[index + 1]) {
                  const next = sheets[index + 1].cards.flatMap(card => card.image ? [card.image] : card.collage || []);
                  void exporter.preloadPublicImages?.(next, current)?.catch(() => {});
                }
                if (current())
                  window.CARD_TRADE_TOOLS.progress(
                    panel,
                    (index + (maximum ? value / maximum : 1) * 0.95) /
                      sheets.length,
                    index + 1,
                    sheets.length,
                  );
              },
              current,
            );
            if (!current()) return;
            previewImages.set(index, blob);
            const previewURL = await window.CARD_TRADE_TOOLS.makePreview(
              blob,
              current,
            );
            if (!current()) {
              if (previewURL) URL.revokeObjectURL(previewURL);
              return;
            }
            previewURLs.set(index, previewURL);
            paintTradePreview(sheet.side);
            window.CARD_TRADE_TOOLS.progress(
              panel,
              (index + 1) / sheets.length,
              index + 1,
              sheets.length,
            );
          }
          if (!current()) return;
          $("trade-generation-progress").hidden = true;
          const files = tradeShareFiles();
          $("trade-share").textContent =
            navigator.share && navigator.canShare?.({ files })
              ? "画像と文章を共有"
              : "画像と文章を保存";
          $("trade-share").disabled = files.length === 0;
          $("trade-export-status").textContent = "";
        } catch (error) {
          if (current()) {
            $("trade-generation-progress").hidden = true;
            $("trade-export-status").textContent =
              window.CARD_ERROR.message(error);
            host.toast(
              "画像を作成できませんでした。絞り込みを選び直してお試しください。",
              "error",
            );
          }
        }
      }
      function tradeShareFiles() {
        return exportSheets.flatMap((sheet, index) => {
          const blob = previewImages.get(index);
          return blob
            ? [
                new File(
                  [blob],
                  (sheet.side === "offer" ? "譲" : "求") +
                    "_" +
                    sheet.page +
                    (blob.type === "image/png" ? ".png" : ".jpg"),
                  { type: blob.type },
                ),
              ]
            : [];
        });
      }
      function renderOutput() {
        if (!origin || panel.hidden) return;
        const active = tradeControls
          .flatMap((control) => {
            const id = "trade-" + control.key;
            const input = $(id);
            if (
              !input ||
              input.value === input.dataset.tradeDefault ||
              !input.value
            )
              return [];
            return [
              [
                id,
                control.label,
                control.options
                  ? window.CARD_MULTI_FILTER.optionsText(
                      [...input.options],
                      input.value,
                    )
                  : input.value.trim(),
              ],
            ];
          })
          .filter(([, , value]) => value);
        $("trade-filter-count").textContent = active.length
          ? `適用中 ${active.length}件`
          : "";
        $("trade-active-filters").innerHTML = active.length
          ? '<span class="active-filters-label">適用中</span>' +
            active
              .map(
                ([id, label, value]) =>
                  `<button type="button" class="filter-chip" data-trade-clear="${id}" aria-label="${esc(label)}の絞り込みを解除"><span>${esc(label)}：<strong>${esc(value)}</strong></span><span class="filter-chip-close" aria-hidden="true">×</span></button>`,
              )
              .join("")
          : "";
        panel
          .querySelectorAll(".filter-clear[data-trade-clear]")
          .forEach((button) => {
            const input = $(button.dataset.tradeClear);
            button.disabled =
              input.value === input.dataset.tradeDefault || input.disabled;
          });
        outputVersion++;
        clearTradePreviews();
        $("trade-share").disabled = true;
        window.CARD_TRADE_IMAGE?.close();
        const chosen = tradeSelection();
        const imageFilters = tradeSource?.select(chosen);
        window.CARD_OWNERSHIP_IMAGE.applyTheme(
          panel.querySelector("[data-trade-image-details]"),
          tradeSource?.theme,
        );
        const edition =
          imageFilters?.edition ||
          (tradeSource?.editionLabel === "章" ? "全章" : "全弾");
        const conditions = imageFilters?.conditions || [];
        const all = filtered(),
          rank = (side) => (a, b) =>
            level(b.kind, b.id, side) - level(a.kind, a.id, side),
          offer = all
            .filter((c) => has(c.kind, c.id, "offer"))
            .sort(rank("offer")),
          want = all
            .filter((c) => has(c.kind, c.id, "want"))
            .sort(rank("want")),
          capacity = window.CARD_OWNERSHIP_IMAGE.capacity;
        const priorityNote =
          [...offer].some((c) => level(c.kind, c.id, "offer") === 2) ||
          want.some((c) => level(c.kind, c.id, "want") === 2)
            ? "※ 赤枠は優先して交換したいものです。"
            : "";
        const metadata = new Map(
          (imageFilters?.filtered || []).map((row) => [row.id, row]),
        );
        const groups = [
          { side: "譲", rows: offer },
          { side: "求", rows: want },
        ].map((group) => {
          const side = group.side === "譲" ? "offer" : "want";
          const rows = group.rows.map((card) => ({
            ...metadata.get(card.id),
            ...card,
            editions: card.series || metadata.get(card.id)?.editions || [],
            rotate:
              card.kind === "card"
                ? origin.game === "aikatsu"
                : card.kind === "part",
            quantity: Math.max(
              0,
              Number(host.quantity(card.kind, card.id)) || 0,
            ),
            priority: level(card.kind, card.id, side) === 2,
          }));
          const sections = window.CARD_OWNERSHIP_IMAGE.tradePages(rows, {
            display: tradeDisplay,
            editionOptions:
              tradeControls.find((control) => control.key === "series")
                ?.options || [],
            selectedEdition: chosen.series,
            editionLabel: tradeSource.editionLabel,
          });
          return { ...group, rows, sections };
        });
        const count = groups.reduce((n, group) => n + group.sections.length, 0);
        exportSheets = [];
        let n = 0;
        const numbers = { 譲: [], 求: [] };
        for (const group of groups) {
          for (const [index, sections] of group.sections.entries()) {
            n++;
            numbers[group.side].push(n);
            exportSheets.push({
              side: group.side === "譲" ? "offer" : "want",
              sections,
              cards: sections.flatMap((section) => section.rows),
              number: n,
              page: index + 1,
              pages: group.sections.length,
              total: count,
              kind: origin.kind,
              layout: "shared",
              heading: tradeSource.title,
              theme: tradeSource.theme,
              edition,
              conditions,
              display: { ...tradeDisplay },
              issueDate: new Intl.DateTimeFormat("ja-JP", {
                timeZone: "Asia/Tokyo",
                year: "numeric",
                month: "long",
                day: "numeric",
              }).format(new Date()),
            });
          }
        }
        $("trade-output-count").innerHTML =
          `<div><dt>譲</dt><dd>${groups[0].sections.flatMap((sections) => sections.flatMap((section) => section.rows)).length}件</dd></div><div><dt>求</dt><dd>${groups[1].sections.flatMap((sections) => sections.flatMap((section) => section.rows)).length}件</dd></div>`;
        const overflow = count >= 4;
        $("trade-overflow").textContent = overflow
          ? `譲・求合わせて${count}画像になります。共有先の添付枚数をご確認ください。すべての画像を出力できます。`
          : "";
        const unit = origin.kind === "coordinate" ? "コーデ" : "カード";
        $("trade-review-title").textContent = `譲・求の${unit}の画像プレビュー`;
        $("trade-review-description").textContent =
          "画像をタップして拡大。1枚最大100件で、画像下のボタンから切り替えられます。";
        $("trade-copy-text").textContent = `${unit}情報をコピー`;
        $("trade-text").setAttribute("aria-label", `譲・求の${unit}情報`);
        $("trade-text-panel").querySelector("p").textContent =
          `${unit}情報を文字で確認・コピーできます。`;
        $("trade-sheets").innerHTML =
          '<div class="trade-output-previews">' +
          ["offer", "want"]
            .map((side) => {
              const name = side === "offer" ? "譲れる" : "求める";
              return `<section class="trade-output-preview" data-trade-preview-side="${side}"><h3>${name}${unit}</h3><button type="button" class="trade-preview-open" data-trade-preview disabled aria-label="${name}${unit}の画像を拡大"><img hidden alt="${name}${unit}の交換希望画像"><span data-preview-note></span></button><div role="navigation" class="trade-preview-pages" data-preview-pages aria-label="${name}${unit}の画像切り替え"></div></section>`;
            })
            .join("") +
          "</div>";
        paintTradePreview("offer");
        paintTradePreview("want");
        $("trade-export-status").textContent = "";
        if (count) window.CARD_TRADE_TOOLS.progress(panel, 0, 1, count);
        const previewVersion = outputVersion,
          previewUser = uid(),
          previewGeneration = generation;
        previewTimer = setTimeout(
          () =>
            prepareTradePreviews(
              previewVersion,
              previewUser,
              previewGeneration,
            ),
          150,
        );
        const refs = (side) =>
          numbers[side].length
            ? "画像" + numbers[side].join("、") + "枚目"
            : "登録なし";
        $("trade-post").value =
          `${title()}　交換希望\n\n譲　${refs("譲")}\n求　${refs("求")}\n\n交換方法　${$("trade-method").value.trim() || "（記載してください）"}${priorityNote ? "\n\n" + priorityNote : ""}`;
        $("trade-copy-post").disabled = count === 0;
        $("trade-share").disabled = true;
        $("trade-text").value =
          title() +
          "　交換希望\n\n" +
          groups
            .map(
              (g) =>
                g.side +
                "\n" +
                (g.rows
                  .map((c) =>
                    [
                      level(
                        c.kind,
                        c.id,
                        g.side === "譲" ? "offer" : "want",
                      ) === 2
                        ? "【優先】"
                        : "",
                      c.code,
                      c.name,
                      c.slot,
                      c.character,
                      c.rarity,
                      c.buzz == null ? "" : c.buzz + " BP",
                    ]
                      .filter(Boolean)
                      .join(" ｜ "),
                  )
                  .join("\n") || "登録なし"),
            )
            .join("\n\n") +
          "\n\n交換方法　" +
          ($("trade-method").value.trim() || "（記載してください）") +
          (priorityNote ? "\n\n" + priorityNote : "");
      }
      function ensureExporter() {
        return loadModule("trade-image-export.js").then(
          () => window.CARD_TRADE_IMAGE,
        );
      }
      async function outputImage(button) {
        const index = Number(button.dataset.tradePreview);
        const sheet = exportSheets[index],
          blob = previewImages.get(index);
        if (!sheet || !blob || button.disabled || !uid() || host.maintenance())
          return;
        const user = uid(),
          version = outputVersion;
        const exporter = await ensureExporter();
        if (user !== uid() || version !== outputVersion || panel.hidden) return;
        exporter.show(
          blob,
          (sheet.side === "offer" ? "譲" : "求") +
            "_" +
            sheet.page +
            (blob.type === "image/png" ? ".png" : ".jpg"),
          (sheet.side === "offer" ? "譲れる" : "求める") +
            (sheet.kind === "card" ? "カード" : "コーデ・パーツ") +
            " " +
            sheet.page +
            " / " +
            sheet.pages,
        );
      }
      async function open() {
        if (!uid() || host.maintenance()) return;
        const requestedBy = uid();
        try {
          await loadModule("ownership-image-share.js");
        } catch (error) {
          host.toast(window.CARD_ERROR.message(error), "error");
          return;
        }
        if (uid() !== requestedBy || host.maintenance()) return;
        outputVersion++;
        clearTradePreviews();
        const isVerse = host.isVerse();
        origin = {
          kind: isVerse ? "coordinate" : "card",
          game: isVerse
            ? window.CARD_VERSE.family() === "primagi"
              ? "primagi"
              : "aipri"
            : host.game(),
          family: isVerse
            ? window.CARD_VERSE.family() === "primagi"
              ? "primagi"
              : window.CARD_VERSE.family() === "himitsu"
                ? "ひみつ"
                : "おねがい"
            : host.family(),
        };
        tradeModal.open();
        tradeDisplay = { ...window.CARD_TRADE_TOOLS.defaults };
        try {
          Object.assign(
            tradeDisplay,
            JSON.parse(
              localStorage.getItem("card-album:trade-image-options:" + uid()) ||
                "{}",
            ),
          );
        } catch {}
        window.CARD_TRADE_TOOLS.applySettings(panel, tradeDisplay);
        tradeDisplay = window.CARD_TRADE_TOOLS.readSettings(panel);
        panel.querySelector("[data-trade-part-setting]").hidden =
          origin.kind === "card";
        $("trade-title").textContent = title() + "の交換希望";
        $("trade-load-status").textContent = "読み込み中…";
        $("trade-text-panel").hidden = true;
        $("trade-show-text").setAttribute("aria-expanded", "false");
        tradeSource = null;
        tradeControls = [];
        $("trade-active-filters").replaceChildren();
        $("trade-filter-search").replaceChildren();
        $("trade-filter-fields").replaceChildren();
        $("trade-filter-panel").open = false;
        $("trade-sheets").replaceChildren();
        const user = uid(),
          g = generation;
        try {
          await load();
          if (user !== uid() || g !== generation || panel.hidden) return;
          tradeSource = host.ownershipImage(origin.kind === "coordinate");
          if (!tradeSource)
            throw Error("カードや所持状況を読み込んでからお試しください。");
          tradeControls = tradeSource.controls;
          mountTradeFilters();
          $("trade-load-status").textContent = "";
          renderOutput();
        } catch (error) {
          if (user === uid() && g === generation)
            $("trade-load-status").textContent =
              window.CARD_ERROR.message(error);
        }
      }
      function exportText(id) {
        return (
          $(id).value.trimEnd() +
          "\n\nhttps://iprimaker.github.io/card-management"
        );
      }
      async function copy(id) {
        let temporary;
        const previous = document.activeElement;
        try {
          const text = exportText(id);
          if (navigator.clipboard?.writeText)
            await navigator.clipboard.writeText(text);
          else {
            temporary = document.createElement("textarea");
            temporary.value = text;
            temporary.readOnly = true;
            temporary.style.cssText = "position:fixed;left:-9999px;top:0";
            document.body.append(temporary);
            temporary.focus({ preventScroll: true });
            temporary.select();
            if (!document.execCommand("copy")) throw Error("copy");
          }
          window.CARD_UI_MOTION?.copied($(id === "trade-post" ? "trade-copy-post" : "trade-copy-text"));
          host.toast("コピーしました");
        } catch {
          host.toast("コピーできませんでした。", "error");
        } finally {
          temporary?.remove();
          if (previous?.isConnected) previous.focus({ preventScroll: true });
        }
      }
      button.onclick = open;
      $("trade-back").onclick = () => tradeModal.close();
      panel.addEventListener("click", (event) => {
        const button = event.target.closest("[data-trade-clear]");
        if (!button) return;
        const input = $(button.dataset.tradeClear);
        input.value = input.dataset.tradeDefault;
        if (input.dataset.tradeLocalFilter === "series") refreshTradeSeriesOptions();
        renderOutput();
      });
      panel.addEventListener("input", (event) => {
        if (event.target.matches("input[data-trade-local-filter]"))
          renderOutput();
      });
      panel.addEventListener("change", (event) => {
        if (event.target.matches("select[data-trade-local-filter]")) {
          if (event.target.dataset.tradeLocalFilter === "series") refreshTradeSeriesOptions();
          renderOutput();
        }
      });
      $("trade-method").oninput = () => {
        for (const id of ["trade-post", "trade-text"]) {
          $(id).value = $(id).value.replace(
            /交換方法　[^\n]*/,
            () =>
              "交換方法　" +
              ($("trade-method").value.trim() || "（記載してください）"),
          );
        }
      };
      $("trade-share").onclick = async () => {
        if ($("trade-share").disabled || !uid() || host.maintenance()) return;
        const files = tradeShareFiles();
        if (files.length !== exportSheets.length || !files.length) return;
        const data = {
          files,
          title: title() + " 交換希望",
          text: exportText("trade-post"),
        };
        const user = uid(),
          version = outputVersion;
        const current = () =>
          user === uid() &&
          version === outputVersion &&
          !panel.hidden &&
          !host.maintenance();
        try {
          if (navigator.share && navigator.canShare?.(data)) {
            await navigator.share(data);
            if (current()) host.toast("正常に完了しました");
          } else {
            $("trade-share").disabled = true;
            const text = new File([data.text], "交換希望文.txt", {
              type: "text/plain;charset=utf-8",
            });
            const zip = await window.CARD_OWNERSHIP_IMAGE.zipImages(
              [...files, text],
              current,
            );
            if (!current() || !zip) return;
            const url = URL.createObjectURL(zip);
            const link = document.createElement("a");
            link.href = url;
            link.download = "カードアルバム_交換希望.zip";
            panel.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            host.toast("保存できました");
          }
        } catch (error) {
          if (current() && error?.name !== "AbortError")
            host.toast(
              "共有できませんでした。時間をおいて、もう一度お試しください。",
              "error",
            );
        } finally {
          if (current()) $("trade-share").disabled = false;
        }
      };
      $("trade-copy-post").onclick = () => copy("trade-post");
      $("trade-copy-text").onclick = () => copy("trade-text");
      $("trade-show-text").onclick = () => {
        const node = $("trade-text-panel");
        const show = window.CARD_UI_MOTION ? window.CARD_UI_MOTION.toggle(node) : (node.hidden = !node.hidden, !node.hidden);
        $("trade-show-text").setAttribute("aria-expanded", String(show));
      };
      document.addEventListener("click", (e) => {
        const page = e.target.closest("[data-trade-preview-page]");
        if (page) {
          if (page.disabled) return;
          const count = exportSheets.filter(
            (sheet) => sheet.side === page.dataset.tradePreviewSide,
          ).length;
          previewPages[page.dataset.tradePreviewSide] = Math.max(
            0,
            Math.min(count - 1, Number(page.dataset.tradePreviewPage)),
          );
          paintTradePreview(page.dataset.tradePreviewSide);
        }
        const exportButton = e.target.closest("[data-trade-preview]");
        if (exportButton) outputImage(exportButton);
        const side = e.target.closest("[data-trade-side]");
        if (side) {
          const c = side.closest("[data-trade-control]");
          toggle(
            c.dataset.tradeKind,
            c.dataset.tradeId,
            side.dataset.tradeSide,
          );
        }
        const clearButton = e.target.closest("[data-trade-clear]");
        if (
          clearButton &&
          ["card", "coordinate"].includes(clearButton.dataset.tradeClear)
        ) {
          clear(clearButton.dataset.tradeClear);
          host.changed(true);
        }
      });
      document.addEventListener("change", (e) => {
        const kind = e.target.dataset.tradeFilter;
        if (kind) {
          filters[kind] = e.target.value;
          host.changed(true);
        }
      });
      window.CARD_TRADE = {
        reloadState: () => origin ? {...origin} : null,
        sync,
        reset,
        markup,
        patch,
        patchBadges,
        filterMarkup,
        matches,
        entry,
        clear,
        open,
        renderOutput,
      };
      const badgeObserver = new MutationObserver((records) => {
        if (
          records.some((record) =>
            [...record.addedNodes].some(
              (node) =>
                node.nodeType === 1 &&
                (node.matches("article") || node.querySelector("article")),
            ),
          )
        )
          patchBadges();
      });
      badgeObserver.observe($("collection"), {
        childList: true,
        subtree: true,
      });
      if ($("verse-cards"))
        badgeObserver.observe($("verse-cards"), {
          childList: true,
          subtree: true,
        });
      sync();
      host.changed();
    })();

    // Update card information without navigating or changing personal records.
    document.addEventListener("card-visibility-updated", () => {
      const fresh = window.CARD_VISIBILITY.cache();
      if (!fresh) return;
      const currentId = selected?.id,
        oldSide = side;
      const dialog = $("detail"),
        body = dialog?.querySelector(".modal-body");
      const dialogScroll = dialog?.scrollTop || 0,
        bodyScroll = body?.scrollTop || 0;
      const position = { x: window.scrollX, y: window.scrollY };
      catalogFallback = fresh;
      catalogCheckedAt = Date.now();
      $("data-warning").hidden = true;
      adminOverrides.clear();
      catalog = {
        ...catalog,
        cards: fresh.cards.map((c) => ({ ...c })),
        errors: [],
        updatedAt: fresh.state.updated_at,
        source: "live",
      };
      applyPersonalMetadata();
      if (game) {
        fillFilters();
        render();
      }
      if (dialog?.open && currentId) {
        openDetail(currentId, lastFocus, true);
        side = oldSide && selected?.back ? 1 : 0;
        showSide();
        dialog.scrollTop = dialogScroll;
        if (body) body.scrollTop = bodyScroll;
      }
      if (!$("auth").hidden) art();
      if ($("trade-page") && !$("trade-page").hidden)
        window.CARD_TRADE?.renderOutput();
      window.scrollTo(position.x, position.y);
    });

    document.addEventListener("private-qr-changed", () => {
      if (game) {
        page = 1;
        render();
      }
      window.CARD_VERSE?.refreshOwnershipFilter();
    });

    document.addEventListener("card-advanced-settings-changed", () => { if (game) render(); });
    window.sortCatalogList = sortCatalogList;
  };

  modules["trade-image-controls.js"] = function (sourceURL) {
    (() => {
      "use strict";
      const defaults = Object.freeze({
        showNames: true,
        showRarity: true,
        serial: false,
        showQuantity: false,
        subtractOne: false,
        excludeZero: false,
        hidePartTags: false,
        byEdition: false,
        byCharacter: false,
        byRarity: false,
      });
      const groups = [
        [
          "表示する情報",
          [
            ["showNames", "カード・コーデ名を表示する"],
            ["showRarity", "レアリティを表示する"],
            ["serial", "シリアルを表示する"],
            ["showQuantity", "所持数を表示する"],
            ["subtractOne", "所持数を-1して表示"],
            ["excludeZero", "所持数0のものを除外する"],
            ["hidePartTags", "パーツのタグを非表示にする"],
          ],
        ],
        [
          "区切り",
          [
            ["byEdition", "弾・章ごとに区切る"],
            ["byCharacter", "キャラごとに区切る"],
            ["byRarity", "レアリティごとに区切る"],
          ],
        ],
      ];
      const settingsMarkup = () =>
        '<details class="ownership-image-settings filter-panel trade-image-settings" id="trade-image-settings"><summary>詳細設定</summary><div class="ownership-image-settings-options">' +
        groups
          .map(
            ([label, options]) =>
              '<fieldset class="ownership-image-settings-group"><legend>' +
              label +
              "</legend>" +
              options
                .map(
                  ([key, title]) =>
                    "<label" +
                    (key === "hidePartTags" ? " data-trade-part-setting" : "") +
                    "><span>" +
                    title +
                    '</span><input type="checkbox" role="switch" data-trade-option="' +
                    key +
                    '"' +
                    (defaults[key] ? " checked" : "") +
                    "></label>",
                )
                .join("") +
              "</fieldset>",
          )
          .join("") +
        "</div></details>";
      function syncSettings(root) {
        const shown = root.querySelector('[data-trade-option="showQuantity"]');
        const subtract = root.querySelector(
          '[data-trade-option="subtractOne"]',
        );
        if (!subtract || !shown) return;
        subtract.disabled = !shown.checked;
        if (subtract.disabled) subtract.checked = false;
        subtract
          .closest("label")
          .classList.toggle("is-disabled", subtract.disabled);
      }
      function readSettings(root) {
        syncSettings(root);
        return Object.fromEntries(
          [...root.querySelectorAll("[data-trade-option]")].map((input) => [
            input.dataset.tradeOption,
            input.checked,
          ]),
        );
      }
      function applySettings(root, settings = {}) {
        for (const input of root.querySelectorAll("[data-trade-option]"))
          input.checked =
            typeof settings[input.dataset.tradeOption] === "boolean"
              ? settings[input.dataset.tradeOption]
              : defaults[input.dataset.tradeOption];
        syncSettings(root);
      }
      function progressMarkup() {
        return '<div id="trade-generation-progress" class="ownership-image-generation-progress" hidden><div class="ownership-image-progress-heading"><span>画像作成中…</span><span data-trade-progress-pages data-generation-count></span></div><progress aria-label="交換希望画像作成の進捗" max="100" value="0"></progress></div>';
      }
      function progress(root, ratio, index, total) {
        const region = root.querySelector("#trade-generation-progress");
        region.hidden = false;
        region.querySelector("progress").value =
          Math.max(0, Math.min(1, ratio)) * 100;
        region.querySelector("[data-trade-progress-pages]").textContent =
          total > 1 ? index + " / " + total : "";
      }
      function stage(root) {
        const sheets = root.querySelector("#trade-sheets");
        if (sheets.parentElement.classList.contains("trade-preview-stage"))
          return;
        const details = document.createElement("div");
        details.className = "ownership-image-details";
        details.dataset.tradeImageDetails = "";
        const wrapper = document.createElement("div");
        wrapper.className = "trade-preview-stage";
        sheets.before(wrapper);
        for (const id of [
          "trade-output-count",
          "trade-overflow",
          "trade-generation-progress",
          "trade-export-status",
        ]) {
          const node = root.querySelector("#" + id);
          if (node) {
            if (id === "trade-overflow") {
              node.className = "ownership-image-multipage";
              node.dataset.multipage = "";
            }
            if (id === "trade-export-status") node.dataset.status = "";
            details.append(node);
          }
        }
        wrapper.append(details, sheets);
      }
      const previewCache = new WeakMap();
      async function buildPreview(blob) {
        let bitmap, source, canvas;
        try {
          if (typeof createImageBitmap === "function")
            bitmap = await createImageBitmap(blob);
          else {
            source = URL.createObjectURL(blob);
            bitmap = await new Promise((resolve, reject) => {
              const img = new Image();
              const timeout = setTimeout(() => {
                img.onload = img.onerror = null;
                reject(Error("preview timeout"));
              }, 10000);
              img.onload = () => {
                clearTimeout(timeout);
                resolve(img);
              };
              img.onerror = () => {
                clearTimeout(timeout);
                reject(Error("preview load"));
              };
              img.loading = "eager";
              img.decoding = "async";
              img.src = source;
            });
          }
          const w = bitmap.width || bitmap.naturalWidth,
            h = bitmap.height || bitmap.naturalHeight;
          const scale = Math.min(1, 720 / w, 1600 / h);
          canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          canvas
            .getContext("2d")
            .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const preview = await new Promise((resolve) =>
            canvas.toBlob(resolve, "image/png"),
          );
          return preview || blob;
        } catch {
          return blob;
        } finally {
          bitmap?.close?.();
          if (source) URL.revokeObjectURL(source);
          if (canvas) canvas.width = canvas.height = 1;
        }
      }
      async function makePreview(blob, current = () => true) {
        if (!blob || !current()) return null;
        let task = previewCache.get(blob);
        if (!task) {
          task = buildPreview(blob);
          previewCache.set(blob, task);
        }
        const preview = await task;
        return current() ? URL.createObjectURL(preview) : null;
      }
      const previewLoads = new WeakMap();
      function paintImage(image, url, state = () => {}) {
        if (!url) {
          previewLoads.delete(image);
          image.onload = image.onerror = null;
          image.hidden = true;
          image.removeAttribute("src");
          return;
        }
        if (
          image.getAttribute("src") === url &&
          image.complete &&
          image.naturalWidth > 0
        ) {
          image.hidden = false;
          state("ready");
          return;
        }
        const ticket = { url };
        previewLoads.set(image, ticket);
        const active = () =>
          previewLoads.get(image) === ticket &&
          image.getAttribute("src") === url &&
          image.isConnected;
        const ready = () => {
          if (active() && image.naturalWidth > 0) {
            image.hidden = false;
            state("ready");
          }
        };
        image.onload = ready;
        image.onerror = () => {
          if (active()) {
            image.hidden = true;
            state("error");
          }
        };
        image.loading = "eager";
        image.decoding = "async";
        image.hidden = true;
        state("loading");
        image.src = url;
        if (image.decode)
          image
            .decode()
            .then(ready)
            .catch(() => {
              if (image.complete) {
                if (image.naturalWidth > 0) ready();
                else if (active()) state("error");
              }
            });
        if (image.complete) ready();
      }
      function modal(content, label, onClose = () => {}) {
        const dialog = document.createElement("dialog");
        dialog.className = "album-tool-dialog";
        dialog.tabIndex = -1;
        dialog.setAttribute("aria-label", label);
        content.before(dialog);
        dialog.append(content);
        const toolId = content.id === "probabilities" ? "probability-open" : "trade-open";
        window.CARD_MENU_MOTION?.bind(dialog, toolId, content.querySelector(".collection-title, .trade-heading"), content.querySelector("h1"), content.querySelector(".album-tool-close"));
        let previous;
        const close = () => {
          if (dialog.open) {
            if (window.CARD_MENU_MOTION) void window.CARD_MENU_MOTION.close(dialog);
            else dialog.close();
          }
        };
        dialog.addEventListener("close", () => {
          content.hidden = true;
          onClose();
          if (previous?.isConnected && !document.querySelector("dialog[open]"))
            previous.focus({ preventScroll: true });
        });
        dialog.addEventListener("click", (event) => {
          if (event.target !== dialog) return;
          const r = dialog.getBoundingClientRect();
          if (
            event.clientX < r.left ||
            event.clientX > r.right ||
            event.clientY < r.top ||
            event.clientY > r.bottom
          )
            close();
        });
        return {
          dialog,
          close,
          open() {
            if (dialog.open) return;
            previous = document.activeElement;
            content.hidden = false;
            dialog.showModal();
            dialog.scrollTop = 0;
            dialog.focus({ preventScroll: true });
          },
        };
      }
      function xURL(text) {
        const url = new URL("https://x.com/intent/tweet");
        url.searchParams.set("text", text);
        return url.href;
      }
      window.CARD_TRADE_TOOLS = Object.freeze({
        defaults,
        settingsMarkup,
        readSettings,
        applySettings,
        syncSettings,
        progressMarkup,
        progress,
        stage,
        makePreview,
        paintImage,
        modal,
        xURL,
      });
    })();
  };
})();

/* Hidden diagnostics, available only on the album selection screen. No user credentials are collected. */
(() => {
  "use strict";
  const title = document.getElementById("header-title"),
    selection = document.getElementById("selection");
  if (!title || !selection) return;
  let taps = 0,
    lastTap = 0,
    sequence = 0,
    controller = null,
    dialog = null;
  function reset() {
    taps = 0;
    lastTap = 0;
  }
  new MutationObserver(() => {
    if (selection.hidden) {
      reset();
      if (dialog?.open) dialog.close();
    }
  }).observe(selection, { attributes: true, attributeFilter: ["hidden"] });
  title.addEventListener("click", (event) => {
    if (selection.hidden || title.textContent.trim() !== "カードアルバム") {
      reset();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const now = Date.now();
    taps = now - lastTap > 4000 ? 1 : taps + 1;
    lastTap = now;
    if (taps === 10) {
      reset();
      open();
    }
  });
  function row(list, label, value) {
    const dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = label;
    dd.textContent = value;
    list.append(dt, dd);
    return dd;
  }
  function section(list, label) {
    const heading = document.createElement("div");
    heading.className = "developer-info-section";
    heading.textContent = label;
    list.append(heading);
  }
  function open() {
    if (dialog) {
      if (!dialog.open) dialog.showModal();
      refresh();
      return;
    }
    dialog = document.createElement("dialog");
    dialog.className = "developer-info-dialog";
    dialog.setAttribute("aria-labelledby", "developer-info-heading");
    const header = document.createElement("div");
    header.className = "developer-info-header";
    const heading = document.createElement("h2");
    heading.id = "developer-info-heading";
    heading.textContent = "接続・動作環境情報";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "接続情報を閉じる");
    close.onclick = () => dialog.close();
    header.append(heading, close);
    const intro = document.createElement("p");
    intro.textContent =
      "開発・お問い合わせ時の確認用です。通信結果は公開APIへの接続確認で、ログイン認証の成否とは別です。";
    const list = document.createElement("dl");
    list.id = "developer-info-values";
    const footer = document.createElement("div");
    footer.className = "developer-info-actions";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "状態を更新";
    button.onclick = refresh;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "情報をコピー";
    copy.onclick = async () => {
      const lines = [...list.querySelectorAll("dt")].map(dt =>
        dt.textContent + "：" + (dt.nextElementSibling?.textContent || ""));
      try {
        await navigator.clipboard.writeText(lines.join("\n"));
        copy.textContent = "コピーしました";
      } catch {
        copy.textContent = "コピーできませんでした";
      }
    };
    footer.append(button, copy);
    dialog.append(header, intro, list, footer);
    document.body.append(dialog);
    dialog.addEventListener("close", () => {
      sequence++;
      controller?.abort();
    });
    dialog.showModal();
    refresh();
  }
  async function refresh() {
    const ticket = ++sequence;
    controller?.abort();
    controller = new AbortController();
    const localController = controller;
    const signal = localController.signal,
      list = dialog.querySelector("dl");
    list.replaceChildren();
    const copyButton = dialog.querySelector(".developer-info-actions button:last-child");
    copyButton.disabled = true;
    copyButton.textContent = "情報をコピー";
    const config = window.APP_CONFIG || {},
      routes = window.CARD_DB;
    section(list, "アプリ情報");
    const applicationVersion = /^(v\d+)r\d+$/.exec(window.CARD_BUILD || "")?.[1];
    row(list, "アプリ更新版", applicationVersion || "確認できません");
    row(list, "ビルド識別子", window.CARD_BUILD || "確認できません");
    section(list, "利用環境");
    const ua = navigator.userAgent || "";
    const os = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iOS / iPadOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "未確認";
    const browsers = [["Edge", /(?:Edg|EdgiOS|EdgA)\/(\d+)/], ["Opera", /OPR\/(\d+)/], ["Chrome", /(?:Chrome|CriOS)\/(\d+)/], ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/], ["Safari", /Version\/(\d+).*Safari/]];
    const browser = browsers.find(([, pattern]) => pattern.test(ua));
    row(list, "OS", os + "（推定）");
    row(list, "ブラウザ", browser ? browser[0] + " " + ua.match(browser[1])[1] + "（推定）" : "未確認");
    row(list, "表示領域", `${innerWidth} × ${innerHeight} CSS px`);
    let storage = "利用不可";
    try {
      const key = "__card_diag_" + Math.random().toString(36).slice(2);
      localStorage.setItem(key, "1");
      storage = localStorage.getItem(key) === "1" ? "利用可能" : "利用不可";
      localStorage.removeItem(key);
    } catch {}
    row(list, "ローカルストレージ", storage);
    row(list, "カメラAPI", typeof navigator.mediaDevices?.getUserMedia === "function" ? "対応（権限未確認）" : "利用不可（現在の環境）");
    row(list, "セキュアコンテキスト", window.isSecureContext ? "有効" : "無効");
    section(list, "通信状況");
    row(
      list,
      "ネットワーク",
      navigator.onLine ? "オンライン（端末判定）" : "オフライン（端末判定）",
    );
    const shardKey = routes?.key;
    const dbNumber = shardKey === "main" ? "001" :
      typeof shardKey === "string" && /^[A-Z]$/.test(shardKey)
        ? String(shardKey.charCodeAt(0) - 63).padStart(3, "0")
        : "未確認";
    row(list, "登録者DB", dbNumber);
    const probes = [
      {
        label: "登録者DB",
        communicationLabel: dbNumber + " 通信",
        url: config.supabaseUrl,
        key: config.supabaseKey,
        rpc: "card_album_registration_status_v3",
      },
      {
        label: "運営DB",
        communicationLabel: "000 通信",
        url: routes?.catalogConfig?.supabaseUrl,
        key: routes?.catalogConfig?.supabaseKey,
        rpc: "card_visibility_public_status",
      },
    ];
    const timer = setTimeout(() => localController.abort(Object.assign(new DOMException("CardAlbumDeadline", "TimeoutError"), { timeoutMs: 8000 })), 8000);
          window.CARD_NETWORK?.trackDeadline(controller.signal, 8000);
    try {
      await Promise.all(
        probes.map(async (probe) => {
          const status = row(list, probe.communicationLabel, "確認中…");
          let url;
          try {
            url = new URL(probe.url);
          } catch {
            status.textContent = "接続先未確認";
            return;
          }
          if (
            url.protocol !== "https:" ||
            !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)
          ) {
            status.textContent = "接続先の形式を確認してください";
            return;
          }
          const started = performance.now();
          try {
            const response = await fetch(
              url.origin + "/rest/v1/rpc/" + probe.rpc,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  apikey: probe.key,
                },
                body: "{}",
                signal,
                cache: "no-store",
                credentials: "omit",
                redirect: "error",
              },
            );
            // Do not display response bodies, auth tokens, IDs, or session storage.
            if (ticket === sequence && dialog.open)
              status.textContent = `HTTP ${response.status} · ${Math.round(performance.now() - started)} ms`;
            response.body?.cancel().catch(() => {});
          } catch {
            if (ticket === sequence && dialog.open)
              status.textContent = signal.aborted
                ? "8秒以内に応答を確認できませんでした"
                : "通信を確認できませんでした";
          }
        }),
      );
      if (ticket === sequence && dialog.open)
        row(
          list,
          "確認日時",
          new Intl.DateTimeFormat("ja-JP", {
            dateStyle: "medium",
            timeStyle: "medium",
            timeZone: "Asia/Tokyo",
          }).format(new Date()) + "（日本時間）",
        );
    } finally {
      clearTimeout(timer);
      if (ticket === sequence && dialog.open) copyButton.disabled = false;
    }
  }
})();
