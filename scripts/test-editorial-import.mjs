import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { prepareImport, validateExport } from './import-editorial-export.mjs';

const guide = {
  slug: 'lectura-editorial-de-prueba', area: 'biblioteca', title: 'Lectura editorial de prueba',
  description: 'Un texto temporal que comprueba la incorporación segura de guías aprobadas.',
  reviewedAt: '2026-12-04',
  sections: [
    { title: 'Primera sección', paragraphs: ['Un párrafo suficientemente largo para probar la validación editorial.'] },
    { title: 'Segunda sección', paragraphs: ['Otro párrafo suficientemente largo para probar la validación editorial.'] }
  ],
  sources: [{ label: 'Fuente de prueba', url: 'https://example.org/guia' }]
};

test('el importador valida noticias, rechaza duplicados y no publica en modo de revisión', () => {
  assert.equal(validateExport([guide]).slug, guide.slug);
  assert.throws(() => validateExport([{ ...guide, draft: false }]), /campos inesperados/);
  assert.throws(() => validateExport([{ ...guide, reviewedAt: '2099-01-01' }]), /futura/);
  assert.throws(() => validateExport([{ ...guide, area: 'actualidad' }]), /Autoría/);
  const news = { ...guide, area: 'actualidad', authorName: 'María Pérez', category: 'universidad' };
  assert.equal(validateExport([news]).authorName, 'María Pérez');
  assert.throws(() => validateExport([{ ...news, category: 'inventada' }]), /Categoría/);
  assert.throws(() => prepareImport(guide, { published: [], others: { 'guias.json': [guide] } }), /Ya existe/);
  assert.equal(prepareImport(guide, { published: [], others: { 'actualidad.json': [{ ...guide, draft: true }] } }).length, 1);
  assert.throws(() => prepareImport(guide, { published: [{ ...guide, reviewedAt: '2026-12-05' }], others: {} }), /anterior/);
  assert.throws(() => prepareImport({ ...guide, editorialRevision: 2 }, {
    published: [{ ...guide, editorialRevision: 3 }], others: {}
  }), /revisión editorial/);

  const directory = mkdtempSync(join(tmpdir(), 'odonto-editorial-'));
  try {
    const input = join(directory, 'export.json');
    const target = fileURLToPath(new URL('../content/editorial-publicado.json', import.meta.url));
    const before = readFileSync(target, 'utf8');
    writeFileSync(input, `${JSON.stringify([news])}\n`);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('./import-editorial-export.mjs', import.meta.url)), input], {
      encoding: 'utf8'
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Lista para incorporar/);
    assert.equal(readFileSync(target, 'utf8'), before);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
