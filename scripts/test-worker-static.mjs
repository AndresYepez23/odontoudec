import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/worker.js";

const encoder = new TextEncoder();

function setup(files, overlays = {}) {
  const entries = new Map(Object.entries(files));
  const overlayEntries = new Map(Object.entries(overlays));
  const cached = new Map();
  const cacheKeys = [];
  const kv = (values) => ({
    async get(key) {
      const body = values.get(key)?.body;
      return key === "_release.json" && body ? JSON.parse(body) : body ?? null;
    },
    async getWithMetadata(key) {
      const entry = values.get(key);
      return entry ? { value: encoder.encode(entry.body).buffer, metadata: entry.metadata ?? {} } : { value: null };
    },
  });
  const previousCaches = globalThis.caches;
  globalThis.caches = { default: {
    async match(request) { cacheKeys.push(request.url); return cached.get(request.url)?.clone() ?? null; },
    async put(request, response) { cached.set(request.url, response.clone()); }
  } };
  async function request(path, method = "GET") {
    const promises = [];
    const response = await worker.fetch(new Request(`https://example.test${path}`, { method }),
      { ODO_ASSETS: kv(entries), ODO_OVERLAY: kv(overlayEntries) }, { waitUntil(promise) { promises.push(promise); } });
    await Promise.all(promises);
    return response;
  }
  return { request, cached, cacheKeys, restore() { globalThis.caches = previousCaches; } };
}

test("static Worker serves the current release and a real HTML 404", async () => {
  const site = setup({
    "index.html": { body: "<h1>Nuevo inicio</h1>" },
    "404.html": { body: "<h1>No encontrada</h1>" },
    "assets/module.mjs": { body: "export const ok = true;", metadata: { contentType: "application/octet-stream" } },
    "assets/download%20(2).png": { body: "PNG", metadata: { contentType: "image/png" } }
  });
  try {
    site.cached.set("https://example.test/", new Response("Inicio antiguo"));
    const home = await site.request("/");
    assert.equal(home.status, 200);
    assert.match(await home.text(), /Nuevo inicio/);
    assert.match(home.headers.get("content-type"), /text\/html/);
    assert.match(site.cacheKeys[0], /__odonto_release=expansion-2027-ab43daa/);

    const module = await site.request("/assets/module.mjs");
    assert.match(module.headers.get("content-type"), /text\/javascript/);
    const image = await site.request("/assets/download%20(2).png");
    assert.equal(image.headers.get("content-type"), "image/png");

    const missing = await site.request("/no-existe");
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get("content-type"), /text\/html/);
    assert.match(await missing.text(), /No encontrada/);
    const head = await site.request("/no-existe", "HEAD");
    assert.equal(head.status, 404);
    assert.equal(await head.text(), "");

    const cachedBefore = site.cacheKeys.length;
    const api = await site.request("/.netlify/functions/desconocida");
    assert.equal(api.status, 404);
    assert.equal(site.cacheKeys.length, cachedBefore);
  } finally {
    site.restore();
  }
});

test("overlay updates only selected pages and preserves existing assets", async () => {
  const site = setup({
    "index.html": { body: "<h1>Inicio anterior</h1>" },
    "assets/encuesta-estudiantil-data.js": { body: "opciones existentes" }
  }, { "index.html": { body: "<h1>Inicio revisado</h1>" } });
  try {
    assert.match(await (await site.request("/")).text(), /Inicio revisado/);
    assert.equal(await (await site.request("/assets/encuesta-estudiantil-data.js")).text(), "opciones existentes");
  } finally {
    site.restore();
  }
});

test("health reports the release manifest without listing KV", async () => {
  const files = {
    "index.html": { body: "home" },
    "guias/index.html": { body: "guides" },
    "_release.json": { body: JSON.stringify({ assetCount: 405, revision: "c412415" }) }
  };
  const site = setup(files);
  try {
    const response = await site.request("/_cloudflare/health");
    const body = await response.json();
    assert.equal(body.assets.totalUploaded, 405);
    assert.equal(body.assets.homePage, true);
    assert.equal(body.assets.guidesPage, true);
    assert.equal(body.requiredSecrets, 7);
    assert.equal(body.configuredSecrets, 0);
    assert.equal(body.status, "degraded");
  } finally {
    site.restore();
  }
});
