import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const preferences = readFileSync(new URL('../assets/privacy-preferences.js', import.meta.url), 'utf8');
const posthog = readFileSync(new URL('../assets/posthog.js', import.meta.url), 'utf8');
const patientBank = readFileSync(new URL('../assets/patient-bank.js', import.meta.url), 'utf8');
const identifier = 'e2070ed2-42c0-40f1-98f8-6771daad3091';

function analyticsContext({ route = '/', host = 'odontoudec.online', optIn = true } = {}) {
  let storedValue = optIn ? identifier : null;
  let config;
  const captures = [];
  const controls = {};
  const status = {};
  const form = {
    querySelector: () => controls,
    addEventListener: (event, callback) => { form[event] = callback; }
  };
  const document = {
    getElementById: (id) => id === 'ou-privacy-preferences' ? form : status,
    referrer: 'https://example.org/a-profile?private=secret',
    addEventListener: () => {}
  };
  const window = {
    addEventListener: () => {},
    location: new URL(`https://${host}${route}?token=secret#password`),
    posthog: {
      __SV: true,
      capture(event, properties) { captures.push(config.before_send({ event, properties })); },
      init(_key, options) { config = options; options.loaded(this); }
    }
  };
  const context = createContext({
    window, document, URL, navigator: {}, crypto: webcrypto,
    localStorage: {
      getItem: () => storedValue,
      setItem: (_key, value) => { storedValue = value; },
      removeItem: () => { storedValue = null; }
    }
  });
  runInContext(preferences, context);
  runInContext(posthog, context);
  return { window, context, form, status, config, captures };
}

test('la analítica permanece apagada sin permiso y en rutas sensibles o vistas previas', () => {
  for (const options of [
    { optIn: false }, { host: 'preview.odontoudec.online' }, { route: '/banco-pacientes.html' },
    { route: '/mensajes.html' }, { route: '/chat.html' }, { route: '/restablecer-contrasena.html' }
  ]) {
    assert.equal(analyticsContext(options).config, undefined);
  }
});

test('la captura limita categorías y propiedades, y se detiene cuando se retira el permiso', () => {
  const { config, captures, form, window, status } = analyticsContext();
  assert.equal(captures.length, 1);
  assert.equal(captures[0].properties.distinct_id, identifier);
  assert.equal(captures[0].properties.$current_url, 'https://odontoudec.online/');
  assert.equal(captures[0].properties.$referrer, 'https://example.org');
  assert.equal(captures[0].properties.$geoip_disable, true);
  assert.equal(config.before_send({ event: '$exception', properties: { message: 'privado' } }), null);
  assert.equal(config.before_send({ event: '$pageview', properties: { email: 'privado' } }).properties.email, undefined);
  window.OdontoAnalytics.trackFeature('Academia');
  window.OdontoAnalytics.trackFeature('nombre privado');
  assert.equal(captures.length, 2);
  assert.equal(captures[1].properties.feature, 'Academia');
  form.submit({ preventDefault() {}, submitter: { value: 'disable' } });
  assert.match(status.textContent, /desactivada/);
  assert.equal(config.before_send({ event: '$pageview' }), null);
  window.OdontoAnalytics.trackFeature('Academia');
  assert.equal(captures.length, 2);
  form.submit({ preventDefault() {}, submitter: { value: 'enable' } });
  assert.notEqual(window.OdontoPrivacy.analyticsIdentifier(), identifier);
});

function patientContext(rpc) {
  let authCallback;
  const elements = new Map();
  const getElementById = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        innerHTML: '', textContent: '',
        hidden: id === 'pb-student-content',
        addEventListener() {}, querySelector: () => ({}),
        reset() { this.wasReset = true; }
      });
    }
    return elements.get(id);
  };
  const context = createContext({
    window: { supabase: { createClient: () => ({
      rpc, auth: { onAuthStateChange: (callback) => { authCallback = callback; } }
    }) } },
    document: { getElementById, querySelectorAll: () => [] },
    setTimeout, FormData: class { entries() { return []; } }
  });
  runInContext(patientBank, context);
  return { context, getElementById, auth: authCallback };
}

test('la ficha anterior se descarta al finalizar la sesión durante la consulta', async () => {
  let resolveRequest, requestStarted;
  const started = new Promise((resolve) => { requestStarted = resolve; });
  const { auth, getElementById } = patientContext(() => {
    requestStarted();
    return new Promise((resolve) => { resolveRequest = resolve; });
  });
  auth('SIGNED_IN', { user: { id: 'student' }, access_token: 'simulado' });
  await started;
  auth('SIGNED_OUT', null);
  resolveRequest({ data: [{ status: 'available', reason_summary: 'FICHA ANTERIOR' }] });
  await Promise.resolve();
  assert.equal(getElementById('pb-student-content').hidden, true);
  assert.doesNotMatch(getElementById('pb-case-list').innerHTML, /FICHA ANTERIOR/);
});

test('el formulario conserva los datos hasta recibir un UUID confirmado', async () => {
  const { context, getElementById } = patientContext(() => { throw new Error('RPC inesperada'); });
  const status = getElementById('pb-intake-status');
  const form = getElementById('pb-intake-form');
  context.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
  await runInContext('pbInvokeIntake(pbIntakeForm,"patient",document.getElementById("pb-intake-status"))', context);
  assert.match(status.textContent, /No se pudo confirmar/);
  assert.equal(form.wasReset, undefined);
  context.fetch = async () => ({ ok: true, json: async () => ({ ok: true, case_id: identifier }) });
  await runInContext('pbInvokeIntake(pbIntakeForm,"patient",document.getElementById("pb-intake-status"))', context);
  assert.match(status.textContent, /Solicitud registrada/);
  assert.equal(form.wasReset, true);
});
