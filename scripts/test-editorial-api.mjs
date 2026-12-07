import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY = 'sb_publishable_test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test';
const require = createRequire(import.meta.url);
const { handler } = require('../netlify/functions/admin-api.js');
const userId = '11111111-1111-4111-8111-111111111111';
const articleId = '22222222-2222-4222-8222-222222222222';
let isAdmin = true;
let record;
let revisions = [];

const response = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), {
  status, headers: { 'content-type': 'application/json', ...headers }
});

globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  if (url.pathname === '/auth/v1/user') return response({ id: userId });
  if (url.pathname === '/rest/v1/rpc/is_admin') return response(isAdmin);
  if (url.pathname === '/rest/v1/editorial_entries') {
    if (options.method === 'POST') {
      record = { ...JSON.parse(options.body)[0], id: articleId, revision: 1,
        status: 'draft', scheduled_at: null, reviewed_at: null };
      revisions.push({ revision: 1, snapshot: record });
      return response([record], 201);
    }
    if (options.method === 'PATCH') {
      if (url.searchParams.get('revision') !== `eq.${record.revision}`) return response([]);
      record = { ...record, ...JSON.parse(options.body) };
      revisions.push({ revision: record.revision, snapshot: record });
      return response([record]);
    }
    if (url.searchParams.has('id')) return response(record ? [record] : []);
    return response(record ? [record] : [], 200, { 'content-range': `0-0/${record ? 1 : 0}` });
  }
  if (url.pathname === '/rest/v1/editorial_entry_revisions') return response(revisions);
  throw new Error(`Llamada inesperada: ${url.pathname}`);
};

const call = async (action, method = 'GET', body, query = {}) => {
  const result = await handler({
    httpMethod: method,
    headers: { authorization: 'Bearer authorized-test-token' },
    queryStringParameters: { action, ...query },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: result.statusCode, body: JSON.parse(result.body) };
};

const content = {
  slug: 'calendario-comunitario', area: 'universidad',
  title: 'Cómo leer el calendario comunitario',
  description: 'Guía para consultar y verificar las fechas de la comunidad universitaria.',
  sections: [
    { title: 'Buscar la fuente', paragraphs: ['Consulta la comunicación original de la dependencia antes de anotar una fecha.'] },
    { title: 'Registrar cambios', paragraphs: ['Anota la fecha de actualización y confirma las correcciones posteriores de la dependencia.'] }
  ],
  sources: [{ label: 'Portal universitario', url: 'https://www.unicartagena.edu.co/' }]
};

isAdmin = false;
assert.equal((await call('editorial')).status, 403);
isAdmin = true;
assert.equal((await call('editorial-export', 'GET', null, { id: articleId })).status, 404);
assert.equal((await call('editorial-save', 'POST', { ...content, slug: 'Bad Path' })).status, 400);
const created = await call('editorial-save', 'POST', content);
assert.equal(created.status, 200);
assert.equal(created.body.entry.status, 'draft');
assert.equal((await call('editorial-export', 'GET', null, { id: articleId })).status, 409);
const inReview = await call('editorial-status', 'POST', { id: articleId, revision: 1, status: 'review' });
assert.equal(inReview.body.entry.status, 'review');
assert.equal((await call('editorial-status', 'POST', { id: articleId, revision: 1, status: 'approved' })).status, 409);
const approved = await call('editorial-status', 'POST', { id: articleId, revision: 2, status: 'approved' });
assert.equal(approved.body.entry.status, 'approved');
assert.equal(approved.body.entry.revision, 3);
const exported = await call('editorial-export', 'GET', null, { id: articleId });
assert.equal(exported.body.content[0].slug, content.slug);
assert.equal(exported.body.content[0].reviewedAt.length, 10);
assert.equal(exported.body.content[0].editorialRevision, 3);
assert.equal((await call('editorial-history', 'GET', null, { id: articleId })).body.revisions.length, 3);
const news = {
  ...content, area: 'actualidad', slug: 'aviso-universitario-verificado',
  authorName: 'María Pérez', category: 'universidad'
};
assert.equal((await call('editorial-save', 'POST', { ...news, authorName: '' })).status, 400);
assert.equal((await call('editorial-save', 'POST', { ...news, category: 'sin-categoria' })).status, 400);
const createdNews = await call('editorial-save', 'POST', news);
assert.equal(createdNews.status, 200);
assert.equal(createdNews.body.entry.author_name, news.authorName);
await call('editorial-status', 'POST', { id: articleId, revision: 1, status: 'review' });
await call('editorial-status', 'POST', { id: articleId, revision: 2, status: 'approved' });
const exportedNews = await call('editorial-export', 'GET', null, { id: articleId });
assert.equal(exportedNews.body.content[0].authorName, news.authorName);
assert.equal(exportedNews.body.content[0].category, news.category);
console.log('Editorial: autorización, revisión, exportación, historial y autoría de noticias verificados.');
