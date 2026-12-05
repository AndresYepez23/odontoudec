import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/worker.js";

const route = "https://example.test/.netlify/functions/admin-api";
const id = "11111111-1111-4111-8111-111111111111";
const env = {
  SUPABASE_URL: "https://supabase.example.test",
  SUPABASE_ANON_KEY: "anon-test-key",
  SUPABASE_SERVICE_ROLE_KEY: "service-test-key"
};

function json(data, headers = {}) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json", ...headers }
  });
}

function mockSupabase(database, { isAdmin = true } = {}) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const target = new URL(url);
    calls.push({ target, options });
    if (target.pathname === "/auth/v1/user") return json({ id: "admin-user" });
    if (target.pathname === "/rest/v1/rpc/is_admin") return json(isAdmin);
    assert.equal(options.headers.apikey, env.SUPABASE_SERVICE_ROLE_KEY);
    return database(target, options);
  };
  return calls;
}

async function invoke(action, { method = "GET", body, token = "session-token", query = {} } = {}) {
  const url = new URL(route);
  url.searchParams.set("action", action);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await worker.fetch(
    new Request(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    env,
    { waitUntil() {} }
  );
  return { status: response.status, body: await response.json(), headers: response.headers };
}

const content = {
  slug: "guia-editorial",
  area: "odontologia",
  title: "Guía de salud oral para estudiantes",
  description: "Una descripción editorial suficientemente larga para publicar.",
  sections: [
    { title: "Introducción", paragraphs: ["Este párrafo explica el contenido de la guía a los estudiantes."] },
    { title: "Recomendaciones", paragraphs: ["Este párrafo describe las recomendaciones de salud oral."] }
  ],
  sources: [{ label: "Fuente académica", url: "https://example.org/fuente" }]
};

test("Cloudflare Worker serves and protects editorial admin actions", async (t) => {
  const originalFetch = globalThis.fetch;
  try {
    await t.test("requires an authenticated session", async () => {
      globalThis.fetch = () => { throw new Error("fetch should not be called"); };
      const result = await invoke("editorial", { token: "" });
      assert.equal(result.status, 401);
      assert.equal(result.body.code, "unauthorized");
    });

    await t.test("requires the admin role before a database request", async () => {
      const calls = mockSupabase(() => { throw new Error("database should not be called"); }, { isAdmin: false });
      const result = await invoke("editorial");
      assert.equal(result.status, 403);
      assert.equal(result.body.code, "forbidden");
      assert.equal(calls.length, 2);
    });

    await t.test("lists entries with pagination and no-store response", async () => {
      const calls = mockSupabase((target, options) => {
        assert.equal(target.pathname, "/rest/v1/editorial_entries");
        assert.equal(target.searchParams.get("offset"), "25");
        assert.equal(target.searchParams.get("limit"), "25");
        assert.equal(options.headers.Prefer, "count=exact");
        return json([{ id, title: content.title }], { "Content-Range": "25-25/26" });
      });
      const result = await invoke("editorial", { query: { page: "2" } });
      assert.equal(result.status, 200);
      assert.equal(result.body.total, 26);
      assert.equal(result.body.page, 2);
      assert.equal(result.body.entries[0].id, id);
      assert.match(result.headers.get("cache-control"), /no-store/);
      assert.equal(calls.length, 3);
    });

    await t.test("validates and inserts a draft with the authenticated author", async () => {
      mockSupabase((target, options) => {
        assert.equal(target.pathname, "/rest/v1/editorial_entries");
        assert.equal(options.method, "POST");
        const [entry] = JSON.parse(options.body);
        assert.equal(entry.author_id, "admin-user");
        assert.equal(entry.last_editor_id, "admin-user");
        assert.equal(entry.slug, content.slug);
        return json([{ id, ...entry, status: "draft", revision: 1 }]);
      });
      const result = await invoke("editorial-save", { method: "POST", body: content });
      assert.equal(result.status, 200);
      assert.equal(result.body.entry.id, id);
      assert.equal(result.body.entry.status, "draft");
    });

    await t.test("reports an optimistic revision conflict", async () => {
      mockSupabase((target, options) => {
        assert.equal(target.pathname, "/rest/v1/editorial_entries");
        assert.equal(options.method, "PATCH");
        assert.equal(target.searchParams.get("revision"), "eq.1");
        return json([]);
      });
      const result = await invoke("editorial-save", {
        method: "POST", body: { ...content, id, revision: 1 }
      });
      assert.equal(result.status, 409);
      assert.equal(result.body.code, "editorial_conflict");
    });

    await t.test("exports only approved, currently scheduled content", async () => {
      let scheduledAt = "2999-01-01T00:00:00.000Z";
      mockSupabase((target) => {
        assert.equal(target.pathname, "/rest/v1/editorial_entries");
        return json([{ id, ...content, status: "approved", revision: 3,
          scheduled_at: scheduledAt, reviewed_at: "2026-12-05T00:00:00.000Z" }]);
      });
      const delayed = await invoke("editorial-export", { query: { id } });
      assert.equal(delayed.status, 409);
      assert.equal(delayed.body.code, "editorial_not_ready");
      scheduledAt = "2026-01-01T00:00:00.000Z";
      const ready = await invoke("editorial-export", { query: { id } });
      assert.equal(ready.status, 200);
      assert.equal(ready.body.content[0].editorialRevision, 3);
      assert.equal(ready.body.content[0].reviewedAt, "2026-12-05");
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
