/* Card Album: list.js. Original vendor notices: assets/licenses. */
(() => {
  // Keep the full accessible label while abbreviating only when its allotted width is too small.
  (() => {
    const shortLabels = { パラレル: "P", ミラクル: "M" };
    const escape = (value) =>
      String(value).replace(
        /[&<>"']/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
      );
    window.CARD_RARITY_LABEL = (value, classes = "pill card-rarity") => {
      const label = String(value || "");
      const text = escape(label);
      const short = shortLabels[label];
      return short
        ? `<span class="${escape(classes)} rarity-fit-label" data-rarity-full="${text}" data-rarity-short="${short}" aria-label="${text}" title="${text}"><span class="rarity-label-measure" aria-hidden="true">${text}</span></span>`
        : `<span class="${escape(classes)}">${text}</span>`;
    };
    let frame = null;
    const observed = new Set();
    const number = (value) => parseFloat(value) || 0;
    const resize = new ResizeObserver(() => schedule());
    function fit() {
      frame = null;
      const grids = new Set(document.querySelectorAll("#cards, #all-cards"));
      for (const grid of observed)
        if (!grids.has(grid)) {
          resize.unobserve(grid);
          observed.delete(grid);
        }
      for (const grid of grids)
        if (!observed.has(grid)) {
          observed.add(grid);
          resize.observe(grid);
        }
      for (const label of document.querySelectorAll(
        "#cards .rarity-fit-label, #all-cards .rarity-fit-label",
      )) {
        const parent = label.parentElement;
        if (!label.getClientRects().length) continue;
        const parentStyle = getComputedStyle(parent);
        const available =
          parent.clientWidth - number(parentStyle.paddingLeft) - number(parentStyle.paddingRight);
        const style = getComputedStyle(label);
        const fullWidth =
          label.querySelector(".rarity-label-measure").getBoundingClientRect().width +
          number(style.paddingLeft) +
          number(style.paddingRight) +
          number(style.borderLeftWidth) +
          number(style.borderRightWidth);
        const limit = label.classList.contains("card-rarity") ? available * 0.4 : available;
        label.classList.toggle("is-abbreviated", fullWidth > limit + 0.5);
      }
    }
    function schedule() {
      if (frame === null) frame = requestAnimationFrame(fit);
    }
    new MutationObserver((records) => {
      if (records.some((record) => record.type === "childList" || record.target === document.body))
        schedule();
    }).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    document.fonts?.ready.then(schedule);
    window.addEventListener("resize", schedule, { passive: true });
    schedule();
  })();
  const { modules, loadModule, ensureQRBundle, ensureQREncoder } = window.CARD_RUNTIME;
  modules["card-image-transform.js"] = function (sourceURL) {
    (() => {
      "use strict";

      const defaults = { x: 0, y: 0, zoom: 1, angle: 0 };
      const limits = {
        x: [-1000, 1000],
        y: [-1000, 1000],
        zoom: [0.25, 20],
        angle: [-180, 180],
      };
      const keys = Object.keys(defaults);
      function normalize(value) {
        if (!value || typeof value !== "object") return null;
        if (
          !keys.every((key) => {
            const [min, max] = limits[key];
            return Number.isFinite(value[key]) && value[key] >= min && value[key] <= max;
          })
        )
          return null;
        return Object.fromEntries(keys.map((key) => [key, value[key]]));
      }

      const css = ({ x, y, zoom, angle }) =>
        `translate(${x}%, ${y}%) scale(${zoom}) rotate(${angle}deg)`;
      function wrap(markup, transform) {
        const value = normalize(transform);
        return value
          ? `<span class="card-crop-frame" style="--card-crop:${css(value)}">${markup}</span>`
          : markup;
      }
      function apply(image, transform) {
        if (!image) return;
        const value = normalize(transform);
        let frame = image.parentElement;
        if (frame?.classList.contains("card-crop-frame")) {
          if (!value) {
            frame.replaceWith(image);
            return;
          }
        } else {
          if (!value) return;
          frame = document.createElement("span");
          frame.className = "card-crop-frame";
          image.before(frame);
          frame.append(image);
        }
        frame.style.setProperty("--card-crop", css(value));
      }

      window.CARD_IMAGE_TRANSFORM = Object.freeze({
        defaults: Object.freeze(defaults),
        normalize,
        wrap,
        apply,
      });
    })();
  };

  modules["coordinate-assets.js"] = function (sourceURL) {
    (() => {
      "use strict";
      const root = new URL("../images/", sourceURL);
      const version = "20261122-coordinate-idol-final-v108";
      const entries = [
        ["full", "フルコーデ", ["full", "フル", "フルコーデ", "coordinate"]],
        ["onepiece", "ワンピ", ["onepiece", "one-piece", "dress", "ワンピ", "ワンピース"]],
        ["tops", "トップス", ["tops", "top", "トップス"]],
        ["bottoms", "ボトムス", ["bottoms", "bottom", "ボトムス"]],
        ["shoes", "シューズ", ["shoes", "shoe", "シューズ", "くつ", "靴"]],
        ["accessory", "アクセサリー", ["accessory", "accessories", "アクセ", "アクセサリー"]],
      ];
      const aliases = new Map();
      for (const [kind, label, names] of entries) {
        const asset = Object.freeze({
          kind,
          label,
          url: new URL((kind === "full" ? "fullcode" : kind) + ".png?v=" + version, root).href,
        });
        for (const name of names) aliases.set(name, asset);
      }
      function resolve(slot = "full") {
        return (
          aliases.get(
            String(slot ?? "full")
              .normalize("NFKC")
              .trim()
              .toLowerCase(),
          ) || null
        );
      }
      const escape = (value) =>
        String(value).replace(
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
      function markup(slot = "full") {
        const asset = resolve(slot);
        if (!asset) return "";
        return (
          '<span class="coordinate-asset-placeholder" data-coordinate-asset="' +
          asset.kind +
          '" role="img" aria-label="' +
          escape(asset.label) +
          '：画像未登録"><img src="' +
          escape(asset.url) +
          '" width="320" height="400" alt="" aria-hidden="true" loading="lazy" decoding="async"></span>'
        );
      }
      let installed;
      function install() {
        const ui = window.CARD_UI;
        if (!ui || ui === installed) return;
        const previous = ui.coordinatePlaceholder;
        installed = Object.freeze({
          ...ui,
          coordinatePlaceholder(slot = "full") {
            return (
              markup(slot) ||
              (typeof previous === "function"
                ? previous.call(ui, slot)
                : '<span class="catalog-image-unavailable">画像なし</span>')
            );
          },
        });
        window.CARD_UI = installed;
      }
      window.CARD_COORDINATE_ASSETS = Object.freeze({
        resolve,
        markup,
        install,
      });
      install();
    })();
  };

  modules["multi-filter.js"] = function (sourceURL) {
    (() => {
      "use strict";
      const prefix = "@multi:";
      function values(value) {
        if (Array.isArray(value)) return value.flatMap(values);
        if (typeof value !== "string" || !value) return [];
        if (!value.startsWith(prefix)) return [value];
        try {
          const parsed = JSON.parse(value.slice(prefix.length));
          return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string" && v) : [];
        } catch {
          return [value];
        }
      }
      function pack(items) {
        const list = [...new Set(items.filter(Boolean))];
        return list.length > 1 ? prefix + JSON.stringify(list) : list[0] || "";
      }
      function edition(value) {
        return String(value ?? "").replace(
          /【?おねがいアイプリ\s*】?\s*(?:第)?([0-9０-９]+)\s*(?:だん|弾)】?/gu,
          (_, number) => number.normalize("NFKC") + "だん",
        ).replace(/【((?:リング)?[0-9０-９]+\s*(?:だん|弾))】/gu, "$1");
      }
      function text(value, label = edition) {
        return values(value).map(label).join(" ／ ");
      }
      function matches(actual, selection) {
        const chosen = values(selection);
        return (
          !chosen.length ||
          chosen.some((v) => (Array.isArray(actual) ? actual : [actual]).includes(v))
        );
      }
      function retain(selection, options) {
        return pack(values(selection).filter((v) => options.includes(v)));
      }
      function dependsOnSeries(key, scope = "") {
        const field = String(key || "").replace(/^archive:/, "");
        return ["character", "songs", "キャラ名", "曲名", "楽曲"].includes(field) ||
          (["aikatsu", "aipri", "himitsu", "onegai"].includes(scope) || scope.startsWith("all-")) &&
          ["type", "category", "brand", "タイプ", "カテゴリ", "カテゴリー", "ブランド"].includes(field);
      }
      function setOptions(select, options, selected) {
        enhance(select);
        select.replaceChildren(...options.map(({ value, text, disabled }) =>
          Object.assign(new Option(text, value), { disabled: Boolean(disabled) }),
        ));
        select.value = retain(selected, options.map(({ value }) => value));
        return select.value;
      }
      function optionAllowed(key, value, scope) {
        return !(scope === "aikatsu" && key === "variant" &&
          /ロケーションテスト|ロケテ/.test(String(value).normalize("NFKC").replace(/\s/g, "")));
      }
      function optionsText(options, selection) {
        return text(selection, (v) =>
          edition(options.find((option) => option.value === v)?.text || v),
        );
      }
      window.CARD_MULTI_FILTER = Object.freeze({
        values,
        pack,
        text,
        matches,
        retain,
        optionsText,
        optionAllowed,
        dependsOnSeries,
        setOptions,
        enhance,
        edition,
        closeWithin,
      });

      const selector = [
        "select[data-filter]",
        "select[data-all-filter]",
        'select[data-public-filter][multiple]',
        "#verse-series",
        "#verse-group",
        "#primagi-rarity",
        "#primagi-verse-compat",
        "#verse-collection-series",
        "#trade-series",
        "#trade-rarity",
        "#trade-group",
        "select[data-image-multiple]",
        "select[data-trade-multiple]",
      ].join(",");
      const controls = new WeakMap();
      let active = null;
      let serial = 0;

      function closeMenu(restoreFocus = false, immediate = false) {
        if (!active) return;
        const previous = active;
        if (!immediate) window.CARD_UI_MOTION?.depart(previous.list);
        active = null;
        if (previous.list.hasAttribute("popover")) {
          try {
            previous.list.hidePopover();
          } catch {}
        }
        previous.list.remove();
        previous.wrapper.removeAttribute("open");
        previous.button.setAttribute("aria-expanded", "false");
        if (restoreFocus && previous.button.isConnected)
          previous.button.focus({ preventScroll: true });
      }

      function closeWithin(panel) {
        if (active && panel.contains(active.select)) {
          const restore = active.list.contains(document.activeElement) || active.button === document.activeElement;
          closeMenu(false, true);
          if (restore) panel.querySelector(":scope > summary")?.focus({preventScroll: true});
        }
      }

      function positionMenu() {
        if (!active) return;
        const { button, list, select } = active;
        if (!button.isConnected || select.disabled ||
            select.closest('.catalog-search-layout > details:not([open]), .catalog-search-layout > details[data-catalog-motion="closing"]')) {
          closeMenu();
          return;
        }
        const rect = button.getBoundingClientRect();
        const viewport = window.visualViewport;
        const leftEdge = viewport?.offsetLeft || 0;
        const topEdge = viewport?.offsetTop || 0;
        const width = viewport?.width || window.innerWidth;
        const height = viewport?.height || window.innerHeight;
        const menuWidth = Math.min(Math.max(rect.width, 480), width - 24);
        const below = topEdge + height - rect.bottom - 18;
        const above = rect.top - topEdge - 18;
        const upwards = below < 180 && above > below;
        const maxHeight = Math.max(60, Math.min(320, upwards ? above : below));
        list.style.width = menuWidth + "px";
        list.style.maxHeight = maxHeight + "px";
        list.style.left =
          Math.max(leftEdge + 12, Math.min(rect.left, leftEdge + width - menuWidth - 12)) + "px";
        list.style.top =
          (upwards
            ? Math.max(topEdge + 12, rect.top - Math.min(list.scrollHeight, maxHeight) - 6)
            : rect.bottom + 6) + "px";
      }

      function openMenu(state) {
        closeMenu();
        if (state.select.disabled || !state.select.options.length ||
            state.select.closest('.catalog-search-layout > details:not([open]), .catalog-search-layout > details[data-catalog-motion="closing"]')) return;
        state.sync();
        const { select, button, list, wrapper } = state;
        const theme = getComputedStyle(button);
        for (const name of ["--accent", "--soft", "--line", "--muted", "--ink"]) {
          list.style.setProperty(name, theme.getPropertyValue(name));
        }
        const owner = select.closest("dialog");
        (owner || document.body).append(list);
        if (typeof list.showPopover === "function") {
          list.setAttribute("popover", "manual");
          try {
            list.showPopover();
          } catch {
            list.removeAttribute("popover");
          }
        }
        active = state;
        wrapper.setAttribute("open", "");
        button.setAttribute("aria-expanded", "true");
        positionMenu();
      }

      function enhance(select) {
        if (controls.has(select)) return;
        const initial = select.multiple
          ? pack([...select.selectedOptions].map((o) => o.value))
          : select.value;
        select.multiple = true;
        const wrapper = document.createElement("span");
        wrapper.className = "album-select multi-filter";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "album-select-trigger";
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-expanded", "false");
        const selectedText = document.createElement("span");
        selectedText.className = "album-select-value";
        const arrow = document.createElement("span");
        arrow.className = "album-select-chevron";
        arrow.setAttribute("aria-hidden", "true");
        button.append(selectedText, arrow);
        const list = document.createElement("div");
        list.className = "album-select-menu multi-filter-options";
        list.id = "multi-filter-menu-" + ++serial;
        button.setAttribute("aria-controls", list.id);
        const label = select.labels?.[0]?.cloneNode(true);
        label
          ?.querySelectorAll("button, select, input, .album-select, .multi-filter")
          .forEach((node) => node.remove());
        const caption =
          select.getAttribute("aria-label") || label?.textContent.trim() || "絞り込み";
        list.setAttribute("role", "dialog");
        list.setAttribute("aria-label", caption + "を複数選択");
        select.before(wrapper);
        wrapper.append(button, select);
        select.classList.add("multi-filter-source");
        select.tabIndex = -1;
        select.setAttribute("aria-hidden", "true");
        Object.defineProperty(select, "value", {
          configurable: true,
          get() {
            return pack([...this.selectedOptions].map((o) => o.value));
          },
          set(value) {
            const chosen = values(value);
            for (const option of this.options) option.selected = chosen.includes(option.value);
            sync();
          },
        });
        let optionKey = "";
        const checks = new Map();
        function sync() {
          const chosen = values(select.value);
          const available = [...select.options];
          selectedText.textContent = chosen.length
            ? chosen
                .map((v) => edition(available.find((o) => o.value === v)?.textContent || v))
                .join(" ／ ")
            : available.find((o) => !o.value)?.textContent || "すべて";
          button.title = selectedText.textContent;
          button.setAttribute("aria-label", caption + "を複数選択・" + selectedText.textContent);
          button.disabled = select.disabled;
          if (select.disabled && active?.select === select) closeMenu();
          const key = JSON.stringify(available.map((o) => [o.value, o.textContent, o.disabled]));
          if (key !== optionKey) {
            optionKey = key;
            checks.clear();
            list.replaceChildren();
            for (const option of available) {
              const label = document.createElement("label");
              label.className = "album-select-option";
              const input = document.createElement("input");
              input.type = "checkbox";
              input.value = option.value;
              const title = document.createElement("span");
              title.textContent = edition(option.textContent);
              label.append(input, title);
              list.append(label);
              checks.set(option.value, input);
              input.addEventListener("change", () => {
                const next = new Set(values(select.value));
                if (!option.value) next.clear();
                else if (input.checked) next.add(option.value);
                else next.delete(option.value);
                select.value = pack([...next]);
                select.dispatchEvent(new Event("change", { bubbles: true }));
              });
            }
          }
          for (const option of available) {
            const input = checks.get(option.value);
            if (!input) continue;
            input.checked = option.value ? chosen.includes(option.value) : chosen.length === 0;
            input.disabled = select.disabled || option.disabled;
            input.closest("label").classList.toggle("is-current", input.checked);
          }
        }
        const state = { select, wrapper, button, list, sync };
        controls.set(select, state);
        Object.defineProperty(wrapper, "open", {
          get() {
            return active === state;
          },
          set(value) {
            if (value && active !== state) openMenu(state);
            else if (!value && active === state) closeMenu();
          },
        });
        button.addEventListener("click", () => (active === state ? closeMenu() : openMenu(state)));
        button.addEventListener("keydown", (event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          if (active !== state) openMenu(state);
          const inputs = [...list.querySelectorAll("input:not(:disabled)")];
          (event.key === "ArrowUp" ? inputs.at(-1) : inputs[0])?.focus();
        });
        select.addEventListener("change", sync);
        select.value = initial;
      }
      const pending = new Set();
      let scheduled = false;
      function queue(select) {
        if (!select.matches(selector)) return;
        enhance(select);
        pending.add(select);
        if (scheduled) return;
        scheduled = true;
        queueMicrotask(() => {
          scheduled = false;
          for (const select of pending) {
            if (select.isConnected) {
              enhance(select);
              controls.get(select).sync();
            }
          }
          pending.clear();
        });
      }
      new MutationObserver((records) => {
        if (active && !active.select.isConnected) closeMenu();
        for (const record of records) {
          const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
          const select = target?.closest("select");
          if (select) queue(select);
          for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches("select")) queue(node);
            node.querySelectorAll("select").forEach(queue);
          }
        }
      }).observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["disabled", "selected"],
      });
      document.querySelectorAll(selector).forEach(enhance);
      document.addEventListener("click", (event) => {
        if (active && !active.wrapper.contains(event.target) && !active.list.contains(event.target))
          closeMenu();
      });
      document.addEventListener(
        "keydown",
        (event) => {
          if (!active) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeMenu(true);
          } else if (event.key === "Tab") {
            if (event.target === active.button && !event.shiftKey) {
              event.preventDefault();
              active.list.querySelector("input:not(:disabled)")?.focus();
            } else if (active.list.contains(event.target)) {
              const inputs = [...active.list.querySelectorAll("input:not(:disabled)")];
              if (
                (event.shiftKey && event.target === inputs[0]) ||
                (!event.shiftKey && event.target === inputs.at(-1))
              )
                closeMenu(true);
            }
          }
        },
        true,
      );
      window.addEventListener("resize", positionMenu, { passive: true });
      window.visualViewport?.addEventListener("resize", positionMenu, {
        passive: true,
      });
      window.visualViewport?.addEventListener("scroll", positionMenu, {
        passive: true,
      });
      document.addEventListener(
        "scroll",
        (event) => {
          if (active && !active.list.contains(event.target)) closeMenu();
        },
        { capture: true, passive: true },
      );
      document.addEventListener(
        "close",
        (event) => {
          if (active && event.target.contains(active.select)) closeMenu();
        },
        true,
      );
    })();
  };
})();

