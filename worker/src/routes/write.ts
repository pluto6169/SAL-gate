// «محرّر البحث» / Research editor (piece 1 of Nut as a writing space).
// /write and /write/terms in Arabic, English and French, plus the private
// draft API. All draft reads/writes require the session cookie; pages are
// noindex and never appear in sitemap.xml or llms.txt. No AI/training code
// touches this content.

import { currentUser, requireUser, verifyCsrf } from "../lib/accounts";
import { escapeHtml as esc, document } from "../lib/html";
import { isLanguage, languageCookieHeader, siteLanguage, siteTheme, type Language, type Theme } from "../lib/i18n";
import { apiError, json } from "../lib/responses";
import { resolveResearchFetcher } from "../lib/research-fake";
import {
  WRITE_MAX_BYTES,
  WRITE_REQUEST_MAX_BYTES,
  WRITE_SNAPSHOTS_MAX,
  WRITE_SNAPSHOT_MAX_BYTES,
  WRITE_SNAPSHOTS_TOTAL_MAX_BYTES,
  emptyDraft,
  enforceSnapshots,
  extractCrossrefWork,
  normDoi,
  normalizeDraft,
  type WriteDraft,
  type WriteLang,
  type WriteSource
} from "../lib/write";
import { buildDocx, contentDispositionFor, normalizeExportImages } from "../lib/write-export";
import { WRITE_EXPORT_MAX_BYTES } from "../lib/write";
import type { Env } from "../types";
import type { SharePermission } from "../lib/write-collab";

// Bump this on every deployment that changes editor assets or the service
// worker, so the versioned offline cache is replaced after one reload.
const WRITE_OFFLINE_VERSION = "2026-12-30-gap-1";

function tr(lang: Language, ar: string, en: string, fr: string): string {
  return lang === "en" ? en : lang === "fr" ? fr : ar;
}

function writeLocalized(basePath: string, lang: Language): string {
  return lang === "ar" ? basePath : `/${lang}${basePath}`;
}

interface WritePathInfo {
  basePath: "/write" | "/write/terms";
  lang: Language;
}

export function writePathInfo(pathname: string): WritePathInfo | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === "/write") return { basePath: "/write", lang: "ar" };
  if (path === "/write/terms") return { basePath: "/write/terms", lang: "ar" };
  const match = /^\/(en|fr)(\/write(?:\/terms)?)$/.exec(path);
  if (!match) return null;
  const lang = match[1] === "en" ? "en" : "fr";
  const basePath = match[2] === "/write/terms" ? "/write/terms" : "/write";
  return { basePath, lang };
}

