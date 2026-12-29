/* «هيباتيا» داخل محرّر البحث: اقتراحات ترتيب أفكار من قواعد حتمية على نص
   المسودة ومصادرها فقط. لا ذكاء اصطناعي، ولا موديل، ولا Workers AI، ولا أي
   API خارجي، ولا مكتبة. الملف نقي (بلا DOM وبلا شبكة) ويعمل في المتصفح
   وفي اختبارات Node. كل نص الاقتراح مشتق من عناوين/فقرات/مصادر موجودة فعلًا. */
(function (global) {
  "use strict";

  var LONG_PARAGRAPH_WORDS = 120;
  var SHORT_SECTION_WORDS = 25;
  var CONCLUSION_MIN_WORDS = 20;
  var COMMENT_MIN_WORDS = 5;
  var MAX_SUGGESTIONS = 20;
  var MAX_QUESTION_CARDS = 6;
  var MAX_DUPLICATE_CARDS = 4;

  var TEXT = {
    ar: {
      introTitle: "المقدمة",
      conclusionTitle: "الخاتمة",
      qHeading: "إيه أهم النقاط اللي لازم يوضّحها قسم «{h}»؟",
      qGap: "قسم «{h}» لسه فاضي. إيه الأفكار اللي محتاج توضّحها فيه؟",
      rQHeading: "مشتق من العنوان الفعلي «{h}» (القسم فيه {w} كلمة).",
      rQGap: "عنوان بدون محتوى: 0 كلمة تحت «{h}».",
      eInsertAtEndSection: "قبول: إدراج السؤال في نهاية القسم.",
      eInsertAfterHeading: "قبول: إدراج السؤال بعد العنوان.",
      longP: "الفقرة فيها {w} كلمة، أطول من {limit}؛ قسّمها لفقرتين.",
      rLongP: "قاعدة فقرة طويلة: عدد الكلمات الفعلي {w} أكبر من {limit}.",
      eSplit: "قبول: تقسيم الفقرة عند منتصف الجمل.",
      dupH: "العنوان «{h}» مكرر في المسودة؛ احذف التكرار أو غيّر التسمية.",
      rDupH: "عنوانان متطابقان بعد تجاهل التشكيل وعلامات الترقيم.",
      eRemoveDup: "قبول: حذف عنوان التكرار مع إبقاء محتواه.",
      secNoSource: "قسم «{h}» مفيهوش أي استشهاد بمصدر؛ أضف اقتباسًا من مكتبتك.",
      rSecNoSource: "عدد الاستشهادات في القسم: 0 (القسم فيه {w} كلمة).",
      eInsertCite: "قبول: إدراج استشهاد بالمصدر «{s}» في نهاية القسم.",
      eFocusSources: "قبول: الانتقال إلى نموذج إضافة مصدر.",
      unused: "عندك {n} مصادر مش مستخدمة في المسودة: {first}. تبدأ بمصدر «{first}»؟",
      unusedOne: "عندك مصدر واحد مش مستخدم في المسودة: {first}. تبدأ بمصدر «{first}»؟",
      rUnused: "المصادر المضافة {total}، المستخدمة في النص {used}.",
      eUnused: "قبول: إدراج استشهاد بالمصدر «{s}» في نهاية المسودة.",
      qNoSourceOne: "الاقتباس «{preview}» مش مربوط بمصدر. اربطه بمصدر «{s}» من مكتبتك.",
      qNoSourceNoLib: "الاقتباس «{preview}» مش مربوط بمصدر. أضف مصدرًا لمكتبتك ثم اربطه به.",
      qNoSourceGroup: "في {n} اقتباسات موسومة بدون مصدر، أولها «{preview}». اربطهم بمصدر «{s}» من مكتبتك.",
      qNoSourceGroupNoLib: "في {n} اقتباسات موسومة بدون مصدر، أولها «{preview}». أضف مصادر لمكتبتك ثم اربطهم بها.",
      rQuoteNoSource: "عدد الاقتباسات الوسومة بدون مصدر: {n}.",
      eQuoteSource: "قبول: ربط أول اقتباس بالمصدر «{s}» وإضافة استشهاد بعده.",
      eFocusSource: "قبول: الانتقال لمكتبة المصادر لاختيار مصدر.",
      quoteNoComment: "الاقتباس «{preview}» مالوش تعليق يوضّح علاقته بفكرتك؛ أضف جملة بعده.",
      rQuoteNoComment: "اقتباس بدون تعليق: أقل من {limit} كلمات خارج الاقتباس.",
      eInsertEmptyAfter: "قبول: إدراج فقرة فارغة بعد الاقتباس.",
      missingIntro: "أضف قسم مقدمة قبل أول قسم في المسودة.",
      rMissingIntro: "مفيش عنوان مقدمة ضمن {n} عناوين في المسودة.",
      eInsertIntro: "قبول: إدراج عنوان «{title}» وفقرة فارغة في بداية المسودة.",
      missingConclusion: "أضف قسم خاتمة في نهاية المسودة.",
      rMissingConclusion: "مفيش عنوان خاتمة ضمن {n} عناوين، والمسودة فيها {w} كلمة.",
      eInsertConclusion: "قبول: إدراج عنوان «{title}» وفقرة فارغة في نهاية المسودة.",
      shortConclusion: "الخاتمة فيها {w} كلمة بس؛ أكملها بأهم النتائج.",
      rShortConclusion: "قسم الخاتمة أقصر من {limit} كلمة (العدد الفعلي {w}).",
      eInsertEmptyEnd: "قبول: إدراج فقرة فارغة في نهاية القسم.",
      merge: "قسم «{h}» قصير ({w} كلمة)؛ ممكن تدمجه مع القسم السابق بحذف العنوان.",
      rMerge: "قسم قصير: {w} كلمة أقل من {limit}، وله قسم سابق.",
      eMerge: "قبول: حذف عنوان القسم مع إبقاء محتواه ليدخل في القسم السابق.",
      unbalanced: "قسم «{maxH}» فيه {maxW} كلمة مقابل «{minH}» فيه {minW} كلمة؛ راجع توزيع الأقسام.",
      rUnbalanced: "أكبر قسم {maxW} كلمة وأصغر قسم {minW} كلمة (فرق {ratio} أضعاف).",
      eBalance: "قبول: إدراج سؤال عن إعادة توزيع المحتوى في نهاية القسم الأكبر.",
      balanceQuestion: "إيه اللي ينفع يتنقل من قسم «{h}» لقسم أقصر؟",
      noAuthor: "مصدر بدون مؤلف",
      noTitle: "مصدر بدون عنوان"
    },
    en: {
      introTitle: "Introduction",
      conclusionTitle: "Conclusion",
      qHeading: "What are the main points that the section “{h}” should explain?",
      qGap: "The section “{h}” is still empty. Which ideas will you explain in it?",
      rQHeading: "Derived from the actual heading “{h}” (the section has {w} words).",
      rQGap: "Heading with no content: 0 words under “{h}”.",
      eInsertAtEndSection: "Accept: insert the question at the end of the section.",
      eInsertAfterHeading: "Accept: insert the question after the heading.",
      longP: "This paragraph has {w} words, longer than {limit}; split it into two paragraphs.",
      rLongP: "Long paragraph rule: the actual word count {w} is greater than {limit}.",
      eSplit: "Accept: split the paragraph near the middle sentence.",
      dupH: "The heading “{h}” is repeated in the draft; remove the duplicate or rename it.",
      rDupH: "Two headings match after ignoring diacritics and punctuation.",
      eRemoveDup: "Accept: remove the duplicate heading and keep its content.",
      secNoSource: "The section “{h}” has no source citation; add a quote from your library.",
      rSecNoSource: "Citations in this section: 0 (the section has {w} words).",
      eInsertCite: "Accept: insert a citation for “{s}” at the end of the section.",
      eFocusSources: "Accept: move to the add-source form.",
      unused: "You have {n} sources not used in the draft: {first}. Start with “{first}”?",
      unusedOne: "You have 1 source not used in the draft: {first}. Start with “{first}”?",
      rUnused: "Sources added: {total}; used in the text: {used}.",
      eUnused: "Accept: insert a citation for “{s}” at the end of the draft.",
      qNoSourceOne: "The quote “{preview}” has no linked source. Link it to “{s}” from your library.",
      qNoSourceNoLib: "The quote “{preview}” has no linked source. Add a source to your library, then link it.",
      qNoSourceGroup: "{n} marked quotes have no source; the first is “{preview}”. Link them to “{s}” from your library.",
      qNoSourceGroupNoLib: "{n} marked quotes have no source; the first is “{preview}”. Add sources to your library, then link them.",
      rQuoteNoSource: "Marked quotes without a source: {n}.",
      eQuoteSource: "Accept: link the first quote to “{s}” and add a citation after it.",
      eFocusSource: "Accept: move to the source library to pick a source.",
      quoteNoComment: "The quote “{preview}” has no comment explaining its link to your idea; add a sentence after it.",
      rQuoteNoComment: "Quote without commentary: fewer than {limit} words outside the quote.",
      eInsertEmptyAfter: "Accept: insert an empty paragraph after the quote.",
      missingIntro: "Add an introduction section before the first section in the draft.",
      rMissingIntro: "No introduction heading among the {n} headings in the draft.",
      eInsertIntro: "Accept: insert the “{title}” heading and an empty paragraph at the start.",
      missingConclusion: "Add a conclusion section at the end of the draft.",
      rMissingConclusion: "No conclusion heading among the {n} headings, and the draft has {w} words.",
      eInsertConclusion: "Accept: insert the “{title}” heading and an empty paragraph at the end.",
      shortConclusion: "The conclusion has only {w} words; complete it with the main findings.",
      rShortConclusion: "The conclusion section is shorter than {limit} words (actual count {w}).",
      eInsertEmptyEnd: "Accept: insert an empty paragraph at the end of the section.",
      merge: "The section “{h}” is short ({w} words); you can merge it with the previous section by removing the heading.",
      rMerge: "Short section: {w} words, fewer than {limit}, and it has a previous section.",
      eMerge: "Accept: remove the section heading and keep its content in the previous section.",
      unbalanced: "The section “{maxH}” has {maxW} words versus “{minH}” with {minW} words; review the section balance.",
      rUnbalanced: "Largest section {maxW} words and smallest section {minW} words ({ratio} times apart).",
      eBalance: "Accept: insert a question about moving content at the end of the largest section.",
      balanceQuestion: "What could move from the section “{h}” to a shorter section?",
      noAuthor: "Source without author",
      noTitle: "Source without title"
    },
    fr: {
      introTitle: "Introduction",
      conclusionTitle: "Conclusion",
      qHeading: "Quels sont les points principaux que la section « {h} » doit expliquer ?",
      qGap: "La section « {h} » est encore vide. Quelles idées allez-vous y expliquer ?",
      rQHeading: "Dérivé du titre réel « {h} » (la section contient {w} mots).",
      rQGap: "Titre sans contenu : 0 mot sous « {h} ».",
      eInsertAtEndSection: "Accepter : insérer la question à la fin de la section.",
      eInsertAfterHeading: "Accepter : insérer la question après le titre.",
      longP: "Ce paragraphe contient {w} mots, plus que {limit} ; divisez-le en deux paragraphes.",
      rLongP: "Règle du paragraphe long : le nombre réel de mots {w} dépasse {limit}.",
      eSplit: "Accepter : diviser le paragraphe près de la phrase du milieu.",
      dupH: "Le titre « {h} » est répété dans le brouillon ; supprimez le doublon ou renommez-le.",
      rDupH: "Deux titres sont identiques après suppression des diacritiques et de la ponctuation.",
      eRemoveDup: "Accepter : supprimer le titre en double et garder son contenu.",
      secNoSource: "La section « {h} » ne contient aucune citation de source ; ajoutez une citation depuis votre bibliothèque.",
      rSecNoSource: "Citations dans cette section : 0 (la section contient {w} mots).",
      eInsertCite: "Accepter : insérer une citation de « {s} » à la fin de la section.",
      eFocusSources: "Accepter : aller au formulaire d’ajout de source.",
      unused: "Vous avez {n} sources non utilisées dans le brouillon : {first}. Commencer par « {first} » ?",
      unusedOne: "Vous avez 1 source non utilisée dans le brouillon : {first}. Commencer par « {first} » ?",
      rUnused: "Sources ajoutées : {total} ; utilisées dans le texte : {used}.",
      eUnused: "Accepter : insérer une citation de « {s} » à la fin du brouillon.",
      qNoSourceOne: "La citation « {preview} » n’est liée à aucune source. Liez-la à « {s} » depuis votre bibliothèque.",
      qNoSourceNoLib: "La citation « {preview} » n’est liée à aucune source. Ajoutez une source à votre bibliothèque, puis liez-la.",
      qNoSourceGroup: "{n} passages cités n’ont pas de source ; le premier est « {preview} ». Liez-les à « {s} » depuis votre bibliothèque.",
      qNoSourceGroupNoLib: "{n} passages cités n’ont pas de source ; le premier est « {preview} ». Ajoutez des sources à votre bibliothèque, puis liez-les.",
      rQuoteNoSource: "Passages cités sans source : {n}.",
      eQuoteSource: "Accepter : lier le premier passage à « {s} » et ajouter une citation après lui.",
      eFocusSource: "Accepter : aller à la bibliothèque de sources pour choisir une source.",
      quoteNoComment: "La citation « {preview} » n’a pas de commentaire expliquant son lien avec votre idée ; ajoutez une phrase après elle.",
      rQuoteNoComment: "Citation sans commentaire : moins de {limit} mots hors de la citation.",
      eInsertEmptyAfter: "Accepter : insérer un paragraphe vide après la citation.",
      missingIntro: "Ajoutez une section d’introduction avant la première section du brouillon.",
      rMissingIntro: "Aucun titre d’introduction parmi les {n} titres du brouillon.",
      eInsertIntro: "Accepter : insérer le titre « {title} » et un paragraphe vide au début.",
      missingConclusion: "Ajoutez une section de conclusion à la fin du brouillon.",
      rMissingConclusion: "Aucun titre de conclusion parmi les {n} titres, et le brouillon contient {w} mots.",
      eInsertConclusion: "Accepter : insérer le titre « {title} » et un paragraphe vide à la fin.",
      shortConclusion: "La conclusion contient seulement {w} mots ; complétez-la avec les résultats principaux.",
      rShortConclusion: "La section de conclusion fait moins de {limit} mots (nombre réel {w}).",
      eInsertEmptyEnd: "Accepter : insérer un paragraphe vide à la fin de la section.",
      merge: "La section « {h} » est courte ({w} mots) ; vous pouvez la fusionner avec la section précédente en supprimant le titre.",
      rMerge: "Section courte : {w} mots, moins de {limit}, et elle a une section précédente.",
      eMerge: "Accepter : supprimer le titre de la section et garder son contenu dans la section précédente.",
      unbalanced: "La section « {maxH} » contient {maxW} mots contre « {minH} » avec {minW} mots ; revoyez l’équilibre des sections.",
      rUnbalanced: "Plus grande section {maxW} mots et plus petite section {minW} mots ({ratio} fois d’écart).",
      eBalance: "Accepter : insérer une question sur le déplacement du contenu à la fin de la plus grande section.",
      balanceQuestion: "Que pourrait-on déplacer de la section « {h} » vers une section plus courte ?",
      noAuthor: "Source sans auteur",
      noTitle: "Source sans titre"
    }
  };

  function normLang(lang) { return lang === "en" || lang === "fr" ? lang : "ar"; }
  function fmt(tpl, vars) {
    return String(tpl === undefined ? "" : tpl).replace(/\{(\w+)\}/g, function (_m, key) {
      return vars && Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : "{" + key + "}";
    });
  }
  function t(lang, key, vars) {
    var table = TEXT[normLang(lang)] || TEXT.ar;
    var tpl = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : TEXT.ar[key];
    return fmt(tpl, vars);
  }
  function cleanText(value, max) {
    if (typeof value !== "string") return "";
    return value.replace(/\s+/g, " ").trim().slice(0, max || 500);
  }
  function collapse(value) { return String(value || "").replace(/\s+/g, " ").trim(); }
  function escHtml(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function previewText(text, max) {
    var s = collapse(text);
    var limit = max || 44;
    return s.length > limit ? s.slice(0, limit - 1).trim() + "…" : s;
  }
  function countWords(text) {
    if (typeof text !== "string" || !text) return 0;
    var words;
    try { words = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu); }
    catch (e) { words = text.split(/\s+/).filter(Boolean); }
    return words ? words.length : 0;
  }
  function hashText(s) {
    var h = 5381;
    s = String(s || "");
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  function decodeEntities(s) {
    return String(s || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, function (_m, n) { return String.fromCharCode(parseInt(n, 10)); })
      .replace(/&#x([0-9a-f]+);/gi, function (_m, n) { return String.fromCharCode(parseInt(n, 16)); });
  }
  function getAttr(tag, name) {
    var re = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "i");
    var m = re.exec(tag || "");
    return m ? (m[1] !== undefined ? m[1] : m[2]) : "";
  }
  function hasClass(classes, cls) {
    return new RegExp("(^|\\s)" + cls + "(\\s|$)").test(classes || "");
  }
  function findClose(html, tag, openEnd) {
    var re = new RegExp("<\\/?" + tag + "\\b[^>]*>", "gi");
    re.lastIndex = openEnd;
    var depth = 1, m;
    while ((m = re.exec(html))) {
      if (m[0].charAt(1) === "/") depth--;
      else if (!/\/>\s*$/.test(m[0])) depth++;
      if (depth === 0) return { start: m.index, end: m.index + m[0].length };
    }
    return null;
  }
  // Replaces w-cite and w-quote spans using handler(tag, innerHtml, classes).
  function mapSpecialSpans(html, handler) {
    var out = "", pos = 0, re = /<span\b[^>]*>/gi, m;
    while ((m = re.exec(html))) {
      if (m.index < pos) continue;
      var tag = m[0];
      var cls = getAttr(tag, "class");
      if (!hasClass(cls, "w-cite") && !hasClass(cls, "w-quote")) continue;
      var close = findClose(html, "span", m.index + tag.length);
      if (!close) break;
      out += html.slice(pos, m.index);
      var inner = html.slice(m.index + tag.length, close.start);
      out += handler(tag, inner, cls);
      pos = close.end;
      re.lastIndex = close.end;
    }
    out += html.slice(pos);
    return out;
  }
  function textOf(inner, removeQuotes) {
    var without = mapSpecialSpans(inner, function (tag, ih, cls) {
      if (hasClass(cls, "w-cite")) return " ";
      if (removeQuotes && hasClass(cls, "w-quote")) return " ";
      return ih;
    });
    without = without.replace(/<sup\b[^>]*class="[^"]*w-fn-ref[^"]*"[^>]*>[\s\S]*?<\/sup>/gi, " ");
    without = without
      .replace(/<\/(p|li|h[1-3]|blockquote|ul|ol|div)>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "");
    return collapse(decodeEntities(without));
  }
  function collectCiteIds(inner) {
    var ids = [], seen = {};
    var re = /<span\b[^>]*>/gi, m;
    while ((m = re.exec(inner))) {
      var tag = m[0];
      var cls = getAttr(tag, "class");
      if (!hasClass(cls, "w-cite")) continue;
      var id = getAttr(tag, "data-source-id");
      if (id && !seen[id]) { seen[id] = true; ids.push(id); }
    }
    return ids;
  }
  function collectQuotes(inner) {
    var quotes = [];
    var re = /<span\b[^>]*>/gi, m;
    while ((m = re.exec(inner))) {
      if (m.index < (collectQuotes.last || 0)) continue;
      var tag = m[0];
      var cls = getAttr(tag, "class");
      if (!hasClass(cls, "w-quote")) continue;
      var close = findClose(inner, "span", m.index + tag.length);
      if (!close) break;
      var qInner = inner.slice(m.index + tag.length, close.start);
      var qText = collapse(decodeEntities(qInner.replace(/<[^>]+>/g, " ")));
      var qid = getAttr(tag, "data-quote-id");
      if (!qid) {
        var domId = getAttr(tag, "id");
        if (/^wq-/.test(domId)) qid = domId.slice(3);
      }
      quotes.push({
        quoteId: qid,
        sourceId: getAttr(tag, "data-source-id"),
        text: qText,
        preview: previewText(qText, 42),
        words: countWords(qText)
      });
      re.lastIndex = close.end;
    }
    return quotes;
  }

  function makeBlock(tag, inner, start, contentStart, contentEnd, end, isFootnotes) {
    var level = tag === "H1" ? 1 : tag === "H2" ? 2 : tag === "H3" ? 3 : 0;
    var type = level ? "heading" : tag === "BLOCKQUOTE" ? "quote" : (tag === "UL" || tag === "OL") ? "list" : tag === "SECTION" ? "section" : "paragraph";
    if (tag === "SECTION" && isFootnotes) type = "footnotes";
    var text = type === "footnotes" ? "" : textOf(inner, false);
    var noQuoteText = type === "footnotes" || type === "quote" ? "" : textOf(inner, true);
    var quotes = type === "footnotes" ? [] : collectQuotes(inner);
    var citedIds = type === "footnotes" ? [] : collectCiteIds(inner);
    return {
      tag: tag,
      type: type,
      level: level,
      start: start,
      contentStart: contentStart,
      contentEnd: contentEnd,
      end: end,
      innerHtml: inner,
      text: text,
      words: countWords(text),
      noQuoteText: noQuoteText,
      noQuoteWords: countWords(noQuoteText),
      quotes: quotes,
      citedIds: citedIds
    };
  }

  function parseDraft(html) {
    html = typeof html === "string" ? html : "";
    var blocks = [];
    var re = /<(H1|H2|H3|P|BLOCKQUOTE|UL|OL|SECTION)\b[^>]*>/gi;
    var pos = 0, m;
    function addRootChunk(from, to) {
      if (to <= from) return;
      var chunk = html.slice(from, to);
      if (!chunk.trim()) return;
      blocks.push(makeBlock("#text", chunk, from, from, to, to, false));
    }
    while ((m = re.exec(html))) {
      if (m.index < pos) continue;
      var tag = m[1].toUpperCase();
      var openStart = m.index;
      var openTag = m[0];
      var openEnd = openStart + openTag.length;
      if (openStart > pos) addRootChunk(pos, openStart);
      if (/\/>\s*$/.test(openTag)) {
        blocks.push(makeBlock(tag, "", openStart, openEnd, openEnd, openEnd, false));
        pos = openEnd;
        re.lastIndex = pos;
        continue;
      }
      var close = findClose(html, tag, openEnd);
      var contentEnd = close ? close.start : html.length;
      var end = close ? close.end : html.length;
      var isFootnotes = tag === "SECTION" && /w-footnotes/.test(getAttr(openTag, "class") + " " + openTag);
      blocks.push(makeBlock(tag, html.slice(openEnd, contentEnd), openStart, openEnd, contentEnd, end, isFootnotes));
      pos = end;
      re.lastIndex = end;
    }
    if (pos < html.length) addRootChunk(pos, html.length);

    var sections = [], preamble = { blocks: [], words: 0, cited: {} };
    var current = null;
    var quotes = [], footnotesStart = -1;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.type === "footnotes") {
        if (footnotesStart === -1) footnotesStart = b.start;
        continue;
      }
      quotes = quotes.concat(b.quotes);
      if (b.type === "heading") {
        current = { heading: b, level: b.level, blocks: [], words: 0, cited: {}, end: b.end };
        sections.push(current);
      } else if (current) {
        current.blocks.push(b);
        current.words += b.words;
        current.end = b.end;
        for (var c = 0; c < b.citedIds.length; c++) current.cited[b.citedIds[c]] = true;
        for (var q = 0; q < b.quotes.length; q++) if (b.quotes[q].sourceId) current.cited[b.quotes[q].sourceId] = true;
      } else {
        preamble.blocks.push(b);
        preamble.words += b.words;
        for (var pc = 0; pc < b.citedIds.length; pc++) preamble.cited[b.citedIds[pc]] = true;
      }
    }
    var outline = [];
    for (var s = 0; s < sections.length; s++) {
      if (!sections[s].heading) continue;
      outline.push({
        text: cleanText(sections[s].heading.text, 160),
        level: sections[s].level,
        words: sections[s].words
      });
    }
    return {
      blocks: blocks,
      sections: sections,
      preamble: preamble,
      quotes: quotes,
      outline: outline,
      footnotesStart: footnotesStart,
      appendAt: footnotesStart === -1 ? html.length : footnotesStart
    };
  }

  function normHeading(text) {
    var s = String(text || "").toLowerCase();
    s = s.replace(/[\u064B-\u065F\u0670]/g, "");
    try { s = s.replace(/[^\p{L}\p{N}\s]+/gu, " "); }
    catch (e) { s = s.replace(/[^a-z0-9\u0600-\u06FF\s]+/g, " "); }
    return s.replace(/\s+/g, " ").trim();
  }
  function isIntroHeading(text, lang) {
    var n = normHeading(text);
    if (!n) return false;
    if (lang === "ar") return /(^|\s)(مقدمة|مقدمه|المقدمة|المقدمه|تمهيد|التمهيد)(\s|$)/.test(n) || /^مقدم/.test(n);
    if (lang === "fr") return /\b(introduction|intro)\b/.test(n);
    return /\b(introduction|intro)\b/.test(n);
  }
  function isConclusionHeading(text, lang) {
    var n = normHeading(text);
    if (!n) return false;
    if (lang === "ar") return /(خاتمة|خاتمه|الخاتمة|الخلاصة|خلاصة|النتائج|نتائج|استنتاجات|الاستنتاجات)/.test(n);
    if (lang === "fr") return /\b(conclusion|conclusions|résumé|resume|synthèse)\b/.test(n);
    return /\b(conclusion|conclusions|summary|results)\b/.test(n);
  }

  function sourceShortLabel(src, lang) {
    var authors = src && Array.isArray(src.authors) ? src.authors : [];
    if (authors.length) return cleanText(authors[0], 80);
    var title = cleanText(src && src.title, 80);
    if (title) return title;
    return t(lang, "noTitle");
  }
  function sourceLabel(src, lang) {
    var name = sourceShortLabel(src, lang);
    var year = cleanText(src && src.year, 20);
    return year ? name + " (" + year + ")" : name;
  }
  function citationHtml(src, lang) {
    var label = sourceShortLabel(src, lang);
    var year = cleanText(src && src.year, 20);
    var text = "(" + label + (year ? ", " + year : "") + ")";
    return '<span class="w-cite" contenteditable="false" data-source-id="' + escHtml(src.id) +
      '" data-style="apa" data-page="">' + escHtml(text) + "</span>";
  }
  function citationAction(src, lang, at, inline) {
    var cite = citationHtml(src, lang);
    return {
      type: "insert_citation",
      at: at,
      html: inline ? " " + cite : "<p>" + cite + "</p>",
      sourceId: src.id
    };
  }
  function appendCitationAction(blocks, src, lang) {
    var last = null;
    for (var i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i].type !== "footnotes") { last = blocks[i]; break; }
    }
    if (!last) return citationAction(src, lang, 0, true);
    if (last.type === "paragraph") return citationAction(src, lang, last.contentEnd, true);
    return citationAction(src, lang, last.end, false);
  }

  function findSafeCut(innerHtml) {
    var depth = 0, i = 0, len = innerHtml.length;
    var sentences = [], spaces = [];
    while (i < len) {
      if (innerHtml.charAt(i) === "<") {
        var close = innerHtml.indexOf(">", i);
        if (close === -1) break;
        var tag = innerHtml.slice(i, close + 1);
        if (tag.charAt(1) === "/") depth--;
        else if (!/\/>\s*$/.test(tag) && !/^<(br|img|hr|input)\b/i.test(tag)) depth++;
        i = close + 1;
        continue;
      }
      if (depth === 0) {
        var ch = innerHtml.charAt(i);
        if (/[.!?؟؛]/.test(ch)) {
          var next = innerHtml.charAt(i + 1);
          if (next === "" || /\s/.test(next)) sentences.push(i + 1);
        } else if (/\s/.test(ch)) {
          spaces.push(i);
        }
      }
      i++;
    }
    function nearest(list) {
      if (!list.length) return -1;
      var target = len / 2, best = -1, bestDiff = Infinity;
      for (var k = 0; k < list.length; k++) {
        var diff = Math.abs(list[k] - target);
        if (diff < bestDiff) { bestDiff = diff; best = list[k]; }
      }
      return best;
    }
    var cut = nearest(sentences);
    if (cut === -1) cut = nearest(spaces);
    return cut;
  }
  function splitParagraphHtml(block) {
    var cut = findSafeCut(block.innerHtml);
    if (cut <= 0 || cut >= block.innerHtml.length) return null;
    var left = block.innerHtml.slice(0, cut).replace(/\s+$/, "");
    var right = block.innerHtml.slice(cut).replace(/^\s+/, "");
    if (!countWords(textOf(left, false)) || !countWords(textOf(right, false))) return null;
    return "<p>" + left + "</p><p>" + right + "</p>";
  }

  function findQuoteSpan(html, quoteId) {
    var re = /<span\b[^>]*>/gi, m;
    while ((m = re.exec(html))) {
      var tag = m[0];
      var cls = getAttr(tag, "class");
      if (!hasClass(cls, "w-quote")) continue;
      var qid = getAttr(tag, "data-quote-id");
      if (!qid) {
        var domId = getAttr(tag, "id");
        if (/^wq-/.test(domId)) qid = domId.slice(3);
      }
      if (qid !== quoteId) continue;
      var close = findClose(html, "span", m.index + tag.length);
      if (!close) return null;
      return { openStart: m.index, openEnd: m.index + tag.length, tag: tag, closeStart: close.start, closeEnd: close.end };
    }
    return null;
  }

  // Zero/one/plural wording for added sources that are not used yet.
  function unusedSourcesText(lang, count, first) {
    var n = Math.max(0, Math.floor(Number(count) || 0));
    if (n === 0) return "";
    var key = n === 1 ? "unusedOne" : "unused";
    return t(lang, key, { n: n, first: first || "" });
  }

  function buildHypatiaSuggestions(input) {
    input = input || {};
    var lang = normLang(input.lang);
    var html = typeof input.html === "string" ? input.html : "";
    var sources = Array.isArray(input.sources) ? input.sources.filter(function (s) { return s && s.id; }) : [];
    var dismissed = Array.isArray(input.dismissed) ? input.dismissed : [];
    var parsed = parseDraft(html);
    var blocks = parsed.blocks.filter(function (b) { return b.type !== "footnotes"; });
    var headingSections = parsed.sections.filter(function (sec) { return sec.heading; });
    var contentWords = 0;
    for (var ci = 0; ci < blocks.length; ci++) if (blocks[ci].type !== "heading") contentWords += blocks[ci].words;
    var totalWords = 0;
    for (var ti = 0; ti < blocks.length; ti++) totalWords += blocks[ti].words;

    var sourceById = {};
    for (var si = 0; si < sources.length; si++) sourceById[sources[si].id] = sources[si];

    var usedIds = {};
    for (var bi = 0; bi < blocks.length; bi++) {
      var blk = blocks[bi];
      for (var c = 0; c < blk.citedIds.length; c++) usedIds[blk.citedIds[c]] = true;
      for (var q = 0; q < blk.quotes.length; q++) if (blk.quotes[q].sourceId) usedIds[blk.quotes[q].sourceId] = true;
    }
    var unusedSources = sources.filter(function (s) { return !usedIds[s.id]; });
    var unlinkedQuotes = parsed.quotes.filter(function (q) { return !q.sourceId || !sourceById[q.sourceId]; });

    if (!blocks.length || (headingSections.length === 0 && contentWords === 0)) {
      return {
        suggestions: [],
        outline: [],
        stats: {
          words: 0, headings: 0, sources: sources.length, unusedSources: unusedSources.length,
          quotes: parsed.quotes.length, unlinkedQuotes: unlinkedQuotes.length, longParagraphs: 0
        }
      };
    }

    var list = [], seen = {};
    function add(rule, id, title, reason, effect, action) {
      if (seen[id] || dismissed.indexOf(id) !== -1) return;
      seen[id] = true;
      list.push({ id: id, rule: rule, title: title, reason: reason, effect: effect, action: action });
    }

    var introSec = null, conclusionSec = null;
    for (var h = 0; h < headingSections.length; h++) {
      var sec = headingSections[h];
      if (!introSec && isIntroHeading(sec.heading.text, lang)) introSec = sec;
      if (!conclusionSec && isConclusionHeading(sec.heading.text, lang)) conclusionSec = sec;
    }

    // Missing introduction / conclusion.
    if (!introSec && parsed.preamble.words < 10) {
      add(
        "missing_intro", "missing-intro",
        t(lang, "missingIntro"),
        t(lang, "rMissingIntro", { n: headingSections.length }),
        t(lang, "eInsertIntro", { title: t(lang, "introTitle") }),
        { type: "insert_html", at: 0, html: "<h2>" + escHtml(t(lang, "introTitle")) + "</h2><p></p>" }
      );
    }
    if (!conclusionSec) {
      add(
        "missing_conclusion", "missing-conclusion",
        t(lang, "missingConclusion"),
        t(lang, "rMissingConclusion", { n: headingSections.length, w: totalWords }),
        t(lang, "eInsertConclusion", { title: t(lang, "conclusionTitle") }),
        { type: "insert_html", at: parsed.appendAt, html: "<h2>" + escHtml(t(lang, "conclusionTitle")) + "</h2><p></p>" }
      );
    } else if (conclusionSec.words < CONCLUSION_MIN_WORDS) {
      add(
        "short_conclusion", "short-conclusion",
        t(lang, "shortConclusion", { w: conclusionSec.words }),
        t(lang, "rShortConclusion", { w: conclusionSec.words, limit: CONCLUSION_MIN_WORDS }),
        t(lang, "eInsertEmptyEnd"),
        { type: "insert_html", at: conclusionSec.end, html: "<p></p>" }
      );
    }

    // Duplicate headings.
    var normSeen = {}, dupCount = 0;
    for (var dh = 0; dh < headingSections.length; dh++) {
      var dsec = headingSections[dh];
      var hn = normHeading(dsec.heading.text);
      if (!hn) continue;
      if (normSeen[hn]) {
        if (dupCount < MAX_DUPLICATE_CARDS) {
          dupCount++;
          var did = "duplicate-heading-" + hashText(hn) + (dupCount > 1 ? "-" + dupCount : "");
          add(
            "duplicate_heading", did,
            t(lang, "dupH", { h: cleanText(dsec.heading.text, 120) }),
            t(lang, "rDupH"),
            t(lang, "eRemoveDup"),
            { type: "remove_block", start: dsec.heading.start, end: dsec.heading.end }
          );
        }
      } else {
        normSeen[hn] = true;
      }
    }

    // Research questions derived from actual headings and empty headings.
    var questionCount = 0;
    for (var qh = 0; qh < headingSections.length && questionCount < MAX_QUESTION_CARDS; qh++) {
      var qsec = headingSections[qh];
      var htext = cleanText(qsec.heading.text, 120);
      if (!htext) continue;
      if (qsec.words === 0) {
        var gapQ = t(lang, "qGap", { h: htext });
        add(
          "research_question", "q-gap-" + hashText(normHeading(htext)),
          gapQ,
          t(lang, "rQGap", { h: htext }),
          t(lang, "eInsertAfterHeading"),
          { type: "insert_html", at: qsec.heading.end, html: "<p>" + escHtml(gapQ) + "</p>" }
        );
        questionCount++;
      } else {
        var headQ = t(lang, "qHeading", { h: htext });
        add(
          "research_question", "q-heading-" + hashText(normHeading(htext)),
          headQ,
          t(lang, "rQHeading", { h: htext, w: qsec.words }),
          t(lang, "eInsertAtEndSection"),
          { type: "insert_html", at: qsec.end, html: "<p>" + escHtml(headQ) + "</p>" }
        );
        questionCount++;
      }
    }

    // Sections with content and no source citation.
    for (var ss = 0; ss < headingSections.length; ss++) {
      var ssec = headingSections[ss];
      if (!cleanText(ssec.heading.text, 120)) continue;
      if (ssec.words < COMMENT_MIN_WORDS || Object.keys(ssec.cited).length > 0) continue;
      var shtext = cleanText(ssec.heading.text, 120);
      var srcForSection = null;
      for (var sf = 0; sf < sources.length; sf++) {
        if (!ssec.cited[sources[sf].id]) { srcForSection = sources[sf]; break; }
      }
      var secAction, secEffect;
      if (srcForSection) {
        var lastBlock = ssec.blocks[ssec.blocks.length - 1];
        if (lastBlock && lastBlock.type === "paragraph") {
          secAction = citationAction(srcForSection, lang, lastBlock.contentEnd, true);
        } else {
          secAction = citationAction(srcForSection, lang, ssec.end, false);
        }
        secEffect = t(lang, "eInsertCite", { s: sourceLabel(srcForSection, lang) });
      } else {
        secAction = { type: "focus_sources" };
        secEffect = t(lang, "eFocusSources");
      }
      add(
        "section_without_source", "section-no-source-" + hashText(normHeading(shtext)),
        t(lang, "secNoSource", { h: shtext }),
        t(lang, "rSecNoSource", { w: ssec.words }),
        secEffect, secAction
      );
    }

    // Short sections that can merge with the previous section.
    for (var ms = 1; ms < headingSections.length; ms++) {
      var msec = headingSections[ms];
      if (!cleanText(msec.heading.text, 120)) continue;
      if (msec.words === 0 || msec.words >= SHORT_SECTION_WORDS) continue;
      var mhtext = cleanText(msec.heading.text, 120);
      add(
        "merge_short_section", "merge-section-" + hashText(normHeading(mhtext)),
        t(lang, "merge", { h: mhtext, w: msec.words }),
        t(lang, "rMerge", { w: msec.words, limit: SHORT_SECTION_WORDS }),
        t(lang, "eMerge"),
        { type: "remove_block", start: msec.heading.start, end: msec.heading.end }
      );
    }

    // Unbalanced sections (largest vs smallest).
    var withWords = headingSections.filter(function (x) { return x.words > 0; });
    if (withWords.length >= 2) {
      var maxSec = withWords[0], minSec = withWords[0];
      for (var ub = 1; ub < withWords.length; ub++) {
        if (withWords[ub].words > maxSec.words) maxSec = withWords[ub];
        if (withWords[ub].words < minSec.words) minSec = withWords[ub];
      }
      if (minSec.words > 0 && maxSec.words >= minSec.words * 3 && maxSec.words >= 40) {
        var maxH = cleanText(maxSec.heading.text, 120);
        var minH = cleanText(minSec.heading.text, 120);
        var balanceQ = t(lang, "balanceQuestion", { h: maxH });
        add(
          "unbalanced_sections", "unbalanced-sections-" + hashText(normHeading(maxH)),
          t(lang, "unbalanced", { maxH: maxH, maxW: maxSec.words, minH: minH, minW: minSec.words }),
          t(lang, "rUnbalanced", {
            maxW: maxSec.words, minW: minSec.words,
            ratio: Math.round(maxSec.words / minSec.words * 10) / 10
          }),
          t(lang, "eBalance"),
          { type: "insert_html", at: maxSec.end, html: "<p>" + escHtml(balanceQ) + "</p>" }
        );
      }
    }

    // Long paragraphs with the actual word count.
    var longParagraphs = 0;
    for (var lp = 0; lp < blocks.length; lp++) {
      var pblock = blocks[lp];
      if (pblock.type !== "paragraph" || pblock.words <= LONG_PARAGRAPH_WORDS) continue;
      longParagraphs++;
      add(
        "long_paragraph", "long-paragraph-" + hashText(pblock.text),
        t(lang, "longP", { w: pblock.words, limit: LONG_PARAGRAPH_WORDS }),
        t(lang, "rLongP", { w: pblock.words, limit: LONG_PARAGRAPH_WORDS }),
        t(lang, "eSplit"),
        {
          type: "split_paragraph", start: pblock.start, end: pblock.end,
          innerHtml: pblock.innerHtml
        }
      );
    }

    // Added sources that are not cited yet.
    if (unusedSources.length) {
      var firstUnused = unusedSources[0];
      var firstUnusedLabel = sourceLabel(firstUnused, lang);
      add(
        "unused_source", "unused-sources",
        unusedSourcesText(lang, unusedSources.length, firstUnusedLabel),
        t(lang, "rUnused", { total: sources.length, used: sources.length - unusedSources.length }),
        t(lang, "eUnused", { s: firstUnusedLabel }),
        appendCitationAction(blocks, firstUnused, lang)
      );
    }

    // Marked quotes without a linked source.
    if (unlinkedQuotes.length) {
      var firstUnlinked = unlinkedQuotes[0];
      var linkSrc = sources.length ? sources[0] : null;
      var qn = unlinkedQuotes.length;
      var qTitle, qEffect, qAction;
      if (linkSrc) {
        qTitle = qn === 1
          ? t(lang, "qNoSourceOne", { preview: firstUnlinked.preview, s: sourceLabel(linkSrc, lang) })
          : t(lang, "qNoSourceGroup", { n: qn, preview: firstUnlinked.preview, s: sourceLabel(linkSrc, lang) });
        qEffect = t(lang, "eQuoteSource", { s: sourceLabel(linkSrc, lang) });
        qAction = {
          type: "link_quote", quoteId: firstUnlinked.quoteId,
          sourceId: linkSrc.id, citationHtml: citationHtml(linkSrc, lang)
        };
      } else {
        qTitle = qn === 1
          ? t(lang, "qNoSourceNoLib", { preview: firstUnlinked.preview })
          : t(lang, "qNoSourceGroupNoLib", { n: qn, preview: firstUnlinked.preview });
        qEffect = t(lang, "eFocusSource");
        qAction = { type: "focus_sources" };
      }
      add(
        "quote_without_source", "quote-no-source",
        qTitle,
        t(lang, "rQuoteNoSource", { n: qn }),
        qEffect, qAction
      );
    }

    // Quotes without commentary (marked quotes and blockquotes).
    for (var qc = 0; qc < blocks.length; qc++) {
      var qblock = blocks[qc];
      if (qblock.type === "paragraph" && qblock.quotes.length) {
        if (qblock.noQuoteWords < COMMENT_MIN_WORDS) {
          var qFirst = qblock.quotes[0];
          add(
            "quote_without_comment", "quote-no-comment-" + hashText(qblock.text),
            t(lang, "quoteNoComment", { preview: qFirst.preview }),
            t(lang, "rQuoteNoComment", { limit: COMMENT_MIN_WORDS }),
            t(lang, "eInsertEmptyAfter"),
            { type: "insert_html", at: qblock.end, html: "<p></p>" }
          );
        }
      } else if (qblock.type === "quote") {
        var hasComment = false;
        for (var nb = qc + 1; nb < blocks.length; nb++) {
          var nextBlock = blocks[nb];
          if (nextBlock.type === "heading" || nextBlock.type === "quote") break;
          if (nextBlock.type === "paragraph") {
            if (nextBlock.words === 0) continue;
            hasComment = nextBlock.noQuoteWords >= COMMENT_MIN_WORDS;
            break;
          }
          break;
        }
        if (!hasComment) {
          add(
            "quote_without_comment", "quote-no-comment-bq-" + hashText(qblock.text),
            t(lang, "quoteNoComment", { preview: previewText(qblock.text, 42) }),
            t(lang, "rQuoteNoComment", { limit: COMMENT_MIN_WORDS }),
            t(lang, "eInsertEmptyAfter"),
            { type: "insert_html", at: qblock.end, html: "<p></p>" }
          );
        }
      }
    }

    var stats = {
      words: totalWords,
      headings: headingSections.length,
      sources: sources.length,
      unusedSources: unusedSources.length,
      quotes: parsed.quotes.length,
      unlinkedQuotes: unlinkedQuotes.length,
      longParagraphs: longParagraphs
    };
    return { suggestions: list.slice(0, MAX_SUGGESTIONS), outline: parsed.outline, stats: stats };
  }

  function linkQuoteHtml(html, action) {
    var span = findQuoteSpan(html, action.quoteId);
    if (!span) return html;
    var newTag = span.tag;
    if (/\bdata-source-id\s*=\s*"/.test(newTag)) {
      newTag = newTag.replace(/\bdata-source-id\s*=\s*"[^"]*"/, 'data-source-id="' + escHtml(action.sourceId) + '"');
    } else {
      newTag = newTag.slice(0, -1) + ' data-source-id="' + escHtml(action.sourceId) + '">';
    }
    var after = html.slice(span.closeEnd);
    var hasCite = /^\s*<span\b[^>]*class="[^"]*\bw-cite\b[^"]*"/i.test(after);
    var insertion = hasCite ? "" : " " + action.citationHtml;
    return html.slice(0, span.openStart) + newTag +
      html.slice(span.openEnd, span.closeEnd) + insertion + html.slice(span.closeEnd);
  }

  function applyHypatiaAccept(html, suggestion) {
    html = typeof html === "string" ? html : "";
    var action = suggestion && suggestion.action;
    if (!action) return html;
    if (action.type === "insert_html" || action.type === "insert_citation") {
      if (typeof action.at !== "number" || action.at < 0 || action.at > html.length) return html;
      return html.slice(0, action.at) + action.html + html.slice(action.at);
    }
    if (action.type === "remove_block") {
      if (typeof action.start !== "number" || typeof action.end !== "number") return html;
      return html.slice(0, action.start) + html.slice(action.end);
    }
    if (action.type === "split_paragraph") {
      var parsed = parseDraft(html);
      // Locate the block by its exact start offset in the current HTML.
      for (var i = 0; i < parsed.blocks.length; i++) {
        var blk = parsed.blocks[i];
        if (blk.start === action.start && blk.type === "paragraph") {
          var split = splitParagraphHtml(blk);
          if (split) return html.slice(0, blk.start) + split + html.slice(blk.end);
          return html.slice(0, blk.end) + "<p></p>" + html.slice(blk.end);
        }
      }
      return html;
    }
    if (action.type === "link_quote") return linkQuoteHtml(html, action);
    return html;
  }

  global.SAL_WRITE_HYPATIA = {
    LONG_PARAGRAPH_WORDS: LONG_PARAGRAPH_WORDS,
    SHORT_SECTION_WORDS: SHORT_SECTION_WORDS,
    CONCLUSION_MIN_WORDS: CONCLUSION_MIN_WORDS,
    COMMENT_MIN_WORDS: COMMENT_MIN_WORDS,
    parseDraft: parseDraft,
    unusedSourcesText: unusedSourcesText,
    buildHypatiaSuggestions: buildHypatiaSuggestions,
    applyHypatiaAccept: applyHypatiaAccept
  };
})(typeof window !== "undefined" ? window : this);