/* Compact state headers for browse and shared-image filters. */
(() => {
  const fields = '#filters > label, #all-filter-fields > label, #public-fields > label, #verse .verse-filter-grid > label, .catalog-search-layout > .catalog-search-field, #filter-panel .search-label, #all-filter-panel .search-label, #verse .verse-search, .public-filters > div > label, .ownership-image-dialog [data-filter-panel] .ownership-image-filter-field, #trade-filter-panel .ownership-image-filter-field';
  const states = new WeakMap();
  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(refresh); };
  const resize = new ResizeObserver(schedule);
  function prepare(field) {
    const control = field.querySelector('select, input:not([type="checkbox"])');
    if (!control) return;
    const previous = states.get(field);
    if (previous?.control === control && previous.heading.isConnected) return previous;
    let heading = field.querySelector('.filter-label, .ownership-image-filter-heading') ||
      [...field.children].find(node => node.tagName === 'SPAN' && !node.classList.contains('album-select'));
    let clear = field.querySelector('.filter-clear');
    if (!heading) {
      heading = document.createElement('span');
      const text = [...field.childNodes].filter(node => node.nodeType === Node.TEXT_NODE);
      for (const node of text) heading.append(node);
      field.prepend(heading);
    }
    if (clear && !heading.contains(clear)) heading.append(clear);
    let title = heading.querySelector('.filter-state-title');
    if (!title) {
      title = document.createElement('span');
      title.className = 'filter-state-title';
      for (const node of [...heading.childNodes]) if (node !== clear) title.append(node);
      heading.prepend(title);
    }
    const publicKey = control.dataset.publicFilter || (control.id === 'public-query' ? 'query' : '');
    if (!clear && publicKey) {
      clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'filter-clear';
      clear.dataset.publicClear = publicKey;
      clear.textContent = '解除';
      heading.append(clear);
    }
    if (clear) {
      if (field.classList.contains('catalog-search-field')) {
        // Search has its own inline clear control, independent of generic field headings.
        field.append(clear);
        clear.textContent = '×';
        clear.classList.add('catalog-query-clear');
      }
      clear.classList.add('filter-state-clear');
      clear.setAttribute('aria-label', title.textContent.trim() + 'の絞り込みを解除');
    }
    const badge = document.createElement('span');
    badge.className = 'filter-state-badge';
    badge.textContent = '選択中';
    badge.hidden = true;
    heading.insertBefore(badge, clear?.parentElement === heading ? clear : null);
    heading.classList.add('filter-state-heading');
    field.classList.add('filter-state-field');
    const state = {control, heading, title, badge, clear, publicKey};
    states.set(field, state);
    resize.observe(field);
    return state;
  }
  function refresh() {
    frame = 0;
    for (const field of document.querySelectorAll(fields)) {
      const state = prepare(field);
      if (!state) continue;
      const {control, heading, title, badge, clear, publicKey} = state;
      const value = control.value.trim();
      const defaultValue = control.dataset.imageDefault ?? control.dataset.tradeDefault ?? '';
      const search = field.classList.contains('catalog-search-field');
      const selected = search ? control.value.length > 0 : clear && !publicKey ? !clear.disabled : value !== defaultValue && value !== 'all';
      if (search && clear && clear.disabled === selected) clear.disabled = !selected;
      const count = control.tagName === 'SELECT' && control.multiple
        ? [...control.selectedOptions].filter(option => option.value && option.value !== 'all').length : 1;
      const caption = count > 1 ? `選択中 ${count}件` : '選択中';
      if (badge.textContent !== caption) badge.textContent = caption;
      if (badge.hidden === selected) badge.hidden = !selected;
      if (clear && clear.hidden === selected) clear.hidden = !selected;
      field.classList.toggle('filter-state-active', selected);
      if (search) {
        field.classList.remove('filter-state-wide');
        continue;
      }
      // Measure against a single grid column even when this field currently spans both.
      const grid = field.parentElement;
      const style = getComputedStyle(grid);
      const columns = style.gridTemplateColumns.split(' ').map(parseFloat).filter(Number.isFinite);
      const fieldStyle = getComputedStyle(field);
      const inset = parseFloat(fieldStyle.paddingLeft) + parseFloat(fieldStyle.paddingRight);
      const available = columns.length > 1 ? Math.min(...columns) - inset : field.clientWidth - inset;
      const required = title.scrollWidth + (selected ? badge.scrollWidth + (clear?.getBoundingClientRect().width || 0) + 10 : 0);
      const wide = innerWidth <= 700 && columns.length > 1 && required > available + 1;
      field.classList.toggle('filter-state-wide', wide);
    }
  }
  document.addEventListener('input', schedule);
  document.addEventListener('change', schedule);
  document.addEventListener('click', event => {
    if (event.target.closest('.filter-state-clear')) event.preventDefault();
    schedule();
  });
  window.addEventListener('resize', schedule);
  document.addEventListener('toggle', schedule, true);
  new MutationObserver(schedule).observe(document.documentElement, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'selected', 'hidden'],
  });
  schedule();
})();