export const WRITE_UI = {
  ar: {
    title: "محرّر البحث",
    lede: "مساحة كتابة خاصة بك: نص عربي RTL وإنجليزي LTR، عناوين وفقرات وقوائم واقتباسات وحواشٍ، ومكتبة مصادر وقائمة مراجع تتحدث تلقائيًا.",
    termsLink: "خصوصية المحرر",
    signedIn: "الحفظ التلقائي مفعّل لحسابك.",
    guest: "أنت تكتب كزائر: المحرر يعمل، لكن الحفظ التلقائي في قاعدة البيانات يحتاج تسجيل الدخول.",
    login: "تسجيل الدخول للحفظ",
    draftTitle: "عنوان المسودة",
    draftTitlePlaceholder: "اكتب عنوانًا للمسودة…",
    docLang: "لغة الكتابة والاتجاه",
    citationStyle: "نمط الاقتباس والمراجع",
    editorLabel: "نص المسودة",
    editorPlaceholder: "ابدأ الكتابة هنا… استخدم شريط الأدوات للعناوين والقوائم والاقتباس والحاشية والتمييز.",
    toolbarLabel: "أدوات تنسيق النص",
    paragraph: "فقرة",
    h1: "H1 عنوان 1",
    h2: "H2 عنوان 2",
    h3: "H3 عنوان 3",
    ul: "قائمة نقطية",
    ol: "قائمة مرقمة",
    quote: "اقتباس",
    bold: "عريض",
    italic: "مائل",
    highlight: "تمييز",
    link: "رابط",
    footnote: "حاشية سفلية",
    undo: "تراجع",
    redo: "إعادة",
    words: "كلمة",
    saving: "جارٍ الحفظ…",
    saved: "تم الحفظ التلقائي",
    unsaved: "تغييرات غير محفوظة",
    saveError: "تعذّر الحفظ",
    guestStatus: "وضع الزائر: لا يوجد حفظ تلقائي",
    library: "مكتبة المصادر",
    libraryHint: "أضف مصدرًا برابط أو DOI أو يدويًا. عند جلب DOI من Crossref تبقى أي حقول غير مؤكدة فارغة دون تخمين.",
    doi: "DOI",
    doiPlaceholder: "10.xxxx/xxxxx",
    fetchDoi: "جلب من Crossref",
    fetchingDoi: "جارٍ جلب البيانات من Crossref…",
    url: "الرابط",
    author: "المؤلف (افصل بين المؤلفين بفاصلة منقوطة)",
    year: "السنة",
    sourceTitle: "عنوان المصدر",
    publisher: "الناشر أو الدورية",
    page: "الصفحة",
    addSource: "إضافة إلى المكتبة",
    sourceAdded: "أُضيف المصدر إلى المكتبة. اضغط «اقتباس» لإدراجه في النص.",
    sourceMissing: "أدخل عنوانًا أو رابطًا أو DOI على الأقل.",
    sourceBadUrl: "الرابط يجب أن يبدأ بـ http:// أو https://",
    sourceBadDoi: "صيغة DOI غير صحيحة. مثال: 10.1038/s41586-020-2649-2",
    sourceStatusNote: "الحقول اللي مش متأكدة تسيبها فاضية؛ مفيش تخمين.",
    sourceList: "المصادر المضافة",
    sourceEmpty: "لسه مفيش مصادر. أضف أول مصدر من النموذج فوق.",
    cite: "اقتباس",
    remove: "حذف",
    citePage: "الصفحة للاقتباس",
    citeNoSource: "أضف مصدرًا أولًا ثم اضغط «اقتباس».",
    markQuote: "وسم كمقتبس",
    quoteMarked: "اتوسم المقطع كمقتبس واتربط بالمصدر، واتضاف الاقتباس بعده.",
    quoteSelectFirst: "حدّد نصًا داخل المحرر أولًا، بعدها اضغط «وسم كمقتبس» جنب المصدر.",
    quoteAlreadyMarked: "المقطع المحدد موسوم كمقتبس بالفعل.",
    refsTitle: "قائمة المراجع",
    refsEmpty: "قائمة المراجع تتكوّن تلقائيًا من الاقتباسات الموجودة في النص. أدرج اقتباسًا من مكتبة المصادر.",
    reportTitle: "تقرير الاقتباس",
    reportDisclaimer: "النسب دي مبنية على المقاطع اللي المستخدم وسمها كمقتبسة، مش كشف سرقة آلي.",
    reportTotalWords: "إجمالي كلمات البحث",
    reportQuoteWords: "كلمات الاقتباس",
    reportRatio: "نسبة الاقتباس من البحث كله",
    reportLongest: "أطول مقطع مقتبس",
    reportSegments: "عدد المقاطع المقتبسة",
    reportSourceCol: "المصدر",
    reportQuotesCol: "عدد الاقتباسات",
    reportWordsCol: "عدد الكلمات",
    reportPercentCol: "النسبة",
    reportPagesCol: "الصفحات المستخدمة",
    reportEmpty: "لسه مفيش مقاطع موسومة كمقتبسة. حدّد نصًا في المحرر واضغط «وسم كمقتبس» جنب المصدر.",
    reportJump: "الانتقال إلى المقطع",
    reportWarningOverall: "تحذير: نسبة الاقتباس {p} أعلى من الحد المعقول (20%).",
    reportWarningLong: "تحذير: مقطع مقتبس فيه {w} كلمة، أعلى من 100 كلمة.",
    hypatiaTitle: "هيباتيا",
    hypatiaLede: "اقتراحات لترتيب مسودتك من قواعد على نصها ومصادرها.",
    hypatiaDisclaimer: "الاقتراحات دي مبنية على قواعد على نص مسودتك ومصادرك، مش ذكاء اصطناعي ولا موديل، ومش بتدّعي حقائق أو بتختلق مصادر.",
    hypatiaOutlineTitle: "هيكل المسودة",
    hypatiaEmpty: "لسه مفيش اقتراحات. اكتب محتوى أو أضف مصادر وهتظهر هنا.",
    hypatiaAccept: "قبول",
    hypatiaReject: "رفض",
    hypatiaUndo: "تراجع عن القبول",
    hypatiaAccepted: "تم تنفيذ الاقتراح. تقدر تتراجع عنه.",
    hypatiaRejected: "تم رفض الاقتراح ولن يظهر تاني لنفس المسودة.",
    hypatiaUndoDone: "تم التراجع عن القبول.",
    hypatiaFocusSources: "اختر مصدرًا من مكتبة المصادر ثم اربطه بالاقتباس.",
    focusTitle: "وقت البحث",
    focusDraftTime: "وقت المسودة دي",
    focusTodayTime: "وقت النهاردة",
    focusTotalTime: "إجمالي وقت البحث عندك",
    focusDisclaimer: "الوقت هنا هو وقتك الفعلي في المحرر، ومابيتحسبش وقت الخمول ولا وقت التبويب المخفي.",
    focusEffortTitle: "مجموع مجهودك",
    focusMetricWords: "الكلمات",
    focusMetricSources: "المصادر (مضافة · مقتبسة)",
    focusMetricQuoted: "المقتبس",
    focusBadgesTitle: "الشارات",
    focusBadgesEmpty: "لسه مفيش شارات. أول اقتباس أو أول 500 كلمة يفتحوا أول شارة.",
    focusBadgeUnlocked: "شارة جديدة: {b}",
    focusIdleTitle: "لسه موجود؟",
    focusIdleBody: "مفيش نشاط من 5 دقايق. اضغط «لسه موجود» عشان الجلسة تكمّل؛ لو مردّتش في دقيقتين هتقفل الجلسة وتتحسب لحد آخر نشاط.",
    focusStillHere: "لسه موجود",
    focusResumed: "تمام، العد كمل من جديد.",
    badgeFirstQuote: "أول اقتباس",
    badgeFirst500Words: "أول 500 كلمة",
    badgeFirst1000Words: "أول 1000 كلمة",
    badgeFirst5Sources: "أول 5 مصادر",
    badgeFirst10Sources: "أول 10 مصادر",
    badgeFirstExport: "أول تصدير Word",
    badgeThreeDays: "أول 3 أيام نشاط",
    badgeFirstHour: "أول ساعة بحث",
    chars: "حرف",
    pageOf: "الصفحة {p} من {n}",
    formatFont: "الخط",
    formatSize: "الحجم",
    formatColor: "لون النص",
    formatBg: "تظليل",
    underline: "تحته خط",
    strike: "يُشطب",
    sup: "نص علوي",
    sub: "نص سفلي",
    alignLeft: "محاذاة لليسار",
    alignCenter: "توسيط",
    alignRight: "محاذاة لليمين",
    alignJustify: "ضبط",
    dirRtl: "اتجاه RTL",
    dirLtr: "اتجاه LTR",
    lineSpacing: "تباعد الأسطر",
    spaceBefore: "مسافة قبل الفقرة",
    spaceAfter: "مسافة بعد الفقرة",
    listRestart: "إعادة الترقيم",
    insertImage: "صورة",
    insertTable: "جدول",
    horizontalRule: "خط فاصل",
    pageBreak: "فاصل صفحات",
    findReplace: "بحث واستبدال",
    printButton: "طباعة",
    selectAll: "تحديد الكل",
    duplicate: "تكرار",
    copy: "نسخ",
    paste: "لصق",
    clearFormat: "مسح التنسيق",
    copied: "تم النسخ.",
    pasteFailed: "اللصق غير متاح في المتصفح. استخدم Ctrl+V.",
    tableRows: "الصفوف",
    tableCols: "الأعمدة",
    tableHeaderRow: "صف عنوان",
    tableInsert: "إدراج الجدول",
    tableTools: "أدوات الجدول",
    tableAddRow: "إضافة صف",
    tableAddCol: "إضافة عمود",
    tableDeleteRow: "حذف صف",
    tableDeleteCol: "حذف عمود",
    tableToggleHeader: "صف العنوان",
    tableMerge: "دمج الخلية التالية",
    tableBorders: "حدود",
    tableHeaderColor: "لون رأس الجدول",
    tableInserted: "تم إدراج الجدول.",
    imageTools: "أدوات الصورة",
    imageWidth: "العرض",
    imageUnitPct: "نسبة %",
    imageUnitPx: "بكسل",
    imageAlign: "المحاذاة",
    imageCaption: "تعليق الصورة",
    imageAlt: "نص بديل",
    imageDelete: "حذف الصورة",
    imageIntroduce: "أضف صورة أو اسحبها أو الصقها هنا. الصور تتحفظ محليًا في متصفحك فقط ولا تُرفع لأي سيرفر.",
    imageType: "صيغة الصورة غير مدعومة. استخدم PNG أو JPEG أو WebP.",
    imageTooLarge: "الصورة أكبر من الحد (8 ميجابايت). صغّرها ثم أعد المحاولة.",
    imageInserted: "تمت إضافة الصورة محليًا وضغطها.",
    imageMissingHint: "الصورة المحلية غير موجودة في هذا المتصفح.",
    imageNeedsAlt: "أضف نصًا بديلًا للصورة.",
    imageSavedLocal: "الصور محفوظة محليًا في متصفحك فقط (IndexedDB).",
    findLabel: "ابحث عن",
    replaceLabel: "استبدل بـ",
    replaceAll: "استبدال الكل",
    findNoMatch: "مفيش نتائج.",
    findReplaced: "تم استبدال {n}.",
    close: "إغلاق",
    exportTitle: "تصدير Word",
    exportButton: "تنزيل Word (.docx)",
    exportIncludeReport: "أضف صفحة تقرير الاقتباس في آخر ملف Word",
    exporting: "جارٍ تجهيز ملف Word…",
    exported: "تم تجهيز ملف Word وبدأ التنزيل.",
    exportError: "تعذّر إنشاء ملف Word. جرّب تاني.",
    privacyNote: "المسودة خاصة افتراضيًا: لا مشاركة، ولا فهرسة، ولا استخدام في تدريب أي موديل. زر الحذف النهائي يمسحها من قاعدة البيانات نهائيًا.",
    deleteButton: "حذف المسودة نهائيًا",
    deleteTitle: "حذف المسودة نهائيًا؟",
    deleteBody: "ده الحذف النهائي. مش هينفع نرجّع المسودة بعد الحذف.",
    cancel: "إلغاء",
    confirmDelete: "احذف نهائيًا",
    deleted: "تم حذف المسودة نهائيًا.",
    deletedGuest: "سجّل الدخول أولًا لحذف المسودة المحفوظة.",
    promptLink: "اكتب رابطًا يبدأ بـ http:// أو https://",
    promptFootnote: "نص الحاشية السفلية",
    footnoteHeading: "الحواشي",
    limitError: "المسودة أكبر من الحد الأقصى (256 كيلوبايت). اختصر قليلًا ثم أعد المحاولة.",
    sessionExpired: "انتهت الجلسة. سجّل الدخول من جديد للحفظ.",
    guestFetch: "جلب DOI من Crossref متاح بعد تسجيل الدخول.",
    crossrefFound: "تم جلب البيانات من Crossref. راجعها قبل الإضافة للنص.",
    crossrefNotFound: "Crossref مالوش بيانات مؤكدة للـDOI ده. الحقول الناقصة فضلت فاضية.",
    crossrefError: "تعذّر الاتصال بـCrossref الآن. جرّب تاني أو أكمل يدويًا.",
    loaded: "تم تحميل مسودتك المحفوظة.",
    loadError: "تعذّر تحميل المسودة. حدّث الصفحة وحاول تاني.",
    termsKicker: "SAL Gate · المحرر",
    termsTitle: "خصوصية مسودة البحث",
    termsLede: "في محرّر البحث، ما تكتبه يخصّك وحدك.",
    termsPoints: [
      "البحث ملك صاحبه: أنت تحتفظ بملكية ما تكتبه.",
      "مشتركوش مع أي شخص، ولا تظهر في الصفحات العامة.",
      "مفيش تدريب على محتواه لأي موديل، ولا يستخدمه المساعد أو أي أداة ذكاء اصطناعي.",
      "تقدر تحذفه نهائيًا في أي وقت من زر الحذف داخل المحرر."
    ],
    termsStorage: "تُحفظ المسودات للمستخدمين المسجلين في قاعدة بيانات SAL Gate الخاصة، والوصول إليها بالجلسة فقط. صفحة المحرر وصفحة الخصوصية غير مفهرستين (noindex)، ومحتوى المسودات لا يدخل sitemap.xml ولا llms.txt. الحد الأقصى لحجم المسودة 256 كيلوبايت.",
    termsBack: "العودة إلى المحرر",
    analysisTitle: "أدوات التحليل",
    analysisHint: "أدوات كتابة يدوية: SWOT وFishbone وSCAMPER. البنود بتكتبها بنفسك وتتحفظ مع المسودة، ومفيش أي تحليل جاهز أو ذكاء اصطناعي.",
    analysisTabSwot: "SWOT",
    analysisTabFishbone: "Fishbone",
    analysisTabScamper: "SCAMPER",
    analysisPanelLabel: "أدوات التحليل",
    analysisNoItems: "لا بنود بعد.",
    analysisItemPlaceholder: "اكتب بندًا…",
    analysisItemLabel: "بند",
    analysisAddItem: "أضف بندًا",
    analysisEmptyItem: "اكتب نص البند أولًا.",
    analysisMoveUp: "حرّك لأعلى",
    analysisMoveDown: "حرّك لأسفل",
    analysisRemoveItem: "احذف البند",
    analysisAddBranch: "إضافة فرع",
    analysisRemoveBranch: "حذف الفرع",
    analysisBranchName: "اسم الفرع",
    analysisProblemPlaceholder: "اكتب المشكلة الرئيسية…",
    analysisMaxBranches: "الحد الأقصى 6 فروع.",
    analysisInsert: "أدرج في النص",
    analysisInserted: "تم إدراج التحليل في النص عند مكان المؤشر.",
    analysisInsertError: "تعذّر إدراج التحليل.",
    snapshotsTitle: "النسخ المحفوظة",
    snapshotsHint: "احفظ لقطة كاملة من المسودة وقت ما تحب. النسخ تتحفظ مع المسودة، وفيه لقطة تلقائية كل 10 دقايق لو المسودة اتغيرت.",
    snapshotNameLabel: "اسم النسخة (اختياري)",
    snapshotNamePlaceholder: "اكتب اسمًا للنسخة…",
    snapshotSave: "حفظ نسخة",
    snapshotEmpty: "لسه مفيش نسخ محفوظة.",
    snapshotAutoName: "نسخة {n}",
    snapshotWords: "{n} كلمة",
    snapshotPreview: "معاينة",
    snapshotClose: "إغلاق",
    snapshotCompare: "قارن بالحالية",
    snapshotRestore: "ارجع للنسخة دي",
    snapshotRename: "احفظ الاسم",
    snapshotDelete: "احذف",
    snapshotDownloadDocx: "تنزيل Word (.docx)",
    snapshotDownloadText: "تنزيل نص (.txt)",
    snapshotSaved: "تم حفظ النسخة.",
    snapshotTooLarge: "المسودة كبيرة جدًا على حفظ نسخة (الحد الأقصى 128 كيلوبايت لكل نسخة، وميجابايت واحدة لكل النسخ). احذف بعض المحتوى أو النسخ القديمة ثم أعد المحاولة.",
    snapshotLimitNamed: "وصلت للحد الأقصى 20 نسخة، وكلها مسمّاة. احذف نسخة أو غيّر اسم واحدة قبل حفظ نسخة جديدة.",
    snapshotDeleteTitle: "حذف النسخة",
    snapshotDeleteBody: "هتحذف النسخة «{name}» نهائيًا. مش هتقدر ترجعها.",
    snapshotDeleteConfirm: "احذف النسخة",
    snapshotDeleted: "تم حذف النسخة.",
    snapshotRestoreTitle: "الرجوع إلى نسخة قديمة",
    snapshotRestoreBody: "المسودة الحالية هتتبدل بالنسخة «{name}». قبل التبديل هتتحفظ نسخة تلقائية من المسودة الحالية.",
    snapshotRestoreConfirm: "ارجع للنسخة",
    snapshotRestoreDone: "رجعنا للنسخة. اتحفظت نسخة تلقائية من المسودة السابقة.",
    snapshotRestoreFailed: "تعذّر حفظ نسخة من المسودة الحالية، فما تمّش الرجوع.",
    snapshotPreviewTitle: "معاينة النسخة",
    snapshotCompareTitle: "الفرق عن المسودة الحالية",
    snapshotCompareEmpty: "مفيش فروق نصية بين النسخة والمسودة الحالية.",
    snapshotAdded: "إضافة",
    snapshotRemoved: "حذف",
    snapshotUnchanged: "بدون تغيير",
    snapshotCompareSummary: "{added} إضافة · {removed} حذف",
    snapshotAutoDone: "اتحفظت نسخة تلقائية جديدة.",
    snapshotAutoFailed: "تعذّر حفظ النسخة التلقائية: المسودة كبيرة أو وصلت للحد الأقصى.",
    snapshotNameAria: "اسم النسخة {name}",
    snapshotPreviewAria: "معاينة النسخة {name}",
    offlineTitle: "العمل بدون إنترنت",
    offlineHint: "تقدر تكتب وانت مش متصل. المسودة والنسخ المحفوظة والصور وملفات PDF بتفضل محفوظة على جهازك، ولو كنت مسجل الدخول التعديلات بتتزامن أول ما النت يرجع.",
    offlineStatusOnline: "متصل",
    offlineStatusOffline: "غير متصل، شغلك محفوظ على جهازك",
    offlineStatusSyncing: "جارٍ المزامنة…",
    offlineStatusSynced: "متزامن",
    offlineStatusGuestOnline: "متصل، وشغلك محفوظ على جهازك",
    offlineStatusConflict: "تعارض في المزامنة — اختر نسخة",
    offlineSaveFailed: "تعذّر حفظ نسخة محلية من المسودة (المساحة على الجهاز مش كفاية). نزّل نسخة أو امسح بيانات المحرر من الجهاز.",
    offlineQueueText: "فيه تعديلات محفوظة على جهازك وهتتزامن أول ما النت يرجع.",
    offlineConflictName: "نسخة العمل بدون اتصال — تعارض المزامنة",
    offlineConflictText: "السيرفر عنده نسخة أحدث من مسودتك. كلامك محفوظ في نسخة اسمها «{name}» ومش هيتضيع. اختر: تستخدم نسختك المحلية، أو ترجع لنسخة السيرفر.",
    offlineUseMine: "استخدم نسختي",
    offlineUseServer: "استخدم نسخة السيرفر",
    offlineClear: "امسح بيانات المحرر من الجهاز",
    offlineClearHint: "بيمسح النسخ المحلية بس: المسودة المحلية والطابور والنسخ المحفوظة المحلية والصور وملفات PDF. مسودتك على السيرفر مش بتتمسح.",
    offlineClearTitle: "مسح بيانات المحرر من الجهاز",
    offlineClearBody: "هيتم مسح النسخ المحلية من المتصفح: المسودة المحلية، والطابور، والنسخ المحفوظة المحلية، والصور، وملفات PDF. أي تعديل لسه مش اتزامن هيضيع. مسودتك على السيرفر مش هتتمسح.",
    offlineClearConfirm: "امسح البيانات المحلية",
    offlineClearStatus: "تم مسح البيانات المحلية من الجهاز.",
    offlinePdfOffline: "قارئ PDF مش متاح بدون اتصال دلوقتي. اتصل بالإنترنت وافتح الملف مرة واحدة، وبعدها هيشتغل أوفلاين.",
    readingTitle: "قائمة القراءة",
    readingHint: "أضف مصدرًا برابط أو ملف PDF، وعلّم ما قرأته. القائمة محفوظة مع المسودة.",
    readingUrl: "رابط المصدر",
    readingTitleField: "عنوان المصدر (اختياري)",
    readingAddLink: "إضافة رابط للقراءة",
    readingAddPdf: "إضافة ملف PDF",
    readingListTitle: "مصادر القراءة",
    readingEmpty: "لسه مفيش مصادر في قائمة القراءة.",
    readingMarkRead: "قريته",
    readingMarkUnread: "لسه",
    readingMarkReadLabel: "علّم المصدر كمقروء",
    readingMarkUnreadLabel: "رجّع المصدر لسه",
    readingOpenPdf: "اقرأ PDF",
    readingOpenLink: "افتح الرابط",
    readingBadgePdf: "PDF",
    readingBadgeLink: "رابط",
    readingBadLink: "اكتب رابطًا يبدأ بـ http:// أو https://",
    readingAddedLink: "تمت إضافة الرابط لقائمة القراءة.",
    readingAddedPdf: "تم حفظ PDF محليًا وإضافته لقائمة القراءة.",
    readingPdfLocal: "ملفات PDF تتحفظ في متصفحك فقط (IndexedDB) ولا تُرفع لأي سيرفر.",
    readingPdfType: "اختر ملف PDF صالحًا.",
    readingPdfEmpty: "ملف PDF فارغ.",
    readingPdfTooLarge: "ملف PDF أكبر من الحد (50 ميجابايت).",
    readingPdfMissing: "ملف PDF المحلي مش موجود في المتصفح ده.",
    readingPdfEncrypted: "ملف PDF مشفّر ومحمي بكلمة مرور، فمش ممكن قراءته هنا.",
    readingPdfCorrupt: "ملف PDF تالف أو غير قابل للقراءة.",
    readingPdfLoadError: "تعذّر فتح ملف PDF.",
    readingUnreadable: "غير قابل للقراءة",
    pdfReaderTitle: "قارئ PDF",
    pdfClose: "إغلاق",
    pdfSourceLabel: "المصدر",
    pdfLocalNote: "القراءة محلية بالكامل: الملف موجود في متصفحك بس.",
    pdfPrev: "السابق",
    pdfNext: "التالي",
    pdfZoomOut: "تصغير",
    pdfZoomIn: "تكبير",
    pdfQuote: "اقتبس",
    pdfPageOf: "{p} / {n}",
    pdfSelectHint: "حدّد نصًا من صفحة PDF ثم اضغط «اقتبس».",
    pdfQuoteInserted: "تمت إضافة الاقتباس إلى المسودة ومربوط بالمصدر والصفحة.",
    pdfQuoteEmpty: "حدّد نصًا داخل صفحة PDF أولًا.",
    pdfLoading: "جاري تحميل PDF محليًا…",
    pdfReady: "الصفحة جاهزة.",
    pdfSelectPage: "اختار الصفحة",
    pdfGo: "اذهب",
    pdfStatusEncrypted: "ملف PDF مشفّر ومحمي بكلمة مرور، فمش ممكن قراءته هنا. المصدر باقي في القائمة.",
    pdfStatusCorrupt: "ملف PDF تالف أو غير قابل للقراءة. المصدر باقي في القائمة.",
    pdfStatusMissing: "ملف PDF المحلي مش موجود في المتصفح ده. المصدر باقي في القائمة.",
    pdfStatusError: "تعذّر فتح ملف PDF. المصدر باقي في القائمة.",
    permissionOwner: "أنت صاحب المسودة: تقدر تعدل النص، تعلّق، تصدّر، وتدير المشاركة والحذف.",
    permissionGuest: "وضع الزائر: تقدر تكتب محليًا فقط بدون حفظ على السيرفر.",
    permissionRead: "الصلاحية: قراءة فقط — تقدر تقرأ النص والتعليقات، ومش تقدر تعدل المسودة.",
    permissionComment: "الصلاحية: تعليق — تقدر تقرأ وتكتب تعليقات وترد، والمحرر للقراءة فقط.",
    permissionEdit: "الصلاحية: تعديل — تقدر تعدل النص وتعلّق وتصدّر، ومش تقدر تشارك أو تحذف.",
    sharedFrom: "مسودة مشتركة من {name}",
    sharedExpires: "تنتهي في {date}",
    sharedNoExpiry: "من غير تاريخ انتهاء",
    sharedConflictText: "فيه نسخة أحدث على السيرفر. حمّلها قبل الحفظ؛ كلامك محفوظ في Snapshot باسم «{name}».",
    sharedRefresh: "حمّل أحدث نسخة",
    sharedNotFoundTitle: "المشاركة مش متاحة",
    sharedNotFoundBody: "الرابط ده مش صالح، أو انتهت مدته، أو اتصحبت الصلاحية. اطلب لينك جديد من صاحب المسودة.",
    shareTitle: "المشاركة والصلاحيات",
    shareHint: "شارك المسودة دي بس مع شخص عنده حساب. اختار الصلاحية والمدة، وتقدر تسحب الصلاحية في أي وقت. المسودة تفضل خاصة افتراضيًا.",
    sharePermissionLabel: "الصلاحية",
    sharePermRead: "قراءة",
    sharePermComment: "تعليق",
    sharePermEdit: "تعديل",
    shareExpiryLabel: "تاريخ الانتهاء (اختياري)",
    shareExpiryHint: "اتركه فاضي للمشاركة من غير انتهاء.",
    shareCreate: "إنشاء لينك مشاركة",
    shareCreated: "اتعمل لينك المشاركة. انسخه وابعته للمستخدم؛ مش هيظهر تاني.",
    shareLinkLabel: "لينك المشاركة",
    shareCopy: "نسخ اللينك",
    shareCopied: "اتنسخ اللينك.",
    shareListTitle: "مشارَكة مع",
    shareEmpty: "مفيش مشاركات لسه.",
    shareUnopened: "لم يُفتح بعد",
    shareNever: "لسه محصلش وصول",
    shareLastAccess: "آخر وصول: {date}",
    shareRevoke: "سحب",
    shareRevoked: "تم سحب الصلاحية واللينك بقى مقفول.",
    shareCreateError: "تعذّر إنشاء المشاركة.",
    shareRevokeError: "تعذّر سحب الصلاحية.",
    shareLogTitle: "سجل الوصول",
    shareLogEmpty: "مفيش وصول مسجل.",
    shareLogOpen: "فتح",
    shareLogEdit: "عدّل",
    shareLogComment: "علّق",
    shareLogResolve: "حل تعليق",
    shareLogLine: "{name} · {action} · {at}",
    commentTitle: "التعليقات",
    commentHint: "علّق على نص محدد أو اكتب تعليق عام. التعليقات بتفضل مربوطة بالاقتباس.",
    commentQuoteLabel: "اقتباس من النص",
    commentSelectFirst: "مفيش نص محدد — هيكون تعليق عام.",
    commentCapture: "استخدم النص المحدد",
    commentCaptureDone: "تم اختيار المقطع. اكتب التعليق واضغط أضف تعليق.",
    commentNoSelection: "حدّد نص في المحرر أولًا.",
    commentBodyLabel: "نص التعليق",
    commentBodyPlaceholder: "اكتب تعليقك…",
    commentAdd: "أضف تعليق",
    commentAdded: "اتضاف التعليق.",
    commentError: "تعذّر إضافة التعليق.",
    commentLoadError: "تعذّر تحميل التعليقات.",
    commentEmpty: "مفيش تعليقات لسه.",
    commentQuoteChanged: "النص اتغير",
    commentResolved: "محلول",
    commentResolve: "حل التعليق",
    commentReopen: "إعادة فتح",
    commentResolvedDone: "اتحل التعليق.",
    commentResolveError: "تعذّر تحديث حالة التعليق.",
    commentReply: "رد",
    commentReplyPlaceholder: "اكتب رد…",
    commentReplySend: "أرسل الرد",
    commentReplyAdded: "اتضاف الرد.",
    commentReplyError: "تعذّر إضافة الرد.",
    commentReadOnly: "صلاحيتك تسمح بقراءة التعليقات فقط.",
    semanticTitle: "البحث الدلالي المحلي",
    semanticHint: "بحث محلي بالكامل داخل جهازك: بدون إنترنت، وبدون إرسال النص لأي مكان.",
    semanticQueryLabel: "ابحث في المسودة والنسخ والمصادر والتحليل",
    semanticPlaceholder: "اكتب كلمة أو عبارة…",
    semanticSearch: "ابحث",
    semanticFilterPlace: "المكان",
    semanticPlaceAll: "كل الأماكن",
    semanticGroupDraft: "المسودة الحالية",
    semanticGroupSnapshots: "النسخ المحفوظة",
    semanticGroupReading: "القراءة والمصادر",
    semanticGroupAnalysis: "أدوات التحليل",
    semanticFilterLang: "اللغة",
    semanticLangAll: "كل اللغات",
    semanticLangAr: "العربية",
    semanticLangEn: "الإنجليزية",
    semanticLangFr: "الفرنسية",
    semanticFilterDate: "تاريخ النسخة (من)",
    semanticFilterDateHint: "يطبّق على النسخ المحفوظة.",
    semanticIndexing: "جاري بناء الفهرس المحلي… {n}%",
    semanticIndexReady: "الفهرس المحلي جاهز — بحث بدون إنترنت.",
    semanticIndexError: "تعذّر بناء الفهرس المحلي؛ البحث هيشتغل من الذاكرة.",
    semanticSearching: "جاري البحث…",
    semanticResultsCount: "{n} نتيجة",
    semanticNoResults: "لا نتائج",
    semanticNoResultsHint: "جرّب كلمة أقل، أو شوف الاقتراحات، أو غيّر الفلاتر.",
    semanticSuggestions: "اقتراحات قريبة",
    semanticSuggestSimilar: "كلمة قريبة",
    semanticSuggestSynonym: "مرادف",
    semanticRecent: "آخر عمليات البحث",
    semanticPosition: "الموضع {n}",
    semanticGoTo: "روح للمكان",
    semanticOpenSnapshot: "افتح في المعاينة",
    semanticGoSection: "اذهب للقسم",
    semanticResultTitleFallback: "مسودة بدون عنوان",
    semanticMatchPhrase: "عبارة",
    semanticMatchAll: "كل الكلمات",
    semanticMatchFuzzy: "تقريبي",
    semanticSnapshotMeta: "نسخة {date}",
    semanticSourceMeta: "مصدر",
    semanticAnalysisMeta: "تحليل",
    semanticKeyboardHint: "Ctrl/Cmd + Shift + F للبحث الدلالي.",
    semanticPanelAria: "نتائج البحث الدلالي",
    gapOpen: "رادار الفجوات",
    gapTitle: "رادار فجوات المسودة",
    gapHint: "فجوات محسوبة من نص المسودة وقائمة القراءة على جهازك فقط. لا شبكة ولا تخمين.",
    gapEmpty: "المسودة فاضية. اكتب نصًا عشان يظهر تحليل الفجوات.",
    gapNoGaps: "لا توجد فجوات في المسودة الحالية.",
    gapSummary: "{n} فجوة · {sources} مصدر · {words} كلمة",
    gapGoTo: "روح للمكان",
    gapPanelAria: "قائمة فجوات المسودة",
    termsNoJs: "لا يحتاج هذا الشرح إلى JavaScript."
  },
  en: {
    title: "Research editor",
    lede: "A private writing space: Arabic RTL and English LTR text, headings, paragraphs, lists, quotes and footnotes, a source library, and an automatic reference list.",
    termsLink: "Editor privacy",
    signedIn: "Autosave is active for your account.",
    guest: "You are writing as a guest: the editor works, but autosave to the database needs a signed-in account.",
    login: "Sign in to save",
    draftTitle: "Draft title",
    draftTitlePlaceholder: "Write a draft title…",
    docLang: "Writing language and direction",
    citationStyle: "Citation and reference style",
    editorLabel: "Draft text",
    editorPlaceholder: "Start writing here… Use the toolbar for headings, lists, quotes, footnotes and highlight.",
    toolbarLabel: "Text formatting tools",
    paragraph: "Paragraph",
    h1: "H1 Heading 1",
    h2: "H2 Heading 2",
    h3: "H3 Heading 3",
    ul: "Bulleted list",
    ol: "Numbered list",
    quote: "Quote",
    bold: "Bold",
    italic: "Italic",
    highlight: "Highlight",
    link: "Link",
    footnote: "Footnote",
    undo: "Undo",
    redo: "Redo",
    words: "words",
    saving: "Saving…",
    saved: "Autosaved",
    unsaved: "Unsaved changes",
    saveError: "Could not save",
    guestStatus: "Guest mode: no autosave",
    library: "Source library",
    libraryHint: "Add a source by URL, DOI or manually. When a DOI is fetched from Crossref, unconfirmed fields stay empty; nothing is guessed.",
    doi: "DOI",
    doiPlaceholder: "10.xxxx/xxxxx",
    fetchDoi: "Fetch from Crossref",
    fetchingDoi: "Fetching metadata from Crossref…",
    url: "URL",
    author: "Author (separate multiple authors with a semicolon)",
    year: "Year",
    sourceTitle: "Source title",
    publisher: "Publisher or journal",
    page: "Page",
    addSource: "Add to library",
    sourceAdded: "Source added to the library. Press “Cite” to insert it in the text.",
    sourceMissing: "Enter at least a title, URL or DOI.",
    sourceBadUrl: "The URL must start with http:// or https://",
    sourceBadDoi: "Invalid DOI. Example: 10.1038/s41586-020-2649-2",
    sourceStatusNote: "Leave unconfirmed fields empty; nothing is guessed.",
    sourceList: "Added sources",
    sourceEmpty: "No sources yet. Add the first source from the form above.",
    cite: "Cite",
    remove: "Remove",
    citePage: "Page for citation",
    citeNoSource: "Add a source first, then press “Cite”.",
    markQuote: "Mark as quote",
    quoteMarked: "The passage is marked as quoted, linked to its source, and a citation was added after it.",
    quoteSelectFirst: "Select text inside the editor first, then press “Mark as quote” next to the source.",
    quoteAlreadyMarked: "The selected text is already marked as quoted.",
    refsTitle: "Reference list",
    refsEmpty: "The reference list is built automatically from citations in the text. Insert a citation from the source library.",
    reportTitle: "Citation report",
    reportDisclaimer: "These percentages are based on the passages the user marked as quoted, not on automatic plagiarism detection.",
    reportTotalWords: "Total research words",
    reportQuoteWords: "Quoted words",
    reportRatio: "Quote ratio of the whole research",
    reportLongest: "Longest quoted passage",
    reportSegments: "Quoted passages",
    reportSourceCol: "Source",
    reportQuotesCol: "Quotes",
    reportWordsCol: "Words",
    reportPercentCol: "Ratio",
    reportPagesCol: "Pages used",
    reportEmpty: "No passages are marked as quoted yet. Select text in the editor and press “Mark as quote” next to the source.",
    reportJump: "Go to passage",
    reportWarningOverall: "Warning: the quote ratio is {p}, above the reasonable limit (20%).",
    reportWarningLong: "Warning: a quoted passage has {w} words, above 100 words.",
    hypatiaTitle: "Hypatia",
    hypatiaLede: "Suggestions to organize your draft, from rules on its text and sources.",
    hypatiaDisclaimer: "These suggestions are based on rules on your draft text and sources. They are not artificial intelligence or a model, and they do not claim facts or invent sources.",
    hypatiaOutlineTitle: "Draft structure",
    hypatiaEmpty: "No suggestions yet. Write content or add sources and they will appear here.",
    hypatiaAccept: "Accept",
    hypatiaReject: "Reject",
    hypatiaUndo: "Undo accept",
    hypatiaAccepted: "The suggestion was applied. You can undo it.",
    hypatiaRejected: "The suggestion was rejected and will not appear again for this draft.",
    hypatiaUndoDone: "The accept was undone.",
    hypatiaFocusSources: "Pick a source from the source library, then link it to the quote.",
    focusTitle: "Research time",
    focusDraftTime: "This draft time",
    focusTodayTime: "Today’s time",
    focusTotalTime: "Your total research time",
    focusDisclaimer: "The time here is your actual time in the editor; idle time and hidden-tab time are not counted.",
    focusEffortTitle: "Your total effort",
    focusMetricWords: "Words",
    focusMetricSources: "Sources (added · cited)",
    focusMetricQuoted: "Quoted",
    focusBadgesTitle: "Badges",
    focusBadgesEmpty: "No badges yet. Your first quote or first 500 words opens the first badge.",
    focusBadgeUnlocked: "New badge: {b}",
    focusIdleTitle: "Still there?",
    focusIdleBody: "No activity for 5 minutes. Press “Still there” to continue the session; if you do not reply in 2 minutes, the session closes and counts only up to your last activity.",
    focusStillHere: "Still there",
    focusResumed: "Good, the timer continues.",
    badgeFirstQuote: "First quote",
    badgeFirst500Words: "First 500 words",
    badgeFirst1000Words: "First 1000 words",
    badgeFirst5Sources: "First 5 sources",
    badgeFirst10Sources: "First 10 sources",
    badgeFirstExport: "First Word export",
    badgeThreeDays: "First 3 active days",
    badgeFirstHour: "First hour of research",
    chars: "characters",
    pageOf: "Page {p} of {n}",
    formatFont: "Font",
    formatSize: "Size",
    formatColor: "Text color",
    formatBg: "Shading",
    underline: "Underline",
    strike: "Strikethrough",
    sup: "Superscript",
    sub: "Subscript",
    alignLeft: "Align left",
    alignCenter: "Center",
    alignRight: "Align right",
    alignJustify: "Justify",
    dirRtl: "RTL direction",
    dirLtr: "LTR direction",
    lineSpacing: "Line spacing",
    spaceBefore: "Space before",
    spaceAfter: "Space after",
    listRestart: "Restart numbering",
    insertImage: "Image",
    insertTable: "Table",
    horizontalRule: "Horizontal line",
    pageBreak: "Page break",
    findReplace: "Find & replace",
    printButton: "Print",
    selectAll: "Select all",
    duplicate: "Duplicate",
    copy: "Copy",
    paste: "Paste",
    clearFormat: "Clear formatting",
    copied: "Copied.",
    pasteFailed: "Paste is not available in this browser. Use Ctrl+V.",
    tableRows: "Rows",
    tableCols: "Columns",
    tableHeaderRow: "Header row",
    tableInsert: "Insert table",
    tableTools: "Table tools",
    tableAddRow: "Add row",
    tableAddCol: "Add column",
    tableDeleteRow: "Delete row",
    tableDeleteCol: "Delete column",
    tableToggleHeader: "Header row",
    tableMerge: "Merge next cell",
    tableBorders: "Borders",
    tableHeaderColor: "Header color",
    tableInserted: "Table inserted.",
    imageTools: "Image tools",
    imageWidth: "Width",
    imageUnitPct: "Percent %",
    imageUnitPx: "Pixels",
    imageAlign: "Alignment",
    imageCaption: "Caption",
    imageAlt: "Alt text",
    imageDelete: "Delete image",
    imageIntroduce: "Add an image, drag it here or paste it. Images are saved in your browser only and are never uploaded to a server.",
    imageType: "Unsupported image format. Use PNG, JPEG or WebP.",
    imageTooLarge: "The image is larger than the 8 MB limit. Resize it and try again.",
    imageInserted: "The image was added locally and compressed.",
    imageMissingHint: "This local image is not available in this browser.",
    imageNeedsAlt: "Add alt text for the image.",
    imageSavedLocal: "Images stay in your browser only (IndexedDB).",
    findLabel: "Find",
    replaceLabel: "Replace with",
    replaceAll: "Replace all",
    findNoMatch: "No matches.",
    findReplaced: "Replaced {n}.",
    close: "Close",
    exportTitle: "Word export",
    exportButton: "Download Word (.docx)",
    exportIncludeReport: "Add the citation report page at the end of the Word file",
    exporting: "Preparing the Word file…",
    exported: "The Word file is ready and the download started.",
    exportError: "Could not create the Word file. Try again.",
    privacyNote: "The draft is private by default: no sharing, no indexing and no model training. The permanent delete button removes it from the database for good.",
    deleteButton: "Delete draft permanently",
    deleteTitle: "Delete the draft permanently?",
    deleteBody: "This is permanent. The draft cannot be recovered after deletion.",
    cancel: "Cancel",
    confirmDelete: "Delete permanently",
    deleted: "The draft was permanently deleted.",
    deletedGuest: "Sign in first to delete the saved draft.",
    promptLink: "Enter a URL starting with http:// or https://",
    promptFootnote: "Footnote text",
    footnoteHeading: "Footnotes",
    limitError: "The draft is larger than the 256 KB limit. Shorten it and try again.",
    sessionExpired: "Your session ended. Sign in again to save.",
    guestFetch: "DOI lookup from Crossref is available after signing in.",
    crossrefFound: "Metadata fetched from Crossref. Review it before adding it.",
    crossrefNotFound: "Crossref has no confirmed metadata for this DOI. Missing fields stay empty.",
    crossrefError: "Could not reach Crossref right now. Try again or fill the fields manually.",
    loaded: "Your saved draft was loaded.",
    loadError: "Could not load the draft. Refresh and try again.",
    termsKicker: "SAL Gate · Editor",
    termsTitle: "Research draft privacy",
    termsLede: "In the research editor, what you write belongs to you alone.",
    termsPoints: [
      "The research belongs to its owner: you keep ownership of what you write.",
      "It is never shared with anyone and never appears on public pages.",
      "Its content is never used to train any model, and no assistant or AI tool reads it.",
      "You can delete it permanently at any time with the delete button inside the editor."
    ],
    termsStorage: "Drafts are stored for signed-in users in SAL Gate’s private database, and access requires your session only. The editor and this privacy page are noindex, and draft content never enters sitemap.xml or llms.txt. Maximum draft size is 256 KB.",
    termsBack: "Back to the editor",
    analysisTitle: "Analysis tools",
    analysisHint: "Manual writing tools: SWOT, Fishbone and SCAMPER. You write the items yourself and they are saved with the draft. No ready-made analysis and no AI.",
    analysisTabSwot: "SWOT",
    analysisTabFishbone: "Fishbone",
    analysisTabScamper: "SCAMPER",
    analysisPanelLabel: "Analysis tools",
    analysisNoItems: "No items yet.",
    analysisItemPlaceholder: "Write an item…",
    analysisItemLabel: "Item",
    analysisAddItem: "Add item",
    analysisEmptyItem: "Write the item text first.",
    analysisMoveUp: "Move up",
    analysisMoveDown: "Move down",
    analysisRemoveItem: "Delete item",
    analysisAddBranch: "Add branch",
    analysisRemoveBranch: "Remove branch",
    analysisBranchName: "Branch name",
    analysisProblemPlaceholder: "Write the main problem…",
    analysisMaxBranches: "Maximum 6 branches.",
    analysisInsert: "Insert into text",
    analysisInserted: "The analysis was inserted into the text at the cursor position.",
    analysisInsertError: "Could not insert the analysis.",
    snapshotsTitle: "Saved snapshots",
    snapshotsHint: "Save a full copy of the draft at any time. Snapshots are stored with the draft, and an automatic snapshot is saved every 10 minutes when the draft has changed.",
    snapshotNameLabel: "Snapshot name (optional)",
    snapshotNamePlaceholder: "Type a name for the snapshot…",
    snapshotSave: "Save snapshot",
    snapshotEmpty: "No saved snapshots yet.",
    snapshotAutoName: "Snapshot {n}",
    snapshotWords: "{n} words",
    snapshotPreview: "Preview",
    snapshotClose: "Close",
    snapshotCompare: "Compare with current",
    snapshotRestore: "Restore this snapshot",
    snapshotRename: "Save name",
    snapshotDelete: "Delete",
    snapshotDownloadDocx: "Download Word (.docx)",
    snapshotDownloadText: "Download text (.txt)",
    snapshotSaved: "Snapshot saved.",
    snapshotTooLarge: "The draft is too large to save a snapshot (limit 128 KB per snapshot and 1 MB for all snapshots). Remove some content or old snapshots and try again.",
    snapshotLimitNamed: "You reached the limit of 20 snapshots and all of them are named. Delete a snapshot or clear one name before saving a new snapshot.",
    snapshotDeleteTitle: "Delete snapshot",
    snapshotDeleteBody: "The snapshot “{name}” will be deleted permanently. You cannot get it back.",
    snapshotDeleteConfirm: "Delete snapshot",
    snapshotDeleted: "Snapshot deleted.",
    snapshotRestoreTitle: "Restore an old snapshot",
    snapshotRestoreBody: "The current draft will be replaced by the snapshot “{name}”. An automatic snapshot of the current draft is saved before the replacement.",
    snapshotRestoreConfirm: "Restore snapshot",
    snapshotRestoreDone: "Snapshot restored. An automatic snapshot of the previous draft was saved.",
    snapshotRestoreFailed: "The current draft could not be saved as a snapshot, so the restore did not run.",
    snapshotPreviewTitle: "Snapshot preview",
    snapshotCompareTitle: "Difference from the current draft",
    snapshotCompareEmpty: "There are no text differences between the snapshot and the current draft.",
    snapshotAdded: "Added",
    snapshotRemoved: "Removed",
    snapshotUnchanged: "Unchanged",
    snapshotCompareSummary: "{added} added · {removed} removed",
    snapshotAutoDone: "A new automatic snapshot was saved.",
    snapshotAutoFailed: "Could not save the automatic snapshot: the draft is too large or the limit was reached.",
    snapshotNameAria: "Snapshot name {name}",
    snapshotPreviewAria: "Preview snapshot {name}",
    offlineTitle: "Work offline",
    offlineHint: "You can write while offline. The draft, snapshots, images and PDF files stay on your device, and when you are signed in your edits sync as soon as the network returns.",
    offlineStatusOnline: "Online",
    offlineStatusOffline: "Offline, your work is saved on your device",
    offlineStatusSyncing: "Syncing…",
    offlineStatusSynced: "Synced",
    offlineStatusGuestOnline: "Online, your work is saved on your device",
    offlineStatusConflict: "Sync conflict — choose a copy",
    offlineSaveFailed: "Could not save a local copy of the draft (not enough space on this device). Download a copy or clear editor data from this device.",
    offlineQueueText: "There are edits saved on your device. They will sync when the network returns.",
    offlineConflictName: "Offline work copy — sync conflict",
    offlineConflictText: "The server has a newer copy of your draft. Your words are saved in a snapshot named “{name}” and will not be lost. Choose: use your local copy, or use the server copy.",
    offlineUseMine: "Use my copy",
    offlineUseServer: "Use server copy",
    offlineClear: "Clear editor data from this device",
    offlineClearHint: "This clears local copies only: the local draft, sync queue, local snapshots, images and PDF files. Your draft on the server is not deleted.",
    offlineClearTitle: "Clear editor data from this device",
    offlineClearBody: "Local copies in this browser will be deleted: the local draft, sync queue, local snapshots, images and PDF files. Any edit that has not synced yet will be lost. Your draft on the server is not deleted.",
    offlineClearConfirm: "Clear local data",
    offlineClearStatus: "Local data was cleared from this device.",
    offlinePdfOffline: "The PDF reader is not available offline yet. Connect to the internet and open the file once; after that it works offline.",
    readingTitle: "Reading list",
    readingHint: "Add a source by URL or PDF file and mark what you have read. The list is saved with the draft.",
    readingUrl: "Source URL",
    readingTitleField: "Source title (optional)",
    readingAddLink: "Add link to reading list",
    readingAddPdf: "Add PDF file",
    readingListTitle: "Reading sources",
    readingEmpty: "No sources in the reading list yet.",
    readingMarkRead: "Read",
    readingMarkUnread: "Not yet",
    readingMarkReadLabel: "Mark source as read",
    readingMarkUnreadLabel: "Mark source as not read yet",
    readingOpenPdf: "Read PDF",
    readingOpenLink: "Open link",
    readingBadgePdf: "PDF",
    readingBadgeLink: "Link",
    readingBadLink: "Enter a URL starting with http:// or https://",
    readingAddedLink: "Link added to the reading list.",
    readingAddedPdf: "PDF saved locally and added to the reading list.",
    readingPdfLocal: "PDF files stay in your browser only (IndexedDB) and are never uploaded to a server.",
    readingPdfType: "Choose a valid PDF file.",
    readingPdfEmpty: "The PDF file is empty.",
    readingPdfTooLarge: "The PDF file is larger than the 50 MB limit.",
    readingPdfMissing: "This local PDF file is not available in this browser.",
    readingPdfEncrypted: "This PDF is encrypted and password-protected, so it cannot be read here.",
    readingPdfCorrupt: "This PDF is corrupt or unreadable.",
    readingPdfLoadError: "Could not open the PDF file.",
    readingUnreadable: "Unreadable",
    pdfReaderTitle: "PDF reader",
    pdfClose: "Close",
    pdfSourceLabel: "Source",
    pdfLocalNote: "Reading is fully local: the file exists in your browser only.",
    pdfPrev: "Previous",
    pdfNext: "Next",
    pdfZoomOut: "Zoom out",
    pdfZoomIn: "Zoom in",
    pdfQuote: "Quote",
    pdfPageOf: "{p} / {n}",
    pdfSelectHint: "Select text on the PDF page, then press Quote.",
    pdfQuoteInserted: "The quote was added to the draft and linked to its source and page.",
    pdfQuoteEmpty: "Select text inside the PDF page first.",
    pdfLoading: "Loading the local PDF…",
    pdfReady: "Page ready.",
    pdfSelectPage: "Choose page",
    pdfGo: "Go",
    pdfStatusEncrypted: "This PDF is encrypted and password-protected, so it cannot be read here. The source stays in the list.",
    pdfStatusCorrupt: "This PDF is corrupt or unreadable. The source stays in the list.",
    pdfStatusMissing: "This local PDF file is not available in this browser. The source stays in the list.",
    pdfStatusError: "Could not open the PDF file. The source stays in the list.",
    permissionOwner: "You own this draft: you can edit the text, comment, export, and manage sharing and deletion.",
    permissionGuest: "Guest mode: you can write locally only, without saving to the server.",
    permissionRead: "Permission: read only — you can read the text and comments, but you cannot edit the draft.",
    permissionComment: "Permission: comment — you can read, write comments and reply, and the editor is read-only.",
    permissionEdit: "Permission: edit — you can edit the text, comment and export, but you cannot share or delete.",
    sharedFrom: "Shared draft from {name}",
    sharedExpires: "Expires on {date}",
    sharedNoExpiry: "No expiry date",
    sharedConflictText: "A newer version exists on the server. Load it before saving; your words are kept in a Snapshot named “{name}”.",
    sharedRefresh: "Load the newest version",
    sharedNotFoundTitle: "This share is not available",
    sharedNotFoundBody: "This link is invalid, expired, or its permission was revoked. Ask the draft owner for a new link.",
    shareTitle: "Sharing and permissions",
    shareHint: "Share this draft only with a person who has an account. Choose the permission and duration, and revoke it at any time. The draft stays private by default.",
    sharePermissionLabel: "Permission",
    sharePermRead: "Read",
    sharePermComment: "Comment",
    sharePermEdit: "Edit",
    shareExpiryLabel: "Expiry date (optional)",
    shareExpiryHint: "Leave it empty to share without an expiry.",
    shareCreate: "Create share link",
    shareCreated: "Share link created. Copy it and send it to the user; it will not be shown again.",
    shareLinkLabel: "Share link",
    shareCopy: "Copy link",
    shareCopied: "Link copied.",
    shareListTitle: "Shared with",
    shareEmpty: "No shares yet.",
    shareUnopened: "Not opened yet",
    shareNever: "No access yet",
    shareLastAccess: "Last access: {date}",
    shareRevoke: "Revoke",
    shareRevoked: "Permission revoked and the link is now closed.",
    shareCreateError: "Could not create the share.",
    shareRevokeError: "Could not revoke the permission.",
    shareLogTitle: "Access log",
    shareLogEmpty: "No access recorded yet.",
    shareLogOpen: "Opened",
    shareLogEdit: "Edited",
    shareLogComment: "Commented",
    shareLogResolve: "Resolved a comment",
    shareLogLine: "{name} · {action} · {at}",
    commentTitle: "Comments",
    commentHint: "Comment on a specific text or write a general comment. Comments stay linked to their quote.",
    commentQuoteLabel: "Quote from the text",
    commentSelectFirst: "No text selected — this will be a general comment.",
    commentCapture: "Use selected text",
    commentCaptureDone: "Selection captured. Write the comment and press Add comment.",
    commentNoSelection: "Select text in the editor first.",
    commentBodyLabel: "Comment text",
    commentBodyPlaceholder: "Write your comment…",
    commentAdd: "Add comment",
    commentAdded: "Comment added.",
    commentError: "Could not add the comment.",
    commentLoadError: "Could not load comments.",
    commentEmpty: "No comments yet.",
    commentQuoteChanged: "Text changed",
    commentResolved: "Resolved",
    commentResolve: "Resolve comment",
    commentReopen: "Reopen",
    commentResolvedDone: "Comment resolved.",
    commentResolveError: "Could not update the comment.",
    commentReply: "Reply",
    commentReplyPlaceholder: "Write a reply…",
    commentReplySend: "Send reply",
    commentReplyAdded: "Reply added.",
    commentReplyError: "Could not add the reply.",
    commentReadOnly: "Your permission allows reading comments only.",
    semanticTitle: "Local semantic search",
    semanticHint: "Search runs fully on your device: no internet, and no draft text is sent anywhere.",
    semanticQueryLabel: "Search the draft, snapshots, sources and analysis",
    semanticPlaceholder: "Type a word or phrase…",
    semanticSearch: "Search",
    semanticFilterPlace: "Place",
    semanticPlaceAll: "All places",
    semanticGroupDraft: "Current draft",
    semanticGroupSnapshots: "Saved snapshots",
    semanticGroupReading: "Reading and sources",
    semanticGroupAnalysis: "Analysis tools",
    semanticFilterLang: "Language",
    semanticLangAll: "All languages",
    semanticLangAr: "Arabic",
    semanticLangEn: "English",
    semanticLangFr: "French",
    semanticFilterDate: "Snapshot date (from)",
    semanticFilterDateHint: "Applies to saved snapshots.",
    semanticIndexing: "Building the local index… {n}%",
    semanticIndexReady: "Local index ready — search works offline.",
    semanticIndexError: "Could not store the local index; search still works from memory.",
    semanticSearching: "Searching…",
    semanticResultsCount: "{n} results",
    semanticNoResults: "No results",
    semanticNoResultsHint: "Try fewer words, check the suggestions, or change the filters.",
    semanticSuggestions: "Nearby suggestions",
    semanticSuggestSimilar: "Similar word",
    semanticSuggestSynonym: "Synonym",
    semanticRecent: "Recent searches",
    semanticPosition: "Position {n}",
    semanticGoTo: "Go to place",
    semanticOpenSnapshot: "Open in preview",
    semanticGoSection: "Go to section",
    semanticResultTitleFallback: "Untitled draft",
    semanticMatchPhrase: "Phrase",
    semanticMatchAll: "All words",
    semanticMatchFuzzy: "Fuzzy",
    semanticSnapshotMeta: "Snapshot {date}",
    semanticSourceMeta: "Source",
    semanticAnalysisMeta: "Analysis",
    semanticKeyboardHint: "Ctrl/Cmd + Shift + F opens semantic search.",
    semanticPanelAria: "Semantic search results",
    gapOpen: "Gap radar",
    gapTitle: "Draft gap radar",
    gapHint: "Gaps computed from the draft text and reading list on your device only. No network and no guessing.",
    gapEmpty: "The draft is empty. Write text to see the gap analysis.",
    gapNoGaps: "No gaps in the current draft.",
    gapSummary: "{n} gaps · {sources} sources · {words} words",
    gapGoTo: "Go to place",
    gapPanelAria: "Draft gaps list",
    termsNoJs: "This page needs no JavaScript."
  },
  fr: {
    title: "Éditeur de recherche",
    lede: "Un espace d’écriture privé : texte arabe RTL et anglais LTR, titres, paragraphes, listes, citations et notes de bas de page, bibliothèque de sources et liste de références automatique.",
    termsLink: "Confidentialité de l’éditeur",
    signedIn: "L’enregistrement automatique est actif pour votre compte.",
    guest: "Vous écrivez en invité : l’éditeur fonctionne, mais l’enregistrement automatique en base demande un compte connecté.",
    login: "Se connecter pour enregistrer",
    draftTitle: "Titre du brouillon",
    draftTitlePlaceholder: "Écrivez un titre de brouillon…",
    docLang: "Langue d’écriture et sens",
    citationStyle: "Style de citation et de références",
    editorLabel: "Texte du brouillon",
    editorPlaceholder: "Commencez à écrire ici… Utilisez la barre d’outils pour les titres, listes, citations, notes et surlignage.",
    toolbarLabel: "Outils de mise en forme",
    paragraph: "Paragraphe",
    h1: "H1 Titre 1",
    h2: "H2 Titre 2",
    h3: "H3 Titre 3",
    ul: "Liste à puces",
    ol: "Liste numérotée",
    quote: "Citation",
    bold: "Gras",
    italic: "Italique",
    highlight: "Surligner",
    link: "Lien",
    footnote: "Note de bas de page",
    undo: "Annuler",
    redo: "Rétablir",
    words: "mots",
    saving: "Enregistrement…",
    saved: "Enregistré automatiquement",
    unsaved: "Modifications non enregistrées",
    saveError: "Échec de l’enregistrement",
    guestStatus: "Mode invité : pas d’enregistrement automatique",
    library: "Bibliothèque de sources",
    libraryHint: "Ajoutez une source par lien, DOI ou manuellement. Avec Crossref, les champs non confirmés restent vides ; rien n’est deviné.",
    doi: "DOI",
    doiPlaceholder: "10.xxxx/xxxxx",
    fetchDoi: "Récupérer depuis Crossref",
    fetchingDoi: "Récupération des métadonnées depuis Crossref…",
    url: "Lien",
    author: "Auteur (séparez plusieurs auteurs par un point-virgule)",
    year: "Année",
    sourceTitle: "Titre de la source",
    publisher: "Éditeur ou revue",
    page: "Page",
    addSource: "Ajouter à la bibliothèque",
    sourceAdded: "Source ajoutée. Cliquez sur « Citer » pour l’insérer dans le texte.",
    sourceMissing: "Saisissez au moins un titre, un lien ou un DOI.",
    sourceBadUrl: "Le lien doit commencer par http:// ou https://",
    sourceBadDoi: "DOI invalide. Exemple : 10.1038/s41586-020-2649-2",
    sourceStatusNote: "Laissez vides les champs non confirmés ; rien n’est deviné.",
    sourceList: "Sources ajoutées",
    sourceEmpty: "Aucune source. Ajoutez la première depuis le formulaire ci-dessus.",
    cite: "Citer",
    remove: "Supprimer",
    citePage: "Page pour la citation",
    citeNoSource: "Ajoutez d’abord une source, puis cliquez sur « Citer ».",
    markQuote: "Marquer comme cité",
    quoteMarked: "Le passage est marqué comme cité, lié à sa source, et une citation a été ajoutée après lui.",
    quoteSelectFirst: "Sélectionnez d’abord du texte dans l’éditeur, puis cliquez sur « Marquer comme cité » à côté de la source.",
    quoteAlreadyMarked: "Le texte sélectionné est déjà marqué comme cité.",
    refsTitle: "Liste des références",
    refsEmpty: "La liste des références se construit automatiquement à partir des citations du texte. Insérez une citation depuis la bibliothèque.",
    reportTitle: "Rapport de citation",
    reportDisclaimer: "Ces pourcentages reposent sur les passages que l’utilisateur a marqués comme cités ; ce n’est pas une détection automatique de plagiat.",
    reportTotalWords: "Mots du texte de recherche",
    reportQuoteWords: "Mots cités",
    reportRatio: "Part citée dans toute la recherche",
    reportLongest: "Plus long passage cité",
    reportSegments: "Passages cités",
    reportSourceCol: "Source",
    reportQuotesCol: "Citations",
    reportWordsCol: "Mots",
    reportPercentCol: "Part",
    reportPagesCol: "Pages utilisées",
    reportEmpty: "Aucun passage n’est encore marqué comme cité. Sélectionnez du texte dans l’éditeur et cliquez sur « Marquer comme cité » à côté de la source.",
    reportJump: "Aller au passage",
    reportWarningOverall: "Avertissement : la part citée est de {p}, au-dessus de la limite raisonnable (20 %).",
    reportWarningLong: "Avertissement : un passage cité compte {w} mots, au-delà de 100 mots.",
    hypatiaTitle: "Hypatie",
    hypatiaLede: "Des suggestions pour organiser votre brouillon, à partir de règles sur son texte et ses sources.",
    hypatiaDisclaimer: "Ces suggestions reposent sur des règles appliquées au texte de votre brouillon et à vos sources ; ce ne sont pas de l’intelligence artificielle ni un modèle, et elles n’affirment aucun fait et n’inventent aucune source.",
    hypatiaOutlineTitle: "Structure du brouillon",
    hypatiaEmpty: "Aucune suggestion pour le moment. Écrivez du contenu ou ajoutez des sources et elles apparaîtront ici.",
    hypatiaAccept: "Accepter",
    hypatiaReject: "Refuser",
    hypatiaUndo: "Annuler l’acceptation",
    hypatiaAccepted: "La suggestion a été appliquée. Vous pouvez l’annuler.",
    hypatiaRejected: "La suggestion a été refusée et n’apparaîtra plus pour ce brouillon.",
    hypatiaUndoDone: "L’acceptation a été annulée.",
    hypatiaFocusSources: "Choisissez une source dans la bibliothèque, puis liez-la à la citation.",
    focusTitle: "Temps de recherche",
    focusDraftTime: "Temps de ce brouillon",
    focusTodayTime: "Temps d’aujourd’hui",
    focusTotalTime: "Votre temps total de recherche",
    focusDisclaimer: "Le temps ici est votre temps réel dans l’éditeur ; le temps d’inactivité et le temps d’onglet masqué ne sont pas comptés.",
    focusEffortTitle: "Votre effort total",
    focusMetricWords: "Mots",
    focusMetricSources: "Sources (ajoutées · citées)",
    focusMetricQuoted: "Cité",
    focusBadgesTitle: "Badges",
    focusBadgesEmpty: "Aucun badge pour le moment. Votre première citation ou vos 500 premiers mots ouvrent le premier badge.",
    focusBadgeUnlocked: "Nouveau badge : {b}",
    focusIdleTitle: "Toujours là ?",
    focusIdleBody: "Aucune activité depuis 5 minutes. Appuyez sur « Toujours là » pour continuer la session ; sans réponse en 2 minutes, la session se ferme et ne compte que jusqu’à votre dernière activité.",
    focusStillHere: "Toujours là",
    focusResumed: "Parfait, le compteur continue.",
    badgeFirstQuote: "Première citation",
    badgeFirst500Words: "Premiers 500 mots",
    badgeFirst1000Words: "Premiers 1000 mots",
    badgeFirst5Sources: "Premières 5 sources",
    badgeFirst10Sources: "Premières 10 sources",
    badgeFirstExport: "Premier export Word",
    badgeThreeDays: "Premiers 3 jours actifs",
    badgeFirstHour: "Première heure de recherche",
    chars: "caractères",
    pageOf: "Page {p} sur {n}",
    formatFont: "Police",
    formatSize: "Taille",
    formatColor: "Couleur du texte",
    formatBg: "Fond",
    underline: "Souligné",
    strike: "Barré",
    sup: "Exposant",
    sub: "Indice",
    alignLeft: "Aligner à gauche",
    alignCenter: "Centrer",
    alignRight: "Aligner à droite",
    alignJustify: "Justifier",
    dirRtl: "Direction RTL",
    dirLtr: "Direction LTR",
    lineSpacing: "Interligne",
    spaceBefore: "Espace avant",
    spaceAfter: "Espace après",
    listRestart: "Relancer la numérotation",
    insertImage: "Image",
    insertTable: "Tableau",
    horizontalRule: "Ligne horizontale",
    pageBreak: "Saut de page",
    findReplace: "Rechercher et remplacer",
    printButton: "Imprimer",
    selectAll: "Tout sélectionner",
    duplicate: "Dupliquer",
    copy: "Copier",
    paste: "Coller",
    clearFormat: "Effacer la mise en forme",
    copied: "Copié.",
    pasteFailed: "Le collage n’est pas disponible. Utilisez Ctrl+V.",
    tableRows: "Lignes",
    tableCols: "Colonnes",
    tableHeaderRow: "Ligne d’en-tête",
    tableInsert: "Insérer le tableau",
    tableTools: "Outils du tableau",
    tableAddRow: "Ajouter une ligne",
    tableAddCol: "Ajouter une colonne",
    tableDeleteRow: "Supprimer la ligne",
    tableDeleteCol: "Supprimer la colonne",
    tableToggleHeader: "Ligne d’en-tête",
    tableMerge: "Fusionner la cellule suivante",
    tableBorders: "Bordures",
    tableHeaderColor: "Couleur d’en-tête",
    tableInserted: "Tableau inséré.",
    imageTools: "Outils de l’image",
    imageWidth: "Largeur",
    imageUnitPct: "Pourcentage %",
    imageUnitPx: "Pixels",
    imageAlign: "Alignement",
    imageCaption: "Légende",
    imageAlt: "Texte alternatif",
    imageDelete: "Supprimer l’image",
    imageIntroduce: "Ajoutez une image, glissez-la ici ou collez-la. Les images restent dans votre navigateur et ne sont jamais envoyées à un serveur.",
    imageType: "Format d’image non pris en charge. Utilisez PNG, JPEG ou WebP.",
    imageTooLarge: "L’image dépasse la limite de 8 Mo. Réduisez-la puis réessayez.",
    imageInserted: "L’image a été ajoutée localement et compressée.",
    imageMissingHint: "Cette image locale n’est pas disponible dans ce navigateur.",
    imageNeedsAlt: "Ajoutez un texte alternatif à l’image.",
    imageSavedLocal: "Les images restent dans votre navigateur uniquement (IndexedDB).",
    findLabel: "Rechercher",
    replaceLabel: "Remplacer par",
    replaceAll: "Tout remplacer",
    findNoMatch: "Aucun résultat.",
    findReplaced: "{n} remplacement(s).",
    close: "Fermer",
    exportTitle: "Export Word",
    exportButton: "Télécharger Word (.docx)",
    exportIncludeReport: "Ajouter la page du rapport de citation à la fin du fichier Word",
    exporting: "Préparation du fichier Word…",
    exported: "Le fichier Word est prêt et le téléchargement a commencé.",
    exportError: "Impossible de créer le fichier Word. Réessayez.",
    privacyNote: "Le brouillon est privé par défaut : aucun partage, aucune indexation, aucun entraînement de modèle. Le bouton de suppression définitive l’efface de la base.",
    deleteButton: "Supprimer définitivement le brouillon",
    deleteTitle: "Supprimer définitivement le brouillon ?",
    deleteBody: "Cette action est définitive. Le brouillon ne pourra pas être récupéré.",
    cancel: "Annuler",
    confirmDelete: "Supprimer définitivement",
    deleted: "Le brouillon a été supprimé définitivement.",
    deletedGuest: "Connectez-vous d’abord pour supprimer le brouillon enregistré.",
    promptLink: "Saisissez un lien commençant par http:// ou https://",
    promptFootnote: "Texte de la note de bas de page",
    footnoteHeading: "Notes",
    limitError: "Le brouillon dépasse la limite de 256 Ko. Raccourcissez-le puis réessayez.",
    sessionExpired: "Votre session a expiré. Reconnectez-vous pour enregistrer.",
    guestFetch: "La récupération DOI depuis Crossref est disponible après connexion.",
    crossrefFound: "Métadonnées récupérées depuis Crossref. Vérifiez-les avant de les ajouter.",
    crossrefNotFound: "Crossref n’a pas de métadonnées confirmées pour ce DOI. Les champs manquants restent vides.",
    crossrefError: "Impossible de joindre Crossref pour le moment. Réessayez ou remplissez manuellement.",
    loaded: "Votre brouillon enregistré a été chargé.",
    loadError: "Impossible de charger le brouillon. Actualisez et réessayez.",
    termsKicker: "SAL Gate · Éditeur",
    termsTitle: "Confidentialité du brouillon de recherche",
    termsLede: "Dans l’éditeur de recherche, ce que vous écrivez n’appartient qu’à vous.",
    termsPoints: [
      "La recherche appartient à son auteur : vous conservez la propriété de ce que vous écrivez.",
      "Elle n’est jamais partagée et n’apparaît jamais sur les pages publiques.",
      "Son contenu n’est jamais utilisé pour entraîner un modèle, et aucun assistant ni outil d’IA ne le lit.",
      "Vous pouvez le supprimer définitivement à tout moment avec le bouton de suppression dans l’éditeur."
    ],
    termsStorage: "Les brouillons sont stockés pour les utilisateurs connectés dans la base privée de SAL Gate ; l’accès exige uniquement votre session. L’éditeur et cette page sont noindex, et le contenu n’entre jamais dans sitemap.xml ni llms.txt. La taille maximale est de 256 Ko.",
    termsBack: "Retour à l’éditeur",
    analysisTitle: "Outils d’analyse",
    analysisHint: "Outils d’écriture manuels : SWOT, Fishbone et SCAMPER. Vous écrivez les points vous-même et ils sont enregistrés avec le brouillon. Aucune analyse prête et aucune IA.",
    analysisTabSwot: "SWOT",
    analysisTabFishbone: "Fishbone",
    analysisTabScamper: "SCAMPER",
    analysisPanelLabel: "Outils d’analyse",
    analysisNoItems: "Aucun point pour le moment.",
    analysisItemPlaceholder: "Écrivez un point…",
    analysisItemLabel: "Point",
    analysisAddItem: "Ajouter un point",
    analysisEmptyItem: "Écrivez d’abord le texte du point.",
    analysisMoveUp: "Monter",
    analysisMoveDown: "Descendre",
    analysisRemoveItem: "Supprimer le point",
    analysisAddBranch: "Ajouter une branche",
    analysisRemoveBranch: "Supprimer la branche",
    analysisBranchName: "Nom de la branche",
    analysisProblemPlaceholder: "Écrivez le problème principal…",
    analysisMaxBranches: "Maximum 6 branches.",
    analysisInsert: "Insérer dans le texte",
    analysisInserted: "L’analyse a été insérée dans le texte à la position du curseur.",
    analysisInsertError: "Impossible d’insérer l’analyse.",
    snapshotsTitle: "Copies enregistrées",
    snapshotsHint: "Enregistrez une copie complète du brouillon à tout moment. Les copies sont conservées avec le brouillon, et une copie automatique est enregistrée toutes les 10 minutes si le brouillon a changé.",
    snapshotNameLabel: "Nom de la copie (facultatif)",
    snapshotNamePlaceholder: "Écrivez un nom pour la copie…",
    snapshotSave: "Enregistrer une copie",
    snapshotEmpty: "Aucune copie enregistrée.",
    snapshotAutoName: "Copie {n}",
    snapshotWords: "{n} mots",
    snapshotPreview: "Aperçu",
    snapshotClose: "Fermer",
    snapshotCompare: "Comparer au brouillon actuel",
    snapshotRestore: "Revenir à cette copie",
    snapshotRename: "Enregistrer le nom",
    snapshotDelete: "Supprimer",
    snapshotDownloadDocx: "Télécharger Word (.docx)",
    snapshotDownloadText: "Télécharger le texte (.txt)",
    snapshotSaved: "Copie enregistrée.",
    snapshotTooLarge: "Le brouillon est trop volumineux pour enregistrer une copie (limite 128 Ko par copie et 1 Mo pour toutes les copies). Supprimez du contenu ou des anciennes copies puis réessayez.",
    snapshotLimitNamed: "La limite de 20 copies est atteinte et toutes sont nommées. Supprimez une copie ou effacez un nom avant d’enregistrer une nouvelle copie.",
    snapshotDeleteTitle: "Supprimer la copie",
    snapshotDeleteBody: "La copie « {name} » sera supprimée définitivement. Vous ne pourrez pas la récupérer.",
    snapshotDeleteConfirm: "Supprimer la copie",
    snapshotDeleted: "Copie supprimée.",
    snapshotRestoreTitle: "Revenir à une ancienne copie",
    snapshotRestoreBody: "Le brouillon actuel sera remplacé par la copie « {name} ». Une copie automatique du brouillon actuel est enregistrée avant le remplacement.",
    snapshotRestoreConfirm: "Revenir à la copie",
    snapshotRestoreDone: "Copie restaurée. Une copie automatique du brouillon précédent a été enregistrée.",
    snapshotRestoreFailed: "Impossible d’enregistrer le brouillon actuel comme copie, donc la restauration n’a pas eu lieu.",
    snapshotPreviewTitle: "Aperçu de la copie",
    snapshotCompareTitle: "Différence avec le brouillon actuel",
    snapshotCompareEmpty: "Aucune différence de texte entre la copie et le brouillon actuel.",
    snapshotAdded: "Ajout",
    snapshotRemoved: "Suppression",
    snapshotUnchanged: "Inchangé",
    snapshotCompareSummary: "{added} ajouts · {removed} suppressions",
    snapshotAutoDone: "Une nouvelle copie automatique a été enregistrée.",
    snapshotAutoFailed: "Impossible d’enregistrer la copie automatique : le brouillon est trop volumineux ou la limite est atteinte.",
    snapshotNameAria: "Nom de la copie {name}",
    snapshotPreviewAria: "Aperçu de la copie {name}",
    offlineTitle: "Travailler hors ligne",
    offlineHint: "Vous pouvez écrire hors ligne. Le brouillon, les copies, les images et les fichiers PDF restent sur votre appareil, et si vous êtes connecté vos modifications se synchronisent dès le retour du réseau.",
    offlineStatusOnline: "En ligne",
    offlineStatusOffline: "Hors ligne, votre travail est enregistré sur votre appareil",
    offlineStatusSyncing: "Synchronisation…",
    offlineStatusSynced: "Synchronisé",
    offlineStatusGuestOnline: "En ligne, votre travail est enregistré sur votre appareil",
    offlineStatusConflict: "Conflit de synchronisation — choisissez une copie",
    offlineSaveFailed: "Impossible d’enregistrer une copie locale du brouillon (espace insuffisant sur cet appareil). Téléchargez une copie ou effacez les données de l’éditeur de cet appareil.",
    offlineQueueText: "Des modifications sont enregistrées sur votre appareil. Elles se synchroniseront au retour du réseau.",
    offlineConflictName: "Copie hors ligne — conflit de synchronisation",
    offlineConflictText: "Le serveur a une copie plus récente de votre brouillon. Votre texte est enregistré dans une copie nommée « {name} » et ne sera pas perdu. Choisissez : utiliser votre copie locale ou la copie du serveur.",
    offlineUseMine: "Utiliser ma copie",
    offlineUseServer: "Utiliser la copie du serveur",
    offlineClear: "Effacer les données de l’éditeur de cet appareil",
    offlineClearHint: "Cela efface uniquement les copies locales : le brouillon local, la file de synchronisation, les copies locales, les images et les fichiers PDF. Votre brouillon sur le serveur n’est pas supprimé.",
    offlineClearTitle: "Effacer les données de l’éditeur de cet appareil",
    offlineClearBody: "Les copies locales de ce navigateur seront supprimées : le brouillon local, la file de synchronisation, les copies locales, les images et les fichiers PDF. Toute modification non synchronisée sera perdue. Votre brouillon sur le serveur n’est pas supprimé.",
    offlineClearConfirm: "Effacer les données locales",
    offlineClearStatus: "Les données locales ont été effacées de cet appareil.",
    offlinePdfOffline: "Le lecteur PDF n’est pas encore disponible hors ligne. Connectez-vous à Internet et ouvrez le fichier une fois ; il fonctionnera ensuite hors ligne.",
    readingTitle: "Liste de lecture",
    readingHint: "Ajoutez une source par lien ou par fichier PDF et marquez ce que vous avez lu. La liste est enregistrée avec le brouillon.",
    readingUrl: "URL de la source",
    readingTitleField: "Titre de la source (facultatif)",
    readingAddLink: "Ajouter un lien à la liste de lecture",
    readingAddPdf: "Ajouter un fichier PDF",
    readingListTitle: "Sources de lecture",
    readingEmpty: "Aucune source dans la liste de lecture pour le moment.",
    readingMarkRead: "Lu",
    readingMarkUnread: "Pas encore",
    readingMarkReadLabel: "Marquer la source comme lue",
    readingMarkUnreadLabel: "Marquer la source comme non lue",
    readingOpenPdf: "Lire le PDF",
    readingOpenLink: "Ouvrir le lien",
    readingBadgePdf: "PDF",
    readingBadgeLink: "Lien",
    readingBadLink: "Saisissez une URL commençant par http:// ou https://",
    readingAddedLink: "Lien ajouté à la liste de lecture.",
    readingAddedPdf: "PDF enregistré localement et ajouté à la liste de lecture.",
    readingPdfLocal: "Les fichiers PDF restent dans votre navigateur uniquement (IndexedDB) et ne sont jamais envoyés à un serveur.",
    readingPdfType: "Choisissez un fichier PDF valide.",
    readingPdfEmpty: "Le fichier PDF est vide.",
    readingPdfTooLarge: "Le fichier PDF dépasse la limite de 50 Mo.",
    readingPdfMissing: "Ce fichier PDF local n’est pas disponible dans ce navigateur.",
    readingPdfEncrypted: "Ce PDF est chiffré et protégé par mot de passe, il ne peut pas être lu ici.",
    readingPdfCorrupt: "Ce PDF est corrompu ou illisible.",
    readingPdfLoadError: "Impossible d’ouvrir le fichier PDF.",
    readingUnreadable: "Illisible",
    pdfReaderTitle: "Lecteur PDF",
    pdfClose: "Fermer",
    pdfSourceLabel: "Source",
    pdfLocalNote: "Lecture entièrement locale : le fichier reste dans votre navigateur.",
    pdfPrev: "Précédent",
    pdfNext: "Suivant",
    pdfZoomOut: "Zoom arrière",
    pdfZoomIn: "Zoom avant",
    pdfQuote: "Citer",
    pdfPageOf: "{p} / {n}",
    pdfSelectHint: "Sélectionnez du texte sur la page PDF, puis appuyez sur Citer.",
    pdfQuoteInserted: "La citation a été ajoutée au brouillon et liée à sa source et à sa page.",
    pdfQuoteEmpty: "Sélectionnez d’abord du texte dans la page PDF.",
    pdfLoading: "Chargement du PDF local…",
    pdfReady: "Page prête.",
    pdfSelectPage: "Choisir la page",
    pdfGo: "Aller",
    pdfStatusEncrypted: "Ce PDF est chiffré et protégé par mot de passe, il ne peut pas être lu ici. La source reste dans la liste.",
    pdfStatusCorrupt: "Ce PDF est corrompu ou illisible. La source reste dans la liste.",
    pdfStatusMissing: "Ce fichier PDF local n’est pas disponible dans ce navigateur. La source reste dans la liste.",
    pdfStatusError: "Impossible d’ouvrir le fichier PDF. La source reste dans la liste.",
    permissionOwner: "Vous êtes le propriétaire : vous pouvez modifier le texte, commenter, exporter et gérer le partage et la suppression.",
    permissionGuest: "Mode invité : vous écrivez localement seulement, sans enregistrement sur le serveur.",
    permissionRead: "Autorisation : lecture seule — vous pouvez lire le texte et les commentaires, sans modifier le brouillon.",
    permissionComment: "Autorisation : commenter — vous pouvez lire, commenter et répondre, et l’éditeur est en lecture seule.",
    permissionEdit: "Autorisation : modifier — vous pouvez modifier le texte, commenter et exporter, sans partager ni supprimer.",
    sharedFrom: "Brouillon partagé par {name}",
    sharedExpires: "Expire le {date}",
    sharedNoExpiry: "Sans date d’expiration",
    sharedConflictText: "Une version plus récente existe sur le serveur. Chargez-la avant d’enregistrer ; vos mots sont conservés dans un Snapshot nommé « {name} ».",
    sharedRefresh: "Charger la version la plus récente",
    sharedNotFoundTitle: "Ce partage n’est pas disponible",
    sharedNotFoundBody: "Ce lien est invalide, expiré ou son autorisation a été retirée. Demandez un nouveau lien au propriétaire.",
    shareTitle: "Partage et autorisations",
    shareHint: "Partagez ce brouillon uniquement avec une personne qui a un compte. Choisissez l’autorisation et la durée, et retirez-la à tout moment. Le brouillon reste privé par défaut.",
    sharePermissionLabel: "Autorisation",
    sharePermRead: "Lecture",
    sharePermComment: "Commenter",
    sharePermEdit: "Modifier",
    shareExpiryLabel: "Date d’expiration (facultatif)",
    shareExpiryHint: "Laissez vide pour partager sans expiration.",
    shareCreate: "Créer un lien de partage",
    shareCreated: "Lien de partage créé. Copiez-le et envoyez-le à l’utilisateur ; il ne sera plus affiché.",
    shareLinkLabel: "Lien de partage",
    shareCopy: "Copier le lien",
    shareCopied: "Lien copié.",
    shareListTitle: "Partagé avec",
    shareEmpty: "Aucun partage pour le moment.",
    shareUnopened: "Pas encore ouvert",
    shareNever: "Aucun accès pour le moment",
    shareLastAccess: "Dernier accès : {date}",
    shareRevoke: "Retirer",
    shareRevoked: "Autorisation retirée et le lien est maintenant fermé.",
    shareCreateError: "Impossible de créer le partage.",
    shareRevokeError: "Impossible de retirer l’autorisation.",
    shareLogTitle: "Journal des accès",
    shareLogEmpty: "Aucun accès enregistré.",
    shareLogOpen: "A ouvert",
    shareLogEdit: "A modifié",
    shareLogComment: "A commenté",
    shareLogResolve: "A résolu un commentaire",
    shareLogLine: "{name} · {action} · {at}",
    commentTitle: "Commentaires",
    commentHint: "Commentez un texte précis ou écrivez un commentaire général. Les commentaires restent liés à leur citation.",
    commentQuoteLabel: "Citation du texte",
    commentSelectFirst: "Aucun texte sélectionné — ce sera un commentaire général.",
    commentCapture: "Utiliser le texte sélectionné",
    commentCaptureDone: "Sélection prise. Écrivez le commentaire puis appuyez sur Ajouter un commentaire.",
    commentNoSelection: "Sélectionnez d’abord du texte dans l’éditeur.",
    commentBodyLabel: "Texte du commentaire",
    commentBodyPlaceholder: "Écrivez votre commentaire…",
    commentAdd: "Ajouter un commentaire",
    commentAdded: "Commentaire ajouté.",
    commentError: "Impossible d’ajouter le commentaire.",
    commentLoadError: "Impossible de charger les commentaires.",
    commentEmpty: "Aucun commentaire pour le moment.",
    commentQuoteChanged: "Le texte a changé",
    commentResolved: "Résolu",
    commentResolve: "Résoudre le commentaire",
    commentReopen: "Rouvrir",
    commentResolvedDone: "Commentaire résolu.",
    commentResolveError: "Impossible de mettre à jour le commentaire.",
    commentReply: "Répondre",
    commentReplyPlaceholder: "Écrivez une réponse…",
    commentReplySend: "Envoyer la réponse",
    commentReplyAdded: "Réponse ajoutée.",
    commentReplyError: "Impossible d’ajouter la réponse.",
    commentReadOnly: "Votre autorisation permet uniquement de lire les commentaires.",
    semanticTitle: "Recherche sémantique locale",
    semanticHint: "La recherche reste entièrement sur votre appareil : sans Internet et sans envoyer le brouillon.",
    semanticQueryLabel: "Chercher dans le brouillon, les copies, les sources et l’analyse",
    semanticPlaceholder: "Écrivez un mot ou une phrase…",
    semanticSearch: "Chercher",
    semanticFilterPlace: "Lieu",
    semanticPlaceAll: "Tous les lieux",
    semanticGroupDraft: "Brouillon actuel",
    semanticGroupSnapshots: "Copies enregistrées",
    semanticGroupReading: "Lecture et sources",
    semanticGroupAnalysis: "Outils d’analyse",
    semanticFilterLang: "Langue",
    semanticLangAll: "Toutes les langues",
    semanticLangAr: "Arabe",
    semanticLangEn: "Anglais",
    semanticLangFr: "Français",
    semanticFilterDate: "Date de la copie (à partir de)",
    semanticFilterDateHint: "S’applique aux copies enregistrées.",
    semanticIndexing: "Construction de l’index local… {n}%",
    semanticIndexReady: "Index local prêt — la recherche marche hors ligne.",
    semanticIndexError: "Impossible d’enregistrer l’index local ; la recherche reste disponible en mémoire.",
    semanticSearching: "Recherche…",
    semanticResultsCount: "{n} résultats",
    semanticNoResults: "Aucun résultat",
    semanticNoResultsHint: "Essayez moins de mots, regardez les suggestions ou changez les filtres.",
    semanticSuggestions: "Suggestions proches",
    semanticSuggestSimilar: "Mot similaire",
    semanticSuggestSynonym: "Synonyme",
    semanticRecent: "Recherches récentes",
    semanticPosition: "Position {n}",
    semanticGoTo: "Aller au passage",
    semanticOpenSnapshot: "Ouvrir dans l’aperçu",
    semanticGoSection: "Aller à la section",
    semanticResultTitleFallback: "Brouillon sans titre",
    semanticMatchPhrase: "Expression",
    semanticMatchAll: "Tous les mots",
    semanticMatchFuzzy: "Approchant",
    semanticSnapshotMeta: "Copie {date}",
    semanticSourceMeta: "Source",
    semanticAnalysisMeta: "Analyse",
    semanticKeyboardHint: "Ctrl/Cmd + Shift + F ouvre la recherche sémantique.",
    semanticPanelAria: "Résultats de la recherche sémantique",
    gapOpen: "Radar des lacunes",
    gapTitle: "Radar des lacunes du brouillon",
    gapHint: "Lacunes calculées à partir du texte et de la liste de lecture sur votre appareil uniquement. Sans réseau et sans supposition.",
    gapEmpty: "Le brouillon est vide. Écrivez du texte pour voir l’analyse des lacunes.",
    gapNoGaps: "Aucune lacune dans le brouillon actuel.",
    gapSummary: "{n} lacunes · {sources} sources · {words} mots",
    gapGoTo: "Aller au passage",
    gapPanelAria: "Liste des lacunes du brouillon",
    termsNoJs: "Cette page n’a pas besoin de JavaScript."
  }
} as const;

