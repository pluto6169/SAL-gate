/* Conversational assistant client (Pluto, UX batch 3).
   Free Workers AI only, via POST /api/assistant. Conversation lives in
   sessionStorage only; never sent anywhere except the question itself.
   Max 12 turns per session; at the limit the UI shows a friendly note and
   points to manual search. No export of content; only concept-link copy. */
(function () {
  var MAX_TURNS = 12;
  var KEY = "sal-chat";
  var TURN_KEY = "sal-chat-turns";
  function t3(ar, en, fr) {
    var L = (document.documentElement.lang || "ar").toLowerCase();
    return L === "en" ? en : L === "fr" ? fr : ar;
  }
  function readLog() {
    try { var a = JSON.parse(sessionStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.slice(-24) : []; } catch (e) { return []; }
  }
  function writeLog(a) { try { sessionStorage.setItem(KEY, JSON.stringify(a.slice(-24))); } catch (e) {} }
  function turns() { try { return parseInt(sessionStorage.getItem(TURN_KEY) || "0", 10) || 0; } catch (e) { return 0; } }
  function bumpTurns() { try { sessionStorage.setItem(TURN_KEY, String(turns() + 1)); } catch (e) {} }

  function copyLink(url) {
    var full = location.origin + url;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).catch(function () {});
    }
  }

  function mount(root) {
    if (!root || root.dataset.mounted) return;
    root.dataset.mounted = "1";
    var log = root.querySelector(".pv-chat-log");
    var form = root.querySelector(".pv-chat-form");
    var input = root.querySelector(".pv-chat-input");
    var typing = root.querySelector(".pv-chat-typing");
    var stopBtn = root.querySelector("#pv-chat-stop");
    var counter = root.querySelector(".pv-chat-counter");
    var modeBtns = root.querySelectorAll(".pv-chat-mode");
    var newBtn = root.querySelector("#pv-chat-new");
    var sendBtn = root.querySelector("#pv-chat-send");
    var examplesWrap = root.querySelector("[data-assistant-examples]");
    if (!log || !form || !input) return;
    var mode = root.getAttribute("data-initial-mode") || "navigate";
    var PROJECT_KEY = "sal-research-project";
    var defaultPlaceholder = input.getAttribute("placeholder") || "";
    var researchHint = root.querySelector("#pv-chat-research-hint");
    var controller = null;
    var busy = false;

    function noteLine(text, cls) {
      var p = document.createElement("p");
      p.className = "pv-chat-note-line " + (cls || "");
      p.textContent = text;
      return p;
    }
    function avatarEl() {
      var pic = document.createElement("picture");
      pic.className = "pv-chat-avatar";
      pic.setAttribute("aria-hidden", "true");
      var src = document.createElement("source");
      src.srcset = "/brand/hypatia.webp";
      src.type = "image/webp";
      var img = document.createElement("img");
      img.src = "/brand/hypatia.png";
      img.alt = "";
      img.width = 32;
      img.height = 44;
      img.loading = "lazy";
      img.decoding = "async";
      pic.appendChild(src);
      pic.appendChild(img);
      return pic;
    }
    function renderMessage(m) {
      var wrap = document.createElement("div");
      wrap.className = "pv-chat-msg is-" + (m.role === "user" ? "user" : "assistant");
      if (m.role === "assistant") wrap.appendChild(avatarEl());
      if (m.mode === "think" && m.role === "assistant") {
        wrap.classList.add("is-think");
        var badge = document.createElement("span");
        badge.className = "pv-result-kind is-assistant pv-chat-badge";
        badge.textContent = t3("اقتراح آلي — ليس محتوى منشورًا", "Machine suggestion — not published content", "Suggestion automatique — pas du contenu publié");
        wrap.appendChild(badge);
      }
      var p = document.createElement("p");
      p.className = "pv-chat-text";
      p.style.whiteSpace = "pre-line";
      p.textContent = m.text || "";
      wrap.appendChild(p);
      if (m.choices && m.choices.length) {
        var chBox = document.createElement("div");
        chBox.className = "pv-chat-choices";
        m.choices.forEach(function (c) {
          var cb = document.createElement("button");
          cb.type = "button";
          cb.className = "pv-btn-ghost pv-chat-choice";
          cb.textContent = c.label;
          cb.addEventListener("click", function () { sendQuestion(c.value || c.label || "", false); });
          chBox.appendChild(cb);
        });
        wrap.appendChild(chBox);
      }
      if (m.links && m.links.length) {
        var lkBox = document.createElement("p");
        lkBox.className = "pv-chat-links";
        m.links.forEach(function (l) {
          var a = document.createElement("a");
          a.className = "pv-btn";
          a.href = l.href;
          a.textContent = l.label;
          lkBox.appendChild(a);
        });
        wrap.appendChild(lkBox);
      }
      if (m.hits && m.hits.length) {
        var knownQ = m.question || "";
        var srcBox = document.createElement("div");
        srcBox.className = "pv-chat-sources";
        var srcTitle = document.createElement("p");
        srcTitle.className = "pv-chat-sources-title";
        srcTitle.textContent = t3("المصادر", "Sources", "Sources");
        srcBox.appendChild(srcTitle);
        var ul = document.createElement("ul");
        ul.className = "pv-chat-hits";
        m.hits.slice(0, 6).forEach(function (h) {
          var li = document.createElement("li");
          var a = document.createElement("a");
          a.href = h.url; a.textContent = h.title; a.className = "pv-chat-hit";
          li.appendChild(a);
          if (h.id) {
            var code = document.createElement("span");
            code.className = "badge pv-chat-hit-code";
            code.setAttribute("dir", "ltr");
            code.textContent = h.id;
            li.appendChild(document.createTextNode(" "));
            li.appendChild(code);
          }
          li.appendChild(document.createTextNode(" "));
          var sv = document.createElement("button");
          sv.type = "button";
          sv.className = "pv-btn-ghost pv-chat-copy pv-chat-save";
          sv.setAttribute("data-pv-save", "");
          sv.setAttribute("data-pv-id", h.id || "");
          sv.setAttribute("data-pv-title", h.title);
          sv.setAttribute("data-pv-url", h.url || "");
          sv.textContent = t3("احفظ في قائمتي", "Save to my list", "Ajouter à ma liste");
          sv.addEventListener("click", function () { saveToReading(h, sv); });
          li.appendChild(sv);
          li.appendChild(document.createTextNode(" "));
          var cp = document.createElement("button");
          cp.type = "button"; cp.className = "pv-btn-ghost pv-chat-copy";
          cp.textContent = t3("نسخ الرابط", "Copy link", "Copier le lien");
          cp.setAttribute("aria-label", t3("نسخ رابط ", "Copy link for ", "Copier le lien ") + h.title);
          cp.addEventListener("click", function () { copyLink(h.url); cp.textContent = t3("نُسخ", "Copied", "Copié"); });
          li.appendChild(cp);
          ul.appendChild(li);
        });
        srcBox.appendChild(ul);
        var chunkList = Array.isArray(m.sources) ? m.sources.slice(0, 6) : [];
        if (chunkList.length) {
          var chunksTitle = document.createElement("p");
          chunksTitle.className = "pv-chat-sources-title";
          chunksTitle.textContent = t3("مقاطع من المحتوى المنشور", "Passages from published content", "Passages du contenu publié");
          srcBox.appendChild(chunksTitle);
          var chunkUl = document.createElement("ul");
          chunkUl.className = "pv-chat-hits";
          chunkList.forEach(function (ch) {
            var cli = document.createElement("li");
            var ca = document.createElement("a");
            ca.href = ch.url; ca.textContent = (ch.title || "") + " [" + ch.n + "]"; ca.className = "pv-chat-hit";
            cli.appendChild(ca);
            var quote = document.createElement("p");
            quote.className = "muted";
            quote.setAttribute("dir", ch.lang === "ar" ? "rtl" : "ltr");
            quote.textContent = String(ch.text || "").slice(0, 280);
            cli.appendChild(quote);
            chunkUl.appendChild(cli);
          });
          srcBox.appendChild(chunkUl);
        }
        wrap.appendChild(srcBox);
      }
      if (m.role === "assistant") {
        var acts = document.createElement("div");
        acts.className = "pv-chat-actions";
        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "pv-btn-ghost pv-chat-copy-answer";
        copyBtn.textContent = t3("انسخ الإجابة", "Copy answer", "Copier la réponse");
        copyBtn.addEventListener("click", function () {
          var payload = String(m.text || "");
          if (m.hits && m.hits.length) payload += "\n\n" + t3("المصادر", "Sources", "Sources") + ":\n" + m.hits.map(function (hh) { return "- " + hh.title + (hh.id ? " (" + hh.id + ")" : "") + " " + location.origin + hh.url; }).join("\n");
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(payload).then(function () { copyBtn.textContent = t3("نُسخت الإجابة", "Answer copied", "Réponse copiée"); });
        });
        acts.appendChild(copyBtn);
        var openSearch = document.createElement("a");
        openSearch.className = "pv-btn-ghost pv-chat-open-search";
        var qForSearch = m.question || "";
        openSearch.href = "/search?q=" + encodeURIComponent(qForSearch) + "&lang=" + encodeURIComponent(document.documentElement.lang || "ar");
        openSearch.textContent = t3("افتح في البحث", "Open in search", "Ouvrir dans la recherche");
        acts.appendChild(openSearch);
        if (m.retry) {
          var retryBtn = document.createElement("button");
          retryBtn.type = "button";
          retryBtn.className = "pv-btn pv-chat-retry";
          retryBtn.textContent = t3("إعادة المحاولة", "Try again", "Réessayer");
          retryBtn.addEventListener("click", function () { sendQuestion(m.question || "", true); });
          acts.appendChild(retryBtn);
        }
        wrap.appendChild(acts);
      }
      if (m.role === "assistant") {
        if (m.transparency && m.transparency.warning) {
          var warnP = document.createElement("p");
          warnP.className = "pv-chat-warning";
          warnP.setAttribute("role", "note");
          warnP.textContent = String(m.transparency.warning);
          wrap.appendChild(warnP);
        }
        var statusText = m.mode === "think"
          ? t3("اقتراح آلي مبني على المحتوى المنشور · حالة الثقة موضحة مع كل مصدر.", "Machine suggestion built on published content · trust state shown with each source.", "Suggestion automatique fondée sur le contenu publié · état de confiance indiqué pour chaque source.")
          : t3("مبني على محتوى منشور · حالة الثقة موضحة مع كل مصدر؛ البيانات غير المؤكدة ليست «موثّقة».", "Built from published content · trust state shown with each source; unverified data is not called verified.", "Basé sur le contenu publié · état de confiance indiqué pour chaque source ; les données non vérifiées ne sont pas dites vérifiées.");
        wrap.appendChild(noteLine(statusText, "is-status"));
      }
      log.appendChild(wrap);
      log.scrollTop = log.scrollHeight;
    }
    function saveToReading(hit, btn) {
      if (!hit || !hit.id) return;
      var RKEY = "sal-reading-list";
      var items = [];
      try { items = JSON.parse(sessionStorage.getItem(RKEY) || "[]"); if (!Array.isArray(items)) items = []; } catch (e) { items = []; }
      var has2 = items.some(function (x) { return x && x.id === hit.id; });
      if (!has2) items.push({ id: hit.id, title: hit.title, url: hit.url });
      try { sessionStorage.setItem(RKEY, JSON.stringify(items.slice(0, 50))); } catch (e) {}
      if (btn) btn.textContent = t3("محفوظ في قائمتي ✓", "Saved to my list ✓", "Enregistré ✓");
      if (window.__salSyncSharedBar) window.__salSyncSharedBar();
    }
    function applyModeUi() {
      modeBtns.forEach(function (x) {
        var on = (x.getAttribute("data-mode") || "navigate") === mode;
        x.classList.toggle("is-on", on);
        x.setAttribute("aria-pressed", String(on));
      });
      if (researchHint) researchHint.hidden = mode !== "research";
      if (input) {
        if (mode === "research") input.setAttribute("placeholder", t3("اكتب موضوعك البحثي أو اطلب اقتراح موضوع…", "Write your research topic or ask for a suggestion…", "Écrivez votre sujet de recherche ou demandez une proposition…"));
        else input.setAttribute("placeholder", defaultPlaceholder);
      }
    }
    function renderAll() {
      if (examplesWrap) examplesWrap.hidden = readLog().length > 0 || mode === "research";
      if (newBtn) newBtn.hidden = readLog().length === 0;
      log.innerHTML = "";
      readLog().forEach(renderMessage);
      var left = MAX_TURNS - turns();
      if (counter) counter.textContent = left > 0
        ? t3("تبقّى " + left + " من " + MAX_TURNS + " رسالة في هذه الجلسة", left + " of " + MAX_TURNS + " messages left this session", left + " messages restantes sur " + MAX_TURNS)
        : t3("انتهت رسائل الجلسة. جرّب البحث اليدوي من الصفحة الرئيسية.", "Session messages used up. Try manual search from the home page.", "Messages de session épuisés. Essayez la recherche manuelle.");
      if (input) input.disabled = left <= 0;
    }
    function setBusy(on) {
      busy = on;
      if (typing) typing.hidden = !on;
      if (stopBtn) stopBtn.hidden = !on;
      if (sendBtn) sendBtn.disabled = on;
      if (input && on) input.disabled = true;
      else if (input && !on && turns() < MAX_TURNS) input.disabled = false;
    }

    modeBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        mode = b.getAttribute("data-mode") || "navigate";
        applyModeUi();
        renderAll();
        if (input) input.focus();
      });
    });
    applyModeUi();

    if (stopBtn) stopBtn.addEventListener("click", function () {
      if (controller) controller.abort();
    });

    if (newBtn) newBtn.addEventListener("click", function () {
      if (controller) { try { controller.abort(); } catch (e) {} }
      try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(TURN_KEY); sessionStorage.removeItem(PROJECT_KEY); } catch (e) {}
      setBusy(false);
      renderAll();
      if (input) input.focus();
    });
    if (examplesWrap) examplesWrap.addEventListener("click", function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest("[data-example-question]") : null;
      if (!b) return;
      var q2 = b.getAttribute("data-example-question") || "";
      if (q2) sendQuestion(q2, false);
    });
    function sendQuestion(q, isRetry) {
      if (busy) return;
      q = (q || "").trim();
      if (!q) return;
      if (turns() >= MAX_TURNS) { renderAll(); return; }
      var msgs = readLog();
      if (!isRetry) { msgs.push({ role: "user", text: q, mode: mode }); writeLog(msgs); renderMessage(msgs[msgs.length - 1]); }
      input.value = "";
      setBusy(true);
      bumpTurns();
      controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var timer = setTimeout(function () { if (controller) { try { controller.abort(); } catch (e) {} } }, mode === "research" ? 60000 : 30000);
      var isResearch = mode === "research";
      var projectId = "";
      try { projectId = sessionStorage.getItem(PROJECT_KEY) || ""; } catch (e) {}
      var opts = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(isResearch ? { q: q, lang: document.documentElement.lang || "ar", project_id: projectId || null } : { q: q, mode: mode, lang: document.documentElement.lang || "ar", turn: turns() }) };
      if (controller) opts.signal = controller.signal;
      fetch(isResearch ? "/api/research/chat" : "/api/assistant", opts).then(function (r) { return r.json(); }).then(function (data) {
        if (isResearch) {
          clearTimeout(timer);
          setBusy(false);
          var rText = "";
          var rChoices = [];
          var rLinks = [];
          if (data && data.ok) {
            rText = String(data.reply || "");
            rChoices = data.choices || [];
            rLinks = data.links || [];
            if (data.project_id) { try { sessionStorage.setItem(PROJECT_KEY, data.project_id); } catch (e) {} }
          } else if (data && data.status === "auth_required") {
            rText = t3("البحث العلمي يحتاج حسابًا في SAL Gate. سجّل الدخول ثم ارجع لهيباتيا.", "Research needs a SAL Gate account. Sign in, then come back to Hypatia.", "La recherche nécessite un compte SAL Gate. Connectez-vous, puis revenez à Hypatie.");
            rLinks = [{ label: t3("تسجيل الدخول", "Sign in", "Se connecter"), href: "/login?next=" + encodeURIComponent("/assistant?mode=research") }];
          } else {
            rText = t3("تعذّر إتمام الطلب مؤقتًا. أعد المحاولة.", "Unable to complete the request temporarily. Try again.", "Impossible d'aboutir temporairement. Réessayez.");
          }
          var rEntry = { role: "assistant", text: rText, mode: "research", hits: [], choices: rChoices, links: rLinks, question: q, transparency: data && data.transparency };
          msgs = readLog(); msgs.push(rEntry); writeLog(msgs);
          renderMessage(rEntry);
          renderAll();
          return;
        }
        clearTimeout(timer);
        setBusy(false);
        var text = "";
        var hits = (data && data.hits) || [];
        if (!data || !data.ok) {
          if (data && data.status === "limit") text = t3("انتهت رسائل الجلسة (12). جرّب البحث اليدوي — ستجد نفس المفاهيم هناك.", "Session limit reached (12). Try manual search.", "Limite de session atteinte (12). Essayez la recherche manuelle.");
          else text = t3("تعذّر إتمام الطلب مؤقتًا. أعد المحاولة أو تصفّح القاموس مباشرة.", "Unable to complete the request temporarily. Retry or browse the glossary directly.", "Impossible d'aboutir temporairement. Réessayez ou parcourez directement le glossaire.");
        } else if (data.status === "busy") {
          text = t3("تعذّر إتمام الطلب مؤقتًا. أعد المحاولة أو تصفّح القاموس مباشرة.", "Unable to complete the request temporarily. Retry or browse the glossary directly.", "Impossible d'aboutir temporairement. Réessayez ou parcourez directement le glossaire.");
        } else if (data.status === "no_evidence") {
          text = t3("لا يتوفر دليل كافٍ في المصادر المنشورة للإجابة عن هذا الاستعلام.", "No sufficient evidence is available in the published sources to answer this query.", "Aucune preuve suffisante n'est disponible dans les sources publiées pour répondre à cette requête.");
        } else if (data.status === "direct") {
          text = t3("وجدت مفاهيم منشورة قريبة من سؤالك — افتحها مباشرة:", "Found published concepts close to your question — open them directly:", "Concepts publiés proches — ouvrez-les directement :");
        } else if (data.status === "coverage") {
          text = t3("المتحف يغطي: " + hits.map(function (h) { return h.title; }).join("، ") + ". ولم أجد تغطية أوضح لما سألت عنه — جرّب كلمة أخرى أو افتح أحد المفاهيم التالية.", "The museum covers: " + hits.map(function (h) { return h.title; }).join(", ") + ". No clearer coverage for that — try another word or open one of these.", "Le musée couvre : " + hits.map(function (h) { return h.title; }).join(", ") + ". Essayez un autre mot.");
        } else {
          text = String(data.answer || "").slice(0, 1200);
        }
        var entry = { role: "assistant", text: text, mode: mode, hits: hits, sources: (data && data.sources) || [], question: q, transparency: data && data.transparency };
        msgs = readLog(); msgs.push(entry); writeLog(msgs);
        renderMessage(entry);
        renderAll();
      }).catch(function () {
        clearTimeout(timer);
        setBusy(false);
        var entry2 = { role: "assistant", text: t3("تعذّر إتمام الطلب مؤقتًا. أعد المحاولة أو تصفّح القاموس مباشرة.", "Unable to complete the request temporarily. Retry or browse the glossary directly.", "Impossible d'aboutir temporairement. Réessayez ou parcourez directement le glossaire."), mode: mode, hits: [], question: q, retry: true };
        msgs = readLog(); msgs.push(entry2); writeLog(msgs);
        renderMessage(entry2);
        renderAll();
      });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      sendQuestion(input.value || "", false);
    });

    renderAll();
    return { focusInput: function () { if (input) input.focus(); } };
  }

  // Page chat (/assistant) and panel chat (every shell page) share one mount fn.
  var pageChat = document.getElementById("pv-chat");
  var pageApi = pageChat ? mount(pageChat) : null;
  var panel = document.getElementById("pv-chat-panel");
  var fab = document.getElementById("pv-ask-fab");
  var panelApi = panel ? mount(panel) : null;
  function setPanel(open) {
    if (!panel || !fab) return;
    panel.hidden = !open;
    fab.setAttribute("aria-expanded", String(open));
    if (open && panelApi) panelApi.focusInput();
    if (!open) fab.focus();
  }
  if (fab && panel) {
    fab.addEventListener("click", function () { setPanel(panel.hidden); });
    var closeBtn = document.getElementById("pv-chat-close");
    if (closeBtn) closeBtn.addEventListener("click", function () { setPanel(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) { e.preventDefault(); setPanel(false); }
    });
  }
  if (pageApi && pageChat && location.pathname.indexOf("/assistant") === 0) {
    var params0 = new URLSearchParams(location.search);
    var project0 = params0.get("project");
    if (project0) { try { sessionStorage.setItem("sal-research-project", project0); } catch (e) {} }
    var initialQ = params0.get("q");
    var pageInput = pageChat.querySelector(".pv-chat-input");
    if (initialQ && pageInput && !pageInput.value) pageInput.value = initialQ;
    pageApi.focusInput();
  }
})();