/* Catalog disclosures: animate the actual panel in both directions, with native
   details semantics and a fixed summary beside the keyword field. This is
   deliberately scoped to catalog lists (not collection/progress/other panels). */
(() => {
  const selector = '.catalog-search-layout > details';
  const running = new WeakMap();
  const properties = ['height', 'opacity', 'marginTop', 'paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'];
  const fullClip = 'inset(0px 0px 0px 0px round 14px)';
  const snapshot = body => {
    const style = getComputedStyle(body);
    return {
      ...Object.fromEntries(properties.map(key => [key, key === 'height' ? body.getBoundingClientRect().height + 'px' : style[key]])),
      clipPath: style.clipPath && style.clipPath !== 'none' ? style.clipPath : fullClip,
    };
  };
  const zero = Object.fromEntries(properties.map(key => [key, key === 'opacity' ? '.65' : '0px']));
  const collapsed = (body, summary) => {
    const width = body.getBoundingClientRect().width || 0;
    const buttonWidth = summary.getBoundingClientRect?.().width || width;
    return {...zero, clipPath: 'inset(0px 0px 0px ' + Math.max(0, width - buttonWidth) + 'px round 14px)'};
  };
  function closeDropdowns(panel) {
    // Menus live in document.body / the top layer, outside the animated panel.
    window.CARD_MULTI_FILTER?.closeWithin?.(panel);
    window.CARD_SELECTS?.closeWithin?.(panel);
  }
  function cancel(panel, state) {
    if (!state) return;
    state.animation?.cancel();
    state.body.style.overflow = state.overflow;
    running.delete(panel);
    panel.removeAttribute('data-catalog-motion');
  }
  function finish(panel, state) {
    if (running.get(panel) !== state) return;
    if (!state.expanded) panel.open = false;
    cancel(panel, state);
  }
  document.addEventListener('click', event => {
    const summary = event.target.closest('.catalog-search-layout > details > summary');
    if (!summary) return;
    const panel = summary.parentElement;
    const body = panel.querySelector(':scope > :is(.filter-content,.verse-disclosure)');
    if (!body) return;
    // Replace the older per-list reveal handlers, without changing filter events.
    event.preventDefault();
    event.stopPropagation();
    const old = running.get(panel);
    const expanded = !(old?.expanded ?? panel.open);
    const from = panel.open ? snapshot(body) : null;
    if (!expanded) closeDropdowns(panel);
    cancel(panel, old);
    body.hidden = false;
    if (expanded) panel.open = true;
    if (!body.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panel.open = expanded;
      return;
    }
    const folded = collapsed(body, summary);
    const to = expanded ? snapshot(body) : folded;
    const state = { expanded, body, overflow: body.style.overflow, animation: null };
    running.set(panel, state);
    panel.dataset.catalogMotion = expanded ? 'opening' : 'closing';
    body.style.overflow = 'hidden';
    try {
      state.animation = body.animate([from || folded, to], {
        duration: expanded ? 300 : 260,
        easing: expanded ? 'cubic-bezier(.19,.72,.22,1)' : 'cubic-bezier(.4,0,.23,1)',
        fill: 'both',
      });
      state.animation.onfinish = () => finish(panel, state);
    } catch {
      finish(panel, state);
    }
  }, true);
  // A series switch can close the native details programmatically.
  document.addEventListener('toggle', event => {
    const panel = event.target;
    if (panel.matches?.(selector) && !panel.open) {
      closeDropdowns(panel);
      cancel(panel, running.get(panel));
    }
  }, true);
})();