function headStyles(): string {
  return `<link rel="stylesheet" href="/write.css">\n<script src="/write-offline.js" defer></script>\n<script src="/write-model.js" defer></script>\n<script src="/write-pages.js" defer></script>\n<script src="/write-image.js" defer></script>\n<script src="/write-table.js" defer></script>\n<script src="/write-reading.js" defer></script>\n<script src="/write-analysis.js" defer></script>\n<script src="/write-snapshots.js" defer></script>\n<script src="/write-pdf.js" defer></script>\n<script src="/write-hypatia.js" defer></script>\n<script src="/write-focus.js" defer></script>\n<script src="/write-semantic.js" defer></script>\n<script src="/write-gap.js" defer></script>\n<script src="/write.js" defer></script>`;
}

function pageHeaders(lang: Language, url: URL): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "private, no-store",
    vary: "Cookie",
    "x-robots-tag": "noindex, nofollow"
  };
  const explicit = url.searchParams.get("lang");
  if (isLanguage(explicit)) headers["set-cookie"] = languageCookieHeader(lang);
  return headers;
}

export interface SharedEditorInfo {
  token: string;
  permission: SharePermission;
  ownerName: string;
  expiresAt: string | null;
  shareId: number;
}

export function editorPage(
  lang: Language,
  url: URL,
  user: { id: number; display_name: string; csrf_token?: string } | null,
  theme: Theme,
  options: { shared?: SharedEditorInfo } = {}
): string {
  const ui = WRITE_UI[lang];
  const docLang: WriteLang = lang;
  const shared = options.shared || null;
  const permission = shared ? shared.permission : "";
  const isOwner = Boolean(user) && !shared;
  const canEdit = shared ? permission === "edit" : true;
  const canComment = shared ? (permission === "edit" || permission === "comment") : Boolean(user);
  const canExport = shared ? permission === "edit" : true;
  const canShare = isOwner;
  const canDelete = isOwner;
  const canOffline = !shared;
  const permissionText = shared
    ? (permission === "read" ? ui.permissionRead : permission === "comment" ? ui.permissionComment : ui.permissionEdit)
    : (user ? ui.permissionOwner : ui.permissionGuest);
  const termsHref = writeLocalized("/write/terms", lang);
  const editorPath = shared ? url.pathname : writeLocalized("/write", lang);
  const loginHref = `/login?next=${encodeURIComponent(editorPath)}${lang === "ar" ? "" : `&lang=${lang}`}`;
  const opt = (value: WriteLang, label: string) =>
    `<option value="${value}"${value === docLang ? " selected" : ""}>${esc(label)}</option>`;
  const styleOpt = (value: string, label: string) =>
    `<option value="${value}"${value === "apa" ? " selected" : ""}>${esc(label)}</option>`;
  const config = {
    lang,
    docLang,
    signedIn: Boolean(user),
    userId: user ? String(user.id) : "",
    isShared: Boolean(shared),
    shared: shared ? { token: shared.token, permission: shared.permission, ownerName: shared.ownerName, expiresAt: shared.expiresAt, shareId: shared.shareId } : null,
    permission: shared ? permission : (user ? "owner" : "guest"),
    canEdit,
    canComment,
    canExport,
    canShare,
    canDelete,
    canOffline,
    offlineVersion: WRITE_OFFLINE_VERSION,
    limit: WRITE_MAX_BYTES,
    snapshotMaxBytes: WRITE_SNAPSHOT_MAX_BYTES,
    snapshotTotalMaxBytes: WRITE_SNAPSHOTS_TOTAL_MAX_BYTES,
    snapshotMaxCount: WRITE_SNAPSHOTS_MAX,
    editorPath,
    termsHref,
    strings: ui
  };
  const configJson = JSON.stringify(config).replace(/</g, "\\u003c");

  const body = `<div class="write-app" id="write-app" data-lang="${lang}" data-signed-in="${user ? "1" : "0"}" data-offline-version="${esc(WRITE_OFFLINE_VERSION)}" data-editor-path="${esc(editorPath)}">
  <header class="write-head">
    <p class="write-kicker">${esc(ui.termsKicker)} · <a href="${esc(termsHref)}">${esc(ui.termsLink)}</a></p>
    <h1>${esc(ui.title)}</h1>
    <p class="write-lede">${esc(ui.lede)}</p>
    ${user
      ? `<p class="write-auth-note">${esc(ui.signedIn)}</p>`
      : `<div class="write-signin" role="note"><p>${esc(ui.guest)}</p><a class="write-btn write-btn-primary" href="${esc(loginHref)}">${esc(ui.login)}</a></div>`}
    <div id="write-offline-bar" class="write-offline-bar" data-state="online" role="status" aria-live="polite">
      <span class="write-offline-dot" aria-hidden="true"></span>
      <span id="write-offline-status">${esc(ui.offlineStatusOnline)}</span>
    </div>
    <div id="write-permission-bar" class="write-permission-bar" data-permission="${esc(shared ? permission : (user ? "owner" : "guest"))}" role="note">
      <span class="write-permission-dot" aria-hidden="true"></span>
      <span id="write-permission-text">${esc(permissionText)}</span>
    </div>
    ${shared ? `<p id="write-shared-meta" class="write-shared-meta">${esc(ui.sharedFrom.replace("{name}", shared.ownerName))} · ${esc(shared.expiresAt ? ui.sharedExpires.replace("{date}", shared.expiresAt.slice(0, 10)) : ui.sharedNoExpiry)}</p>` : ""}
    <div id="write-shared-conflict" class="write-shared-conflict" role="alert" hidden>
      <p id="write-shared-conflict-text"></p>
      <button type="button" id="write-shared-conflict-refresh" class="write-btn write-btn-small write-btn-primary">${esc(ui.sharedRefresh)}</button>
    </div>
  </header>

  <section id="write-semantic-panel" class="write-semantic-panel" role="dialog" aria-modal="false" aria-labelledby="write-semantic-heading" hidden>
    <div class="write-semantic-head">
      <h2 id="write-semantic-heading">${esc(ui.semanticTitle)}</h2>
      <button type="button" id="write-semantic-close" class="write-btn write-btn-small">${esc(ui.close)}</button>
    </div>
    <p class="write-hint">${esc(ui.semanticHint)}</p>
    <div class="write-semantic-searchrow">
      <label class="write-field" for="write-semantic-input"><span>${esc(ui.semanticQueryLabel)}</span>
        <input id="write-semantic-input" type="search" autocomplete="off" placeholder="${esc(ui.semanticPlaceholder)}" dir="auto">
      </label>
      <button type="button" id="write-semantic-run" class="write-btn write-btn-primary">${esc(ui.semanticSearch)}</button>
    </div>
    <div class="write-semantic-filters">
      <label class="write-field" for="write-semantic-place"><span>${esc(ui.semanticFilterPlace)}</span>
        <select id="write-semantic-place">
          <option value="all">${esc(ui.semanticPlaceAll)}</option>
          <option value="draft">${esc(ui.semanticGroupDraft)}</option>
          <option value="snapshots">${esc(ui.semanticGroupSnapshots)}</option>
          <option value="reading">${esc(ui.semanticGroupReading)}</option>
          <option value="analysis">${esc(ui.semanticGroupAnalysis)}</option>
        </select>
      </label>
      <label class="write-field" for="write-semantic-lang"><span>${esc(ui.semanticFilterLang)}</span>
        <select id="write-semantic-lang">
          <option value="all">${esc(ui.semanticLangAll)}</option>
          <option value="ar">${esc(ui.semanticLangAr)}</option>
          <option value="en">${esc(ui.semanticLangEn)}</option>
          <option value="fr">${esc(ui.semanticLangFr)}</option>
        </select>
      </label>
      <label class="write-field" for="write-semantic-date"><span>${esc(ui.semanticFilterDate)}</span>
        <input id="write-semantic-date" type="date" dir="ltr" aria-describedby="write-semantic-date-hint">
      </label>
    </div>
    <p id="write-semantic-date-hint" class="write-hint">${esc(ui.semanticFilterDateHint)}</p>
    <div id="write-semantic-progress" class="write-semantic-progress" hidden>
      <progress id="write-semantic-progressbar" max="100" value="0"></progress>
      <span id="write-semantic-progress-text"></span>
    </div>
    <div id="write-semantic-recent" class="write-semantic-recent" hidden>
      <span>${esc(ui.semanticRecent)}</span>
      <div id="write-semantic-recent-list" class="write-semantic-recent-list"></div>
    </div>
    <p id="write-semantic-status" class="write-note" role="status" aria-live="polite"></p>
    <div id="write-semantic-results" class="write-semantic-results" role="listbox" aria-label="${esc(ui.semanticPanelAria)}"></div>
    <div id="write-semantic-suggestions" class="write-semantic-suggestions" hidden>
      <p class="write-hint">${esc(ui.semanticSuggestions)}</p>
      <div id="write-semantic-suggestion-list" class="write-semantic-suggestion-list"></div>
    </div>
    <p class="write-hint write-semantic-kbd">${esc(ui.semanticKeyboardHint)}</p>
  </section>

  <section id="write-gap-panel" class="write-gap-panel" role="dialog" aria-modal="false" aria-labelledby="write-gap-heading" hidden>
    <div class="write-semantic-head">
      <h2 id="write-gap-heading">${esc(ui.gapTitle)}</h2>
      <button type="button" id="write-gap-close" class="write-btn write-btn-small">${esc(ui.close)}</button>
    </div>
    <p class="write-hint">${esc(ui.gapHint)}</p>
    <p id="write-gap-summary" class="write-note" role="status" aria-live="polite"></p>
    <div id="write-gap-list" class="write-gap-list" aria-label="${esc(ui.gapPanelAria)}"></div>
  </section>

  <div class="write-layout">
    <section class="write-main" aria-label="${esc(ui.title)}">
      <div class="write-titlebar">
        <label class="write-field write-field-title" for="write-title"><span>${esc(ui.draftTitle)}</span>
          <input id="write-title" name="title" type="text" maxlength="200" autocomplete="off" placeholder="${esc(ui.draftTitlePlaceholder)}" dir="auto">
        </label>
        <div class="write-meta-controls">
          <label class="write-field" for="write-doclang"><span>${esc(ui.docLang)}</span>
            <select id="write-doclang" name="docLang">
              ${opt("ar", "العربية (RTL)")}
              ${opt("en", "English (LTR)")}
              ${opt("fr", "Français (LTR)")}
            </select>
          </label>
          <label class="write-field" for="write-style"><span>${esc(ui.citationStyle)}</span>
            <select id="write-style" name="citationStyle">
              ${styleOpt("apa", "APA 7")}
              ${styleOpt("mla", "MLA 9")}
              ${styleOpt("bibtex", "BibTeX")}
              ${styleOpt("arabic", lang === "ar" ? "نص عربي مبسّط" : lang === "fr" ? "Texte arabe simplifié" : "Arabic simplified")}
            </select>
          </label>
        </div>
      </div>

      <div class="write-toolbar" role="toolbar" aria-label="${esc(ui.toolbarLabel)}">
        <div class="write-toolgroup">
          <button type="button" class="write-tool" data-cmd="p">${esc(ui.paragraph)}</button>
          <button type="button" class="write-tool" data-cmd="h1">${esc(ui.h1)}</button>
          <button type="button" class="write-tool" data-cmd="h2">${esc(ui.h2)}</button>
          <button type="button" class="write-tool" data-cmd="h3">${esc(ui.h3)}</button>
          <button type="button" class="write-tool" data-cmd="ul">${esc(ui.ul)}</button>
          <button type="button" class="write-tool" data-cmd="ol">${esc(ui.ol)}</button>
          <button type="button" class="write-tool" data-cmd="list-restart">${esc(ui.listRestart)}</button>
          <button type="button" class="write-tool" data-cmd="blockquote">${esc(ui.quote)}</button>
        </div>
        <div class="write-toolgroup">
          <button type="button" class="write-tool" data-cmd="bold"><strong>${esc(ui.bold)}</strong></button>
          <button type="button" class="write-tool" data-cmd="italic"><em>${esc(ui.italic)}</em></button>
          <button type="button" class="write-tool" data-cmd="underline"><u>${esc(ui.underline)}</u></button>
          <button type="button" class="write-tool" data-cmd="strike"><s>${esc(ui.strike)}</s></button>
          <button type="button" class="write-tool" data-cmd="mark">${esc(ui.highlight)}</button>
          <button type="button" class="write-tool" data-cmd="sup">${esc(ui.sup)}</button>
          <button type="button" class="write-tool" data-cmd="sub">${esc(ui.sub)}</button>
          <button type="button" class="write-tool" data-cmd="link">${esc(ui.link)}</button>
          <button type="button" class="write-tool" data-cmd="footnote">${esc(ui.footnote)}</button>
          <button type="button" class="write-tool" data-cmd="clear-format">${esc(ui.clearFormat)}</button>
        </div>
        <div class="write-toolgroup write-toolgroup-format">
          <label class="write-tool-field" for="write-font"><span>${esc(ui.formatFont)}</span>
            <select id="write-font"><option value="Arial" selected>Arial</option><option value="Simplified Arabic">Simplified Arabic</option><option value="Calibri">Calibri</option><option value="Times New Roman">Times New Roman</option></select>
          </label>
          <label class="write-tool-field" for="write-size"><span>${esc(ui.formatSize)}</span>
            <select id="write-size"><option>10</option><option>11</option><option selected>12</option><option>14</option><option>16</option><option>18</option><option>20</option><option>22</option><option>24</option></select>
          </label>
          <label class="write-tool-field write-tool-color" for="write-color"><span>${esc(ui.formatColor)}</span><input id="write-color" type="color" value="#111111"></label>
          <label class="write-tool-field write-tool-color" for="write-bg"><span>${esc(ui.formatBg)}</span><input id="write-bg" type="color" value="#fff3a3"></label>
        </div>
        <div class="write-toolgroup">
          <button type="button" class="write-tool" data-cmd="align-left" aria-label="${esc(ui.alignLeft)}">${esc(ui.alignLeft)}</button>
          <button type="button" class="write-tool" data-cmd="align-center" aria-label="${esc(ui.alignCenter)}">${esc(ui.alignCenter)}</button>
          <button type="button" class="write-tool" data-cmd="align-right" aria-label="${esc(ui.alignRight)}">${esc(ui.alignRight)}</button>
          <button type="button" class="write-tool" data-cmd="align-justify" aria-label="${esc(ui.alignJustify)}">${esc(ui.alignJustify)}</button>
          <button type="button" class="write-tool" data-cmd="dir-rtl">${esc(ui.dirRtl)}</button>
          <button type="button" class="write-tool" data-cmd="dir-ltr">${esc(ui.dirLtr)}</button>
          <label class="write-tool-field" for="write-line"><span>${esc(ui.lineSpacing)}</span>
            <select id="write-line"><option value="1">1</option><option value="1.5" selected>1.5</option><option value="2">2</option></select>
          </label>
          <label class="write-tool-field" for="write-before"><span>${esc(ui.spaceBefore)}</span>
            <input id="write-before" type="number" min="0" max="144" step="6" value="0" dir="ltr">
          </label>
          <label class="write-tool-field" for="write-after"><span>${esc(ui.spaceAfter)}</span>
            <input id="write-after" type="number" min="0" max="144" step="6" value="0" dir="ltr">
          </label>
        </div>
        <div class="write-toolgroup">
          <button type="button" class="write-tool" data-cmd="image">${esc(ui.insertImage)}</button>
          <button type="button" class="write-tool" data-cmd="table">${esc(ui.insertTable)}</button>
          <button type="button" class="write-tool" data-cmd="hr">${esc(ui.horizontalRule)}</button>
          <button type="button" class="write-tool" data-cmd="page-break">${esc(ui.pageBreak)}</button>
          <button type="button" class="write-tool" data-cmd="find">${esc(ui.findReplace)}</button>
          <button type="button" class="write-tool" id="write-gap-open">${esc(ui.gapOpen)}</button>
          <button type="button" class="write-tool" data-cmd="print">${esc(ui.printButton)}</button>
          <button type="button" class="write-tool" data-cmd="select-all">${esc(ui.selectAll)}</button>
          <button type="button" class="write-tool" data-cmd="duplicate">${esc(ui.duplicate)}</button>
          <button type="button" class="write-tool" data-cmd="copy">${esc(ui.copy)}</button>
          <button type="button" class="write-tool" data-cmd="paste">${esc(ui.paste)}</button>
          <button type="button" class="write-tool" data-cmd="undo">${esc(ui.undo)}</button>
          <button type="button" class="write-tool" data-cmd="redo">${esc(ui.redo)}</button>
        </div>
      </div>
      <input id="write-image-input" type="file" accept="image/png,image/jpeg,image/webp" hidden>
      <p class="write-hint write-image-hint">${esc(ui.imageIntroduce)} ${esc(ui.imageSavedLocal)}</p>

      <div id="write-image-panel" class="write-panel" role="group" aria-label="${esc(ui.imageTools)}" hidden>
        <strong class="write-panel-title">${esc(ui.imageTools)}</strong>
        <label class="write-tool-field" for="write-image-width"><span>${esc(ui.imageWidth)}</span>
          <input id="write-image-width" type="number" min="10" max="1400" step="1" value="100" dir="ltr">
          <select id="write-image-unit"><option value="pct">${esc(ui.imageUnitPct)}</option><option value="px">${esc(ui.imageUnitPx)}</option></select>
        </label>
        <div class="write-panel-group" role="group" aria-label="${esc(ui.imageAlign)}">
          <button type="button" class="write-tool" data-image-align="left">${esc(ui.alignLeft)}</button>
          <button type="button" class="write-tool" data-image-align="center">${esc(ui.alignCenter)}</button>
          <button type="button" class="write-tool" data-image-align="right">${esc(ui.alignRight)}</button>
        </div>
        <label class="write-tool-field" for="write-image-caption"><span>${esc(ui.imageCaption)}</span><input id="write-image-caption" type="text" maxlength="500" dir="auto"></label>
        <label class="write-tool-field" for="write-image-alt"><span>${esc(ui.imageAlt)}</span><input id="write-image-alt" type="text" maxlength="500" dir="auto"></label>
        <button type="button" class="write-tool write-tool-danger" data-image-cmd="delete">${esc(ui.imageDelete)}</button>
      </div>

      <div id="write-table-panel" class="write-panel" role="group" aria-label="${esc(ui.insertTable)}" hidden>
        <strong class="write-panel-title">${esc(ui.insertTable)}</strong>
        <label class="write-tool-field" for="write-table-rows"><span>${esc(ui.tableRows)}</span><input id="write-table-rows" type="number" min="1" max="30" value="3" dir="ltr"></label>
        <label class="write-tool-field" for="write-table-cols"><span>${esc(ui.tableCols)}</span><input id="write-table-cols" type="number" min="1" max="12" value="3" dir="ltr"></label>
        <label class="write-check" for="write-table-header"><input id="write-table-header" type="checkbox" checked> <span>${esc(ui.tableHeaderRow)}</span></label>
        <button type="button" class="write-btn write-btn-small write-btn-primary" id="write-table-insert">${esc(ui.tableInsert)}</button>
      </div>

      <div id="write-table-tools" class="write-panel write-panel-tools" role="toolbar" aria-label="${esc(ui.tableTools)}" hidden>
        <strong class="write-panel-title">${esc(ui.tableTools)}</strong>
        <button type="button" class="write-tool" data-table-cmd="add-row">${esc(ui.tableAddRow)}</button>
        <button type="button" class="write-tool" data-table-cmd="add-col">${esc(ui.tableAddCol)}</button>
        <button type="button" class="write-tool" data-table-cmd="del-row">${esc(ui.tableDeleteRow)}</button>
        <button type="button" class="write-tool" data-table-cmd="del-col">${esc(ui.tableDeleteCol)}</button>
        <button type="button" class="write-tool" data-table-cmd="toggle-header">${esc(ui.tableToggleHeader)}</button>
        <button type="button" class="write-tool" data-table-cmd="merge">${esc(ui.tableMerge)}</button>
        <button type="button" class="write-tool" data-table-cmd="borders">${esc(ui.tableBorders)}</button>
        <button type="button" class="write-tool" data-table-cmd="align-left">${esc(ui.alignLeft)}</button>
        <button type="button" class="write-tool" data-table-cmd="align-center">${esc(ui.alignCenter)}</button>
        <button type="button" class="write-tool" data-table-cmd="align-right">${esc(ui.alignRight)}</button>
        <button type="button" class="write-tool" data-table-cmd="dir-rtl">${esc(ui.dirRtl)}</button>
        <button type="button" class="write-tool" data-table-cmd="dir-ltr">${esc(ui.dirLtr)}</button>
        <label class="write-tool-field write-tool-color" for="write-table-header-color"><span>${esc(ui.tableHeaderColor)}</span><input id="write-table-header-color" type="color" value="#d9e2f3"></label>
      </div>

      <div id="write-find-panel" class="write-panel" role="group" aria-label="${esc(ui.findReplace)}" hidden>
        <label class="write-tool-field" for="write-find"><span>${esc(ui.findLabel)}</span><input id="write-find" type="text" maxlength="200" dir="auto"></label>
        <label class="write-tool-field" for="write-replace"><span>${esc(ui.replaceLabel)}</span><input id="write-replace" type="text" maxlength="200" dir="auto"></label>
        <button type="button" class="write-tool" id="write-replace-all">${esc(ui.replaceAll)}</button>
        <button type="button" class="write-tool" id="write-find-close">${esc(ui.close)}</button>
        <span id="write-find-status" class="write-note" role="status" aria-live="polite"></span>
      </div>

      <div class="write-paper">
        <div id="write-editor" class="write-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(ui.editorLabel)}" data-placeholder="${esc(ui.editorPlaceholder)}" dir="${lang === "ar" ? "rtl" : "ltr"}" lang="${lang}" spellcheck="true"></div>
      </div>

      <div class="write-statusbar">
        <span id="write-wordcount" class="write-wordcount" aria-live="off">0 ${esc(ui.words)}</span>
        <span id="write-charcount" class="write-charcount" aria-live="off">0 ${esc(ui.chars)}</span>
        <span id="write-pagecount" class="write-pagecount" aria-live="off">${esc(ui.pageOf.replace("{p}", "1").replace("{n}", "1"))}</span>
        <span id="write-status" class="write-status" role="status" aria-live="polite" data-state="${user ? "saved" : "guest"}">${esc(user ? ui.saved : ui.guestStatus)}</span>
      </div>

      <section id="write-pdf-panel" class="write-pdf-panel" aria-labelledby="write-pdf-heading" hidden>
        <div class="write-pdf-head">
          <h2 id="write-pdf-heading">${esc(ui.pdfReaderTitle)}</h2>
          <button type="button" id="write-pdf-close" class="write-btn write-btn-small">${esc(ui.pdfClose)}</button>
        </div>
        <p id="write-pdf-source" class="write-pdf-source"></p>
        <p class="write-pdf-local">${esc(ui.pdfLocalNote)}</p>
        <div class="write-pdf-toolbar" role="group" aria-label="${esc(ui.pdfReaderTitle)}">
          <button type="button" id="write-pdf-prev" class="write-tool">${esc(ui.pdfPrev)}</button>
          <span id="write-pdf-pageinfo" class="write-pdf-pageinfo" aria-live="polite">1 / 1</span>
          <button type="button" id="write-pdf-next" class="write-tool">${esc(ui.pdfNext)}</button>
          <span class="write-pdf-zoom">
            <button type="button" id="write-pdf-zoom-out" class="write-tool" aria-label="${esc(ui.pdfZoomOut)}">−</button>
            <span id="write-pdf-zoomlabel" aria-live="polite">100%</span>
            <button type="button" id="write-pdf-zoom-in" class="write-tool" aria-label="${esc(ui.pdfZoomIn)}">+</button>
          </span>
          <button type="button" id="write-pdf-quote" class="write-btn write-btn-primary" disabled>${esc(ui.pdfQuote)}</button>
        </div>
        <p id="write-pdf-hint" class="write-hint">${esc(ui.pdfSelectHint)}</p>
        <p id="write-pdf-status" class="write-note" role="status" aria-live="polite"></p>
        <div id="write-pdf-stage" class="write-pdf-stage">
          <div id="write-pdf-page" class="write-pdf-page">
            <canvas id="write-pdf-canvas" aria-label="${esc(ui.pdfReaderTitle)}"></canvas>
            <div id="write-pdf-text" class="write-pdf-text-layer"></div>
          </div>
        </div>
      </section>

      <section id="write-focus" class="write-focus" aria-labelledby="write-focus-heading" data-write-focus>
        <h2 id="write-focus-heading">${esc(ui.focusTitle)}</h2>
        <dl class="write-focus-times">
          <div><dt>${esc(ui.focusDraftTime)}</dt><dd id="write-focus-draft">00:00</dd></div>
          <div><dt>${esc(ui.focusTodayTime)}</dt><dd id="write-focus-today">00:00</dd></div>
          <div><dt>${esc(ui.focusTotalTime)}</dt><dd id="write-focus-total">00:00</dd></div>
        </dl>
        <p class="write-focus-disclaimer">${esc(ui.focusDisclaimer)}</p>
        <div class="write-focus-effort">
          <h3>${esc(ui.focusEffortTitle)}</h3>
          <dl class="write-focus-stats">
            <div><dt>${esc(ui.focusMetricWords)}</dt><dd id="write-focus-words">0</dd></div>
            <div><dt>${esc(ui.focusMetricSources)}</dt><dd id="write-focus-sources">0 · 0</dd></div>
            <div><dt>${esc(ui.focusMetricQuoted)}</dt><dd id="write-focus-quoted">0</dd></div>
          </dl>
        </div>
        <div class="write-focus-badges">
          <h3>${esc(ui.focusBadgesTitle)}</h3>
          <ul id="write-focus-badges" class="write-focus-badge-list"></ul>
          <p id="write-focus-badges-empty" class="write-empty">${esc(ui.focusBadgesEmpty)}</p>
        </div>
        <p id="write-focus-status" class="write-note" role="status" aria-live="polite"></p>
      </section>

      <section id="write-export" class="write-export" aria-labelledby="write-export-heading"${canExport ? "" : " hidden"}>
        <h2 id="write-export-heading">${esc(ui.exportTitle)}</h2>
        <label class="write-check" for="write-include-report"><input id="write-include-report" type="checkbox" checked> <span>${esc(ui.exportIncludeReport)}</span></label>
        <button type="button" id="write-export-docx" class="write-btn write-btn-primary">${esc(ui.exportButton)}</button>
        <p id="write-export-status" class="write-note" role="status" aria-live="polite"></p>
      </section>

      <section id="write-references" class="write-references" aria-labelledby="write-refs-heading" data-write-references>
        <h2 id="write-refs-heading">${esc(ui.refsTitle)}</h2>
        <div id="write-refs-list" class="write-refs-list"></div>
      </section>

      <section id="write-quote-report" class="write-report" aria-labelledby="write-report-heading" data-write-report${canExport ? "" : " hidden"}>
        <h2 id="write-report-heading">${esc(ui.reportTitle)}</h2>
        <p class="write-disclaimer">${esc(ui.reportDisclaimer)}</p>
        <div id="write-report-body" class="write-report-body"></div>
      </section>

      <div class="write-danger"${canDelete ? "" : " hidden"}>
        <p>${esc(ui.privacyNote)}</p>
        <button type="button" id="write-delete" class="write-btn write-btn-danger"${user ? "" : " disabled"}>${esc(ui.deleteButton)}</button>
      </div>
    </section>

    <aside class="write-side" aria-label="${esc(ui.library)}">
      <section id="write-hypatia" class="write-hypatia" aria-labelledby="write-hypatia-heading" data-write-hypatia>
        <h2 id="write-hypatia-heading">${esc(ui.hypatiaTitle)}</h2>
        <p class="write-hint">${esc(ui.hypatiaLede)}</p>
        <p class="write-disclaimer">${esc(ui.hypatiaDisclaimer)}</p>
        <h3>${esc(ui.hypatiaOutlineTitle)}</h3>
        <ol id="write-hypatia-outline" class="write-hypatia-outline"></ol>
        <p id="write-hypatia-empty" class="write-empty">${esc(ui.hypatiaEmpty)}</p>
        <div id="write-hypatia-list" class="write-hypatia-list"></div>
        <div class="write-hypatia-foot">
          <button type="button" id="write-hypatia-undo" class="write-btn write-btn-small" hidden>${esc(ui.hypatiaUndo)}</button>
          <p id="write-hypatia-status" class="write-note" role="status" aria-live="polite"></p>
        </div>
      </section>
      <section id="write-analysis" class="write-analysis" aria-labelledby="write-analysis-heading">
        <h2 id="write-analysis-heading">${esc(ui.analysisTitle)}</h2>
        <p class="write-hint">${esc(ui.analysisHint)}</p>
        <div class="write-analysis-tabs" role="tablist" aria-label="${esc(ui.analysisPanelLabel)}">
          <button type="button" role="tab" id="write-analysis-tab-swot" class="write-analysis-tab" data-analysis-tab="swot" aria-selected="true" aria-controls="write-analysis-panel">${esc(ui.analysisTabSwot)}</button>
          <button type="button" role="tab" id="write-analysis-tab-fishbone" class="write-analysis-tab" data-analysis-tab="fishbone" aria-selected="false" aria-controls="write-analysis-panel">${esc(ui.analysisTabFishbone)}</button>
          <button type="button" role="tab" id="write-analysis-tab-scamper" class="write-analysis-tab" data-analysis-tab="scamper" aria-selected="false" aria-controls="write-analysis-panel">${esc(ui.analysisTabScamper)}</button>
        </div>
        <div id="write-analysis-panel" class="write-analysis-panel" role="tabpanel" aria-labelledby="write-analysis-tab-swot"></div>
        <div class="write-analysis-actions">
          <button type="button" id="write-analysis-insert" class="write-btn write-btn-primary">${esc(ui.analysisInsert)}</button>
        </div>
        <p id="write-analysis-status" class="write-note" role="status" aria-live="polite"></p>
      </section>
      <section id="write-reading" class="write-reading" aria-labelledby="write-reading-heading">
        <h2 id="write-reading-heading">${esc(ui.readingTitle)}</h2>
        <p class="write-hint">${esc(ui.readingHint)}</p>
        <form id="write-reading-link-form" class="write-source-form" novalidate>
          <label class="write-field" for="write-reading-url"><span>${esc(ui.readingUrl)}</span>
            <input id="write-reading-url" name="reading-url" type="url" inputmode="url" autocomplete="off" dir="ltr" placeholder="https://…">
          </label>
          <label class="write-field" for="write-reading-title"><span>${esc(ui.readingTitleField)}</span>
            <input id="write-reading-title" name="reading-title" type="text" maxlength="500" autocomplete="off" dir="auto">
          </label>
          <button type="submit" id="write-reading-add-link" class="write-btn">${esc(ui.readingAddLink)}</button>
        </form>
        <div class="write-reading-pdf-row">
          <input id="write-reading-pdf-input" type="file" accept="application/pdf,.pdf" hidden>
          <button type="button" id="write-reading-add-pdf" class="write-btn">${esc(ui.readingAddPdf)}</button>
          <p class="write-hint">${esc(ui.readingPdfLocal)}</p>
        </div>
        <p id="write-reading-status" class="write-note" role="status" aria-live="polite"></p>
        <h3>${esc(ui.readingListTitle)}</h3>
        <p id="write-reading-empty" class="write-empty">${esc(ui.readingEmpty)}</p>
        <ul id="write-reading-list" class="write-reading-list"></ul>
      </section>
      <section class="write-library">
        <h2>${esc(ui.library)}</h2>
        <p class="write-hint">${esc(ui.libraryHint)}</p>
        <form id="write-source-form" class="write-source-form" novalidate>
          <div class="write-form-group">
            <label class="write-field" for="write-doi"><span>${esc(ui.doi)}</span>
              <input id="write-doi" name="doi" type="text" inputmode="url" autocomplete="off" dir="ltr" placeholder="${esc(ui.doiPlaceholder)}">
            </label>
            <button type="button" id="write-fetch-doi" class="write-btn">${esc(ui.fetchDoi)}</button>
          </div>
          <p class="write-note">${esc(ui.sourceStatusNote)}</p>
          <label class="write-field" for="write-url"><span>${esc(ui.url)}</span>
            <input id="write-url" name="url" type="url" autocomplete="off" dir="ltr" placeholder="https://…">
          </label>
          <label class="write-field" for="write-author"><span>${esc(ui.author)}</span>
            <input id="write-author" name="author" type="text" autocomplete="off" dir="auto">
          </label>
          <div class="write-form-row">
            <label class="write-field" for="write-year"><span>${esc(ui.year)}</span>
              <input id="write-year" name="year" type="text" inputmode="numeric" autocomplete="off" dir="ltr" placeholder="2024">
            </label>
            <label class="write-field" for="write-source-page"><span>${esc(ui.page)}</span>
              <input id="write-source-page" name="page" type="text" autocomplete="off" dir="ltr">
            </label>
          </div>
          <label class="write-field" for="write-source-title"><span>${esc(ui.sourceTitle)}</span>
            <input id="write-source-title" name="title" type="text" autocomplete="off" dir="auto">
          </label>
          <label class="write-field" for="write-publisher"><span>${esc(ui.publisher)}</span>
            <input id="write-publisher" name="publisher" type="text" autocomplete="off" dir="auto">
          </label>
          <p id="write-source-status" class="write-note" role="status" aria-live="polite"></p>
          <button type="submit" id="write-add-source" class="write-btn write-btn-primary">${esc(ui.addSource)}</button>
        </form>
        <h3>${esc(ui.sourceList)}</h3>
        <p id="write-sources-empty" class="write-empty">${esc(ui.sourceEmpty)}</p>
        <ul id="write-source-list" class="write-source-list"></ul>
      </section>
      <section id="write-comments" class="write-comments" aria-labelledby="write-comments-heading"${(user ? "" : " hidden")}>
        <h2 id="write-comments-heading">${esc(ui.commentTitle)}</h2>
        <p class="write-hint">${esc(ui.commentHint)}</p>
        <div id="write-comment-compose" class="write-comment-compose"${canComment ? "" : " hidden"}>
          <label class="write-field" for="write-comment-quote"><span>${esc(ui.commentQuoteLabel)}</span>
            <textarea id="write-comment-quote" rows="2" maxlength="500" readonly placeholder="${esc(ui.commentSelectFirst)}"></textarea>
          </label>
          <button type="button" id="write-comment-capture" class="write-btn write-btn-small">${esc(ui.commentCapture)}</button>
          <label class="write-field" for="write-comment-body"><span>${esc(ui.commentBodyLabel)}</span>
            <textarea id="write-comment-body" rows="3" maxlength="2000" placeholder="${esc(ui.commentBodyPlaceholder)}"></textarea>
          </label>
          <button type="button" id="write-comment-add" class="write-btn write-btn-primary">${esc(ui.commentAdd)}</button>
        </div>
        <p id="write-comment-readonly" class="write-hint"${canComment ? " hidden" : ""}>${esc(ui.commentReadOnly)}</p>
        <p id="write-comment-status" class="write-note" role="status" aria-live="polite"></p>
        <p id="write-comment-empty" class="write-empty">${esc(ui.commentEmpty)}</p>
        <ul id="write-comment-list" class="write-comment-list"></ul>
      </section>
      <section id="write-sharing" class="write-sharing" aria-labelledby="write-sharing-heading"${canShare ? "" : " hidden"}>
        <h2 id="write-sharing-heading">${esc(ui.shareTitle)}</h2>
        <p class="write-hint">${esc(ui.shareHint)}</p>
        <form id="write-share-form" class="write-share-form" novalidate>
          <label class="write-field" for="write-share-permission"><span>${esc(ui.sharePermissionLabel)}</span>
            <select id="write-share-permission">
              <option value="read">${esc(ui.sharePermRead)}</option>
              <option value="comment">${esc(ui.sharePermComment)}</option>
              <option value="edit">${esc(ui.sharePermEdit)}</option>
            </select>
          </label>
          <label class="write-field" for="write-share-expiry"><span>${esc(ui.shareExpiryLabel)}</span>
            <input id="write-share-expiry" type="date" dir="ltr">
          </label>
          <p class="write-hint">${esc(ui.shareExpiryHint)}</p>
          <button type="submit" id="write-share-create" class="write-btn write-btn-primary">${esc(ui.shareCreate)}</button>
        </form>
        <p id="write-share-status" class="write-note" role="status" aria-live="polite"></p>
        <div id="write-share-link-box" class="write-share-link-box" hidden>
          <label class="write-field" for="write-share-link"><span>${esc(ui.shareLinkLabel)}</span>
            <input id="write-share-link" type="text" readonly dir="ltr">
          </label>
          <button type="button" id="write-share-copy" class="write-btn write-btn-small">${esc(ui.shareCopy)}</button>
        </div>
        <h3>${esc(ui.shareListTitle)}</h3>
        <p id="write-share-empty" class="write-empty">${esc(ui.shareEmpty)}</p>
        <ul id="write-share-list" class="write-share-list"></ul>
        <h3>${esc(ui.shareLogTitle)}</h3>
        <p id="write-share-log-empty" class="write-empty">${esc(ui.shareLogEmpty)}</p>
        <ul id="write-share-log" class="write-share-log"></ul>
      </section>
      <section id="write-offline" class="write-offline" aria-labelledby="write-offline-heading"${canOffline ? "" : " hidden"}>
        <h2 id="write-offline-heading">${esc(ui.offlineTitle)}</h2>
        <p class="write-hint">${esc(ui.offlineHint)}</p>
        <p id="write-offline-queue-text" class="write-hint" hidden>${esc(ui.offlineQueueText)}</p>
        <div id="write-offline-conflict" class="write-offline-conflict" hidden>
          <p id="write-offline-conflict-text"></p>
          <div class="write-offline-actions">
            <button type="button" id="write-offline-use-mine" class="write-btn write-btn-small write-btn-primary">${esc(ui.offlineUseMine)}</button>
            <button type="button" id="write-offline-use-server" class="write-btn write-btn-small">${esc(ui.offlineUseServer)}</button>
          </div>
        </div>
        <button type="button" id="write-offline-clear" class="write-btn write-btn-danger">${esc(ui.offlineClear)}</button>
        <p class="write-hint">${esc(ui.offlineClearHint)}</p>
        <p id="write-offline-clear-status" class="write-note" role="status" aria-live="polite"></p>
      </section>
      <section id="write-snapshots" class="write-snapshots" aria-labelledby="write-snapshots-heading"${canEdit ? "" : " hidden"}>
        <h2 id="write-snapshots-heading">${esc(ui.snapshotsTitle)}</h2>
        <p class="write-hint">${esc(ui.snapshotsHint)}</p>
        <form id="write-snapshot-form" class="write-snapshot-form" novalidate>
          <label class="write-field" for="write-snapshot-name"><span>${esc(ui.snapshotNameLabel)}</span>
            <input id="write-snapshot-name" name="snapshot-name" type="text" maxlength="80" autocomplete="off" dir="auto" placeholder="${esc(ui.snapshotNamePlaceholder)}">
          </label>
          <button type="submit" id="write-snapshot-save" class="write-btn write-btn-primary">${esc(ui.snapshotSave)}</button>
        </form>
        <p id="write-snapshot-status" class="write-note" role="status" aria-live="polite"></p>
        <p id="write-snapshot-empty" class="write-empty">${esc(ui.snapshotEmpty)}</p>
        <ul id="write-snapshot-list" class="write-snapshot-list"></ul>
        <div id="write-snapshot-preview" class="write-snapshot-preview" hidden>
          <div class="write-snapshot-preview-head">
            <h3 id="write-snapshot-preview-title">${esc(ui.snapshotPreviewTitle)}</h3>
            <button type="button" id="write-snapshot-preview-close" class="write-btn write-btn-small">${esc(ui.snapshotClose)}</button>
          </div>
          <p id="write-snapshot-preview-meta" class="write-hint"></p>
          <div id="write-snapshot-preview-body" class="write-snapshot-preview-body" dir="auto"></div>
          <div class="write-snapshot-compare-actions">
            <button type="button" id="write-snapshot-compare" class="write-btn write-btn-small">${esc(ui.snapshotCompare)}</button>
          </div>
          <div id="write-snapshot-compare-box" class="write-snapshot-compare" hidden>
            <h4>${esc(ui.snapshotCompareTitle)}</h4>
            <p id="write-snapshot-compare-summary" class="write-hint"></p>
            <p id="write-snapshot-compare-empty" class="write-empty">${esc(ui.snapshotCompareEmpty)}</p>
            <ol id="write-snapshot-compare-list" class="write-snapshot-compare-list"></ol>
          </div>
        </div>
      </section>
    </aside>
  </div>

  <div id="write-focus-idle" class="write-focus-idle" role="dialog" aria-labelledby="write-focus-idle-title" hidden>
    <h2 id="write-focus-idle-title">${esc(ui.focusIdleTitle)}</h2>
    <p>${esc(ui.focusIdleBody)}</p>
    <button type="button" id="write-focus-still-here" class="write-btn write-btn-primary">${esc(ui.focusStillHere)}</button>
  </div>

  <dialog id="write-delete-dialog" class="write-dialog" aria-labelledby="write-delete-title">
    <h2 id="write-delete-title">${esc(ui.deleteTitle)}</h2>
    <p>${esc(ui.deleteBody)}</p>
    <div class="write-dialog-actions">
      <button type="button" id="write-delete-cancel" class="write-btn">${esc(ui.cancel)}</button>
      <button type="button" id="write-delete-confirm" class="write-btn write-btn-danger">${esc(ui.confirmDelete)}</button>
    </div>
  </dialog>
  <dialog id="write-snapshot-restore-dialog" class="write-dialog" aria-labelledby="write-snapshot-restore-title">
    <h2 id="write-snapshot-restore-title">${esc(ui.snapshotRestoreTitle)}</h2>
    <p id="write-snapshot-restore-body"></p>
    <div class="write-dialog-actions">
      <button type="button" id="write-snapshot-restore-cancel" class="write-btn">${esc(ui.cancel)}</button>
      <button type="button" id="write-snapshot-restore-confirm" class="write-btn write-btn-primary">${esc(ui.snapshotRestoreConfirm)}</button>
    </div>
  </dialog>
  <dialog id="write-snapshot-delete-dialog" class="write-dialog" aria-labelledby="write-snapshot-delete-title">
    <h2 id="write-snapshot-delete-title">${esc(ui.snapshotDeleteTitle)}</h2>
    <p id="write-snapshot-delete-body"></p>
    <div class="write-dialog-actions">
      <button type="button" id="write-snapshot-delete-cancel" class="write-btn">${esc(ui.cancel)}</button>
      <button type="button" id="write-snapshot-delete-confirm" class="write-btn write-btn-danger">${esc(ui.snapshotDeleteConfirm)}</button>
    </div>
  </dialog>
  <dialog id="write-offline-clear-dialog" class="write-dialog" aria-labelledby="write-offline-clear-title">
    <h2 id="write-offline-clear-title">${esc(ui.offlineClearTitle)}</h2>
    <p>${esc(ui.offlineClearBody)}</p>
    <div class="write-dialog-actions">
      <button type="button" id="write-offline-clear-cancel" class="write-btn">${esc(ui.cancel)}</button>
      <button type="button" id="write-offline-clear-confirm" class="write-btn write-btn-danger">${esc(ui.offlineClearConfirm)}</button>
    </div>
  </dialog>
  <script type="application/json" id="write-config">${configJson}</script>
</div>`;

  return document({
    title: `${shared ? ui.sharedFrom.replace("{name}", shared.ownerName) : ui.title} — SAL Gate`,
    description: ui.lede,
    canonical: `${url.origin}${editorPath}`,
    robots: shared ? "noindex, nofollow, noarchive" : "noindex, nofollow",
    ogType: "website",
    body,
    lang,
    theme,
    user,
    currentPath: editorPath,
    extraHead: headStyles()
  });
}

