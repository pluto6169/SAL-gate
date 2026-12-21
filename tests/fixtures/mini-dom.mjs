// Dependency-free mini DOM for UI behavior tests (issue #9).
// Parses a small HTML fragment into a real element tree and implements the
// subset of the DOM that the TrustBadge / CitationPopover script touches:
// getElementById, querySelector(All) with simple selectors, closest, matches,
// classList, attributes, hidden, children, textContent and click/keydown
// listeners. It is intentionally small; no external package is needed.

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

function decodeEntities(value) {
  return String(value)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
}

function parseAttributes(raw) {
  const attrs = new Map();
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    attrs.set(name, decodeEntities(value));
  }
  return attrs;
}

function splitSelectorList(selector) {
  const parts = [];
  let cur = "";
  let depth = 0;
  let quote = "";
  for (const ch of String(selector)) {
    if (quote) { cur += ch; if (ch === quote) quote = ""; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === "[" || ch === "(") depth += 1;
    if (ch === "]" || ch === ")") depth -= 1;
    if (ch === "," && depth === 0) { parts.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function matchesCompound(el, compound) {
  let rest = compound.trim();
  if (!rest) return false;
  // :not([hidden]) / :not(.x) support.
  const notRe = /:not\(([^)]+)\)/g;
  const nots = [];
  rest = rest.replace(notRe, (_all, inner) => { nots.push(inner.trim()); return ""; });
  if (rest) {
    let m;
    const tagMatch = /^[a-zA-Z][\w-]*/.exec(rest);
    if (tagMatch) {
      if (el.tagName !== tagMatch[0].toLowerCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    while (rest.length) {
      if (rest.startsWith("#")) {
        const m2 = /^#([\w-]+)/.exec(rest);
        if (!m2 || el.id !== m2[1]) return false;
        rest = rest.slice(m2[0].length);
      } else if (rest.startsWith(".")) {
        const m2 = /^\.([\w-]+)/.exec(rest);
        if (!m2 || !el.classList.contains(m2[1])) return false;
        rest = rest.slice(m2[0].length);
      } else if (rest.startsWith("[")) {
        const end = rest.indexOf("]");
        if (end === -1) return false;
        const inner = rest.slice(1, end).trim();
        const am = /^([^\s=~^|$*]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+)))?$/.exec(inner);
        if (!am) return false;
        const name = am[1].toLowerCase();
        if (!el.hasAttribute(name)) return false;
        const expected = am[2] ?? am[3] ?? am[4];
        if (expected !== undefined && el.getAttribute(name) !== decodeEntities(expected)) return false;
        rest = rest.slice(end + 1);
      } else {
        return false;
      }
    }
  }
  for (const neg of nots) {
    if (matchesCompound(el, neg)) return false;
  }
  return true;
}

export function matchesSelector(el, selector) {
  return splitSelectorList(selector).some((part) => matchesCompound(el, part));
}

class Node {
  constructor(tagName, attrs = new Map()) {
    this.tagName = tagName.toLowerCase();
    this.nodeType = 1;
    this.attrs = attrs;
    this.children = [];
    this.childNodes = this.children;
    this.parentNode = null;
    this._listeners = new Map();
    this._text = "";
    this.style = {
      position: "", opacity: "", _props: {},
      setProperty(k, v) { this._props[k] = v; },
      getPropertyValue(k) { return this._props[k] ?? ""; }
    };
  }
  get id() { return this.attrs.get("id") ?? ""; }
  set id(v) { this.attrs.set("id", String(v)); }
  get className() { return this.attrs.get("class") ?? ""; }
  set className(v) { this.attrs.set("class", String(v)); }
  get hidden() { return this.hasAttribute("hidden"); }
  set hidden(v) { if (v) this.attrs.set("hidden", ""); else this.attrs.delete("hidden"); }
  get classList() {
    const self = this;
    const list = () => (self.attrs.get("class") ?? "").split(/\s+/).filter(Boolean);
    const write = (arr) => self.attrs.set("class", arr.join(" "));
    return {
      contains: (c) => list().includes(c),
      add: (...cs) => { const arr = list(); for (const c of cs) if (!arr.includes(c)) arr.push(c); write(arr); },
      remove: (...cs) => write(list().filter((c) => !cs.includes(c))),
      toggle: (c, force) => {
        const has = list().includes(c);
        const on = force === undefined ? !has : Boolean(force);
        if (on && !has) write([...list(), c]);
        if (!on && has) write(list().filter((x) => x !== c));
        return on;
      }
    };
  }
  getAttribute(name) { return this.attrs.has(String(name).toLowerCase()) ? this.attrs.get(String(name).toLowerCase()) : null; }
  setAttribute(name, value) { this.attrs.set(String(name).toLowerCase(), String(value)); }
  removeAttribute(name) { this.attrs.delete(String(name).toLowerCase()); }
  hasAttribute(name) { return this.attrs.has(String(name).toLowerCase()); }
  get textContent() {
    if (!this.children.length) return this._text;
    return this.children.map((c) => (c.nodeType === 3 ? c.data : c.textContent)).join("");
  }
  set textContent(v) { this.children.length = 0; this._text = String(v ?? ""); }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i >= 0) this.children.splice(i, 1);
    child.parentNode = null;
    return child;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.nodeType !== 1) continue;
        if (matchesSelector(child, selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  matches(selector) { return matchesSelector(this, selector); }
  closest(selector) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (matchesSelector(cur, selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  select() {}
  click() {
    const doc = this.ownerDocument;
    const ev = { type: "click", target: this, preventDefault() {}, stopPropagation() {} };
    if (doc) doc._dispatch(ev);
  }
}

class TextNode {
  constructor(data) { this.nodeType = 3; this.data = data; this.parentNode = null; }
  get textContent() { return this.data; }
}

export function parseHtml(html) {
  const root = new Node("root");
  const stack = [root];
  const pushText = (text) => {
    if (!text) return;
    const parent = stack[stack.length - 1];
    if (text.trim()) parent._text += decodeEntities(text);
    else parent._text += text;
  };
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tagName === name) { stack.length = i; break; }
      }
    } else if (m[2]) {
      const name = m[2].toLowerCase();
      const attrs = parseAttributes(m[3] ?? "");
      const el = new Node(name, attrs);
      stack[stack.length - 1].appendChild(el);
      if (!VOID.has(name) && !m[4]) stack.push(el);
    } else if (m[5]) {
      pushText(m[5]);
    }
  }
  return root;
}

