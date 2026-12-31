/* Card Album: qr-tools.js. Original vendor notices: assets/licenses. */
(() => {
  const { modules, loadModule, ensureQRBundle, ensureQREncoder } = window.CARD_RUNTIME;
  modules["private-qr.js"] = function (sourceURL) {
    (() => {
      "use strict";
      function ensureLibraries() {
        return ensureQRBundle();
      }
      // Only Primagi coordinate/part scans use the binary envelope. It is encrypted
      // by the existing owner-bound QR RPC; it must never be encoded as QR text.
      const primagiBytesPrefix = "__CARD_PRIMAGI_QR_BYTES_V1__:";
      function encodePrimagiScan(result) {
        const bytes = result?.binaryData;
        if (!bytes?.length) return null;
        if (
          bytes.length > 1500 ||
          !Array.from(bytes).every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
        )
          throw Error("このQRコードは保存できません");
        const payload = primagiBytesPrefix + btoa(String.fromCharCode(...bytes));
        if (payload.length > 2048) throw Error("このQRコードは保存できません");
        return payload;
      }
      function createStoredQr(payload, allowBinary = false) {
        const q = qrcode(0, "M");
        if (allowBinary && payload.startsWith(primagiBytesPrefix)) {
          const encoded = payload.slice(primagiBytesPrefix.length);
          if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0)
            throw Error("QR情報を確認できません");
          const raw = atob(encoded);
          if (btoa(raw) !== encoded || !raw.length || raw.length > 1500)
            throw Error("QR情報を確認できません");
          q.addData(
            Array.from(raw, (c) => c.charCodeAt(0)),
            "ByteRaw",
          );
        } else {
          q.addData(payload, "Byte");
        }
        q.make();
        return q;
      }
      const host = () => window.CARD_VERSE_HOST,
        db = () => host()?.client(),
        uid = () => host()?.session()?.user?.id;
      const filters = { card: "all", coordinate: "all" };
      const playFilters = { card: false, coordinate: false };
      let owner = null,
        rows = new Map(),
        loading = null, qrRevision = 0, qrReady = false, qrOwnerClient = null, qrRetryTimer = null, qrFailures = 0,
        stream = null,
        scanToken = 0,
        targets = [],
        current = 0;
      const key = (t) => t.kind + ":" + t.id;
      const icon =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h3v3h3v3h-6zM12 3v3M3 12h6M12 9v6M18 12h3M12 18v3"/></svg>';

      const dialog = document.createElement("dialog");
      dialog.className = "private-qr-dialog";
      dialog.setAttribute("aria-label", "QRコード");
      dialog.innerHTML =
        '<button class="qr-close" aria-label="閉じる">×</button><div data-content></div>';
      document.body.append(dialog);
      const content = dialog.querySelector("[data-content]");
      const captureFooter = document.createElement("div");
      captureFooter.className = "qr-capture-footer";
      dialog.append(captureFooter);
      const compatibilityNote = document.createElement("p");
      compatibilityNote.className = "primagi-verse-qr-warning";
      compatibilityNote.setAttribute("role", "note");
      compatibilityNote.hidden = true;
      dialog.insertBefore(compatibilityNote, content);
      function updateCompatibilityNote(target) {
        compatibilityNote.textContent = window.CARD_PRIMAGI_VERSE_COMPAT.warning(target);
        compatibilityNote.hidden = !compatibilityNote.textContent;
      }
      dialog.querySelector(".qr-close").onclick = () => dialog.close();
      function stop() {
        scanToken++;
        if (stream) stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      dialog.addEventListener("close", () => {
        compatibilityNote.hidden = true;
        compatibilityNote.textContent = "";
        stop();
        captureFooter.replaceChildren();
      });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) { stop(); if (dialog.open) dialog.close(); }
      });
      window.addEventListener("pagehide", () => { stop(); if (dialog.open) dialog.close(); });
      function sync() {
        if (document.hidden) return;
        mountFilters();
        for (const b of document.querySelectorAll("[data-private-qr]")) {
          let t;
          try {
            t = JSON.parse(b.dataset.privateQr);
          } catch {
            continue;
          }
          const known = qrReady && owner === uid() && qrOwnerClient === db();
          const yes = known && rows.has(key(t));
          b.classList.toggle("is-registered", yes);
          if (!known && loading) b.setAttribute("aria-disabled","true");
          else b.removeAttribute("aria-disabled");
          b.dataset.qrStatus = known ? (yes ? "registered" : "unregistered") : loading ? "checking" : "unknown";
          const label = known ? (yes ? "QRコードを表示" : "QRコードを登録") : loading ? "QR登録状況を確認中" : "QR登録状況を再確認";
          b.setAttribute("aria-label", label);
          b.title = label;
          b.hidden = !uid();
        }
      }
      function scheduleQrRetry() {
        clearTimeout(qrRetryTimer);
        if (qrReady || !uid() || document.hidden || navigator.onLine===false) return;
        qrRetryTimer=setTimeout(()=>{if(!document.hidden && navigator.onLine!==false && !qrReady)void load().catch(()=>{});},Math.min(120000,15000*2**Math.max(0,qrFailures-1)));
      }
      async function load() {
        const u = uid(), client = db();
        if (u !== owner || client !== qrOwnerClient) {
          owner = u; qrOwnerClient=client; qrFailures=0; clearTimeout(qrRetryTimer);
          rows.clear(); qrRevision++; qrReady=false; loading=null;
          playFilters.card = playFilters.coordinate = window.CARD_OWNERSHIP_MODE?.current() === "play";
          filters.card = filters.coordinate = playFilters.card ? "yes" : "all";
        }
        sync();
        if (!u || !client) return false;
        if(document.hidden || navigator.onLine===false){qrReady=false;sync();return false;}
        if (loading?.user === u && loading.client === client) return loading.promise;
        const task = { user: u, client, revision:qrRevision, promise: null };
        clearTimeout(qrRetryTimer);
        loading = task; sync();
        const wasReady=qrReady;
        task.promise = (async () => {
          const all = [];
          const current = () => loading === task && uid() === u && db() === client && task.revision===qrRevision;
          for (let offset = 0; ; offset += 500) {
            if (!current()) return false;
            const r = await window.CARD_NETWORK.readResult(
              () => client.rpc("card_qr_list", { p_offset: offset }),
              current,
            );
            if (r.error) throw r.error;
            if (!Array.isArray(r.data)) throw Error("QR情報を読み込めませんでした");
            all.push(...r.data);
            if (r.data.length < 500) break;
          }
          if (!current()) return false;
          qrReady=true;qrFailures=0;
          rows = new Map(all.map((r) => [r.kind + ":" + r.target_id, r.payload]));
          return true;
        })().catch(e=>{if(loading===task){qrReady=false;qrFailures=Math.min(4,qrFailures+1);}throw e;}).finally(() => {
          if (loading === task) {
            loading = null; sync(); scheduleQrRetry();
            if(qrReady || wasReady)document.dispatchEvent(new Event("private-qr-changed"));
          }
        });
        return task.promise;
      }
      function invalidateQrRead(){qrRevision++;loading=null;qrReady=false;sync();}
      function knownWriteRejection(error){return Number(error?.status)>=400&&Number(error?.status)<500&&![408,429].includes(Number(error.status));}
      async function reconcileQrWrite(client,user,t,desired){
        if(uid()!==user||db()!==client)return false;
        try{
          const complete=await load();
          return complete===true&&uid()===user&&db()===client&&(desired===null?!rows.has(key(t)):rows.get(key(t))===desired);
        }catch{return false;}
      }
      function button(kind, id, name, group = [], family = "") {
        const t = { kind, id: String(id), name, group, family };
        const b = document.createElement("button");
        b.type = "button";
        b.className = "private-qr-button";
        b.dataset.privateQr = JSON.stringify(t);
        b.innerHTML = icon;
        b.dataset.qrStatus="checking";
        b.setAttribute("aria-label", "QR登録状況を確認中");
        return b.outerHTML;
      }
      const limitPolicy = window.CARD_QR_POLICY;
      const limitHelp = () =>
        '<details class="qr-limit-help"><summary><span>' +
        limitPolicy.heading +
        '</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary><div class="qr-limit-help-copy">' +
        limitPolicy.paragraphs +
        "</div></details>";
      const isLimitError = (error) => /上限/.test(error?.message || "");
      function showLimitReached(quota) {
        stop();
        captureFooter.replaceChildren();
        updateCompatibilityNote(null);
        const hasCounts =
          Number.isSafeInteger(quota?.count) &&
          Number.isSafeInteger(quota?.limit) &&
          quota.limit >= 0 &&
          quota.count >= quota.limit;
        const count = hasCounts
          ? '<div class="qr-limit-count"><span>登録済み <strong>' +
            quota.count.toLocaleString("ja-JP") +
            "</strong> 件</span><span>上限 " +
            quota.limit.toLocaleString("ja-JP") +
            " 件</span></div>"
          : "";
        content.innerHTML =
          '<section class="qr-limit-panel"><div class="qr-limit-intro" role="status">' +
          '<div class="qr-limit-title"><span class="qr-limit-icon">' +
          icon +
          "</span><div>" +
          '<span class="qr-limit-badge">空き枠なし</span><h2>QRコードの登録上限に達しました</h2></div></div>' +
          count +
          '<div class="qr-limit-bar" aria-hidden="true"></div></div>' +
          '<p class="qr-limit-next">新しく登録するには、しばらく使わないQRコードを削除してください。</p>' +
          '<button type="button" class="qr-limit-open-list" aria-haspopup="dialog">登録済みQRコード一覧を開く<span aria-hidden="true">→</span></button>' +
          limitHelp() +
          "</section>";
        content.querySelector(".qr-limit-open-list").onclick = () => {
          if (!uid()) return;
          dialog.close();
          openManager();
        };
      }
      function showError(error) {
        if (isLimitError(error)) showLimitReached();
        else message(err(error));
      }
      function message(s) {
        content.replaceChildren();
        const p = document.createElement("p");
        p.setAttribute("role", "status");
        p.textContent = s;
        content.append(p);
      }
      function err(e) {
        return /上限/.test(e?.message || "")
          ? "QRコードの登録上限に達しました。不要なQRコードを削除してください。"
          : window.CARD_ERROR.message(e);
      }
      function show(t) {
        targets = t.kind === "part" ? (t.group || []).filter((x) => rows.has(key(x))) : [t];
        if (!targets.length) targets = [t];
        current = Math.max(
          0,
          targets.findIndex((x) => key(x) === key(t)),
        );
        draw();
      }
      function appendCardCharacter(target) {
        if (target?.kind !== "card") return;
        const name = content.querySelector("[data-name]");
        if (!name) return;
        const label = document.createElement("p");
        label.className = "qr-card-character";
        label.style.cssText =
          "margin:6px 0 16px;font-size:.88rem;line-height:1.6;color:#706879;overflow-wrap:anywhere";
        label.textContent = "キャラ名：" + (host()?.cardCharacter?.(String(target.id)) || "未取得");
        name.insertAdjacentElement("afterend", label);
      }
      function draw() {
        updateCompatibilityNote(null);
        const t = targets[current],
          payload = rows.get(key(t));
        if (!payload) {
          dialog.close();
          return;
        }
        content.innerHTML =
          '<div data-code></div><p data-name></p><div class="qr-navigation"><button data-prev aria-label="前のQR">‹</button><span data-position></span><button data-next aria-label="次のQR">›</button></div><button data-delete>QRコードを削除</button><p role="status"></p>';
        const code = content.querySelector("[data-code]");
        try {
          const q = createStoredQr(payload, t.family === "primagi");
          code.innerHTML = q.createSvgTag({
            cellSize: 6,
            margin: 24,
            scalable: true,
          });
          code.querySelector("svg")?.setAttribute("aria-label", "登録したQRコード");
        } catch {
          code.textContent = "このQR情報は表示できません。削除して再登録してください。";
        }
        content.querySelector("[data-name]").textContent = t.name;
        appendCardCharacter(t);
        content.querySelector("[data-position]").textContent = current + 1 + " / " + targets.length;
        content.querySelector(".qr-navigation").hidden = targets.length < 2;
        const move = (d) => {
          current = (current + d + targets.length) % targets.length;
          draw();
        };
        content.querySelector("[data-prev]").onclick = () => move(-1);
        content.querySelector("[data-next]").onclick = () => move(1);
        let x;
        code.addEventListener("touchstart", (e) => (x = e.touches[0].clientX), {
          passive: true,
        });
        code.addEventListener(
          "touchend",
          (e) => {
            const d = e.changedTouches[0].clientX - x;
            if (Math.abs(d) > 50 && targets.length > 1) move(d < 0 ? 1 : -1);
          },
          { passive: true },
        );
        document.dispatchEvent(new CustomEvent("card-qr-shown", {detail:t}));
        content.querySelector("[data-delete]").onclick = async (e) => {
          const user=uid(),client=db(),ticket=scanToken;
          if(!user||owner!==user)return;
          const currentDialog=()=>uid()===user&&db()===client&&dialog.open&&ticket===scanToken;
          e.target.disabled=true;
          if(!qrReady){try{if(await load()!==true||!currentDialog()){e.target.disabled=false;return;}}catch(error){if(currentDialog()){content.querySelector("[role=status]").textContent=err(error);e.target.disabled=false;}return;}}
          invalidateQrRead();
          try {
            let confirmed=false;
            try{
              const r=await client.rpc("card_qr_delete",{p_kind:t.kind,p_target:t.id});
              if(r.error)throw {...r.error,status:r.status};
              confirmed=true;
            }catch(error){if(knownWriteRejection(error)){void load().catch(()=>{});throw error;}confirmed=await reconcileQrWrite(client,user,t,null);if(confirmed)window.CARD_DIAGNOSTICS?.saveOutcome?.(error,"saved");}
            if(uid()!==user||db()!==client)return;
            if(!confirmed)throw Error("削除結果を確認できません。登録状況を読み直してください。");
            invalidateQrRead();rows.delete(key(t));
            // A later read re-enables deletion for other targets.
            void load().catch(()=>{});
            sync();document.dispatchEvent(new Event("private-qr-changed"));
            if(!currentDialog())return;
            targets=targets.filter(x=>key(x)!==key(t));
            if(!targets.length)dialog.close();else{current=Math.min(current,targets.length-1);draw();}
          }catch(error){
            if(currentDialog()){content.querySelector("[role=status]").textContent=err(error);e.target.disabled=false;}
          }
        };
      }
      async function scan(t, onRead) {
        const u = uid(),
          token = ++scanToken;
        if (!u || !dialog.open || document.hidden) return;
        updateCompatibilityNote(onRead ? null : t);
        const c=db();
        const status=await window.CARD_NETWORK.readResult(()=>c.rpc("card_qr_status"),()=>uid()===u&&db()===c&&token===scanToken&&dialog.open);
        if (uid() !== u || token !== scanToken || !dialog.open || document.hidden) return;
        if (status.error) throw status.error;
        if (status.data?.limit != null && status.data.count >= status.data.limit) {
          showLimitReached(status.data);
          return;
        }
        if (!navigator.mediaDevices?.getUserMedia) {
          message(
            "カメラを使用できません。HTTPSで開き、カメラに対応したブラウザでお試しください。",
          );
          return;
        }
        content.innerHTML =
          '<p>QRコードを枠内に映してください</p><div class="qr-camera-frame"><video autoplay playsinline muted></video><span class="qr-camera-guide" aria-hidden="true"></span></div><p role="status"></p>';
        const video = content.querySelector("video");
        try {
          const incoming = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          });
          if (uid() !== u || token !== scanToken || !dialog.open || document.hidden) {
            incoming.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = incoming;
          video.srcObject = stream;
          await video.play();
          if (uid() !== u || token !== scanToken || !dialog.open || document.hidden) {
            if (stream === incoming) stop();
            else incoming.getTracks().forEach(track => track.stop());
            return;
          }
          const canvas = document.createElement("canvas"),
            ctx = canvas.getContext("2d", { willReadFrequently: true });
          let last = 0;
          const tick = async (time) => {
            if (token !== scanToken || !dialog.open) return;
            if (time - last < 160 || !video.videoWidth) {
              requestAnimationFrame(tick);
              return;
            }
            last = time;
            const scale = Math.min(1, 960 / video.videoWidth);
            canvas.width = video.videoWidth * scale;
            canvas.height = video.videoHeight * scale;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height),
              result = jsQR(pixels.data, canvas.width, canvas.height, {
                inversionAttempts: "attemptBoth",
              });
            const binaryScan =
              !onRead && t?.family === "primagi" && (t.kind === "coordinate" || t.kind === "part");
            if (binaryScan ? result?.binaryData?.length : result?.data) {
              captureFooter.replaceChildren();
              stop();
              const writeTicket=scanToken,writeClient=db();
              message("QRコードを保存しています…");
              try {
                if (uid() !== u) throw Error("ログイン");
                if (onRead) {
                  await onRead(result.data);
                  if(uid()===u&&db()===writeClient&&scanToken===writeTicket&&dialog.open)dialog.close();
                  return;
                }
                const payload = binaryScan ? encodePrimagiScan(result) : result.data;
                if (!payload) throw Error("このQRコードは保存できません");
                const c=writeClient;invalidateQrRead();
                let confirmed=false;
                try {
                  const r=await c.rpc("card_qr_save",{p_kind:t.kind,p_target:t.id,p_payload:payload});
                  if(r.error)throw {...r.error,status:r.status};
                  confirmed=true;
                }catch(error){if(knownWriteRejection(error)){void load().catch(()=>{});throw error;}confirmed=await reconcileQrWrite(c,u,t,payload);if(confirmed)window.CARD_DIAGNOSTICS?.saveOutcome?.(error,"saved");}
                if(uid()!==u||db()!==c)return;
                if(!confirmed)throw Error("保存結果を確認できません。登録状況を読み直してください。");
                invalidateQrRead();rows.set(key(t),payload);
                sync();document.dispatchEvent(new Event("private-qr-changed"));
                void load().catch(()=>{});
                if(dialog.open&&uid()===u&&scanToken===writeTicket)show(t);
              } catch (e) {
                if(uid()===u&&db()===writeClient&&scanToken===writeTicket&&dialog.open)showError(e);
              }
              return;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        } catch (e) {
          if (uid() !== u || token !== scanToken || !dialog.open) return;
          stop();
          message(
            e?.name === "NotAllowedError"
              ? "カメラの使用が許可されていません。ブラウザの設定をご確認ください。"
              : "カメラを起動できませんでした。他のアプリのカメラを閉じてお試しください。",
          );
        }
      }
      document.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-private-qr]");
        if (!b) return;
        e.preventDefault();
        const user=uid(),c=db();
        if (!user) return;
        if(b.dataset.qrStatus==="checking" && loading)return;
        const t = JSON.parse(b.dataset.privateQr);
        dialog.showModal();
        message("確認しています…");
        try {
          await ensureLibraries();
          if(await load()!==true||uid()!==user||db()!==c||!dialog.open)return;
          if (rows.has(key(t))) show(t);
          else await scan(t);
        } catch (error) {
          if(uid()===user&&db()===c&&dialog.open)showError(error);
        }
      });
      const resumeQr=()=>{if(uid()&&!qrReady&&!document.hidden&&navigator.onLine!==false)void load().catch(()=>{});};
      window.addEventListener("online",resumeQr);
      document.addEventListener("visibilitychange",resumeQr);
      window.addEventListener("pageshow",resumeQr);
      new MutationObserver(sync).observe(document.body, {
        childList: true,
        subtree: true,
      });
      window.CARD_PAGE_LIFECYCLE.watch(() => {
        if (owner !== uid() || qrOwnerClient !== db()) {
          stop();
          if (dialog.open) dialog.close();
          load().catch(() => {});
        }
      });
      function matches(kind, id, parts = []) {
        if (!uid() || !qrReady || owner !== uid() || qrOwnerClient !== db() || filters[kind] === "all") return true;
        const yes =
          owner === uid() &&
          (rows.has(kind + ":" + id) ||
            (kind === "coordinate" && parts.some((p) => rows.has("part:" + p))));
        return filters[kind] === "yes" ? yes : !yes;
      }
      function mountFilters() {
        for (const [kind, selector] of [
          ["card", "#filters"],
          ["coordinate", "#verse .verse-filter-grid"],
        ]) {
          for (const root of document.querySelectorAll(selector)) {
            let select = root.querySelector('[data-qr-filter="' + kind + '"]');
            let label = select?.closest("label");
            if (!select) {
              label = document.createElement("label");
              label.innerHTML =
                '<span class="filter-label">QRコード<button type="button" class="filter-clear" data-qr-clear="' +
                kind +
                '">解除</button></span><select data-qr-filter="' +
                kind +
                '"><option value="all">すべて</option><option value="yes">QR登録済み</option><option value="no">QR未登録</option></select>';
              select = label.querySelector("select");
              if (kind === "coordinate") label.id = "verse-qr-filter";
              root.append(label);
            }
            if (!label) continue;
            if (!select.id)
              select.id = kind === "coordinate" ? "verse-qr-select" : "card-qr-select";
            if (label.htmlFor !== select.id) label.htmlFor = select.id;
            const hidden = !uid();
            if (label.hidden !== hidden) label.hidden = hidden;
            const known=qrReady && owner===uid() && qrOwnerClient===db();
            const disabled=hidden || !known;
            if(select.disabled!==disabled)select.disabled=disabled;
            const allLabel=known?"すべて":loading?"QR確認中":"QR未確認";
            if(select.options[0].textContent!==allLabel)select.options[0].textContent=allLabel;
            const displayed=known?filters[kind]:"all";
            if(select.value!==displayed)select.value=displayed;
            label.title=known?"":"登録状況の確認が完了するまでQR絞り込みは適用されません。";
            select.onchange = () => {
              if (!uid() || !qrReady || owner!==uid() || qrOwnerClient!==db()) return;
              playFilters[kind] = false;
              filters[kind] = select.value;
              document.dispatchEvent(new Event("private-qr-changed"));
            };
            const clear = label.querySelector("[data-qr-clear],.filter-clear");
            if (clear) {
              const disabled = hidden || filters[kind] === "all";
              if (clear.disabled !== disabled) clear.disabled = disabled;
              clear.onclick = () => {
                playFilters[kind] = false;
                filters[kind] = "all";
                select.value = "all";
                document.dispatchEvent(new Event("private-qr-changed"));
              };
            }
          }
        }
      }
      document.addEventListener(
        "click",
        (e) => {
          if (e.target.closest("#reset")) {
            playFilters.card = false;
            filters.card = "all";
            for (const s of document.querySelectorAll("[data-qr-filter=card]")) s.value = "all";
            document.dispatchEvent(new Event("private-qr-changed"));
          }
        },
        true,
      );
      let remainingRequest = 0;
      const manager = document.createElement("dialog");
      manager.className = "qr-manager-dialog qr-account-manager";
      manager.id = "account-qr-dialog";
      manager.setAttribute("aria-labelledby", "qr-manager-title");
      manager.innerHTML =
        '<div class="qr-manager-heading"><h2 id="qr-manager-title">登録済みQRコード</h2><button type="button" data-close aria-label="閉じる">×</button></div><section class="qr-manager-summary" aria-label="QRコードの登録数と上限"></section><div class="qr-manager-filters"><label class="qr-manager-filter-field">シリーズ<select aria-label="QRコードのシリーズ絞り込み"><option value="all">すべて</option></select></label><span class="qr-manager-visible-count" aria-live="polite"></span></div><p data-status role="status" aria-live="polite"></p><div data-entries></div><div class="qr-manager-footer"><button type="button" data-delete-all disabled>一括削除</button>' +
        limitHelp() +
        "</div>";
      document.body.append(manager);
      manager.querySelector("[data-close]").onclick = () => manager.close();
      const confirmation = document.createElement("dialog");
      confirmation.className = "qr-manager-dialog qr-manager-confirm";
      confirmation.setAttribute("aria-labelledby", "qr-manager-confirm-title");
      confirmation.innerHTML =
        '<h2 id="qr-manager-confirm-title">QRコードを削除しますか？</h2><p data-description></p><p>削除後は再度QRコードの登録が必要です。</p><div class="qr-manager-confirm-actions"><button type="button" data-cancel>キャンセル</button><button type="button" data-confirm>削除する</button></div>';
      document.body.append(confirmation);
      let managedRows = [],
        managerOwner = null,
        managerRequest = 0,
        managing = false;
      function confirmRemoval(description) {
        if (confirmation.open) return Promise.resolve(false);
        confirmation.querySelector("[data-description]").textContent = description;
        confirmation.showModal();
        return new Promise((resolve) => {
          let yes = false;
          confirmation.addEventListener("close", () => resolve(yes), {
            once: true,
          });
          confirmation.querySelector("[data-cancel]").onclick = () => confirmation.close();
          confirmation.querySelector("[data-confirm]").onclick = () => {
            yes = true;
            confirmation.close();
          };
        });
      }
      const managerStatus = manager.querySelector("[data-status]");
      // The QR manager uses a separate information-only dialog. It never opens an
      // album screen or mounts ownership, favorite or trade controls.
      const information = document.createElement("dialog");
      information.className = "qr-information-dialog";
      information.setAttribute("aria-labelledby", "qr-information-title");
      information.innerHTML =
        '<div class="modal-top"><span data-code></span><button type="button" data-close aria-label="閉じる">×</button></div><h2 id="qr-information-title"></h2><p data-status role="status"></p><div data-body></div><div class="qr-information-actions"></div>';
      document.body.append(information);
      const informationTitle = information.querySelector("h2");
      const informationActions = information.querySelector(".qr-information-actions");
      function restoreInformationLayout() {
        information.querySelector(".modal-top").after(informationTitle);
        information.append(informationActions);
      }
      information.querySelector("[data-close]").onclick = () => information.close();
      let informationRequest = 0;
      let informationRow = null;
      information.addEventListener("close", () => {
        informationRequest++;
        informationRow = null;
        restoreInformationLayout();
        information.querySelector("[data-body]").replaceChildren();
        information.querySelector(".qr-information-actions").replaceChildren();
      });
      function openManagedQr(row) {
        if (uid() !== managerOwner || managing) return;
        return display(
          row.payload,
          row.name,
          () => removeManaged(row),
          row.kind !== "save" && row.series === "primagi",
          { kind: row.kind, id: row.target_id, series: row.series },
        );
      }
      function infoFields(entries) {
        const dl = document.createElement("dl");
        for (const [label, value] of entries) {
          const dt = document.createElement("dt"),
            dd = document.createElement("dd");
          dt.textContent = window.CARD_UI?.label(label) || label;
          const text =
            (Array.isArray(value) ? value : [value])
              .filter((v) => v !== null && v !== undefined && v !== "")
              .join(" ／ ") || "未取得";
          dd.textContent = window.CARD_UI?.value(label, text) || text;
          dl.append(dt, dd);
        }
        return dl;
      }
      function infoImage(url, label, placeholderSlot = null) {
        const frame = document.createElement("div");
        frame.className = "qr-information-image";
        const missing = () => {
          frame.replaceChildren();
          if (placeholderSlot !== null) {
            frame.innerHTML = window.CARD_UI.coordinatePlaceholder(placeholderSlot);
            return;
          }
          const p = document.createElement("span");
          p.textContent = "画像なし";
          frame.append(p);
        };
        let safe = "";
        try {
          const parsed = new URL(url, location.href);
          if (
            url &&
            (["https:", "http:"].includes(parsed.protocol) ||
              /^data:image\/(?:png|jpeg|webp|gif|svg\+xml)[;,]/i.test(url))
          )
            safe = parsed.href;
        } catch {}
        if (!safe) missing();
        else {
          const img = document.createElement("img");
          img.src = safe;
          img.alt = label;
          img.decoding = "async";
          img.onerror = missing;
          frame.append(img);
        }
        return frame;
      }
      async function informationData(row) {
        if (row.kind === "card") {
          const card = String(row.target_id).startsWith("aikatsu-all:")
            ? await window.CARD_ALL.resolve(row.target_id)
            : (await window.PUBLIC_CATALOG_CACHE.load())?.cards?.find(
                (c) => c.id === row.target_id,
              );
          if (!card) throw Error("カード情報を表示できません");
          return { card };
        }
        const family =
          row.series === "おねがい" ? "onegai" : row.series === "ひみつ" ? "himitsu" : row.series;
        if (!["onegai", "himitsu", "primagi"].includes(family))
          throw Error("コーデデータを確認できませんでした。");
        const data = await window.CARD_VERSE_CATALOG.load(db(), { family });
        const part =
          row.kind === "part"
            ? data.parts.find((p) => String(p.id) === String(row.target_id))
            : null;
        const coordinate =
          row.kind === "coordinate"
            ? data.coordinates.find((c) => c.id === row.target_id)
            : data.coordinates.find((c) =>
                c.part_ids.some((id) => String(id) === String(row.target_id)),
              );
        if (!coordinate && !part) throw Error("コーデデータを確認できませんでした。");
        return { coordinate, part, family, parts: data.parts };
      }
      async function openInformation(row) {
        const user = uid();
        if (!user || user !== managerOwner || managing || !managerReady) return;
        informationRow = row;
        const request = ++informationRequest;
        const current = () =>
          user === uid() &&
          user === managerOwner &&
          request === informationRequest &&
          information.open;
        restoreInformationLayout();
        const title = informationTitle,
          status = information.querySelector("[data-status]"),
          body = information.querySelector("[data-body]");
        title.textContent = row.name;
        information.querySelector("[data-code]").textContent = "";
        body.replaceChildren();
        status.textContent = "情報を読み込んでいます…";
        const qr = document.createElement("button");
        qr.type = "button";
        qr.className = "private-qr-button is-registered";
        qr.innerHTML = icon;
        qr.setAttribute("aria-label", row.name + "のQRコードを表示");
        qr.onclick = () => {
          if (current()) openManagedQr(row);
        };
        information.querySelector(".qr-information-actions").replaceChildren(qr);
        if (!information.open) information.showModal();
        try {
          const data = await informationData(row);
          if (!current()) return;
          information.dataset.theme =
            data.card?.game === "aikatsu"
              ? "aikatsu"
              : data.family === "primagi"
                ? "primagi"
                : "aipri";
          const layout = document.createElement("div");
          layout.className = "qr-information-layout";
          if (data.card) {
            const c = data.card;
            const info = host().cardInformation(c);
            title.textContent = info.name;
            information.querySelector("[data-code]").textContent = c.code || "コード未取得";
            const viewer = document.createElement("div");
            viewer.className = "qr-information-viewer";
            const picture = document.createElement("div");
            viewer.append(picture);
            const sides = document.createElement("div");
            sides.className = "modal-side-switch";
            sides.setAttribute("role", "group");
            sides.setAttribute("aria-label", "表裏を切り替える");
            const buttons = ["表面", "裏面"].map((label, index) => {
              const button = document.createElement("button");
              button.type = "button";
              button.textContent = label;
              button.disabled = index === 1 && !c.back;
              button.onclick = () => {
                picture.replaceChildren(
                  infoImage(index ? c.back : c.front, info.name + " " + label),
                );
                sides.dataset.side = String(index);
                buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
              };
              return button;
            });
            sides.append(...buttons);
            viewer.append(sides);
            buttons[0].click();
            layout.classList.add("modal-body", "is-card");
            const details = document.createElement("div");
            details.className = "modal-info";
            const rarity = document.createElement("span");
            rarity.className = "pill";
            rarity.textContent = info.rarity;
            details.append(rarity, title, infoFields(info.fields), informationActions);
            layout.append(viewer, details);
          } else {
            const c = data.coordinate,
              selectedPart = data.part;
            const relevant = selectedPart
              ? [selectedPart]
              : (c?.part_ids || [])
                  .map((id) => data.parts.find((p) => p.id === id))
                  .filter(Boolean);
            title.textContent = selectedPart
              ? (c?.name || selectedPart.metadata?.name || "コーデ名未取得") +
                " ／ " +
                selectedPart.slot
              : c.name;
            information.querySelector("[data-code]").textContent = selectedPart
              ? (selectedPart.codes || []).join(" ／ ")
              : c.code || "コード未取得";
            const fields = [
              [
                "作品",
                {
                  onegai: "おねがいアイプリバース",
                  himitsu: "ひみつのアイプリバース",
                  primagi: "ワッチャプリマジ！",
                }[data.family],
              ],
              ["レアリティ", selectedPart?.metadata?.rarity || c?.rarity],
              [
                "入手方法",
                (c?.appearances || []).map((a) => [a.series, a.group].filter(Boolean).join(" ／ ")),
              ],
            ];
            if (c?._visibility?.image)
              fields.push([
                "画像の公開予定",
                c._visibility.until
                  ? new Intl.DateTimeFormat("ja-JP", {
                      timeZone: "Asia/Tokyo",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    }).format(new Date(c._visibility.until))
                  : "未定",
              ]);
            // Parts already carry their own picture. A second hero picture repeats
            // the selected part (and often the first part of a full coordinate).
            if (relevant.length) {
              layout.classList.add("is-coordinate");
              layout.append(infoFields(fields));
            } else {
              layout.append(
                infoImage(
                  window.CARD_PRIMAGI?.verseImage(c?.image || c?.thumbnail) || "",
                  title.textContent,
                  "full",
                ),
                infoFields(fields),
              );
            }
            const parts = document.createElement("div");
            parts.className = "qr-information-parts";
            for (const p of relevant) {
              const item = document.createElement("article");
              item.append(
                infoImage(window.CARD_PRIMAGI?.verseImage(p.image) || "", p.slot, p.slot || "part"),
              );
              const heading = document.createElement("h3");
              heading.textContent = p.slot;
              item.append(heading);
              item.append(
                infoFields([
                  [
                    "コーデ名",
                    c?.name === "公開準備中のコーデ" ? c.name : p.metadata?.name || c?.name,
                  ],
                  ["コード", p.codes],
                  [data.family === "primagi" ? "ワッチャ" : "バズパワー", p.buzz],
                ]),
              );
              parts.append(item);
            }
            layout.append(informationActions, parts);
          }
          body.replaceChildren(layout);
          status.textContent = "";
        } catch (error) {
          if (current()) status.textContent = window.CARD_ERROR.message(error);
        }
      }
      document.addEventListener("card-visibility-updated", () => {
        if (information.open && informationRow) void openInformation(informationRow);
      });
      let quotaFlight = null;
      function quotaStatus() {
        const user = uid(), client = db();
        if (quotaFlight?.user === user && quotaFlight.client === client) return quotaFlight.promise;
        const flight = { user, client, promise: null };
        flight.promise = (async () => {
          const result = await window.CARD_NETWORK.readResult(()=>client.rpc("card_qr_status"),()=>uid()===user&&db()===client);
          if (result.error) throw result.error;
          const value = result.data;
          if (
            !value ||
            !Number.isSafeInteger(value.count) ||
            value.count < 0 ||
            (value.limit !== null && (!Number.isSafeInteger(value.limit) || value.limit < 0))
          )
            throw Error("QR情報を確認できません");
          return value;
        })().finally(() => {
          if (quotaFlight === flight) quotaFlight = null;
        });
        quotaFlight = flight;
        return flight.promise;
      }
      function quotaMeter(value) {
        const meter = document.createElement("span");
        meter.className = "qr-quota-meter";
        const fill = document.createElement("span");
        if (value.limit === null) {
          meter.classList.add("is-unlimited");
          meter.setAttribute("role", "img");
          meter.setAttribute("aria-label", value.count + "件登録中・上限なし");
        } else {
          const width = value.limit
            ? Math.min(100, (value.count / value.limit) * 100)
            : value.count
              ? 100
              : 0;
          fill.style.width = width + "%";
          meter.setAttribute("role", "progressbar");
          meter.setAttribute("aria-label", "QRコードの登録使用量");
          meter.setAttribute("aria-valuemin", "0");
          meter.setAttribute("aria-valuemax", String(Math.max(1, value.limit)));
          meter.setAttribute(
            "aria-valuenow",
            String(Math.min(value.count, Math.max(1, value.limit))),
          );
          meter.setAttribute("aria-valuetext", value.count + "件登録中・上限" + value.limit + "件");
          meter.classList.toggle("is-full", value.count >= value.limit);
        }
        meter.append(fill);
        return meter;
      }
      let managerQuotaRequest = 0;
      async function refreshManagerQuota(user, request, quiet = false) {
        const quotaRequest = ++managerQuotaRequest;
        const root = manager.querySelector(".qr-manager-summary");
        if (!root.querySelector(".qr-quota-meter")) root.textContent = "登録数を確認しています…";
        try {
          const value = await quotaStatus();
          if (
            user !== uid() ||
            user !== managerOwner ||
            request !== managerRequest ||
            quotaRequest !== managerQuotaRequest ||
            !manager.open
          )
            return;
          const expanded = root.querySelector(".qr-manager-quota-details")?.open || false;
          root.replaceChildren();root.removeAttribute("title");
          const n = (v) => v.toLocaleString("ja-JP");
          const heading = document.createElement("p");
          heading.className = "qr-quota-heading";
          const total = document.createElement("span");
          total.append("登録数 ");
          const quantity = document.createElement("strong");
          quantity.textContent = n(value.count);
          total.append(quantity, value.limit === null ? "件 ／ 上限なし" : " / " + n(value.limit) + "件");
          const remaining = document.createElement("span");
          remaining.textContent = value.limit === null ? "残り 上限なし" : "残り " + n(Math.max(0, value.limit - value.count)) + "件";
          heading.append(total, remaining);
          root.append(heading, quotaMeter(value));
          const disclosure = document.createElement("details");
          disclosure.className = "qr-manager-quota-details";
          disclosure.open = expanded;
          const summary = document.createElement("summary");
          summary.textContent = "登録数の内訳";
          disclosure.append(summary);
          const details = document.createElement("dl");
          const count = (test) => managedRows.filter(test).length;
          const entries = [
            ["カード", count((r) => r.kind === "card")],
            ["フルコーデ", count((r) => r.kind === "coordinate")],
            ["パーツ", count((r) => r.kind === "part")],
            ["セーブコード", count((r) => r.kind === "save" && r.series !== "friend")],
            ["フレカ", count((r) => r.kind === "save" && r.series === "friend")],
          ];
          for (const [label, amount] of entries) {
            const dt = document.createElement("dt"),
              dd = document.createElement("dd");
            dt.textContent = label;
            dd.textContent = typeof amount === "number" ? n(amount) + "件" : amount;
            details.append(dt, dd);
          }
          disclosure.append(details);
          root.append(disclosure);
          if (value.limit !== null && value.count > value.limit) {
            const note = document.createElement("p");
            note.textContent =
              "上限を" +
              n(value.count - value.limit) +
              "件超えています。登録済みのQRコードは保持されますが、新しく追加することはできません。";
            root.append(note);
          }
        } catch (error) {
          if (user === uid() && request === managerRequest && quotaRequest === managerQuotaRequest && manager.open)
            {if(root.querySelector(".qr-quota-meter")){root.title="最新の登録数を確認できません。";const note=document.createElement("small");note.textContent="最新の登録数を確認できません。";root.querySelector("[data-quota-stale]")?.remove();note.dataset.quotaStale="";root.append(note);}else root.textContent=window.CARD_ERROR.message(error);}
        }
      }
      async function removeManaged(row) {
        const user = uid(), c=db();
        if (!user || user !== managerOwner || managing || !managerReady) return false;
        if (!(await confirmRemoval(row.name)) || uid() !== user || db()!==c || !managerReady) return false;
        managing = true;invalidateQrRead();
        try {
          const result =
            row.kind === "save"
              ? await c.rpc("card_save_code_delete", { p_id: row.target_id })
              : await c.rpc("card_qr_delete", {
                  p_kind: row.kind,
                  p_target: row.target_id,
                });
          if (result.error) throw result.error;
          if (uid() !== user || db()!==c) return false;
          const node = [...manager.querySelectorAll("[data-motion-row]")].find(n => n.dataset.motionRow === row.kind + ":" + row.target_id);
          const restoreRow = await window.CARD_UI_MOTION?.depart(node, true);
          try {
            if (uid() !== user || db()!==c) return false;
            await load();
            await reloadManager();
          } finally { restoreRow?.(); }
          return true;
        } catch(error) {
          if(uid()!==user||db()!==c)return false;
          invalidateQrRead();
          // Never resend a deletion whose response was lost.
          const ok=await reloadManager();
          if(ok===true&&!managedRows.some(r=>r.kind===row.kind&&String(r.target_id)===String(row.target_id))){
            void load().catch(()=>{});return true;
          }
          throw error;
        } finally {
          managing = false;
        }
      }
      let managerFilter = "all", managerReady=false;
      function tagKey(row) {
        if (row.kind === "save")
          return row.series === "friend"
            ? "friend"
            : row.series === "aikatsu"
              ? "aikatsu-save"
              : row.series === "primagi"
                ? "primagi-save"
                : "aipri-save";
        const family =
          row.series === "おねがい" ? "onegai" : row.series === "ひみつ" ? "himitsu" : row.series;
        return row.kind === "coordinate" || row.kind === "part" ? family + "-verse" : family;
      }
      const tagLabels = {
        aikatsu: "アイカツ",
        "aikatsu-all": "アイカツALL",
        onegai: "おねがい",
        himitsu: "ひみつ",
        aipri: "アイプリ",
        "onegai-verse": "おねがいV",
        "himitsu-verse": "ひみつV",
        "primagi-verse": "プリマジ",
        "aipri-verse": "アイプリV",
        "aikatsu-save": "アイカツセーブ",
        "aipri-save": "アイプリセーブ",
        "primagi-save": "プリマジセーブ",
        friend: "フレカ",
      };
      function renderManager() {
        const root = manager.querySelector("[data-entries]");
        root.replaceChildren();
        const available = [...new Set(managedRows.map(tagKey))];
        if (managerFilter !== "all" && !available.includes(managerFilter)) managerFilter = "all";
        const select = manager.querySelector(".qr-manager-filter-field select");
        const values = ["all", ...available];
        if (Array.from(select.options, option => option.value).join("\0") !== values.join("\0")) {
          select.replaceChildren(...values.map(value => new Option(value === "all" ? "すべて" : tagLabels[value] || "未取得", value, false, value === managerFilter)));
        }
        select.value = managerFilter;
        select.onchange = () => {
          managerFilter = select.value;
          renderManager();
        };
        window.CARD_SELECTS?.refresh(manager);
        const visibleRows = managedRows.filter(
          (row) => managerFilter === "all" || tagKey(row) === managerFilter,
        );
        manager.querySelector(".qr-manager-visible-count").textContent = visibleRows.length.toLocaleString("ja-JP") + "件";
        for (const row of visibleRows) {
          const item = document.createElement("div");
          item.className = "qr-manager-row";
          item.dataset.motionRow = row.kind + ":" + row.target_id;
          const text = document.createElement(row.kind === "save" ? "span" : "button");
          text.textContent = row.name;
          text.title = row.name;
          if (row.kind !== "save") {
            text.type = "button";
            text.className = "qr-manager-name";
            text.setAttribute("aria-haspopup", "dialog");
            text.setAttribute("aria-label", row.name + "の情報を表示");
            text.onclick = () => {
              void openInformation(row);
            };
          }
          const qr = document.createElement("button");
          qr.type = "button";
          qr.className = "private-qr-button is-registered";
          qr.innerHTML = icon;
          qr.setAttribute("aria-label", row.name + "のQRコードを表示");
          qr.onclick = () => openManagedQr(row);

          const del = document.createElement("button");
          del.type = "button";
          del.className = "qr-manager-delete";
          del.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg>';
          del.setAttribute("aria-label", row.name + "のQRコードを削除");
          del.onclick = async () => {
            del.disabled = true;
            try {
              await removeManaged(row);
            } catch (e) {
              if (uid() === managerOwner) managerStatus.textContent = err(e);
            } finally {
              del.disabled = false;
            }
          };
          const tag = document.createElement("small");
          tag.className = "qr-manager-tag";
          const series = tagKey(row);
          tag.textContent = tagLabels[series] || "シリーズ未取得";
          tag.dataset.series = series;
          const label = document.createElement("div");
          label.className = "qr-manager-label";
          label.append(tag, text);
          const actions = document.createElement("div");
          actions.className = "qr-manager-row-actions";
          actions.append(qr, del);
          item.append(label, actions);
          root.append(item);
        }
        if (!visibleRows.length) {
          const empty = document.createElement("p");
          empty.className = "qr-manager-empty";
          empty.textContent = managerFilter === "all" ? "QRコードはまだ登録されていません。" : "このシリーズのQRコードはありません。";
          root.append(empty);
        }
        manager.querySelector("[data-delete-all]").disabled = !managerReady || !managedRows.some(
          (r) => r.kind !== "save",
        );
      }
      async function reloadManager() {
        const user = uid(),
          request = ++managerRequest;
        if (!user || !manager.open) return false;
        const c=db(),current=()=>uid()===user&&db()===c&&request===managerRequest&&manager.open;
        managerReady=false;
        managerStatus.textContent = "読み込んでいます…";
        manager.querySelector("[data-delete-all]").disabled = true;
        try {
          const all = [];
          for (let offset = 0; ; offset += 500) {
            const r=await window.CARD_NETWORK.readResult(()=>c.rpc("card_qr_registered_list",{p_offset:offset}),current);
            if (r.error || !Array.isArray(r.data)) throw r.error || Error();
            all.push(...r.data);
            if(!current())return false;
            if (r.data.length < 500) break;
          }
          if(!current())return false;
          const resolved = window.CARD_ALL ? await window.CARD_ALL.enrichQrRows(all) : all;
          if(!current())return false;
          managerOwner = user;managerReady=true;
          managedRows = resolved.map((row) => {
            if (row.kind !== "card" || !window.CARD_VISIBILITY?.mask) return row;
            const masked = window.CARD_VISIBILITY.mask([{ id: row.target_id, name: row.name }])[0];
            return { ...row, name: masked?.name || "カード（非公開）" };
          });
          renderManager();
          if (
            information.open &&
            informationRow &&
            !managedRows.some(
              (row) =>
                row.kind === informationRow.kind &&
                String(row.target_id) === String(informationRow.target_id),
            )
          )
            information.close();
          void refreshManagerQuota(user, request);
          managerStatus.textContent = "";
          return true;
        } catch (e) {
          if (current()) {
            managerReady=false;
            if(managerOwner!==user){managedRows=[];managerOwner=null;manager.querySelector("[data-entries]").replaceChildren();}
            managerStatus.textContent = "最新の登録状況を確認できません。表示内容は前回取得時のものです。";
            manager.querySelector("[data-delete-all]").disabled=true;
          }
          return false;
        }
      }
      manager.addEventListener("close", () => {
        if (information.open) information.close();
        manager.querySelector(".qr-manager-summary").replaceChildren();
        managerRequest++;
        managerFilter = "all";managerReady=false;
        managedRows = [];
        managerOwner = null;
        manager.querySelector("[data-entries]").replaceChildren();
      });
      manager.querySelector("[data-delete-all]").onclick = async (event) => {
        const user = uid(),c=db();
        if (!user || user !== managerOwner || managing || !managerReady) return;
        if (
          !(await confirmRemoval(
            "セーブコード・フレカを除く、すべての登録済みQRコードを削除します。絞り込みに関係なく削除します。所持記録・セーブコード・フレカは残ります。",
          )) ||
          uid() !== user || db()!==c
        )
          return;
        managing = true;invalidateQrRead();
        event.target.disabled = true;
        try {
          const result = await c.rpc("card_qr_delete_all");
          if (result.error) throw result.error;
          if (uid() !== user || db()!==c) return;
          await load();
          await reloadManager();
          managerStatus.textContent = "セーブコード・フレカを除くQRコードを削除しました。";
        } catch (e) {
          if(uid()===user&&db()===c){
            invalidateQrRead();const ok=await reloadManager();
            if(uid()===user&&db()===c)managerStatus.textContent=ok===true&&!managedRows.some(r=>r.kind!=="save")?"削除済みであることを確認しました。":"削除結果を確認できません。再取得してから操作してください。";
            void load().catch(()=>{});
          }
        } finally {
          managing = false;
          if (uid() === managerOwner) renderManager();
        }
      };
      function openManager() {
        window.CARD_MENU_MOTION?.bind(manager, "account-qr-open", manager.querySelector(".qr-manager-heading"), manager.querySelector("h2"), manager.querySelector("[data-close]"));
        const user = uid();
        if (!user) return;
        if (information.open) information.close();
        if (manager.open) {
          manager.querySelector("[data-close]").focus();
          void reloadManager();
          return;
        }
        managerUser = user;
        managerOwner = null;
        managedRows = [];
        renderManager();
        manager.querySelector(".qr-manager-summary").textContent = "登録数を確認しています…";
        manager.showModal();
        void reloadManager();
      }
      function mountRemaining() {
        const settings = document.getElementById("account-settings-dialog");
        if (!settings || settings.querySelector("[data-qr-remaining]")) return;
        const account = settings.querySelector(".account-quota");
        if (!account) return;
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.qrRemaining = "";
        button.id = "account-qr-open";
        button.className = "qr-remaining-row";
        button.setAttribute("aria-haspopup", "dialog");
        button.textContent = "QRコード登録数　確認中…";
        button.onclick = openManager;
        account.prepend(button);
        if (settings.open) refreshRemaining();
      }
      async function refreshRemaining(quiet = false) {
        if (document.hidden) return;
        const settings = document.getElementById("account-settings-dialog"),
          p = settings?.querySelector("[data-qr-remaining]");
        if (!p || !settings.open) return;
        const user = uid(),
          request = ++remainingRequest;
        p.disabled = !user;
        if (!user) {
          p.textContent = "QRコード登録数　ログインしてください";
          return;
        }
        if (!p.querySelector(".qr-quota-meter")) p.textContent = "QRコード登録数　確認中…";
        try {
          const value = await quotaStatus();
          if (request !== remainingRequest || user !== uid() || !settings.open) return;
          const n = (number) => number.toLocaleString("ja-JP");
          p.replaceChildren();
          const heading = document.createElement("span");
          heading.className = "qr-quota-heading";
          const label = document.createElement("span"),
            amount = document.createElement("strong");
          label.textContent = "QRコード登録数";
          amount.textContent =
            n(value.count) +
            (value.limit === null ? "件・上限なし" : " ／ " + n(value.limit) + "件");
          heading.append(label, amount);
          const hint = document.createElement("small");
          hint.textContent = value.limit === null ? "上限なし" : "あと" + n(Math.max(0, value.limit - value.count)) + "件登録できます";
          const footer = document.createElement("span");
          footer.className = "account-quota-footer";
          const action = document.createElement("span");
          action.className = "account-quota-link";
          action.textContent = "登録一覧を見る";
          footer.append(hint, action);
          p.append(heading, quotaMeter(value), footer);
        } catch (error) {
          if (request === remainingRequest && user === uid() && settings.open){
            if(p.querySelector(".qr-quota-meter")){p.querySelector("[data-quota-stale]")?.remove();const note=document.createElement("small");note.dataset.quotaStale="";note.textContent="最新の登録数を確認できません。";p.append(note);}
            else p.textContent="QRコード登録数　"+err(error);
          }
        }
      }

      // Account limits can change on another device without any local QR edit.
      // Read only while a quota surface is visible; share the in-flight RPC above.
      let lastQuotaResume = -Infinity;
      function refreshVisibleQuota() {
        if (document.hidden || !uid() || navigator.onLine === false || host()?.maintenance()) return;
        const settings = document.getElementById("account-settings-dialog");
        if (settings?.open) void refreshRemaining(true);
        if (manager.open && managerOwner === uid())
          void refreshManagerQuota(managerOwner, managerRequest, true);
      }
      function resumeQuota() {
        if (document.hidden || Date.now() - lastQuotaResume < 1000) return;
        lastQuotaResume = Date.now();
        refreshVisibleQuota();
      }
      window.CARD_PAGE_LIFECYCLE.repeat(refreshVisibleQuota, 30000);
      document.addEventListener("visibilitychange", resumeQuota);
      window.addEventListener("focus", resumeQuota);
      window.addEventListener("online", resumeQuota);

      new MutationObserver((records) => {
        mountRemaining();
        if (
          records.some((r) => r.type === "attributes" && r.target.id === "account-settings-dialog")
        )
          refreshRemaining();
      }).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["open"],
      });
      document.addEventListener("private-qr-changed", () => {
        refreshRemaining();
        if (manager.open) reloadManager();
      });
      let managerUser = uid();
      window.CARD_PAGE_LIFECYCLE.watch(() => {
        if (managerUser === uid()) return;
        managerUser = uid();
        quotaFlight = null;
        if (information.open) information.close();
        remainingRequest++;
        managerRequest++;
        managerFilter = "all";managerReady=false;
        managedRows = [];
        managerOwner = null;
        manager.querySelector("[data-entries]").replaceChildren();
        if (confirmation.open) confirmation.close();
        if (manager.open) manager.close();
        refreshRemaining();
      });
      mountRemaining();
      function badge(kind, id, parts = []) {
        const partIds = parts.map(p => String(p && typeof p === "object" ? p.id : p));
        if (!uid() || owner !== uid() || !(rows.has(kind + ":" + id) ||
            (kind === "coordinate" && partIds.some(p => rows.has("part:" + p))))) return "";
        const tag = document.createElement("span");
        tag.className = "private-qr-tag";
        tag.dataset.listQr = JSON.stringify({kind, id: String(id), parts});
        tag.setAttribute("aria-label", "QRコードを表示");
        tag.title = "QRコードを表示";
        tag.setAttribute("role", "button");
        tag.tabIndex = 0;
        tag.innerHTML = icon;
        return tag.outerHTML;
      }
      document.addEventListener("keydown", e => {
        const tag = e.target.closest?.("[data-list-qr]");
        if (!tag || !["Enter", " "].includes(e.key)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        tag.click();
      }, true);
      // A badge inside an image button can be retargeted to the parent
      // button by touch browsers. Hit-test its original bounds as a fallback.
      function listQrHit(e) {
        const direct = e.target.closest?.("[data-list-qr]");
        if (direct) return direct;
        const article = e.target.closest?.("#cards .card, #all-cards .card, #verse-cards .verse-card");
        if (!article || !e.detail) return null;
        for (const tag of article.querySelectorAll("[data-list-qr]")) {
          const rect = tag.getBoundingClientRect();
          if (rect.width && rect.height && e.clientX >= rect.left && e.clientX <= rect.right &&
              e.clientY >= rect.top && e.clientY <= rect.bottom) return tag;
        }
        return null;
      }
      async function openListQr(button) {
        const user = uid();
        if (!user || owner !== user || dialog.open) return;
        let t;
        try { t = JSON.parse(button.dataset.listQr); } catch { return; }
        const article = button.closest(".card, .verse-card");
        const name = article?.querySelector(".card-name, .verse-card-detail strong")?.textContent || "QRコード";
        const family = document.body.classList.contains("game-primagi") ? "primagi" : "";
        try {
          dialog.showModal();
          message("QRコードを準備しています…");
          await ensureQREncoder();
          if (uid() !== user || owner !== user || !dialog.open) return;
          const group = t.kind === "coordinate"
            ? [{kind:"coordinate",id:t.id,name:name+" ／ フルコーデ",family}, ...(t.parts || []).map(p=>{
                const id = p && typeof p === "object" ? p.id : p;
                const slot = p && typeof p === "object" ? String(p.name || "").trim() : "";
                return {kind:"part",id:String(id),name:name+" ／ "+(slot || "未分類"),family};
              })]
            : [{kind:"card",id:t.id,name,family}];
          targets = group.filter(x => rows.has(key(x)));
          current = 0;
          if (!targets.length) { message("登録済みのQRコードが見つかりませんでした"); return; }
          draw();
        } catch (error) { if (uid() === user && dialog.open) showError(error); }
      }
      window.addEventListener("click", e => {
        const tag = listQrHit(e);
        if (!tag) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        void openListQr(tag);
      }, true);
      function entry(kind) {
        return uid() && filters[kind] !== "all"
          ? {
              key: "qr",
              label: "QRコード",
              value: filters[kind] === "yes" ? "登録済み" : "未登録",
            }
          : null;
      }
      function clear(kind) {
        filters[kind] = "all";
        for (const select of document.querySelectorAll('[data-qr-filter="' + kind + '"]'))
          select.value = "all";
      }
      async function capture(onRead, options = {}) {
        updateCompatibilityNote(null);
        const user = uid();
        if (!user) throw Error("ログインしてください");
        dialog.showModal();
        message("カメラを準備しています…");
        const operation = ++scanToken;
        captureFooter.replaceChildren();
        if (options.allowManualURL === true) {
          const fallback = document.createElement("button");
          fallback.type = "button";
          fallback.className = "qr-manual-link";
          fallback.textContent = "読み取れない場合はこちら";
          captureFooter.append(fallback);
          fallback.onclick = () => {
            if (uid() !== user || !dialog.open) return;
            stop();
            captureFooter.replaceChildren();
            content.innerHTML =
              '<h2>読み取り内容を直接入力</h2><p>QRコードに含まれる文字列を入力してください。</p><form class="qr-manual-form"><label>登録する内容（300文字以内）<textarea name="payload" rows="3" maxlength="600" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="英数字・記号などをそのまま入力"></textarea></label><p role="status" aria-live="polite"></p><button type="submit">登録する</button></form>';
            const form = content.querySelector("form"),
              input = form.elements.payload;
            let saving = false;
            form.onsubmit = async (event) => {
              event.preventDefault();
              if (saving || uid() !== user || !dialog.open) return;
              const payload = input.value,
                status = form.querySelector('[role="status"]');
              if (!payload.length) {
                status.textContent = "登録する内容を入力してください。";
                input.focus();
                return;
              }
              if (Array.from(payload).length > 300) {
                status.textContent = "300文字以内で入力してください。";
                input.focus();
                return;
              }
              saving = true;
              const button = form.querySelector('[type="submit"]');
              button.disabled = true;
              status.textContent = "登録しています…";
              try {
                await onRead(payload);
                if (uid() === user && dialog.open) dialog.close();
              } catch (error) {
                if (uid() === user && dialog.open && form.isConnected) {
                  if (isLimitError(error)) showLimitReached();
                  else status.textContent = err(error);
                }
              } finally {
                saving = false;
                button.disabled = false;
              }
            };
            input.focus();
          };
        }
        const closed = new Promise((resolve) =>
          dialog.addEventListener("close", resolve, { once: true }),
        );
        const prepare = (async () => {
          try {
            await load();
            if (uid() === user && operation === scanToken && dialog.open) {
              await ensureLibraries();
              if (uid() === user && operation === scanToken && dialog.open)
                await scan(null, onRead);
            }
          } catch (e) {
            if (
              uid() === user &&
              (scanToken === operation || scanToken === operation + 1) &&
              dialog.open
            )
              showError(e);
          }
        })();
        await Promise.race([prepare, closed]);
        await closed;
      }
      async function display(payload, title, onDelete, allowBinary = false, target = null) {
        updateCompatibilityNote(null);
        const user = uid();
        if (!user) return;
        dialog.showModal();
        message("QRコードを準備しています…");
        try {
          if (target?.kind !== "preview") await load();
          await ensureQREncoder();
          if (uid() !== user || !dialog.open) return;
          content.innerHTML = "<div data-code></div><p data-name></p>";
          const q = createStoredQr(payload, allowBinary);
          content.querySelector("[data-code]").innerHTML = q.createSvgTag({
            cellSize: 6,
            margin: 24,
            scalable: true,
          });
          content.querySelector("[data-name]").textContent = title;
          if (target?.kind === "preview") {
            const character = document.createElement("p");character.className="qr-card-character";character.textContent="サンプルキャラクター";content.append(character);
            const note=document.createElement("p");note.className="settings-qr-preview-note";note.textContent="表示確認用です。ゲームには使用できません。";content.append(note);
          } else appendCardCharacter(target);
          document.dispatchEvent(new CustomEvent("card-qr-shown", {detail:target}));
          if (onDelete) {
            const b = document.createElement("button");
            b.dataset.delete = "";
            b.textContent = "削除";
            b.onclick = async () => {
              b.disabled = true;
              try {
                const removed = await onDelete();
                if (removed !== false) dialog.close();
                else b.disabled = false;
              } catch (e) {
                showError(e);
              }
            };
            content.append(b);
          }
        } catch (e) {
          showError(e);
        }
      }
      function registeredOnly(){
        if(!uid())return false;
        playFilters.card=playFilters.coordinate=true;
        filters.card=filters.coordinate='yes';
        mountFilters();
        document.dispatchEvent(new Event('private-qr-changed'));
        return true;
      }
      document.addEventListener('card-play-mode-ended', () => {
        let changed = false;
        for (const kind of ['card', 'coordinate']) {
          if (playFilters[kind]) { filters[kind] = 'all'; changed = true; }
          playFilters[kind] = false;
        }
        if (changed) {
          mountFilters();
          document.dispatchEvent(new Event('private-qr-changed'));
        }
      });
      window.CARD_QR = {
        tryOpenFromCard(trigger) {
          const article = trigger.closest(".card,.verse-card,.verse-coordinate"), badge = article?.querySelector("[data-list-qr]");
          if (!badge || !uid() || owner !== uid()) return false;
          let target; try { target=JSON.parse(badge.dataset.listQr); } catch { return false; }
          const found = rows.has(key(target)) || (target.parts || []).some(id => rows.has(key({kind:"part",id:String(id)})));
          if (!found) return false; void openListQr(badge); return true;
        },
        registeredOnly,
        openRegistered(row) { if (!uid()) return; managerOwner = uid(); return openManagedQr(row); },
        button,
        load,
        sync,
        matches,
        mountFilters,
        badge,
        entry,
        clear,
        capture,
        display,
        icon,
      };
    })();

    // 個別上限の変更通知：公開お知らせと分けて本人分だけ取得。
    (() => {
      let owner = null,
        token = 0,
        loading = false,
        last = 0;
      const host = () => window.CARD_VERSE_HOST;
      async function refresh(force = false) {
        const user = host()?.session()?.user?.id;
        let box = document.getElementById("album-qr-limit-notices");
        if (user !== owner) {
          owner = user;
          token++;
          loading = false;
          last = 0;
          box?.replaceChildren();
          if (box) {
            box.dataset.noticeOwner = user || "";
            delete box.dataset.newsState;
          }
        }
        if (!user || document.hidden || navigator.onLine === false ||
            host()?.maintenance() || document.getElementById("selection")?.hidden) return;
        const anchor = document.getElementById("album-contact-replies");
        if (!anchor) return;
        if (!box) {
          box = document.createElement("div");
          box.id = "album-qr-limit-notices";
          box.dataset.noticeOwner = user;
          anchor.before(box);
        }
        if (loading || (!force && Date.now() - last < 60000)) return;
        loading = true;
        last = Date.now();
        box.dataset.newsState = "loading";
        const request = ++token;
        try {
          const client = host().client();
          const current = () => request === token && user === host()?.session()?.user?.id && client === host()?.client() && !host()?.maintenance();
          const r = await window.CARD_NETWORK.readResult(() => client.from("card_qr_limit_notices")
            .select("id,title,body,created_at").eq("recipient_id",user)
            .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(5),current);
          if (!current()) return;
          if (r.error) throw r.error;
          const all = r.data || [];
          box.replaceChildren();
          for (const row of all) {
            const item = document.createElement("details");
            item.className = "album-news-item";
            const summary = document.createElement("summary"),
              time = document.createElement("time"),
              title = document.createElement("span"),
              body = document.createElement("p");
            time.dateTime = row.created_at;
            time.textContent = new Date(row.created_at).toLocaleDateString("ja-JP", {
              timeZone: "Asia/Tokyo",
            });
            const tag = document.createElement("small");
            tag.className = "contact-reply-tag qr-limit-notice-tag";
            tag.textContent = "通知";
            title.append(tag, document.createTextNode(row.title));
            body.textContent = row.body;
            body.style.whiteSpace = "pre-wrap";
            const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            arrow.setAttribute("viewBox", "0 0 20 20");
            arrow.setAttribute("aria-hidden", "true");
            const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            path.setAttribute("d", "m6 8 4 4 4-4");
            arrow.append(path);
            summary.append(time, title, arrow);
            item.append(summary, body);
            box.append(item);
          }
          box.dataset.newsState = "ready";
        } catch {
          if (request === token && user === host()?.session()?.user?.id)
            box.dataset.newsState = "error";
        } finally {
          if (request === token) loading = false;
        }
      }
      window.addEventListener("online", () => refresh(true));
      window.CARD_PAGE_LIFECYCLE.repeat(() => refresh(), 60000);
      window.CARD_PAGE_LIFECYCLE.watch(() => refresh());
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refresh();
      });
    })();

    // お知らせ・返信・個別通知を合わせて、最新5件だけを初期表示する。
    (() => {
      let owner,
        expanded = false,
        scheduled = false,
        output = null,
        renderRetryAt = 0,
        renderTimer = null;
      const user = () => window.CARD_VERSE_HOST?.session?.()?.user?.id;
      const sources = () =>
        ["album-qr-limit-notices", "album-contact-replies", "album-notices"]
          .map((id) => document.getElementById(id))
          .filter(Boolean);
      function loaders() {
        return sources()
          .filter(
            (source) => source.id === "album-notices" || source.dataset.noticeOwner === user(),
          )
          .flatMap((source) => [...source.querySelectorAll("button.album-news-history")])
          .filter(
            (button) =>
              !button.hidden &&
              !button.disabled &&
              button.getAttribute("aria-expanded") !== "true",
          );
      }
      function schedule() {
        if (document.hidden || scheduled) return;
        scheduled = true;
        // Batch source-only mutations, and back off if rendering fails.
        renderTimer = setTimeout(() => {
          renderTimer = null;
          scheduled = false;
          if (document.hidden) return;
          try {
            render();
            renderRetryAt = 0;
          } catch (error) {
            renderRetryAt = Date.now() + 5000;
            window.CARD_DIAGNOSTICS?.report(error, {operation:"asset_qr_tools_js_l0_c0",stage:"runtime"});
          }
        }, Math.max(50, renderRetryAt - Date.now()));
      }
      function render() {
        const current = user();
        if (current !== owner) {
          owner = current;
          expanded = false;
          const list = output?.querySelector("[data-notice-items]");
          if (list) {
            list.replaceChildren();
            delete list.dataset.signature;
          }
        }
        if (output && output.hidden !== !current) output.hidden = !current;
        const anchor = document.getElementById("album-notices");
        const section = anchor?.closest(".album-news-box");
        if (!section || !current) return;
        if (output?.parentElement !== section ||
            !output.querySelector("[data-notice-items]") ||
            !output.querySelector("[data-notice-status]") ||
            !output.querySelector("[data-notice-toggle]") ||
            !output.querySelector("[data-notice-more]")) {
          output?.remove();
          output = document.createElement("div");
          output.id = "album-combined-notices";
          const list = document.createElement("div");
          list.dataset.noticeItems = "";
          list.id = "album-combined-notice-history";
          const status = document.createElement("p");
          status.className = "album-news-empty";
          status.dataset.noticeStatus = "";
          status.setAttribute("role", "status");
          const more = document.createElement("button");
          more.type = "button";
          more.className = "album-news-history";
          more.dataset.noticeMore = "";
          more.textContent = "返信をさらに読み込む";
          const toggle = document.createElement("button");
          toggle.type = "button";
          toggle.className = "album-news-history";
          toggle.dataset.noticeToggle = "";
          toggle.setAttribute("aria-controls", "album-combined-notice-history");
          for (const button of [more, toggle])
            button.style.cssText =
              "display:block;margin:10px 0 0 auto;padding:4px 0;border:0;background:transparent;color:var(--accent);font:inherit;font-size:11px;line-height:1.6;box-shadow:none";
          more.onclick = () => {
            for (const button of loaders()) button.click();
            schedule();
          };
          toggle.onclick = () => {
            expanded = !expanded;
            if (expanded) {
              const initial = document.querySelector(
                '#album-notices > button[aria-expanded="false"]',
              );
              if (initial && !initial.disabled) initial.click();
            }
            schedule();
          };
          output.append(list, status, more, toggle);
          const heading = section.querySelector("h2");
          if (heading) heading.after(output);
          else section.prepend(output);
        }
        const feeds = sources();
        for (const source of feeds) if (!source.hidden) source.hidden = true;
        const currentFeeds = feeds.filter(
          (source) => source.id === "album-notices" || source.dataset.noticeOwner === current,
        );
        const nodes = currentFeeds.flatMap((source) => [...source.querySelectorAll(".album-news-item")]);
        nodes.sort(
          (a, b) =>
            (Date.parse(b.querySelector("time")?.dateTime) || 0) -
            (Date.parse(a.querySelector("time")?.dateTime) || 0),
        );
        const list = output.querySelector("[data-notice-items]");
        const key = (node) => (node.querySelector("time")?.dateTime || "") + "|" + node.textContent;
        const opens = new Set([...list.querySelectorAll("details[open]")].map(key));
        const signature = nodes.map((node) => node.outerHTML).join("");
        if (list.dataset.signature !== signature) {
          list.dataset.signature = signature;
          list.replaceChildren(
            ...nodes.map((node) => {
              const clone = node.cloneNode(true);
              clone.open = opens.has(key(node));
              return clone;
            }),
          );
        }
        [...list.children].forEach((node, index) => {
          node.hidden = index >= 5 && !expanded;
        });
        const pendingLoaders = loaders();
        const hasHistoryPage = !!section.querySelector('[data-history-kind="notice"]');
        const retryReplies = pendingLoaders.some(
          (button) => button.closest("#album-contact-replies")?.dataset.newsState === "error",
        );
        const toggle = output.querySelector("[data-notice-toggle]"),
          more = output.querySelector("[data-notice-more]");
        toggle.hidden = hasHistoryPage || list.children.length <= 5 && !pendingLoaders.some(
          (button) => button.closest("#album-contact-replies")?.dataset.newsState !== "error",
        );
        toggle.style.display = toggle.hidden ? "none" : "block";
        toggle.setAttribute("aria-expanded", String(expanded));
        toggle.textContent = expanded ? "折りたたむ" : "お知らせをさらに表示";
        more.hidden = !retryReplies && (hasHistoryPage || !expanded || pendingLoaders.length === 0);
        more.style.display = more.hidden ? "none" : "block";
        more.textContent = retryReplies ? "返信を再読み込み" : "返信をさらに読み込む";
        const status = output.querySelector("[data-notice-status]");
        const errors = currentFeeds.filter((source) => source.dataset.newsState === "error");
        const message = errors.length
          ? "一部のお知らせを読み込めませんでした。"
          : !nodes.length && currentFeeds.length === 3 &&
              currentFeeds.every((source) => source.dataset.newsState === "ready")
            ? "現在、掲載情報はありません"
            : "";
        if (status.textContent !== message) status.textContent = message;
        status.hidden = !message;
      }
      const feedSelector = "#album-qr-limit-notices,#album-contact-replies,#album-notices";
      const inFeed = node => !!(node?.nodeType === 1 ? node : node?.parentElement)?.closest?.(feedSelector);
      const containsFeed = node => node?.nodeType === 1 &&
        (node.matches(feedSelector) || !!node.querySelector(feedSelector) || node === output || !!(output && node.contains(output)));
      new MutationObserver((records) => {
        if (records.some(record => {
          if (output?.contains(record.target)) return false;
          if (inFeed(record.target)) return true;
          return record.type === "childList" &&
            [...record.addedNodes, ...record.removedNodes].some(containsFeed);
        })) schedule();
      }).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["hidden", "disabled", "aria-expanded", "data-news-state", "data-notice-owner"],
      });
      // Immediately conceal the old account's notification list when identity changes.
      document.addEventListener("card-album-session-changed", () => {
        let current;
        try { current = user(); } catch {}
        if (current !== owner && output) {
          output.hidden = true;
          const list = output.querySelector("[data-notice-items]");
          if (list) { list.replaceChildren(); delete list.dataset.signature; }
        }
        clearTimeout(renderTimer);
        renderTimer = null;
        scheduled = false;
        renderRetryAt = 0;
        schedule();
      });
      window.CARD_PAGE_LIFECYCLE.watch(schedule);
      schedule();
    })();
  };

  modules["save-codes.js"] = function (sourceURL) {
    (() => {
      "use strict";
      const host = () => window.CARD_VERSE_HOST,
        db = () => host()?.client(),
        uid = () => host()?.session()?.user?.id;
      const series = {
        aikatsu: "アイカツ！アンコール",
        aipri: "アイプリ",
        primagi: "プリマジ",
        friend: "フレカ",
      };
      const button = document.createElement("button");
      button.id = "save-codes-open";
      button.type = "button";
      button.className = "text-button save-codes-open";
      button.innerHTML = window.CARD_QR.icon + "<span>セーブ・フレカ</span>";
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-controls", "save-codes-dialog");
      button.hidden = true;
      let owner = uid(),
        request = 0,
        rows = [],
        rowsOwner = null,
        busy = false;
      const list = document.createElement("dialog");
      list.className = "save-codes-dialog";
      list.id = "save-codes-dialog";
      list.setAttribute("aria-labelledby", "save-codes-title");
      list.innerHTML =
        '<div class="save-codes-heading"><h2 id="save-codes-title">セーブ・フレカ</h2><button type="button" data-close aria-label="閉じる">×</button></div><div class="save-codes-toolbar"><p>セーブコード・フレンドカードを管理</p><button type="button" class="primary" data-new>新規登録</button></div><p data-status role="status" aria-live="polite"></p><div data-list></div>';
      document.body.append(list);
      let selectedType = "aikatsu";
      const tabs = document.createElement("div");
      tabs.className = "save-type-tabs";
      tabs.setAttribute("role", "group");
      tabs.setAttribute("aria-label", "種別で絞り込み");
      for (const [value, label] of [
        ["aikatsu", "アイカツ"],
        ["aipri", "アイプリ"],
        ["primagi", "プリマジ"],
        ["friend", "フレカ"],
      ]) {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.dataset.saveType = value;
        tab.textContent = label;
        tab.onclick = () => {
          selectedType = value;
          render();
        };
        tabs.append(tab);
      }
      list.querySelector(".save-codes-heading").after(tabs);

      const formDialog = document.createElement("dialog");
      formDialog.className = "save-codes-dialog save-codes-editor";
      formDialog.setAttribute("aria-labelledby", "save-code-add-title");
      formDialog.innerHTML =
        '<div class="save-codes-heading"><h2 id="save-code-add-title">セーブ・フレカを登録</h2><button type="button" data-close aria-label="閉じる">×</button></div><form><label>種別<select name="series"><option value="aikatsu">アイカツ！アンコール</option><option value="aipri">アイプリ</option><option value="primagi">ワッチャプリマジ！</option><option value="friend">フレンドカード</option></select></label><label>マイキャラネーム<input name="character_name" maxlength="40" required autocomplete="off"></label><label data-manual hidden>ID（任意）<input name="display_id" maxlength="200" autocomplete="off" placeholder="わかる場合だけ入力"></label><label data-birthday hidden>マイキャラの誕生日（任意）<span class="save-birthday-fields"><select name="birth_month" aria-label="誕生月"><option value="">月</option></select><select name="birth_day" aria-label="誕生日の日"><option value="">日</option></select></span></label><label data-memo hidden>メモ（任意）<textarea name="memo" maxlength="1000" rows="3" placeholder="自由にメモを入力できます"></textarea></label><p data-help>アイカツはQRコードの読み取り結果をIDとして表示します。</p><section class="save-qr-consent" aria-label="QR登録規約への同意"><button type="button" class="save-qr-terms-link" data-qr-terms-open aria-haspopup="dialog" aria-controls="save-qr-terms-dialog">QRコード登録規約</button><label class="save-qr-consent-check"><input type="checkbox" name="qr_terms_consent" required><span>QRコード登録規約に同意する</span></label></section><p role="status" data-status aria-live="polite"></p><button type="submit" class="primary" disabled>QRコードを読み取る</button></form>';
      document.body.append(formDialog);
      const termsDialog = document.createElement("dialog");
      termsDialog.id = "save-qr-terms-dialog";
      termsDialog.className = "save-codes-dialog save-qr-terms-dialog";
      termsDialog.setAttribute("aria-labelledby", "save-qr-terms-title");
      termsDialog.innerHTML =
        '<div class="save-codes-heading"><h2 id="save-qr-terms-title">QRコード登録規約</h2><button type="button" data-close aria-label="閉じる">×</button></div><div class="save-qr-terms-body"><p>最終改定日：2026年12月4日</p><h3>第1条（登録できる情報）</h3><p>ご自身が所有するセーブカード、または持ち主から登録の許可を得たフレンドカードのQRコードを登録してください。読み取り内容を直接入力する場合も同様です。</p><h3>第2条（禁止事項）</h3><p>持ち主の許可のない登録、なりすまし、不正に入手した情報の登録は禁止します。また、登録情報の無断公開・配布・販売や、不正利用を禁止します。</p><h3>第3条（登録情報の保存）</h3><p>QRコードの読み取り結果と、マイキャラネーム・ID・誕生日・メモなどの登録情報は、暗号化して保存します。撮影した画像は保存しません。登録したQRコードは、登録したアカウントからのみ表示できます。</p><h3>第4条（情報の取り扱い）</h3><p>QRコードには、ゲームのデータやマイキャラに関する大切な情報が含まれる場合があります。画面の共有やスクリーンショットによる情報の流出にご注意ください。</p><p>不正利用がご心配な方は、誕生日などの任意項目を空欄のまま登録してください。また、パスワードや連絡先など、登録に不要な個人情報は入力しないでください。</p><h3>第5条（登録上限と削除）</h3><p>登録件数は、カード・コーデなどのQRコードと共通の上限に含まれます。上限が現在の登録件数を下回っても、登録済みの情報を自動で削除することはありません。登録件数が上限未満になるまで、新しい登録はできません。不要になった情報は、ご自身で削除できます。</p><h4>' +
        window.CARD_QR_POLICY.heading +
        "</h4>" +
        window.CARD_QR_POLICY.paragraphs +
        "<h3>第6条（ご利用にあたって）</h3><p>本機能はQR情報を保管・表示するための補助機能です。ゲーム公式のサービスや、ゲームデータのバックアップ機能ではありません。元のカードは大切に保管してください。登録したQRコードのゲーム機などでの読み取りや動作を保証するものではありません。</p><p>以上の内容を確認し、同意したうえで登録してください。</p></div>";
      document.body.append(termsDialog);
      formDialog.querySelector("[data-qr-terms-open]").onclick = () => {
        if (!termsDialog.open) {
          termsDialog.showModal();
          termsDialog.scrollTop = 0;
        }
      };
      formDialog.addEventListener("close", () => {
        if (termsDialog.open) termsDialog.close();
      });
      const form = formDialog.querySelector("form"),
        f = form.elements,
        status = list.querySelector("[data-status]");
      for (const modal of [list, formDialog, termsDialog])
        modal.querySelector("[data-close]").onclick = () => modal.close();
      function place() {
        const anchor = document.getElementById("menu-toggle");
        if (anchor && anchor.previousElementSibling !== button) anchor.before(button);
      }
      function sync() {
        if (document.hidden) return;
        place();
        const show =
          !!uid() && !document.getElementById("selection")?.hidden && !host()?.maintenance();
        if (button.hidden === show) button.hidden = !show;
        const old = document.getElementById("verse-mobile-route");
        if (show && old && !old.hidden) old.hidden = true;
      }
      function error(e) {
        return /上限/.test(e?.message || "")
          ? "QRコードの登録上限に達しました。不要なQRコードを削除してください。"
          : window.CARD_ERROR.message(e);
      }
      async function reload() {
        const u = uid(),
          version = ++request;
        if(rowsOwner!==u){rows=[];rowsOwner=null;list.querySelector("[data-list]").replaceChildren();}
        status.textContent = "読み込んでいます…";
        if (!u) return false;
        const c=db(),current=()=>uid()===u&&db()===c&&version===request;
        try {
          const all = [];
          for (let offset = 0; ; offset += 500) {
            const r=await window.CARD_NETWORK.readResult(()=>c.rpc("card_save_code_list",{p_offset:offset}),current);
            if (r.error) throw r.error;
            if (!Array.isArray(r.data)) throw Error("登録情報を読み込めませんでした");
            if(!current())return false;
            all.push(...r.data);
            if (r.data.length < 500) break;
          }
          if(!current())return false;
          rowsOwner = u;
          rows = all;
          status.textContent = "";
          render();return true;
        } catch (e) {
          if(current())status.textContent="最新の登録情報を読み込めませんでした。再度お試しください。";
          return false;
        }
      }
      async function copy(value, button) {
        if (!uid() || uid() !== rowsOwner || !value) return;
        try {
          await navigator.clipboard.writeText(value);
          window.CARD_UI_MOTION?.copied(button);
          status.textContent = "IDをコピーしました。";
        } catch {
          status.textContent = "コピーできませんでした。IDを長押ししてコピーしてください。";
        }
      }
      async function remove(row) {
        const u = uid(),c=db();
        if (!u || u !== rowsOwner || busy) throw Error("ログインしてください");
        busy = true;
        try {
          try{const r=await c.rpc("card_save_code_delete",{p_id:row.id});if(r.error)throw r.error;}catch(e){if(uid()!==u||db()!==c)return;if(await reload()!==true||rows.some(x=>String(x.id)===String(row.id)))throw Error("削除結果を確認できません。登録状況をご確認ください。");}
          if (uid() !== u || db()!==c) return;
          const node = [...list.querySelectorAll("[data-motion-row]")].find(n => n.dataset.motionRow === String(row.id));
          await window.CARD_UI_MOTION?.depart(node, true);
          if (uid() !== u || db()!==c) return;
          rows = rows.filter((x) => x.id !== row.id);
          render();
          document.dispatchEvent(new Event("private-qr-changed"));
        } finally {
          busy = false;
        }
      }
      const confirm = document.createElement("dialog");
      confirm.className = "save-codes-dialog save-code-confirm";
      confirm.setAttribute("aria-labelledby", "save-code-delete-title");
      confirm.innerHTML =
        '<div class="save-confirm-symbol" aria-hidden="true">×</div><h2 id="save-code-delete-title">登録したQRコードを削除しますか？</h2><p data-name></p><p class="save-confirm-note">削除後は再度QRコードの読み取りが必要です。</p><div class="save-confirm-actions"><button data-cancel type="button">キャンセル</button><button data-confirm type="button">削除する</button></div>';
      document.body.append(confirm);
      function confirmDelete(row) {
        if (confirm.open || uid() !== rowsOwner) return Promise.resolve(false);
        confirm.querySelector("[data-name]").textContent = row.character_name;
        confirm.showModal();
        return new Promise((resolve) => {
          let yes = false;
          const onClose = () => {
            confirm.removeEventListener("close", onClose);
            resolve(yes);
          };
          confirm.addEventListener("close", onClose);
          confirm.querySelector("[data-cancel]").onclick = () => confirm.close();
          confirm.querySelector("[data-confirm]").onclick = () => {
            yes = true;
            confirm.close();
          };
        });
      }
      function normalizedType(value) {
        return value === "primagi"
          ? "primagi"
          : value === "friend"
            ? "friend"
            : value === "aikatsu"
              ? "aikatsu"
              : "aipri";
      }
      function render() {
        const root = list.querySelector("[data-list]");
        root.replaceChildren();
        tabs.style.setProperty(
          "--save-type-index",
          ["aikatsu", "aipri", "primagi", "friend"].indexOf(selectedType),
        );
        for (const tab of tabs.children)
          tab.setAttribute("aria-pressed", String(tab.dataset.saveType === selectedType));
        if (!rows.some((row) => normalizedType(row.series) === selectedType)) {
          const p = document.createElement("p");
          p.className = "save-codes-empty";
          p.textContent = "この種別のQRコードはまだ登録されていません。";
          root.append(p);
          return;
        }
        for (const [key, label] of Object.entries(series).filter(([key]) => key === selectedType)) {
          const items = rows.filter((r) => normalizedType(r.series) === key);
          if (!items.length) continue;
          const section = document.createElement("section");
          section.className = "save-code-group";
          const h = document.createElement("h3");
          h.textContent = label;

          for (const row of items) {
            const article = document.createElement("article");
            article.className = "save-code-row";
            article.dataset.motionRow = String(row.id);
            const top = document.createElement("div");
            top.className = "save-code-line";
            const tag = document.createElement("span");
            tag.className = "save-code-series";
            tag.dataset.series = key;
            tag.textContent =
              key === "friend"
                ? "フレカ"
                : key === "aikatsu"
                  ? "アイカツ"
                  : key === "primagi"
                    ? "プリマジ"
                    : "アイプリ";
            const name = document.createElement("strong");
            name.textContent = row.character_name;
            const qr = document.createElement("button");
            const preferred = document.createElement("button");
            preferred.type = "button";
            preferred.textContent = "優先";
            preferred.className = "play-priority";
            preferred.title = "優先して開くQRに設定（アカウントに保存）";
            preferred.setAttribute("aria-pressed", String(!!window.CARD_PLAY_MODE?.isDefault({series:row.series,id:row.id})));
            preferred.dataset.playDefaultSeries = row.series;
            preferred.dataset.playDefaultId = String(row.id);
            preferred.onclick = () => { if (uid() === rowsOwner) window.CARD_PLAY_MODE?.setDefault({kind:"save",id:String(row.id),series:row.series}); };
            qr.type = "button";
            qr.className = "private-qr-button is-registered";
            qr.innerHTML = window.CARD_QR.icon;
            qr.setAttribute("aria-label", row.character_name + "のQRコードを表示");
            qr.onclick = () => {
              if (uid() !== rowsOwner) return;
              window.CARD_QR.display(row.payload, row.character_name, async () => {
                if (!(await confirmDelete(row))) return false;
                await remove(row);
                return true;
              }, false, {kind:"save",id:String(row.id),series:row.series});
            };
            const del = document.createElement("button");
            del.type = "button";
            del.className = "save-code-delete";
            del.textContent = "削除";
            del.onclick = async () => {
              del.disabled = true;
              try {
                if (await confirmDelete(row)) await remove(row);
              } catch (e) {
                status.textContent = error(e);
              } finally {
                del.disabled = false;
              }
            };
            top.append(tag, name, qr, preferred, del);
            const id = ["aikatsu", "primagi"].includes(key) ? row.payload : row.display_id;
            const idButton = document.createElement("button");
            idButton.type = "button";
            idButton.className = "save-code-id";
            idButton.textContent = id ? "ID：" + id : "ID：未登録";
            idButton.disabled = !id;
            idButton.title = id ? "タップしてコピー" : "";
            idButton.onclick = () => copy(id, idButton);
            article.append(top);
            if (key === "friend") {
              const memo = document.createElement("p");
              memo.className = "save-code-memo";
              memo.textContent = row.memo || "メモ：未登録";
              article.append(memo);
            } else article.append(idButton);
            if (key === "aipri") {
              const birthday = document.createElement("button");
              birthday.type = "button";
              birthday.className = "save-code-birthday";
              birthday.textContent = row.birthday
                ? "誕生日：" +
                  Number(row.birthday.slice(0, 2)) +
                  "月" +
                  Number(row.birthday.slice(3)) +
                  "日"
                : "誕生日を設定";
              birthday.setAttribute("aria-label", row.character_name + "の誕生日を変更");
              birthday.onclick = () => editBirthday(row);
              article.append(birthday);
            }
            section.append(article);
          }
          root.append(section);
        }
      }
      button.onclick = () => {
        if (!uid()) return;
        list.showModal();
        document.dispatchEvent(new Event("card-qr-priorities-needed"));
        reload();
      };
      list.querySelector("[data-new]").onclick = () => {
        form.reset();
        form.querySelector("[type=submit]").disabled = true;
        f.birth_day.setCustomValidity("");
        f.series.value = selectedType;
        f.series.dispatchEvent(new Event("change"));
        formDialog.querySelector("[data-status]").textContent = "";
        formDialog.showModal();
      };
      f.series.onchange = () => {
        const type = f.series.value;
        f.birth_day.setCustomValidity("");
        form.querySelector("[data-manual]").hidden = type !== "aipri";
        form.querySelector("[data-birthday]").hidden = type !== "aipri";
        form.querySelector("[data-memo]").hidden = type !== "friend";
        form.querySelector("[data-help]").textContent =
          type === "friend"
            ? "フレンドカードのQRコードを読み取って登録します。"
            : ["aikatsu", "primagi"].includes(type)
              ? "アイカツ・プリマジはQRコードの読み取り結果をそのまま表示します。"
              : "アイプリのIDは任意です。QRの読み取り結果からIDを推測・変換しません。";
      };
      f.qr_terms_consent.onchange = () => {
        form.querySelector("[type=submit]").disabled = busy || !f.qr_terms_consent.checked;
      };
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (busy || !uid() || !f.qr_terms_consent.checked || !form.reportValidity()) return;
        const u = uid(), c=db(),
          name = f.character_name.value.trim();
        if (!name || (f.series.value === "aipri" && !validBirthday(f))) return;
        const details = {
          p_series: f.series.value,
          p_name: name,
          p_display_id: f.series.value === "aipri" ? f.display_id.value.trim() : "",
          p_memo: f.series.value === "friend" ? f.memo.value.trim() : "",
          p_birthday: f.series.value === "aipri" ? readBirthday(f) : null,
        };
        busy = true;
        const submit = form.querySelector("[type=submit]");
        submit.disabled = true;
        let saved = false, uncertainAdd=false;
        try {
          await window.CARD_QR.capture(
            async (payload) => {
              if (uid() !== u||db()!==c) throw Error("ログインしてください");
              if(uncertainAdd)throw Error("保存結果が未確認です。この画面を閉じ、登録一覧をご確認ください。");
              if (!f.qr_terms_consent.checked) throw Error("QRコード登録規約への同意が必要です");
              let r;
              try{r=await c.rpc("card_save_code_add",{...details,p_payload:payload});}catch(e){r={error:e,status:0};}
              if(r.error){
                if(r.status>=400&&r.status<500&&![408,429].includes(r.status))throw r.error;
                uncertainAdd=true;await reload();
                throw Error("保存結果を確認できません。この画面を閉じ、重複登録を避けるため一覧をご確認ください。");
              }
              saved = true;
              document.dispatchEvent(new Event("private-qr-changed"));
            },
            { allowManualURL: true },
          );
          if (saved && uid() === u && db()===c) {
            window.CARD_UI_MOTION?.expectRows(list.querySelector("[data-list]"), rows.map(row => String(row.id)));
            selectedType = details.p_series;
            formDialog.close();
            await reload();
          }
        } catch (e) {
          formDialog.querySelector("[data-status]").textContent = error(e);
        } finally {
          busy = false;
          submit.disabled = !f.qr_terms_consent.checked;
        }
      };

      function setupBirthday(form) {
        const fields = form.elements;
        for (const [field, count] of [
          [fields.birth_month, 12],
          [fields.birth_day, 31],
        ]) {
          for (let n = 1; n <= count; n++) field.add(new Option(String(n), String(n)));
          field.onchange = () => fields.birth_day.setCustomValidity("");
        }
      }
      function readBirthday(fields) {
        return fields.birth_month.value && fields.birth_day.value
          ? fields.birth_month.value.padStart(2, "0") +
              "-" +
              fields.birth_day.value.padStart(2, "0")
          : null;
      }
      function validBirthday(fields) {
        const m = Number(fields.birth_month.value),
          d = Number(fields.birth_day.value);
        const valid = (!m && !d) || (m && d && new Date(2000, m - 1, d).getMonth() === m - 1);
        fields.birth_day.setCustomValidity(valid ? "" : "誕生日の月日を確認してください。");
        if (!valid) fields.birth_day.reportValidity();
        return !!valid;
      }
      setupBirthday(form);
      const birthdayDialog = document.createElement("dialog");
      birthdayDialog.className = "save-codes-dialog save-codes-editor";
      birthdayDialog.setAttribute("aria-labelledby", "save-birthday-title");
      birthdayDialog.innerHTML =
        '<div class="save-codes-heading"><h2 id="save-birthday-title">マイキャラの誕生日</h2><button type="button" data-close aria-label="閉じる">×</button></div><form><p data-name></p><label>誕生日（任意）<span class="save-birthday-fields"><select name="birth_month" aria-label="誕生月"><option value="">月</option></select><select name="birth_day" aria-label="誕生日の日"><option value="">日</option></select></span></label><p data-status role="status"></p><button type="submit" class="primary">保存</button></form>';
      document.body.append(birthdayDialog);
      const birthdayForm = birthdayDialog.querySelector("form");
      setupBirthday(birthdayForm);
      let editing = null;
      birthdayDialog.querySelector("[data-close]").onclick = () => birthdayDialog.close();
      birthdayDialog.addEventListener("close", () => {
        editing = null;
        birthdayForm.reset();
      });
      function editBirthday(row) {
        if (uid() !== rowsOwner || busy) return;
        editing = row;
        birthdayForm.reset();
        birthdayForm.elements.birth_day.setCustomValidity("");
        birthdayForm.elements.birth_month.value = row.birthday
          ? String(Number(row.birthday.slice(0, 2)))
          : "";
        birthdayForm.elements.birth_day.value = row.birthday
          ? String(Number(row.birthday.slice(3)))
          : "";
        birthdayForm.querySelector("[data-name]").textContent = row.character_name;
        birthdayForm.querySelector("[data-status]").textContent = "";
        birthdayDialog.showModal();
      }
      birthdayForm.onsubmit = async (event) => {
        event.preventDefault();
        if (busy || !editing || uid() !== rowsOwner || !validBirthday(birthdayForm.elements))
          return;
        const row = editing,
          u = uid(), c=db(),
          birthday = readBirthday(birthdayForm.elements);
        busy = true;
        const submit = birthdayForm.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
          const result = await c.rpc("card_save_code_birthday", {
            p_id: row.id,
            p_birthday: birthday,
          });
          if (result.error) throw result.error;
          if (uid() !== u || db()!==c || editing !== row) return;
          row.birthday = birthday;
          render();
          birthdayDialog.close();
        } catch (e) {
          if(uid()===u&&db()===c){const ok=await reload();if(ok&&rows.some(x=>String(x.id)===String(row.id)&&(x.birthday||null)===birthday)){birthdayDialog.close();}else{birthdayForm.querySelector("[data-status]").textContent="保存結果を確認できません。登録状況をご確認ください。";}}
        } finally {
          busy = false;
          submit.disabled = false;
        }
      };

      new MutationObserver(sync).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden"],
      });
      window.addEventListener("resize", sync);
      window.CARD_PAGE_LIFECYCLE.watch(() => {
        const u = uid();
        if (owner !== u) {
          owner = u;
          request++;
          rowsOwner = null;
          rows = [];
          list.querySelector("[data-list]").replaceChildren();
          if (list.open) list.close();
          if (formDialog.open) formDialog.close();
          form.reset();
          if (confirm.open) confirm.close();
          if (birthdayDialog.open) birthdayDialog.close();
        }
        sync();
      });
      db()?.auth?.onAuthStateChange((event, session) => {
        if (session?.user?.id !== rowsOwner) {
          request++;
          rows = [];
          rowsOwner = null;
          list.querySelector("[data-list]").replaceChildren();
          if (list.open) list.close();
          if (formDialog.open) formDialog.close();
          form.reset();
          if (confirm.open) confirm.close();
          if (birthdayDialog.open) birthdayDialog.close();
        }
      });
      sync();
    })();
  };
})();