function termsPage(lang: Language, url: URL, user: { display_name: string; csrf_token?: string } | null, theme: Theme): string {
  const ui = WRITE_UI[lang];
  const editorPath = writeLocalized("/write", lang);
  const body = `<article class="write-terms">
    <p class="write-kicker">${esc(ui.termsKicker)}</p>
    <h1>${esc(ui.termsTitle)}</h1>
    <p class="write-lede">${esc(ui.termsLede)}</p>
    <ul class="write-terms-list">
      ${ui.termsPoints.map((point) => `<li>${esc(point)}</li>`).join("\n      ")}
    </ul>
    <p>${esc(ui.termsStorage)}</p>
    <p><a class="write-btn write-btn-primary" href="${esc(editorPath)}">${esc(ui.termsBack)}</a></p>
    <p class="write-hint">${esc(ui.termsNoJs)}</p>
  </article>`;
  return document({
    title: `${ui.termsTitle} — SAL Gate`,
    description: ui.termsLede,
    canonical: `${url.origin}${writeLocalized("/write/terms", lang)}`,
    robots: "noindex, nofollow",
    ogType: "website",
    body,
    lang,
    theme,
    user,
    currentPath: editorPath,
    extraHead: headStyles()
  });
}

export async function handleWrite(request: Request, env: Env, url: URL): Promise<Response | null> {
  const info = writePathInfo(url.pathname);
  if (!info) return null;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Use GET.", { status: 405, headers: { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" } });
  }
  const { basePath, lang } = info;
  const requested = url.searchParams.get("lang");
  if (isLanguage(requested) && requested !== lang) {
    return Response.redirect(`${url.origin}${writeLocalized(basePath, requested)}`, 301);
  }
  const theme = siteTheme(request);
  const found = await currentUser(request, env);
  const user = found ? found.user : null;
  const html = basePath === "/write/terms" ? termsPage(lang, url, user, theme) : editorPage(lang, url, user, theme);
  const headers = pageHeaders(lang, url);
  const response = new Response(html, { status: 200, headers });
  return request.method === "HEAD" ? new Response(null, response) : response;
}

