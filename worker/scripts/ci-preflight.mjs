#!/usr/bin/env node
// Preflight for GitHub Actions workflows that call wrangler with
// CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID.
//
// Usage:
//   node worker/scripts/ci-preflight.mjs        # static publish: token + Workers KV read
//   node worker/scripts/ci-preflight.mjs --d1   # D1 backup: token + D1 database access
//
// It never prints the token or the account id. Instead of letting wrangler
// fail later with a raw `401 Unauthorized`, it checks the token and the
// permission the workflow actually needs, then prints a clear Arabic message
// with the exact Cloudflare permission to add.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const mode = process.argv.includes("--d1") ? "d1" : "static";
const here = path.dirname(fileURLToPath(import.meta.url));
const workerDir = path.resolve(here, "..");
const tomlPath = path.join(workerDir, "wrangler.toml");

function fail(message, detail) {
  console.error("::error::" + message);
  if (detail) console.error(detail);
  process.exit(1);
}

function tomlValue(pattern) {
  if (!existsSync(tomlPath)) return null;
  const toml = readFileSync(tomlPath, "utf8").replace(/\r\n/g, "\n");
  const m = pattern.exec(toml);
  return m ? m[1].trim() : null;
}

const kvNamespaceId = tomlValue(/\[\[kv_namespaces\]\][\s\S]*?binding\s*=\s*"SAL_SNAPSHOT"[\s\S]*?id\s*=\s*"([^"]+)"/);
const d1DatabaseId = tomlValue(/\[\[d1_databases\]\][\s\S]*?database_name\s*=\s*"sal-gate"[\s\S]*?database_id\s*=\s*"([^"]+)"/);

const token = (process.env.CLOUDFLARE_API_TOKEN ?? "").trim();
const account = (process.env.CLOUDFLARE_ACCOUNT_ID ?? "").trim();

const missing = [];
if (!token) missing.push("CLOUDFLARE_API_TOKEN");
if (!account) missing.push("CLOUDFLARE_ACCOUNT_ID");
if (missing.length) {
  fail(
    `أسرار GitHub ناقصة: ${missing.join(" و ")} — أضفها من Settings → Secrets and variables → Actions في المستودع pluto6169/SAL-gate.`,
    "راجع docs/static-pages.md و docs/d1-backup.md لخطوات إعداد الأسرار."
  );
}

async function cfGet(apiPath) {
  let res;
  try {
    res = await fetch("https://api.cloudflare.com/client/v4" + apiPath, {
      headers: {
        authorization: "Bearer " + token,
        accept: "application/json",
        "user-agent": "sal-gate-preflight"
      }
    });
  } catch (err) {
    fail(
      "تعذّر الاتصال بـ api.cloudflare.com من بيئة التشغيل. تحقق من الشبكة ثم أعد تشغيل الـworkflow.",
      String(err && err.message ? err.message : err)
    );
  }
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* keep null */ }
  return { status: res.status, json, text };
}

function errorsOf(json) {
  if (!json || !Array.isArray(json.errors)) return "";
  return json.errors
    .map((e) => `${e.code ?? ""}${e.code !== undefined ? " " : ""}${e.message ?? ""}`.trim())
    .filter(Boolean)
    .join("; ");
}

// 1) Verify the token itself (independent of resource permissions).
const verify = await cfGet("/user/tokens/verify");
if (verify.status !== 200 || !verify.json?.success) {
  const detail = errorsOf(verify.json) || verify.text.slice(0, 300);
  fail(
    `توكن Cloudflare غير صالح أو منتهي الصلاحية (HTTP ${verify.status}). حدّث السر CLOUDFLARE_API_TOKEN في المستودع ثم أعد التشغيل.`,
    `تفاصيل Cloudflare: ${detail}`
  );
}

// 2) Check the permission this workflow really needs.
if (mode === "static") {
  if (!kvNamespaceId) {
    fail("لم أجد معرّف مساحة KV باسم SAL_SNAPSHOT في worker/wrangler.toml. تأكد من الملف قبل تشغيل الـworkflow.");
  }
  const kv = await cfGet(`/accounts/${account}/storage/kv/namespaces/${kvNamespaceId}/keys?prefix=catalogue&limit=1`);
  if (kv.status === 401 || kv.status === 403) {
    fail(
      "صلاحية Workers KV Storage ناقصة في توكن Cloudflare (HTTP " + kv.status + "). " +
      "أضف للمتوكن: Account → Workers KV Storage → Edit (تكفي Read لبناء الموقع الثابت، وEdit مطلوبة كما في الإعداد المعتمد)، " +
      "ثم أعد تشغيل الـworkflow. هذا هو سبب خطأ 401 Unauthorized السابق عند قراءة SAL_SNAPSHOT.",
      `تفاصيل Cloudflare: ${errorsOf(kv.json) || kv.text.slice(0, 300)}`
    );
  }
  if (kv.status === 404) {
    fail(
      `مساحة KV ${kvNamespaceId} غير موجودة تحت الحساب المحدد في CLOUDFLARE_ACCOUNT_ID. تحقق من تطابق الحساب مع مساحة SAL_SNAPSHOT.`,
      `تفاصيل Cloudflare: ${errorsOf(kv.json) || kv.text.slice(0, 300)}`
    );
  }
  if (kv.status !== 200 || !kv.json?.success) {
    fail(
      `تعذّر التحقق من صلاحية قراءة Workers KV (HTTP ${kv.status}).`,
      `تفاصيل Cloudflare: ${errorsOf(kv.json) || kv.text.slice(0, 300)}`
    );
  }
  const keyCount = Array.isArray(kv.json.result) ? kv.json.result.length : 0;
  console.log(`✅ توكن Cloudflare صالح وصلاحية Account → Workers KV Storage متاحة (مفاتيح catalogue الموجودة: ${keyCount}).`);
} else {
  if (!d1DatabaseId) {
    fail("لم أجد معرّف قاعدة sal-gate في worker/wrangler.toml. تأكد من الملف قبل تشغيل الـworkflow.");
  }
  const db = await cfGet(`/accounts/${account}/d1/database/${d1DatabaseId}`);
  if (db.status === 401 || db.status === 403) {
    fail(
      "صلاحية D1 ناقصة في توكن Cloudflare (HTTP " + db.status + "). " +
      "أضف للمتوكن: Account → D1 → Edit ثم أعد تشغيل workflow النسخ الاحتياطي.",
      `تفاصيل Cloudflare: ${errorsOf(db.json) || db.text.slice(0, 300)}`
    );
  }
  if (db.status === 404) {
    fail(
      `قاعدة D1 ${d1DatabaseId} غير موجودة تحت الحساب المحدد في CLOUDFLARE_ACCOUNT_ID. تحقق من الحساب.`,
      `تفاصيل Cloudflare: ${errorsOf(db.json) || db.text.slice(0, 300)}`
    );
  }
  if (db.status !== 200 || !db.json?.success) {
    fail(
      `تعذّر التحقق من صلاحية D1 (HTTP ${db.status}).`,
      `تفاصيل Cloudflare: ${errorsOf(db.json) || db.text.slice(0, 300)}`
    );
  }
  console.log("✅ توكن Cloudflare صالح وقاعدة sal-gate ظاهرة للتوكن. ملاحظة: wrangler d1 export يحتاج Account → D1 → Edit (Read وحده قد يرجع Authentication error على /export).");
}
