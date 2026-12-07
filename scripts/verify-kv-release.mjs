#!/usr/bin/env node
// Check a staged static overlay before any KV write. No network calls.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

function option(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1];
}
const source = path.resolve(option("--source") || ".");
const releaseDir = path.resolve(option("--release") || "./kv-release");
const baselineFile = option("--baseline-keys");
const baselineDir = option("--baseline-dir");
if (!baselineFile) throw Error("--baseline-keys es obligatorio para validar el overlay");
if (!baselineDir) throw Error("--baseline-dir es obligatorio para validar los archivos preservados");
const baseline = new Set(JSON.parse(await readFile(baselineFile, "utf8")));
const manifest = JSON.parse(await readFile(path.join(releaseDir, "manifest.json"), "utf8"));
const names = await readdir(releaseDir);
const batchNames = names.filter((name) => /^batch-\d+\.json$/.test(name)).sort();
const assetMap = new Map();
for (const name of batchNames) {
  const writes = JSON.parse(await readFile(path.join(releaseDir, name), "utf8"));
  for (const item of writes) {
    assert.equal(item.base64, true);
    assert.ok(!assetMap.has(item.key), `Clave duplicada: ${item.key}`);
    assetMap.set(item.key, item);
  }
}
assert.equal(assetMap.size, manifest.files.length);
for (const file of manifest.files) {
  const item = assetMap.get(file.key);
  assert.ok(item, `No se empaquetó ${file.key}`);
  const bytes = Buffer.from(item.value, "base64");
  assert.equal(bytes.length, file.size, `${file.key}: tamaño`);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256, `${file.key}: hash`);
  assert.equal(item.metadata.contentType, file.contentType, `${file.key}: MIME`);
}
const keys = new Set([...baseline, ...assetMap.keys(), "_release.json"]);
for (const held of manifest.heldForBackend) {
  const key = held.split("/").map(encodeURIComponent).join("/");
  const file = manifest.files.find((item) => item.key === key);
  assert.ok(!file || file.origin === "baseline", `Ruta pendiente tomada de la expansión: ${held}`);
}
assert.equal(keys.size, manifest.assetCount);
const marker = JSON.parse(await readFile(path.join(releaseDir, "release-marker.json"), "utf8"));
assert.equal(marker.length, 1);
assert.equal(marker[0].key, "_release.json");
assert.equal(JSON.parse(marker[0].value).assetCount, keys.size);

let checked = 0;
function verifyLink(value, from) {
  if (!value || value.startsWith("#") || /^(?:data:|mailto:|tel:|javascript:)/i.test(value)) return;
  if (/[{}]/.test(value) || value.includes("'+") || value.includes('"+')) return;
  let target;
  try { target = new URL(value, `https://odontoudec.online/${from}`); }
  catch { throw Error(`URL inválida en ${from}: ${value}`); }
  if (target.hostname !== "odontoudec.online") return;
  if (target.pathname.startsWith("/.netlify/functions/")) return;
  const key = target.pathname === "/" ? "index.html" : target.pathname.endsWith("/")
    ? target.pathname.slice(1) + "index.html" : target.pathname.slice(1);
  const candidates = [key];
  if (!/\.[^/]+$/.test(key)) candidates.push(key + ".html", key + "/index.html");
  assert.ok(candidates.some((candidate) => keys.has(candidate)), `${from} -> ${value} no existe en KV`);
  checked += 1;
}
for (const file of manifest.files) {
  if (!/\.(?:html|css)$/.test(file.sourcePath)) continue;
  const root = file.origin === "baseline" ? path.resolve(baselineDir) : source;
  const text = await readFile(path.join(root, file.sourcePath), "utf8");
  if (file.sourcePath.endsWith(".html")) {
    for (const match of text.matchAll(/(?:href|src|poster|data-src)\s*=\s*(["'])(.*?)\1/gi)) {
      verifyLink(match[2], file.sourcePath);
    }
  } else {
    for (const match of text.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^)]*))\s*\)/gi)) {
      verifyLink((match[1] || match[2] || match[3] || "").trim(), file.sourcePath);
    }
  }
}
const webmanifest = JSON.parse(await readFile(path.join(source, "manifest.webmanifest"), "utf8"));
for (const item of webmanifest.icons || []) verifyLink(item.src, "manifest.webmanifest");
if (webmanifest.start_url) verifyLink(webmanifest.start_url, "manifest.webmanifest");
console.log(`OK: ${assetMap.size} archivos overlay, ${keys.size} claves finales, ${checked} enlaces HTML/CSS/PWA.`);
