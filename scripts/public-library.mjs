import assert from 'node:assert/strict';
import { escape } from './public-shell.mjs';

export const libraryRoute = {
  path: '/biblioteca.html',
  title: 'Biblioteca académica',
  description: 'Recursos de odontología, investigación y Universidad de Cartagena. Filtra por tema, tipo de recurso o disponibilidad.'
};

const topics = {
  investigacion: 'Investigación y citación',
  odontologia: 'Odontología y salud oral',
  universidad: 'Universidad de Cartagena'
};
const types = { buscador: 'Buscador', revista: 'Revista', guia: 'Guía', repositorio: 'Repositorio' };
const accessTypes = { abierto: 'Consulta pública', institucional: 'Acceso institucional' };
const languages = { es: 'Español', en: 'Inglés', multiple: 'Varios idiomas' };

function select(name, label, choices) {
  return `<label>${label}<select name="${name}"><option value="">Todos</option>${Object.entries(choices)
    .map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select></label>`;
}

export function libraryMarkup(resources, guides) {
  assert(Array.isArray(resources) && resources.length > 0, 'La biblioteca requiere recursos');
  const ids = new Set();
  const urls = new Set();
  const entries = resources.map(({ id, title, description, provider, topic, type, access, language, url }) => {
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && !ids.has(id), `Identificador de recurso inválido: ${id}`);
    assert([title, description, provider].every(value => typeof value === 'string' && value.trim()), `Recurso incompleto: ${id}`);
    assert([[topics, topic], [types, type], [accessTypes, access], [languages, language]]
      .every(([values, key]) => Object.hasOwn(values, key)), `Clasificación inválida: ${id}`);
    const source = new URL(url);
    assert(source.protocol === 'https:' && !source.username && !source.password && !urls.has(source.href),
      `Enlace inválido o duplicado: ${id}`);
    ids.add(id);
    urls.add(source.href);
    return `<li data-resource="${id}" data-topic="${topic}" data-type="${type}" data-access="${access}" data-language="${language}">
  <h3><a href="${escape(source.href)}">${escape(title)}</a></h3>
  <p data-resource-description>${escape(description)}</p>
  <p class="library-meta" data-resource-meta>${escape(provider)} · ${topics[topic]} · ${types[type]} · ${accessTypes[access]} · ${languages[language]}</p>
  <button type="button" data-library-save aria-pressed="false" aria-label="Guardar ${escape(title)}" hidden>Guardar</button>
  <label class="library-assign" hidden>Colección de ${escape(title)}<select data-library-assign aria-label="Colección de ${escape(title)}"><option value="">Sin colección</option></select></label>
</li>`;
  }).join('\n');

  return `<section aria-labelledby="recursos-titulo">
<h2 id="recursos-titulo">Recursos seleccionados</h2>
<p>Los enlaces abren el sitio de origen. Los recursos de acceso institucional pueden pedir credenciales universitarias.</p>
<form id="library-filters" class="public-search" role="search" aria-label="Filtrar recursos de la biblioteca" hidden>
  <label>Buscar recursos<input type="search" name="q" maxlength="120" placeholder="Tema, fuente o título"></label>
  ${select('topic', 'Tema', topics)}
  ${select('type', 'Tipo', types)}
  ${select('access', 'Acceso', accessTypes)}
  ${select('language', 'Idioma', languages)}
  <label class="library-saved-filter"><input type="checkbox" name="saved"> Guardados en este navegador</label>
  <label>Colección<select name="collection"><option value="">Todas las colecciones</option></select></label>
  <button type="reset">Limpiar filtros</button>
</form>
<div id="library-collections" hidden>
  <h3>Mis colecciones en este navegador</h3>
  <p>Crea una colección para organizar recursos por asignatura o trabajo. Se guarda únicamente en este navegador.</p>
  <form id="library-collection-create">
    <label>Nombre de la colección<input name="name" maxlength="40" required placeholder="Por ejemplo: proyecto de grado"></label>
    <button type="submit">Crear colección</button>
  </form>
  <ul id="library-collection-list" aria-label="Colecciones creadas"></ul>
  <div class="library-transfer">
    <button id="library-export" type="button">Descargar respaldo</button>
    <label>Importar respaldo JSON<input id="library-import" type="file" accept="application/json,.json"></label>
  </div>
  <p>El respaldo incluye identificadores de recursos guardados y nombres de colecciones; no incluye documentos ni información de tu cuenta. La importación suma los elementos válidos sin borrar los actuales.</p>
</div>
<p id="library-status" role="status"></p>
<p id="library-empty" hidden>No hay recursos con esos filtros. Puedes cambiar la búsqueda o limpiar los filtros.</p>
<p id="library-storage" role="status" hidden></p>
<ul id="library-resources" class="public-list">${entries}</ul>
</section>
<section aria-labelledby="biblioteca-guias">
<h2 id="biblioteca-guias">Guías para investigar</h2>
<ul class="public-list">${guides.map(guide => `<li><h3><a href="${escape(guide.path)}">${escape(guide.title)}</a></h3><p>${escape(guide.description)}</p></li>`).join('\n')}</ul>
</section>
<section aria-labelledby="biblioteca-comunidad">
<h2 id="biblioteca-comunidad">Biblioteca de la comunidad</h2>
<ul>
<li><a href="/biblioteca-comunidad.html">Buscar materiales compartidos</a></li>
<li><a href="/biblioteca-upload.html">Aportar material propio o autorizado</a></li>
<li><a href="/literatura-cientifica.html">Buscar literatura científica</a></li>
<li><a href="/politica-editorial.html">Reportar un enlace o solicitar una corrección</a></li>
</ul>
</section>`;
}
