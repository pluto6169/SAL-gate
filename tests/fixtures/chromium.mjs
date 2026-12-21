// Headless Chromium (Edge/Chrome) helper over the DevTools protocol.
// Used by the UI tests to measure real layout (overflow-x, tap target size)
// on a 390x844 viewport. No npm dependency: Node's built-in fetch + WebSocket.
// If no Chromium browser is installed, launchBrowser() returns null and the
// tests fall back to deterministic CSS guards.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";

const CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
].filter(Boolean);

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findBrowser() {
  return CANDIDATES.find((p) => existsSync(p)) ?? null;
}

export async function launchBrowser() {
  const exe = findBrowser();
  if (!exe) return null;
  const port = await freePort();
  const profile = path.join(tmpdir(), `sal-gate-ui-${process.pid}-${Date.now()}`);
  mkdirSync(profile, { recursive: true });
  const proc = spawn(exe, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--hide-scrollbars", "--mute-audio",
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"
  ], { stdio: "ignore" });

  async function waitReady() {
    for (let i = 0; i < 80; i += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`);
        if (res.ok) { await res.text(); return true; }
      } catch { /* not up yet */ }
      await sleep(250);
    }
    return false;
  }
  if (!(await waitReady())) {
    try { proc.kill(); } catch { /* ignore */ }
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
    return null;
  }

  let page = null;
  async function openPage() {
    const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
    const target = await res.json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let seq = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
      }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
    await send("Page.enable");
    await send("Runtime.enable");
    return { send, ws };
  }

  async function open(url, { width = 390, height = 844, mobile = width <= 640 } = {}) {
    if (!page) page = await openPage();
    await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await page.send("Page.navigate", { url });
    for (let i = 0; i < 120; i += 1) {
      await sleep(150);
      try {
        const r = await page.send("Runtime.evaluate", { expression: "document.readyState", returnByValue: true });
        if (r.result?.value === "complete") break;
      } catch { /* navigating */ }
    }
    await sleep(350);
    return {
      evaluate: async (expression) => {
        const r = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || "evaluate failed");
        return r.result?.value;
      }
    };
  }

  async function close() {
    try { page?.ws?.close(); } catch { /* ignore */ }
    try { proc.kill(); } catch { /* ignore */ }
    await sleep(250);
    for (let i = 0; i < 4; i += 1) {
      try { rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(250); }
    }
  }

  return { open, close, executable: exe };
}
