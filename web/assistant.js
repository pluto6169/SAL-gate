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
    if (!log || !form || !input) return;
    var mode = "navigate";
    var controller = null;
    var busy = false;

    function noteLine(text, cls) {
      var p = document.createElement("p");
      p.className = "pv-chat-note-line " + (cls || "");
      p.textContent = text;
      return p;
    }
    function renderMessage(m) {
      var wrap = document.createElement("div");
      wrap.className = "pv-chat-msg is-" + (m.role === "user" ? "user" : "assistant");
      if (m.mode === "think" && m.role === "assistant") {
        wrap.classList.add("is-think");
        var badge = document.createElement("span");
        badge.className = "pv-result-kind is-assistant pv-chat-badge";
        badge.textContent = t3("اقتراح آلي — مش محتوى منشور", "Machine suggestion — not published content", "Suggestion automatique — pas du contenu publié");
        wrap.appendChild(badge);
      }
      var p = document.createElement("p");
      p.className = "pv-chat-text";
      p.textContent = m.text || "";
      wrap.appendChild(p);
      if (m.hits && m.hits.length) {
        var ul = document.createElement("ul");
        ul.className = "pv-chat-hits";
        m.hits.slice(0, 6).forEach(function (h) {
          var li = document.createElement("li");
          var a = document.createElement("a");
          a.href = h.url; a.textContent = h.title; a.className = "pv-chat-hit";
          var cp = document.createElement("button");
          cp.type = "button"; cp.className = "pv-btn-ghost pv-chat-copy";
          cp.textContent = t3("نسخ الرابط", "Copy link", "Copier le lien");
          cp.setAttribute("aria-label", t3("نسخ رابط ", "Copy link for ", "Copier le lien ") + h.title);
          cp.addEventListener("click", function () { copyLink(h.url); cp.textContent = t3("نُسخ", "Copied", "Copié"); });
          li.appendChild(a); li.appendChild(document.createTextNode(" ")); li.appendChild(cp);
          ul.appendChild(li);
        });
        wrap.appendChild(ul);
      }
      if (m.role === "assistant") {
        wrap.appendChild(noteLine(
          m.mode === "think"
            ? t3("اقتراح آلي مبني على المحتوى المنشور", "Machine suggestion built on published content", "Suggestion automatique fondée sur le contenu publié")
            : t3("مبني على محتوى منشور · مسودة آلية تحت المراجعة", "Built from published content · machine draft under review", "Basé sur le contenu publié · brouillon automatique en relecture")
        , "is-status"));
      }
      log.appendChild(wrap);
      log.scrollTop = log.scrollHeight;
    }
    function renderAll() {
      log.innerHTML = "";
      readLog().forEach(renderMessage);
      var left = MAX_TURNS - turns();
      if (counter) counter.textContent = left > 0
        ? t3("تبقّى " + left + " من " + MAX_TURNS + " رسالة في هذه الجلسة", left + " of " + MAX_TURNS + " messages left this session", left + " messages restantes sur " + MAX_TURNS)
        : t3("خلّصت رسائل الجلسة. جرّب البحث اليدوي من الصفحة الرئيسية.", "Session messages used up. Try manual search from the home page.", "Messages de session épuisés. Essayez la recherche manuelle.");
      if (input) input.disabled = left <= 0;
    }
    function setBusy(on) {
      busy = on;
      if (typing) typing.hidden = !on;
      if (stopBtn) stopBtn.hidden = !on;
    }

    modeBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        mode = b.getAttribute("data-mode") || "navigate";
        modeBtns.forEach(function (x) {
          var on = x === b;
          x.classList.toggle("is-on", on);
          x.setAttribute("aria-pressed", String(on));
        });
        if (input) input.focus();
      });
    });

    if (stopBtn) stopBtn.addEventListener("click", function () {
      if (controller) controller.abort();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) return;
      var q = (input.value || "").trim();
      if (!q) return;
      if (turns() >= MAX_TURNS) { renderAll(); return; }
      var msgs = readLog();
      msgs.push({ role: "user", text: q, mode: mode });
      writeLog(msgs);
      renderMessage(msgs[msgs.length - 1]);
      input.value = "";
      setBusy(true);
      bumpTurns();
      controller = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var opts = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: q, mode: mode, lang: document.documentElement.lang || "ar", turn: turns() }) };
      if (controller) opts.signal = controller.signal;
      fetch("/api/assistant", opts).then(function (r) { return r.json(); }).then(function (data) {
        setBusy(false);
        var text = "";
        var hits = (data && data.hits) || [];
        if (!data || !data.ok) {
          if (data && data.status === "limit") text = t3("خلّصت رسائل الجلسة (12). جرّب البحث اليدوي — هتلاقي نفس المفاهيم هناك.", "Session limit reached (12). Try manual search.", "Limite de session atteinte (12). Essayez la recherche manuelle.");
          else text = t3("المساعد مشغول دلوقتي، جرّب البحث اليدوي.", "The assistant is busy right now; try manual search.", "L'assistant est occupé ; essayez la recherche manuelle.");
        } else if (data.status === "busy") {
          text = t3("المساعد مشغول دلوقتي، جرّب البحث", "The assistant is busy right now; try search", "L'assistant est occupé ; essayez la recherche");
        } else if (data.status === "no_evidence") {
          text = t3("مفيش في المتحف حاجة قريبة من ده. جرّب واحدة من الاقتراحات دي، أو ابحث بكلمة أخرى.", "Nothing in the museum is close to that. Try one of these suggestions, or search with another word.", "Rien au musée ne s'en rapproche. Essayez une suggestion ou un autre mot.");
        } else if (data.status === "direct") {
          text = t3("لقيت مفاهيم منشورة قريبة من سؤالك — افتحها مباشرة:", "Found published concepts close to your question — open them directly:", "Concepts publiés proches — ouvrez-les directement :");
        } else if (data.status === "coverage") {
          text = t3("المتحف بيغطي: " + hits.map(function (h) { return h.title; }).join("، ") + ". وما لقيتش تغطية أوضح للي سألت عنه — جرّب كلمة تانية أو افتح واحدًا من المفاهيم دي.", "The museum covers: " + hits.map(function (h) { return h.title; }).join(", ") + ". No clearer coverage for that — try another word or open one of these.", "Le musée couvre : " + hits.map(function (h) { return h.title; }).join(", ") + ". Essayez un autre mot.");
        } else {
          text = String(data.answer || "").slice(0, 1200);
        }
        var entry = { role: "assistant", text: text, mode: mode, hits: hits };
        msgs = readLog(); msgs.push(entry); writeLog(msgs);
        renderMessage(entry);
        renderAll();
      }).catch(function () {
        setBusy(false);
        var entry = { role: "assistant", text: t3("المساعد مشغول دلوقتي، جرّب البحث", "The assistant is busy right now; try search", "L'assistant est occupé ; essayez la recherche"), mode: mode, hits: [] };
        msgs = readLog(); msgs.push(entry); writeLog(msgs);
        renderMessage(entry);
        renderAll();
      });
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
    var initialQ = new URLSearchParams(location.search).get("q");
    var pageInput = pageChat.querySelector(".pv-chat-input");
    if (initialQ && pageInput && !pageInput.value) pageInput.value = initialQ;
    pageApi.focusInput();
  }
})();
