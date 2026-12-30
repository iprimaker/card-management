/* Card Album: contact.js. Original vendor notices: assets/licenses. */
(() => {
  const { modules, loadModule, ensureQRBundle, ensureQREncoder } =
    window.CARD_RUNTIME;
  modules["contact.js"] = function (sourceURL) {
    /* contact.js */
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
      function sessionSource() {
        // Follow the same explicit preference used by the album login screen.
        // A stale token in the other storage area must never override the choice.
        const tabChoice = read("sessionStorage", preferenceKey);
        const remember = tabChoice !== null
          ? tabChoice !== "false"
          : !!read("localStorage", baseKey) ||
            read("localStorage", preferenceKey) !== "false";
        return remember
          ? { area: "localStorage", storageKey: baseKey }
          : { area: "sessionStorage", storageKey: baseKey + "-session" };
      }
      function choose(value) {
        write("sessionStorage", preferenceKey, String(value));
        write("localStorage", preferenceKey, String(value));
      }
      function options() {
        const { area, storageKey: savedKey } = sessionSource();
        // Match the album's private-tab storage mapping; never share a
        // non-remembered login via the SDK's cross-tab auth channel.
        const storageKey = area === "localStorage" ? savedKey
          : baseKey + "-private-" + crypto.randomUUID();
        const mapKey = (key) => savedKey + key.slice(storageKey.length);
        return {
          persistSession: true,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey,
          storage: {
            getItem: (key) => read(area, mapKey(key)),
            setItem: (key, value) => write(area, mapKey(key), value),
            removeItem: (key) => remove(area, mapKey(key)),
          },
        };
      }
      return { choose, options };
    })();

    let contactSession = null;
    let contactAlbumID = "";
    const contactDB = window.CARD_DB.createClient(
      window.APP_CONFIG.supabaseUrl,
      window.APP_CONFIG.supabaseKey,
      { auth: albumSessionStorage.options() },
    );
    // Serialize identity checks so an auth event cannot cancel the check
    // awaited by the submit handler and leave the ID empty.
    let identityQueue = Promise.resolve();
    function updateContactIdentity() {
      const next = identityQueue.catch(() => {}).then(readContactIdentity);
      identityQueue = next;
      return next;
    }
    async function readContactIdentity() {
      const readSession = () => contactDB.auth.getSession();
      const { data, error: sessionError } = window.CARD_NETWORK?.sessionLock
        ? await window.CARD_NETWORK.sessionLock(window.APP_CONFIG.supabaseUrl, readSession)
        : await readSession();
      if (sessionError) throw sessionError;
      contactSession = data.session;
      contactAlbumID = "";
      const email = document.getElementById("contact-email");
      email.closest("label").hidden = !!contactSession;
      email.required = !contactSession;
      email.disabled = !!contactSession;
      document.getElementById("contact-album-field").hidden = !contactSession;
      const output = document.getElementById("contact-album-id");
      output.textContent = contactSession ? "確認中…" : "";
      if (contactSession) {
        const { data: id, error } = await contactDB.rpc("card_album_my_id");
        if (error || typeof id !== "string" || !id) {
          output.textContent = "IDを確認できませんでした";
          throw error || Error("アルバムIDを確認できません。再ログインしてください。");
        }
        contactAlbumID = id;
        output.textContent = window.CARD_DB.display(id);
      }
      return { session: contactSession, albumID: contactAlbumID };
    }
    const $ = (id) => document.getElementById(id);
    const contactSeriesField = $("contact-series-field");
    const contactCategory = $("contact-category");
    const seriesSelect = $("contact-series");
    const contactSeriesInput = () => seriesSelect ||
      document.querySelector('input[name="contact-series"]:checked');
    function syncContactSeriesField() {
      const required = ["correction", "coordinate"].includes(contactCategory.value);
      contactSeriesField.hidden = !required;
      if (seriesSelect) {
        seriesSelect.disabled = !required;
        seriesSelect.required = required;
        if (!required && seriesSelect.value) {
          seriesSelect.value = "";
          seriesSelect.dispatchEvent(new Event("change", { bubbles: true }));
        }
        return;
      }
      // Compatibility with an already-open page containing the old radio group.
      contactSeriesField.disabled = !required;
      contactSeriesField.querySelectorAll('input[name="contact-series"]').forEach((input) => {
        input.required = required;
        if (!required) input.checked = false;
      });
    }
    contactCategory.addEventListener("change", syncContactSeriesField);
    syncContactSeriesField();
    const showIdentityError = (error) => {
      $("contact-error").textContent = window.CARD_ERROR.message(error);
    };
    $("contact-submit").disabled = true;
    const contactIdentityReady = updateContactIdentity()
      .catch(showIdentityError)
      .finally(() => { $("contact-submit").disabled = false; });
    contactDB.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") return;
      setTimeout(() => updateContactIdentity().catch(showIdentityError), 0);
    });
    $("contact-form").onsubmit = async (event) => {
      event.preventDefault();
      $("contact-error").textContent = "";
      $("contact-submit").disabled = true;
      try {
        await contactIdentityReady;
        const { session, albumID } = await updateContactIdentity();
        if (session && !albumID)
          throw Error("アルバムIDを確認できません。再ログインしてください。");
        const body = {
          email: session ? "" : $("contact-email").value.trim(),
          album_id: albumID,
          name: $("contact-name").value.trim(),
          category: $("contact-category").value,
          series: contactSeriesInput()?.value || "",
          message: $("contact-message").value.trim(),
          consent: $("contact-consent").checked,
          website: $("contact-website").value,
        };
        if (
          !body.consent ||
          body.message.length < 10 ||
          body.message.length > 3000
        )
          throw Error("内容と同意欄を確認してください。");
        if (["correction", "coordinate"].includes(body.category) && !body.series)
          throw Error("対象シリーズを選択してください。");
        if (!session && (!$("contact-email").checkValidity() || !body.email))
          throw Error("メールアドレスを確認してください。");
        const { data: result, error } = await contactDB.rpc(
          "card_contact_submit",
          {
            p_payload: body,
          },
        );
        if (error) throw error;
        if (result?.error) throw Error(result.error);
        if (!result?.id) throw Error("受付を確認できませんでした。");
        $("contact-reference").textContent = result.id;
        $("contact-panel").hidden = true;
        $("contact-complete").hidden = false;
        $("contact-form").reset();
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (error) {
        $("contact-error").textContent = window.CARD_ERROR.message(error);
      } finally {
        $("contact-submit").disabled = false;
      }
    };
    $("legal-close").onclick = () => $("info-dialog").close();
    document.querySelectorAll("[data-info]").forEach(
      (button) =>
        (button.onclick = () => {
          const info = window.SITE_INFO[button.dataset.info];
          $("info-title").textContent = info.title;
          $("info-body").innerHTML = info.body;
          for (const placeholder of $("info-body").querySelectorAll(
            "[data-contact]",
          )) {
            const a = document.createElement("a");
            a.href = location.href;
            a.textContent = "お問い合わせフォームへ";
            placeholder.replaceChildren(a);
          }
          $("info-dialog").showModal();
        }),
    );
  };
})();
