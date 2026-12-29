/* «عدّاد وقت البحث» / Research focus timer: pure deterministic state helpers.
   No DOM, no network, no libraries, no AI. Time is counted in seconds from
   real editor activity; hidden-tab time and time after a closed idle session
   are not counted. The browser glue lives in write.js. */
(function (global) {
  "use strict";

  var DEFAULT_PROMPT_SECONDS = 300;
  var DEFAULT_CLOSE_EXTRA_SECONDS = 120;
  var limits = { promptSeconds: DEFAULT_PROMPT_SECONDS, closeSeconds: DEFAULT_PROMPT_SECONDS + DEFAULT_CLOSE_EXTRA_SECONDS };
  // Internal test hook: lets local verification shorten the waiting times
  // without changing production defaults. Never read from a URL or the network.
  if (global.SAL_WRITE_FOCUS_LIMITS && typeof global.SAL_WRITE_FOCUS_LIMITS === "object") {
    var p = Number(global.SAL_WRITE_FOCUS_LIMITS.promptSeconds);
    var c = Number(global.SAL_WRITE_FOCUS_LIMITS.closeSeconds);
    if (Number.isFinite(p) && p > 0) limits.promptSeconds = p;
    if (Number.isFinite(c) && c > limits.promptSeconds) limits.closeSeconds = c;
    else if (Number.isFinite(c) && c > 0 && !Number.isFinite(p)) limits.closeSeconds = c;
  }

  var BADGES = [
    { id: "first-quote", stat: "quoteCount", threshold: 1 },
    { id: "first-500-words", stat: "words", threshold: 500 },
    { id: "first-1000-words", stat: "words", threshold: 1000 },
    { id: "first-5-sources", stat: "sources", threshold: 5 },
    { id: "first-10-sources", stat: "sources", threshold: 10 },
    { id: "first-export", stat: "exported", threshold: 1 },
    { id: "three-days", stat: "activeDays", threshold: 3 },
    { id: "first-hour", stat: "totalSeconds", threshold: 3600 }
  ];
  var BADGE_IDS = BADGES.map(function (b) { return b.id; });

  function int(value) {
    var n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  function num(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  function uniqueStrings(list, max) {
    var out = [], seen = {};
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (typeof item !== "string" || !item || seen[item]) continue;
      seen[item] = true;
      out.push(item);
      if (max && out.length >= max) break;
    }
    return out;
  }
  function clone(state) {
    return {
      day: state.day,
      clock: num(state.clock),
      draftSeconds: num(state.draftSeconds),
      todaySeconds: num(state.todaySeconds),
      totalSeconds: num(state.totalSeconds),
      activeDays: state.activeDays.slice(),
      badges: state.badges.slice(),
      exported: Boolean(state.exported),
      sessionOpen: Boolean(state.sessionOpen),
      lastActivityAt: state.lastActivityAt === null || state.lastActivityAt === undefined ? null : num(state.lastActivityAt),
      lastTickAt: state.lastTickAt === null || state.lastTickAt === undefined ? null : num(state.lastTickAt),
      promptVisible: Boolean(state.promptVisible),
      promptDone: Boolean(state.promptDone),
      hidden: Boolean(state.hidden),
      closedSessions: int(state.closedSessions)
    };
  }

  function createState(init) {
    init = init || {};
    return {
      day: typeof init.day === "string" ? init.day : "",
      clock: num(init.clock),
      draftSeconds: int(init.draftSeconds),
      todaySeconds: int(init.todaySeconds),
      totalSeconds: int(init.totalSeconds),
      activeDays: uniqueStrings(init.activeDays, 400),
      badges: uniqueStrings(init.badges, BADGE_IDS.length),
      exported: Boolean(init.exported),
      sessionOpen: false,
      lastActivityAt: null,
      lastTickAt: null,
      promptVisible: false,
      promptDone: false,
      hidden: false,
      closedSessions: 0
    };
  }

  function snapshot(state) {
    return {
      day: state.day,
      draftSeconds: int(state.draftSeconds),
      todaySeconds: int(state.todaySeconds),
      totalSeconds: int(state.totalSeconds),
      activeDays: state.activeDays.slice(),
      badges: state.badges.slice(),
      exported: Boolean(state.exported)
    };
  }

  function rollDay(state, day) {
    if (typeof day === "string" && day && state.day !== day) {
      state.day = day;
      state.todaySeconds = 0;
    }
  }
  function addActiveDay(state) {
    if (state.day && state.activeDays.indexOf(state.day) === -1) {
      state.activeDays.push(state.day);
      if (state.activeDays.length > 400) state.activeDays.splice(0, state.activeDays.length - 400);
    }
  }

  // Tick the visible clock. `now` is seconds from any monotonic/wall clock;
  // the state advances its internal visible clock only while not hidden.
  function tick(state, opts) {
    opts = opts || {};
    var s = clone(state);
    var now = num(opts.now);
    rollDay(s, opts.day);
    var prev = s.lastTickAt;
    if (opts.hidden) {
      s.lastTickAt = now;
      s.hidden = true;
      return s;
    }
    var wasHidden = s.hidden;
    s.hidden = false;
    var delta = prev === null ? 0 : Math.max(0, now - prev);
    s.lastTickAt = now;
    if (wasHidden) delta = 0;
    s.clock += delta;
    if (!s.sessionOpen) return s;
    if (delta > 0) {
      s.draftSeconds += delta;
      s.todaySeconds += delta;
      s.totalSeconds += delta;
      addActiveDay(s);
    }
    var idle = s.clock - (s.lastActivityAt === null ? s.clock : s.lastActivityAt);
    if (idle >= limits.promptSeconds && !s.promptDone) {
      s.promptVisible = true;
      s.promptDone = true;
    }
    if (s.promptVisible && idle >= limits.closeSeconds) {
      // Close at the last real activity: remove the whole idle tail.
      var tail = Math.min(idle, s.draftSeconds);
      s.draftSeconds = Math.max(0, s.draftSeconds - tail);
      s.todaySeconds = Math.max(0, s.todaySeconds - tail);
      s.totalSeconds = Math.max(0, s.totalSeconds - tail);
      s.sessionOpen = false;
      s.promptVisible = false;
      s.lastActivityAt = null;
      s.closedSessions += 1;
    }
    return s;
  }

  // Any real editor activity: advance the clock, start a session if needed,
  // hide a visible idle prompt and mark the current instant as last activity.
  function recordActivity(state, opts) {
    opts = opts || {};
    var s = tick(state, { now: opts.now, day: opts.day, hidden: Boolean(opts.hidden) });
    if (opts.hidden || s.hidden) return s;
    s.promptVisible = false;
    s.promptDone = false;
    s.sessionOpen = true;
    s.lastActivityAt = s.clock;
    return s;
  }

  // True when the last tick just closed a session because of idle time.
  function sessionClosedBy(state, previousSessionOpen) {
    return Boolean(previousSessionOpen) && !state.sessionOpen;
  }

  function stillHere(state, opts) {
    return recordActivity(state, opts);
  }

  function recordExport(state) {
    var s = clone(state);
    s.exported = true;
    return s;
  }

  function evaluateBadges(state, stats) {
    stats = stats || {};
    var s = clone(state);
    var ctx = {
      quoteCount: int(stats.quoteCount),
      words: int(stats.words),
      sources: int(stats.sources),
      exported: Boolean(s.exported || stats.exported),
      activeDays: s.activeDays.length,
      totalSeconds: Math.floor(s.totalSeconds)
    };
    var newBadges = [];
    for (var i = 0; i < BADGES.length; i++) {
      var def = BADGES[i];
      var value = def.stat === "exported" ? (ctx.exported ? 1 : 0) : ctx[def.stat];
      if (value >= def.threshold && s.badges.indexOf(def.id) === -1) {
        s.badges.push(def.id);
        newBadges.push(def.id);
      }
    }
    return { state: s, newBadges: newBadges };
  }

  function formatClock(totalSeconds) {
    var total = Math.max(0, Math.floor(num(totalSeconds)));
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    function pad(v) { return v < 10 ? "0" + v : String(v); }
    if (hours > 0) return hours + ":" + pad(minutes) + ":" + pad(seconds);
    return pad(minutes) + ":" + pad(seconds);
  }

  global.SAL_WRITE_FOCUS = {
    DEFAULT_PROMPT_SECONDS: DEFAULT_PROMPT_SECONDS,
    DEFAULT_CLOSE_EXTRA_SECONDS: DEFAULT_CLOSE_EXTRA_SECONDS,
    limits: limits,
    BADGE_IDS: BADGE_IDS,
    createState: createState,
    snapshot: snapshot,
    tick: tick,
    recordActivity: recordActivity,
    stillHere: stillHere,
    sessionClosedBy: sessionClosedBy,
    recordExport: recordExport,
    evaluateBadges: evaluateBadges,
    formatClock: formatClock
  };
})(typeof window !== "undefined" ? window : this);