export class MiniDocument {
  constructor(html) {
    this.root = parseHtml(html);
    this.documentElement = this.root.querySelector("html") ?? this.root;
    if (!this.documentElement.dataset) this.documentElement.dataset = {};
    this.body = this.root.querySelector("body") ?? this.root;
    this.activeElement = null;
    this._listeners = new Map();
    this.readyState = "complete";
    const bind = (node) => {
      node.ownerDocument = this;
      for (const child of node.children) bind(child);
    };
    bind(this.root);
  }
  createElement(tag) {
    const el = new Node(tag);
    el.ownerDocument = this;
    return el;
  }
  getElementById(id) {
    const hit = this.root.querySelector(`#${id}`);
    if (hit) return hit;
    const find = (node) => {
      for (const child of node.children) {
        if (child.nodeType === 1 && child.id === id) return child;
        const deep = find(child);
        if (deep) return deep;
      }
      return null;
    };
    return find(this.root);
  }
  querySelector(selector) { return this.root.querySelector(selector); }
  querySelectorAll(selector) { return this.root.querySelectorAll(selector); }
  addEventListener(type, fn) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push(fn);
  }
  _dispatch(ev) {
    for (const fn of this._listeners.get(ev.type) ?? []) fn(ev);
  }
  dispatchKey(key) {
    this._dispatch({ type: "keydown", key, preventDefault() {}, stopPropagation() {} });
  }
}

export function clickOn(doc, el) {
  doc._dispatch({ type: "click", target: el, preventDefault() {}, stopPropagation() {} });
}
