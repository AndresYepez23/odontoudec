import assert from 'node:assert/strict';
import { readFileSync, readdirSync, renameSync, writeFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const target = new URL('content/editorial-publicado.json', root);
const areas = new Set(['universidad', 'cartagena', 'odontologia', 'oportunidades', 'pacientes', 'actualidad', 'biblioteca']);
const newsCategories = new Set(['universidad', 'cartagena', 'educacion', 'odontologia', 'salud', 'investigacion', 'tecnologia', 'movilidad', 'eventos', 'oportunidades']);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const text = (value, min, max, field) => {
  assert(typeof value === 'string' && value.trim().length >= min && value.trim().length <= max,
    `${field} inválido`);
  return value.trim();
};

export function validateExport(value) {
  assert(Array.isArray(value) && value.length === 1, 'La exportación debe contener una sola lectura aprobada');
  const item = value[0];
  assert(item && typeof item === 'object' && !Array.isArray(item), 'Lectura inválida');
  const allowed = new Set(['slug', 'area', 'title', 'description', 'sections', 'sources', 'reviewedAt', 'authorName', 'category', 'editorialRevision']);
  assert(Object.keys(item).every(key => allowed.has(key)), 'La exportación contiene campos inesperados');
  const slug = text(item.slug, 3, 90, 'slug');
  assert(slugPattern.test(slug), 'Slug inválido');
  assert(areas.has(item.area), 'Área inválida');
  const title = text(item.title, 8, 150, 'Título');
  const description = text(item.description, 30, 300, 'Descripción');
  const reviewedAt = text(item.reviewedAt, 10, 10, 'Fecha de revisión');
  assert(datePattern.test(reviewedAt) && new Date(reviewedAt).toISOString().startsWith(reviewedAt) &&
    reviewedAt <= new Date().toISOString().slice(0, 10), 'Fecha de revisión inválida o futura');
  assert(Array.isArray(item.sections) && item.sections.length >= 2 && item.sections.length <= 12, 'Secciones inválidas');
  const sections = item.sections.map(section => {
    assert(section && Array.isArray(section.paragraphs) && section.paragraphs.length >= 1 && section.paragraphs.length <= 8,
      'Sección inválida');
    return {
      title: text(section.title, 4, 130, 'Encabezado'),
      paragraphs: section.paragraphs.map(paragraph => text(paragraph, 30, 3000, 'Párrafo'))
    };
  });
  assert(Array.isArray(item.sources) && item.sources.length >= 1 && item.sources.length <= 12, 'Fuentes inválidas');
  const sources = item.sources.map(source => {
    assert(source && typeof source === 'object', 'Fuente inválida');
    const label = text(source.label, 4, 160, 'Nombre de fuente');
    const url = new URL(text(source.url, 12, 1200, 'URL de fuente'));
    assert(url.protocol === 'https:' && !url.username && !url.password, 'URL de fuente inválida');
    return { label, url: url.href };
  });
  const news = item.area === 'actualidad';
  assert(news || !Object.hasOwn(item, 'authorName') && !Object.hasOwn(item, 'category'),
    'Autoría y categoría solo se usan en actualidad');
  const authorName = news ? text(item.authorName, 4, 100, 'Autoría') : undefined;
  const category = news ? item.category : undefined;
  if (news) assert(newsCategories.has(category), 'Categoría de noticia inválida');
  const editorialRevision = item.editorialRevision;
  assert(editorialRevision === undefined || Number.isSafeInteger(editorialRevision) && editorialRevision >= 1,
    'Revisión editorial inválida');
  return { slug, area: item.area, title, description, sections, sources, reviewedAt,
    ...(news ? { authorName, category } : {}),
    ...(editorialRevision === undefined ? {} : { editorialRevision }) };
}

export function prepareImport(item, contents) {
  assert(Array.isArray(contents.published), 'Catálogo publicado inválido');
  const existing = contents.published.find(entry => entry.slug === item.slug);
  assert(!existing || existing.area === item.area, 'La lectura publicada ya existe en otra sección');
  assert(!existing || existing.reviewedAt <= item.reviewedAt, 'La exportación es anterior a la versión publicada');
  assert(!existing || !Number.isSafeInteger(existing.editorialRevision) ||
    Number.isSafeInteger(item.editorialRevision) && (item.editorialRevision > existing.editorialRevision ||
      item.editorialRevision === existing.editorialRevision && JSON.stringify(item) === JSON.stringify(existing)),
  'La exportación no supera la revisión editorial publicada');
  for (const [file, entries] of Object.entries(contents.others)) {
    assert(Array.isArray(entries), `Contenido inválido: ${file}`);
    assert(!entries.some(entry => entry.slug === item.slug && entry.draft !== true),
      `Ya existe una página pública con este identificador en ${file}`);
  }
  return [...contents.published.filter(entry => entry.slug !== item.slug), item]
    .sort((a, b) => a.slug.localeCompare(b.slug, 'es'));
}

function readContents() {
  const published = JSON.parse(readFileSync(target, 'utf8'));
  const others = {};
  for (const file of readdirSync(new URL('content/', root)).filter(file => file.endsWith('.json') && file !== 'editorial-publicado.json')) {
    others[file] = JSON.parse(readFileSync(new URL(`content/${file}`, root), 'utf8'));
  }
  return { published, others };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, mode = '--check'] = process.argv.slice(2);
  if (!input || !['--check', '--write'].includes(mode) || process.argv.length > 4) {
    console.error('Uso: node scripts/import-editorial-export.mjs archivo-exportado.json [--check|--write]');
    process.exitCode = 2;
  } else {
    try {
      const item = validateExport(JSON.parse(readFileSync(resolve(input), 'utf8')));
      const updated = prepareImport(item, readContents());
      if (mode === '--write') {
        const temporary = new URL('content/.editorial-publicado.tmp', root);
        try {
          writeFileSync(temporary, `${JSON.stringify(updated, null, 2)}\n`);
          renameSync(temporary, target);
        } finally { try { unlinkSync(temporary); } catch (_) {} }
      }
      console.log(`${mode === '--write' ? 'Incorporada' : 'Lista para incorporar'}: ${item.slug} (${item.area}).`);
      console.log('Revisa autoría, fuentes y contenido; después ejecuta el generador y las pruebas antes del PR.');
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