// ---------------------------------------------------------------------------
// Private draft API (session only)
// ---------------------------------------------------------------------------

type DraftRow = { title: string; data_json: string; size_bytes: number; updated_at: string };

async function readLimitedJson(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; value: Record<string, unknown>; bytes: number } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, response: apiError(413, "payload_too_large", `Body must be at most ${maxBytes} bytes.`) };
  }
  const raw = await request.text();
  const bytes = new TextEncoder().encode(raw).length;
  if (bytes > maxBytes) {
    return { ok: false, response: apiError(413, "payload_too_large", `Body must be at most ${maxBytes} bytes.`) };
  }
  let parsed: unknown;
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    return { ok: false, response: apiError(400, "invalid_json", "Body must be valid JSON.") };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, response: apiError(400, "invalid_json", "Body must be a JSON object.") };
  }
  return { ok: true, value: parsed as Record<string, unknown>, bytes };
}

async function verifyWriteCsrf(request: Request, env: Env, bodyToken: string | null): Promise<boolean> {
  const token = request.headers.get("x-csrf-token") || bodyToken || "";
  if (!token) return false;
  return verifyCsrf(request, env, token);
}

function draftResponse(
  exists: boolean,
  draft: WriteDraft,
  sizeBytes: number,
  updatedAt: string | null,
  extra: Record<string, unknown> = {}
): Response {
  return json({
    ok: true,
    exists,
    draft,
    size_bytes: sizeBytes,
    limit_bytes: WRITE_MAX_BYTES,
    updated_at: updatedAt,
    ...extra
  });
}

