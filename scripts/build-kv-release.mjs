#!/usr/bin/env node
// Build a reviewable KV overlay. This script never calls Cloudflare or Supabase.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const publicTopLevel = new Set([
  "OneSignalSDKWorker.js", "academia-enhancements.js", "enhancements.css",
  "manifest.webmanifest", "robots.txt", "sitemap.xml"
]);
const publicDirectories = new Set(["assets", "guias", "herramientas", "oauth"]);
const heldForBackend = new Set([
  "encuesta-estudiantil.html", "banco-pacientes.html", "perfil-academico.html",
  "mi-espacio.html", "assets/admin-panel.js", "assets/admin-editorial.mjs",
  "assets/patient-bank.js", "assets/multi-program-profile.js",
  "oauth/consent/index.html", "mercado.html", "mercado-admin.html",
  "assets/market.js", "assets/market-admin.js", "assets/market.css"
]);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".pdf": "application/pdf",
  ".md": "text/plain; charset=utf-8"
};

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
}
const source = path.resolve(option("--source", "."));
const output = path.resolve(option("--output", "./kv-release"));
const mode = option("--mode", "static-first");
const baselinePath = option("--baseline-keys", null);
const baselineDir = option("--baseline-dir", null);
const allowDirty = process.argv.includes("--allow-dirty");
if (!new Set(["static-first", "full"]).has(mode)) throw Error("--mode debe ser static-first o full");
if (source === output || output.startsWith(source + path.sep)) {
  throw Error("La salida debe estar fuera del directorio publicado");
}
const revision = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const dirty = Boolean(execFileSync("git", ["-C", source, "status", "--porcelain"], { encoding: "utf8" }).trim());
if (dirty && !allowDirty) throw Error("El checkout fuente tiene cambios sin commit");

async function collect(directory = "") {
  const entries = await readdir(path.join(source, directory), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const relative = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw Error(`Enlace simbólico inesperado: ${relative}`);
    if (entry.isDirectory()) {
      if (!directory && !publicDirectories.has(entry.name)) continue;
      files.push(...await collect(relative));
    } else if (entry.isFile() && (directory || entry.name.endsWith(".html") || publicTopLevel.has(entry.name))) {
      files.push(relative);
    }
  }
  return files;
}

const allPaths = (await collect()).sort();
const excluded = mode === "static-first" ? allPaths.filter((p) => heldForBackend.has(p)) : [];
const paths = allPaths.filter((p) => !excluded.includes(p));
const manifest = [];
const writes = [];
async function include(sourcePath, root, origin) {
  const contentType = mime[path.extname(sourcePath).toLowerCase()] ||
    (/^license(?:\.|$)|\.license$/i.test(path.basename(sourcePath)) ? mime[".txt"] : null);
  if (!contentType) throw Error(`MIME no definido: ${sourcePath}`);
  const bytes = await readFile(path.join(root, sourcePath));
  if (bytes.length > 25 * 1024 * 1024) throw Error(`Archivo mayor que límite KV: ${sourcePath}`);
  const key = sourcePath.split("/").map(encodeURIComponent).join("/");
  if (/\s/.test(key) || Buffer.byteLength(key) > 512) throw Error(`Clave KV inválida: ${key}`);
  manifest.push({ key, sourcePath, origin, contentType, size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex") });
  writes.push({ key, value: bytes.toString("base64"), base64: true,
    metadata: { contentType, size: bytes.length, sourcePath } });
}
for (const sourcePath of paths) await include(sourcePath, source, "expansion");

const keys = new Set(manifest.map((item) => item.key));
if (keys.size !== manifest.length) throw Error("Claves KV duplicadas");
for (const required of ["index.html", "404.html", "sitemap.xml", "assets/vendor/supabase-js-2.120.0.js"]) {
  if (!keys.has(required)) throw Error(`Falta archivo esencial: ${required}`);
}
const sitemap = await readFile(path.join(source, "sitemap.xml"), "utf8");
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]));
if (routes.length !== 220) throw Error(`Se esperaban 220 rutas indexables, hay ${routes.length}`);
for (const route of routes) {
  if (route.hostname !== "odontoudec.online") throw Error(`Sitemap externo: ${route}`);
  const candidate = route.pathname === "/" ? "index.html" : route.pathname.endsWith("/")
    ? route.pathname.slice(1) + "index.html" : route.pathname.slice(1);
  if (!keys.has(candidate)) throw Error(`Falta ruta del sitemap: ${candidate}`);
}

let baselineKeys = [];
if (baselinePath) {
  baselineKeys = JSON.parse(await readFile(baselinePath, "utf8"));
  if (!Array.isArray(baselineKeys) || baselineKeys.some((key) => typeof key !== "string")) {
    throw Error("--baseline-keys debe contener una lista JSON de claves");
  }
}
if (mode === "static-first" && (!baselinePath || !baselineDir)) {
  throw Error("static-first requiere --baseline-keys y --baseline-dir para preservar el sitio activo");
}
const missingBaselineKeys = baselineKeys.filter((key) => !keys.has(key));
for (const key of missingBaselineKeys) {
  const sourcePath = key.split("/").map(decodeURIComponent).join("/");
  await include(sourcePath, path.resolve(baselineDir), "baseline");
}
if (manifest.length !== new Set(manifest.map((item) => item.key)).size) {
  throw Error("Clave repetida al incorporar el baseline");
}
const releaseId = `expansion-2027-${revision.slice(0, 7)}`;
const workerSource = await readFile(new URL("../src/worker.js", import.meta.url), "utf8");
if (!workerSource.includes(`ASSET_CACHE_VERSION = "${releaseId}"`)) {
  throw Error(`Worker y paquete difieren: actualiza ASSET_CACHE_VERSION a ${releaseId}`);
}
const expectedKeys = new Set([...baselineKeys, ...keys, "_release.json"]);
const release = {
  releaseId, revision, mode, dirty, routeCount: routes.length,
  overlayCount: paths.length,
  preservedCount: missingBaselineKeys.length,
  baselineCount: baselineKeys.length,
  assetCount: baselinePath ? expectedKeys.size : null,
  heldForBackend: excluded
};
await mkdir(output);
await writeFile(path.join(output, "manifest.json"), JSON.stringify({ ...release, files: manifest }, null, 2) + "\n");
const batchLimit = 500_000;
let batches = 0;
let batch = [];
let size = 2;
async function flush() {
  if (!batch.length) return;
  batches += 1;
  await writeFile(path.join(output, `batch-${String(batches).padStart(3, "0")}.json`), JSON.stringify(batch));
  batch = [];
  size = 2;
}
for (const item of writes) {
  const itemSize = Buffer.byteLength(JSON.stringify(item)) + 1;
  if (batch.length && size + itemSize > batchLimit) await flush();
  batch.push(item);
  size += itemSize;
}
await flush();
const marker = JSON.stringify(release);
await writeFile(path.join(output, "release-marker.json"), JSON.stringify([
  { key: "_release.json", value: marker, metadata: { contentType: mime[".json"] } }
]));
console.log(JSON.stringify({ output, releaseId, mode, routes: routes.length,
  overlayFiles: paths.length, preservedFiles: missingBaselineKeys.length, baselineFiles: baselineKeys.length,
  expectedAssets: release.assetCount, batches, totalBytes: manifest.reduce((n, file) => n + file.size, 0),
  excluded }, null, 2));
