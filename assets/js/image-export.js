/* Card Album: image-export.js. Original vendor notices: assets/licenses. */
(() => {
  const { modules, loadModule, ensureQRBundle, ensureQREncoder } = window.CARD_RUNTIME;
  modules["trade-image-export.js"] = function (sourceURL) {
    (() => {
      "use strict";
      const cache = new Map();
      const rendered = new Map();
      // Keep a full 100-card page cached for redraws after a display setting changes.
      const IMAGE_CACHE_LIMIT = 128;
      const RENDER_CACHE_LIMIT = 24;
      const RENDER_CACHE_BYTES = 8 * 1024 * 1024;
      const IMAGE_CONCURRENCY = 4;
      let renderedBytes = 0;

      function trimImages() {
        for (const [key, entry] of cache) {
          if (cache.size <= IMAGE_CACHE_LIMIT) break;
          if (entry.settled) cache.delete(key);
        }
      }

      function outputKey(sheet, title) {
        return JSON.stringify([
          title,
          sheet.side,
          sheet.kind,
          sheet.page,
          sheet.pages,
          sheet.number,
          sheet.cards.map((card) => [
            card.image,
            card.collage,
            card.kind,
            card.quantity,
            card.code,
            card.name,
            card.priority,
          ]),
        ]);
      }

      function rememberOutput(key, blob) {
        if (blob.size > RENDER_CACHE_BYTES) return;
        const previous = rendered.get(key);
        if (previous) renderedBytes -= previous.size;
        rendered.delete(key);
        rendered.set(key, blob);
        renderedBytes += blob.size;
        while (rendered.size > RENDER_CACHE_LIMIT || renderedBytes > RENDER_CACHE_BYTES) {
          const oldest = rendered.keys().next().value;
          renderedBytes -= rendered.get(oldest).size;
          rendered.delete(oldest);
        }
      }
      const CAPACITY = 36;
      const WIDTH = 1080;
      const MARGIN = 24;
      const GAP = 6;
      const COLS = 6;
      const CELL_WIDTH = (WIDTH - MARGIN * 2 - GAP * (COLS - 1)) / COLS;
      const CELL_HEIGHT = 238;
      const HEADER = 108;
      let dialog = null,
        objectURL = null;

      function loadImage(url, timeout = 25000) {
        return new Promise((resolve, reject) => {
          const image = new Image();
          let settled=false;
          const timer = setTimeout(
            () => finish(Object.assign(Error("画像の読み込みがタイムアウトしました。"),{name:"TimeoutError"})),
            timeout,
          );
          function finish(error) {
            if(settled)return;settled=true;
            clearTimeout(timer);
            image.onload = image.onerror = null;
            if (error) {
              image.src = "";
              reject(error);
            } else resolve(image);
          }
          image.crossOrigin = "anonymous";
          image.referrerPolicy = "no-referrer";
          image.onload = () =>
            image.naturalWidth && image.naturalHeight
              ? finish()
              : finish(Error("画像を読み込めませんでした。"));
          image.onerror = () => finish(Error("画像を読み込めませんでした。"));
          image.src = url;
        });
      }

      function exportImage(source, timeout = 25000) {
        const url = new URL(source, location.href);
        if (!/^https?:$/.test(url.protocol) || url.username || url.password)
          return Promise.reject(Object.assign(Error("画像URLを確認してください。"), { retryable: false }));
        if (cache.has(url.href)) {
          const value = cache.get(url.href);
          cache.delete(url.href);
          cache.set(url.href, value);
          return value.task;
        }
        // 外部サイトのCORS制限を避け、出力時だけ公開画像を縮小変換します。
        // アルバムID・所持数・交換設定・認証情報は変換サービスに送信しません。
        const publicRemote =
          url.protocol === "https:" &&
          url.origin !== location.origin &&
          ![...url.searchParams.keys()].some((key) =>
            /token|signature|credential|authorization|api.?key|^sig$|^key$/i.test(key),
          );
        const proxy = new URL("https://wsrv.nl/");
        proxy.search = new URLSearchParams({
          url: url.href,
          w: "240",
          h: "336",
          fit: "inside",
          we: "",
          output: "webp",
          q: "65",
        }).toString();
        const entry = { task: null, settled: false };
        const task = loadImage(publicRemote ? proxy.href : url.href, timeout).then(
          (image) => {
            entry.settled = true;
            trimImages();
            return image;
          },
          (error) => {
            if (cache.get(url.href) === entry) cache.delete(url.href);
            throw error;
          },
        );
        entry.task = task;
        cache.set(url.href, entry);
        trimImages();
        return task;
      }

      async function loadPublicImage(source, current = () => true) {
        let lastError;
        // Retry only failed images. Successful/pending loads still use the shared cache.
        for (let attempt = 0; attempt < 3; attempt++) {
          if (!current()) throw Object.assign(Error("画像の作成を中止しました。"), { name: "AbortError" });
          if (navigator.onLine === false) break;
          if (attempt) {
            await new Promise(resolve => setTimeout(resolve, attempt * 500));
            if (!current()) throw Object.assign(Error("画像の作成を中止しました。"), { name: "AbortError" });
            if (navigator.onLine === false) break;
          }
          try {
            const image=await exportImage(source, attempt ? 10000 : 25000);
            if(!current())throw Object.assign(Error("画像の作成を中止しました。"),{name:"AbortError"});
            return image;
          } catch (error) {
            lastError = error;
            if (error.retryable === false || error.name === "AbortError" || error.name === "TypeError")
              throw error;
          }
        }
        if(!current())throw Object.assign(Error("画像の作成を中止しました。"),{name:"AbortError"});
        if(lastError)window.CARD_DIAGNOSTICS?.report({name:lastError.name},{operation:"image_export",stage:"image"});
        throw lastError || Error("画像を読み込めませんでした。通信状態を確認してください。");
      }

      async function preloadPublicImages(sources, current = () => true) {
        const urls = [...new Set(sources.filter(Boolean))].slice(0, ({low:0,normal:12,high:24})[window.CARD_ADVANCED_SETTINGS?.get("prefetch")||"normal"]);
        let next = 0;
        await Promise.all(Array.from({length:Math.min(4,urls.length)}, async () => {
          while (next < urls.length && current()) {
            const source = urls[next++];
            try { await exportImage(source); } catch { /* Foreground requests retain their existing retry/error behavior. */ }
          }
        }));
      }
      async function waitBounded(promise, milliseconds) {
        let timer;
        try {
          await Promise.race([promise, new Promise(resolve => { timer = setTimeout(resolve, milliseconds); })]);
        } finally { clearTimeout(timer); }
      }
      async function waitForExportFonts() {
        if (!document.fonts) return;
        // Only this named web font appears in the export font stack. System fonts need no network wait.
        try {
          const faces = [...document.fonts].filter(face =>
            face.family.replace(/["']/g, "").trim().toLowerCase() === "noto sans jp" && face.status === "loading");
          await waitBounded(Promise.all(faces.map(face => face.loaded.catch(() => {}))), 4000);
        } catch { if (document.fonts.ready) await waitBounded(document.fonts.ready, 4000); }
      }

      function rounded(context, x, y, width, height, radius, color) {
        context.beginPath();
        context.roundRect(x, y, width, height, radius);
        context.fillStyle = color;
        context.fill();
      }
      function text(context, value, x, y, size, color, maxWidth, weight = 500) {
        let fontSize = size;
        context.textAlign = "left";
        context.textBaseline = "middle";
        do {
          context.font = `${weight} ${fontSize}px -apple-system, BlinkMacSystemFont, "Noto Sans JP", sans-serif`;
          if (context.measureText(value).width <= maxWidth || fontSize <= 9) break;
          fontSize--;
        } while (fontSize > 0);
        context.fillStyle = color;
        context.fillText(value, x, y, maxWidth);
      }
      function drawImage(context, image, x, y, width, height, rotate) {
        const landscape = rotate && image.naturalWidth > image.naturalHeight;
        const iw = landscape ? image.naturalHeight : image.naturalWidth;
        const ih = landscape ? image.naturalWidth : image.naturalHeight;
        const scale = Math.min(width / iw, height / ih);
        context.save();
        context.translate(x + width / 2, y + height / 2);
        if (landscape) context.rotate(Math.PI / 2);
        context.drawImage(
          image,
          (-image.naturalWidth * scale) / 2,
          (-image.naturalHeight * scale) / 2,
          image.naturalWidth * scale,
          image.naturalHeight * scale,
        );
        context.restore();
      }

      async function create(sheet, title, progress = () => {}, current = () => true) {
        if (sheet.layout === "shared") {
          if (!current()) throw Error("画像の作成を中止しました。");
          const key = "shared:" + JSON.stringify([title, sheet]);
          if (rendered.has(key)) return rendered.get(key);
          const blob = await window.CARD_OWNERSHIP_IMAGE.createTrade(
            sheet,
            title,
            progress,
            current,
          );
          if (!current()) throw Error("画像の作成を中止しました。");
          rememberOutput(key, blob);
          return blob;
        }
        if (!sheet.cards?.length || sheet.cards.length > CAPACITY)
          throw Error("1画像に配置できるカードは1〜36枚です。");
        const cards = sheet.cards.map((card) => ({
          ...card,
          collage: card.collage ? [...card.collage] : card.collage,
        }));
        sheet = { ...sheet, cards };
        const sources = [...new Set(cards.flatMap((c) => (c.image ? [c.image] : c.collage || [])))];
        if (
          cards.some(
            (c) => !c.image && !c.collage?.length && !["coordinate", "part"].includes(c.kind),
          )
        )
          throw Error("画像が未登録のカードがあります。カード情報を確認してください。");
        if (!current()) throw Error("画像の作成を中止しました。");
        const key = outputKey(sheet, title);
        const cached = rendered.get(key);
        if (cached) {
          rendered.delete(key);
          rendered.set(key, cached);
          progress(sources.length, sources.length);
          if (!current()) throw Error("画像の作成を中止しました。");
          return cached;
        }
        const images = new Map();
        let next = 0, done = 0;
        const failed = new Set();
        let firstError;
        const assertCurrent = () => {
          if (!current()) throw Object.assign(Error("画像の作成を中止しました。"),{name:"AbortError"});
        };
        await Promise.all(
          Array.from({ length: Math.min(IMAGE_CONCURRENCY, sources.length) }, async () => {
            while (next < sources.length) {
              assertCurrent();
              const source = sources[next++];
              try {
                images.set(source, await loadPublicImage(source, current));
              } catch (error) {
                if (!current() || error.name==="AbortError") throw error;
                failed.add(source); firstError ||= error;
              }
              assertCurrent();
              progress(++done, sources.length);
            }
          }),
        );
        assertCurrent();
        if(failed.size)throw Object.assign(Error(failed.size+"件の画像を取得できませんでした。再試行すると取得済み画像を再利用します。"),{name:firstError?.name||"Error"});
        await waitForExportFonts();
        assertCurrent();
        const rows = Math.ceil(cards.length / COLS);
        const canvas = document.createElement("canvas");
        canvas.width = WIDTH;
        const height=HEADER+rows*CELL_HEIGHT+(rows-1)*GAP+MARGIN+38;
        if(height>8192||WIDTH*height>16777216){canvas.width=canvas.height=1;throw Error("画像のサイズが大きすぎます。件数を減らしてください。");}
        canvas.height=height;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context)
          throw Error("画像を作成できません。このブラウザでは画像出力を利用できません。");
        try {
          context.fillStyle = "#fffafc";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.imageSmoothingEnabled = true;
          context.imageSmoothingQuality = "medium";
          const offer = sheet.side === "offer",
            accent = offer ? "#aa6c68" : "#4e8eae";
          text(context, `${title}　交換`, MARGIN, 30, 26, "#625961", WIDTH - MARGIN * 2, 600);
          text(
            context,
            `${offer ? "譲れる" : "欲しい"}${sheet.kind === "coordinate" ? "コーデ" : "カード"}`,
            MARGIN,
            73,
            25,
            accent,
            620,
            600,
          );
          const page = `${sheet.page} / ${sheet.pages}　画像${sheet.number}枚目 · ${cards.length}${sheet.kind === "coordinate" ? "コーデ" : "枚"}`;
          text(context, page, WIDTH - 335, 73, 18, "#8b8087", 310);
          cards.forEach((card, index) => {
            const x = MARGIN + (index % COLS) * (CELL_WIDTH + GAP);
            const y = HEADER + Math.floor(index / COLS) * (CELL_HEIGHT + GAP);
            rounded(context, x, y, CELL_WIDTH, CELL_HEIGHT, 6, "#fff");
            if (card.image)
              drawImage(
                context,
                images.get(card.image),
                x + 3,
                y + 3,
                CELL_WIDTH - 6,
                CELL_HEIGHT - 6,
                card.kind !== "coordinate",
              );
            else if (card.collage?.length) {
              const cols = card.collage.length === 1 ? 1 : 2;
              const rows = Math.ceil(card.collage.length / cols);
              card.collage.forEach((url, i) =>
                drawImage(
                  context,
                  images.get(url),
                  x + ((i % cols) * CELL_WIDTH) / cols + 3,
                  y + (Math.floor(i / cols) * CELL_HEIGHT) / rows + 3,
                  CELL_WIDTH / cols - 6,
                  CELL_HEIGHT / rows - 6,
                  true,
                ),
              );
            } else {
              context.font = "500 18px sans-serif";
              const caption = "画像なし",
                width = context.measureText(caption).width;
              text(
                context,
                caption,
                x + (CELL_WIDTH - width) / 2,
                y + CELL_HEIGHT / 2,
                18,
                "#897d83",
                CELL_WIDTH - 20,
              );
            }
            const quantity = `${card.quantity}枚`;
            context.font = "600 17px sans-serif";
            const badgeWidth = Math.min(CELL_WIDTH - 12, context.measureText(quantity).width + 20);
            rounded(
              context,
              x + CELL_WIDTH - badgeWidth - 5,
              y + 5,
              badgeWidth,
              27,
              10,
              "#fffffff2",
            );
            text(
              context,
              quantity,
              x + CELL_WIDTH - badgeWidth + 5,
              y + 19,
              17,
              "#675861",
              badgeWidth - 20,
              600,
            );
            const serial = String(card.code || "コード記載なし");
            context.font = "500 14px sans-serif";
            const codeWidth = Math.min(CELL_WIDTH - 10, context.measureText(serial).width + 12);
            rounded(context, x + 5, y + CELL_HEIGHT - 26, codeWidth, 21, 4, "#ffffffeb");
            text(context, serial, x + 11, y + CELL_HEIGHT - 15, 14, "#4f454c", codeWidth - 12);
            if (card.priority) {
              context.beginPath();
              context.roundRect(x + 2, y + 2, CELL_WIDTH - 4, CELL_HEIGHT - 4, 5);
              context.strokeStyle = "#db4c60";
              context.lineWidth = 4;
              context.stroke();
            }
          });
          text(
            context,
            cards.some((c) => c.priority)
              ? `赤枠：優先して交換したい${sheet.kind === "coordinate" ? "コーデ" : "カード"}`
              : "",
            MARGIN,
            canvas.height - 24,
            16,
            "#aa6672",
            WIDTH - MARGIN * 2,
          );
          const blob = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Object.assign(Error("画像の生成に時間がかかっています。件数を減らして再度お試しください。"), {name:"TimeoutError"})), 20000);
            try {
              canvas.toBlob(
                (blob) => {
                  clearTimeout(timer);
                  if (blob) resolve(blob);
                  else reject(Error("画像を作成できませんでした。"));
                },
                "image/jpeg",
                0.7,
              );
            } catch {
              clearTimeout(timer);
              reject(Error("画像の保存が制限されています。画像の配信設定をご確認ください。"));
            }
          });
          assertCurrent();
          rememberOutput(key, blob);
          return blob;
        } finally {
          canvas.width = canvas.height = 1;
        }
      }

      function close() {
        if (dialog?.open) dialog.close();
      }
      function show(blob, filename, heading) {
        if (!dialog) {
          dialog = document.createElement("dialog");
          dialog.className = "trade-export-dialog";
          dialog.setAttribute("aria-labelledby", "trade-export-dialog-title");
          dialog.innerHTML =
            '<div class="trade-export-dialog-heading"><h2 id="trade-export-dialog-title"></h2><button type="button" data-export-close aria-label="閉じる">×</button></div><p>画像を保存して、交換希望の文章と一緒にご利用ください。</p><img alt="出力した交換希望の一覧"><div class="trade-actions"><a data-export-save>画像を保存</a><button type="button" data-export-share>画像を共有</button></div><small>保存できない場合は、画像を長押しして保存してください。</small><p data-export-error role="status"></p>';
          document.body.append(dialog);
          dialog.querySelector("[data-export-close]").onclick = close;
          dialog.addEventListener("click", (event) => {
            if (event.target === dialog) close();
          });
          dialog.addEventListener("close", () => {
            dialog.querySelector("img").removeAttribute("src");
            dialog.querySelector("[data-export-save]").removeAttribute("href");
            dialog.querySelector("[data-export-share]").onclick = null;
            if (objectURL) URL.revokeObjectURL(objectURL);
            objectURL = null;
          });
        }
        if (objectURL) URL.revokeObjectURL(objectURL);
        objectURL = URL.createObjectURL(blob);
        dialog.querySelector("h2").textContent = heading;
        dialog.querySelector("img").src = objectURL;
        const save = dialog.querySelector("[data-export-save]");
        save.href = objectURL;
        save.download = filename;
        const file = new File([blob], filename, { type: blob.type });
        const share = dialog.querySelector("[data-export-share]");
        share.hidden = !navigator.canShare?.({ files: [file] });
        dialog.querySelector("[data-export-error]").textContent = "";
        share.onclick = async () => {
          try {
            await navigator.share({ files: [file], title: heading });
          } catch (error) {
            if (error.name !== "AbortError")
              dialog.querySelector("[data-export-error]").textContent =
                "共有できませんでした。「画像を保存」をご利用ください。";
          }
        };
        dialog.showModal();
      }
      window.CARD_TRADE_IMAGE = {
        create,
        show,
        close,
        loadPublicImage,
        preloadPublicImages,
      };
    })();
  };
})();