export async function writeDraftApi(request: Request, env: Env): Promise<Response> {
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const userId = found.user.id;

  if (request.method === "GET" || request.method === "HEAD") {
    const row = await env.DB.prepare(
      "SELECT title, data_json, size_bytes, updated_at FROM write_drafts WHERE user_id = ?"
    ).bind(userId).first<DraftRow>();
    if (!row) {
      const draft = emptyDraft("ar");
      if (request.method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "no-store" } });
      return draftResponse(false, draft, 0, null);
    }
    let draft = emptyDraft();
    try {
      const normalized = normalizeDraft(JSON.parse(row.data_json));
      if (normalized) {
        draft = normalized.draft;
        const checked = enforceSnapshots(draft.snapshots);
        draft.snapshots = checked.ok ? checked.snapshots : [];
      }
    } catch {
      draft = emptyDraft();
    }
    if (request.method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "no-store" } });
    return draftResponse(true, draft, row.size_bytes, row.updated_at);
  }

  if (request.method === "PUT") {
    const body = await readLimitedJson(request, WRITE_REQUEST_MAX_BYTES);
    if (!body.ok) return body.response;
    if (!(await verifyWriteCsrf(request, env, typeof body.value.csrf_token === "string" ? body.value.csrf_token : null))) {
      return apiError(403, "csrf_failed", "Invalid CSRF token.");
    }
    const normalized = normalizeDraft(body.value);
    if (!normalized) return apiError(400, "invalid_draft", "Draft payload is invalid.");
    const snapshotsCheck = enforceSnapshots(normalized.draft.snapshots);
    if (!snapshotsCheck.ok) {
      const message = snapshotsCheck.code === "snapshot_too_large"
        ? `Each snapshot must be at most ${WRITE_SNAPSHOT_MAX_BYTES} bytes.`
        : snapshotsCheck.code === "snapshot_limit_named"
          ? `A draft can keep at most ${WRITE_SNAPSHOTS_MAX} snapshots; named snapshots are not removed automatically.`
          : `All snapshots together must be at most ${WRITE_SNAPSHOTS_TOTAL_MAX_BYTES} bytes; named snapshots are not removed automatically.`;
      return apiError(413, snapshotsCheck.code, message, {
        limit_bytes: WRITE_SNAPSHOT_MAX_BYTES,
        total_limit_bytes: WRITE_SNAPSHOTS_TOTAL_MAX_BYTES,
        max_snapshots: WRITE_SNAPSHOTS_MAX
      });
    }
    normalized.draft.snapshots = snapshotsCheck.snapshots;
    const baseBytes = new TextEncoder().encode(JSON.stringify({ ...normalized.draft, snapshots: [] })).length;
    if (baseBytes > WRITE_MAX_BYTES) {
      return apiError(413, "draft_too_large", `The draft must be at most ${WRITE_MAX_BYTES} bytes.`, {
        limit_bytes: WRITE_MAX_BYTES
      });
    }
    const dataJson = JSON.stringify(normalized.draft);
    const sizeBytes = new TextEncoder().encode(dataJson).length;
    if (sizeBytes > WRITE_MAX_BYTES + WRITE_SNAPSHOTS_TOTAL_MAX_BYTES + 64 * 1024) {
      return apiError(413, "snapshot_total_limit", "The draft and its snapshots are too large to store.", {
        limit_bytes: WRITE_SNAPSHOT_MAX_BYTES,
        total_limit_bytes: WRITE_SNAPSHOTS_TOTAL_MAX_BYTES
      });
    }
    const now = new Date().toISOString();
    await env.DB.prepare(
      `INSERT INTO write_drafts (user_id, title, data_json, size_bytes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         title = excluded.title,
         data_json = excluded.data_json,
         size_bytes = excluded.size_bytes,
         updated_at = excluded.updated_at`
    ).bind(userId, normalized.draft.title, dataJson, sizeBytes, now, now).run();
    return draftResponse(true, normalized.draft, sizeBytes, now, { saved: true });
  }

  if (request.method === "DELETE") {
    const body = await readLimitedJson(request, 16 * 1024);
    if (!body.ok) return body.response;
    if (!(await verifyWriteCsrf(request, env, typeof body.value.csrf_token === "string" ? body.value.csrf_token : null))) {
      return apiError(403, "csrf_failed", "Invalid CSRF token.");
    }
    // Deleting the draft also removes its shares, access log and comments.
    await env.DB.prepare("DELETE FROM write_share_access WHERE owner_id = ?").bind(userId).run();
    await env.DB.prepare("DELETE FROM write_shares WHERE owner_id = ?").bind(userId).run();
    await env.DB.prepare("DELETE FROM write_comments WHERE owner_id = ?").bind(userId).run();
    await env.DB.prepare("DELETE FROM write_drafts WHERE user_id = ?").bind(userId).run();
    return json({ ok: true, deleted: true });
  }

  return apiError(405, "method_not_allowed", "Use GET, PUT or DELETE.");
}

