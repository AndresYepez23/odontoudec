import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../supabase/functions/survey-submissions/index.ts", import.meta.url), "utf8");
const code = stripTypeScriptTypes(source.replace(/^import .*;\n/, ""));
const catalogue = {};
runInNewContext(readFileSync(new URL("../assets/encuesta-estudiantil-data.js", import.meta.url), "utf8"), {window: catalogue});
const answers = Object.fromEntries(catalogue.ODONTOUDEC_SURVEY.categories.map(category => [
  category.id, category.options?.[0] || "Respuesta de prueba"
]));

function fixture(submissions = [], maxRows = 1000) {
  let handler;
  const database = {
    survey_submissions: submissions,
    user_roles: [{user_id: "admin", role: "admin"}],
    profiles: [{id: "student", display_name: "Estudiante de prueba"}]
  };
  const createClient = () => ({
    auth: {
      getUser: async token => ({
        data: {user: ["student", "admin"].includes(token) ? {id: token} : null}
      })
    },
    from(table) {
      let fields = [];
      let predicates = [];
      const order = [];
      let start = 0;
      let end = maxRows;
      let head = false;
      let inserted;
      let single = false;
      return {
        select(columns, options) {
          fields = columns.split(",");
          head = options?.head === true && options.count === "exact";
          return this;
        },
        eq(key, value) { predicates.push(row => row[key] === value); return this; },
        lte(key, value) { predicates.push(row => row[key] <= value); return this; },
        in(key, values) { predicates.push(row => values.includes(row[key])); return this; },
        order(key) { order.push(key); return this; },
        range(from, to) { start = from; end = to + 1; return this; },
        maybeSingle() { single = true; return this; },
        single() { single = true; return this; },
        insert(row) { inserted = row; return this; },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            const rows = database[table];
            if (inserted) {
              if (rows.some(row => row.user_id === inserted.user_id && row.survey_key === inserted.survey_key)) {
                return {data: null, error: {code: "23505"}};
              }
              const row = {id: "receipt-one", submitted_at: "2026-11-15T12:00:00.000Z", ...inserted};
              rows.push(row);
              predicates.push(candidate => candidate === row);
            }
            const matching = rows.filter(row => predicates.every(predicate => predicate(row)));
            if (head) return {count: matching.length};
            matching.sort((a, b) => order.map(key => b[key].localeCompare(a[key])).find(Boolean) || 0);
            const projected = matching.slice(start, Math.min(start + maxRows, end)).map(row =>
              Object.fromEntries(fields.map(key => [key, row[key]]))
            );
            return {data: single ? projected[0] || null : projected};
          }).then(resolve, reject);
        }
      };
    }
  });
  runInNewContext(code, {
    createClient, Response, console,
    Deno: {env: {get: () => "configuración-de-prueba"}, serve: callback => { handler = callback; }}
  });
  return async (body, token = "student") => {
    const response = await handler(new Request("https://example.com", {
      method: "POST", headers: {Authorization: "Bearer " + token}, body: JSON.stringify(body)
    }));
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    return {status: response.status, data: await response.json()};
  };
}

test("confirma una respuesta persistida y reutiliza su constancia tras un envío repetido", async () => {
  const call = fixture();
  assert.equal((await call({action: "status"})).data.submitted, false);
  assert.equal((await call({action: "submit", answers: {...answers, ortodoncista: "Inválido"}})).status, 400);
  assert.equal((await call({action: "submit", answers}, "invalid")).status, 401);

  const attempts = await Promise.all([call({action: "submit", answers}), call({action: "submit", answers})]);
  const [created, duplicate] = attempts.sort((a, b) => a.status - b.status);
  assert.equal(created.status, 201);
  assert.equal(duplicate.status, 409);
  assert.deepEqual(created.data.receipt, duplicate.data.receipt);
  assert.equal(created.data.receipt.id, "receipt-one");

  const status = await call({action: "status"});
  assert.equal(status.data.submitted, true);
  assert.deepEqual(status.data.receipt, created.data.receipt);
  assert.equal((await call({action: "status"}, "admin")).data.receipt, null);
  assert.equal((await call({action: "admin_results"})).status, 403);
});

test("el total exacto y los resultados heredados superan el límite de filas de la API", async () => {
  const rows = Array.from({length: 56}, (_, index) => ({
    id: String(index).padStart(3, "0"), user_id: "historical-" + index, survey_key: "reconocimientos-2026",
    submitted_at: "2026-11-15T12:00:00.000Z", answers: {docente: "Respuesta histórica"}
  }));
  const call = fixture(rows, 10);
  assert.equal((await call({action: "admin_results", page: -1}, "admin")).status, 400);
  const pages = [];
  for (const page of [1, 2, 3, 4]) {
    const result = await call({action: "admin_results", page}, "admin");
    assert.equal(result.status, 200);
    assert.equal(result.data.total, 56);
    assert.equal(result.data.page, Math.min(page, 3));
    pages.push(result.data.results);
  }
  assert.deepEqual(pages.map(page => page.length), [25, 25, 6, 6]);
  const {data} = await call({action: "admin_results"}, "admin");
  assert.deepEqual(data.results, pages.slice(0, 3).flat());
  assert.equal(new Set(data.results.map(row => row.id)).size, 56);
  assert.equal(data.results[0].answers.docente, "Respuesta histórica");
});

test("el resumen administrativo pagina todas las respuestas sin devolver identidad ni texto libre", async () => {
  const choices = catalogue.ODONTOUDEC_SURVEY.categories.find(category => category.id === "ortodoncista").options;
  const rows = Array.from({length: 56}, (_, index) => ({
    id: String(index).padStart(3, "0"), user_id: `historical-${index}`,
    survey_key: "reconocimientos-2026", submitted_at: "2026-11-15T12:00:00.000Z",
    answers: {...answers, ortodoncista: index === 55 ? "Valor histórico desconocido" : choices[index % 2],
      docente: `Texto privado ${index}`}
  }));
  const call = fixture(rows, 10);
  assert.equal((await call({action: "admin_aggregate"})).status, 403);
  const {status,data} = await call({action: "admin_aggregate"}, "admin");
  assert.equal(status, 200);
  assert.equal(data.survey_key, "reconocimientos-2026");
  assert.equal(data.total, 56);
  assert.equal(data.categories.length, 8);
  assert.equal(data.categories.find(category => category.id === "ortodoncista").answered, 55);
  assert.deepEqual(data.categories.find(category => category.id === "ortodoncista").choices
    .filter(choice => choice.count).map(choice => choice.count), [28,27]);
  assert.ok(!JSON.stringify(data).includes("Texto privado"));
  assert.ok(!JSON.stringify(data).includes("historical-"));
  const empty = await fixture()({action: "admin_aggregate"}, "admin");
  assert.equal(empty.data.total, 0);
  assert.ok(empty.data.categories.every(category => category.answered === 0));
});