export async function writeCrossrefApi(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
  const found = await requireUser(request, env);
  if (found instanceof Response) return found;
  const body = await readLimitedJson(request, 16 * 1024);
  if (!body.ok) return body.response;
  if (!(await verifyWriteCsrf(request, env, typeof body.value.csrf_token === "string" ? body.value.csrf_token : null))) {
    return apiError(403, "csrf_failed", "Invalid CSRF token.");
  }
  const doi = normDoi(body.value.doi);
  if (!doi) return apiError(400, "invalid_doi", "Enter a valid DOI such as 10.1038/s41586-020-2649-2.");

  const emptySource: WriteSource = {
    id: "",
    authors: [],
    year: "",
    title: "",
    publisher: "",
    page: "",
    url: `https://doi.org/${doi}`,
    doi,
    kind: "manual",
    read: false,
    pdfId: "",
    pdfName: ""
  };
  const fetcher = resolveResearchFetcher(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let response: Response;
  try {
    response = await fetcher(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: {
        accept: "application/json",
        "user-agent": "SALGate/1.0 (https://sal-gate-api.mohammedtarek882.workers.dev)"
      },
      signal: controller.signal
    });
  } catch {
    return json({ ok: true, found: false, doi, source: emptySource, message: "crossref_unavailable" });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    return json({
      ok: true,
      found: false,
      doi,
      source: emptySource,
      message: response.status === 404 ? "not_found" : "crossref_unavailable"
    });
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const fields = extractCrossrefWork(payload, doi);
  const confirmed = Boolean(fields.title || fields.authors.length || fields.year || fields.publisher || fields.page);
  return json({
    ok: true,
    found: confirmed,
    doi: fields.doi,
    source: confirmed ? { ...emptySource, ...fields } : emptySource,
    message: confirmed ? "ok" : "not_found"
  });
}

// Stateless Word export: takes the current draft from the editor and returns a
// .docx without saving, reading or logging any stored draft. It needs no
// session because nothing is stored, and it never touches AI or public pages.
export async function writeExportApi(request: Request): Promise<Response> {
  if (request.method !== "POST") return apiError(405, "method_not_allowed", "Use POST.");
  const body = await readLimitedJson(request, WRITE_EXPORT_MAX_BYTES);
  if (!body.ok) return body.response;
  if (typeof body.value.html === "string" && new TextEncoder().encode(body.value.html).length > WRITE_MAX_BYTES) {
    return apiError(413, "payload_too_large", `HTML must be at most ${WRITE_MAX_BYTES} bytes.`, { limit_bytes: WRITE_MAX_BYTES });
  }
  const normalized = normalizeDraft(body.value);
  if (!normalized) return apiError(400, "invalid_draft", "Draft payload is invalid.");
  const includeReport = body.value.includeReport === true;
  const images = normalizeExportImages(body.value.images);
  const built = buildDocx(normalized.draft, includeReport, new Date(), images);
  const headers: Record<string, string> = {
    "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "content-disposition": contentDispositionFor(normalized.draft.title),
    "content-length": String(built.bytes.length),
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "x-robots-tag": "noindex, nofollow"
  };
  return new Response(built.bytes, { status: 200, headers });
}
