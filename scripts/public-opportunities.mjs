import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escape } from './public-shell.mjs';

const sourcesFile = new URL('../content/oportunidades/convocatorias.json', import.meta.url);

const types = {
  becas: 'Becas', financiacion: 'Financiación educativa', practicas: 'Prácticas',
  formacion: 'Formación', investigacion: 'Investigación', cultura: 'Cultura',
  voluntariado: 'Voluntariado', empleo: 'Empleo'
};

const states = {
  vigente: 'Vigente según cronograma', proxima: 'Próxima',
  confirmar: 'Disponibilidad por confirmar', cerrada: 'Cerrada', canal: 'Canal oficial'
};
const dateText = new Intl.DateTimeFormat('es-CO', {
  year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Bogota'
});
const timeText = new Intl.DateTimeFormat('es-CO', {
  hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota'
});

export const opportunityHead = `<link rel="stylesheet" href="/assets/public-opportunities.css">
<script defer src="/assets/public-opportunities.js"></script>`;

function dateOnly(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

function isoTime(value, time) {
  return `${value.slice(0, 10)}T${time}-05:00`;
}

function timeElement(value) {
  const showTime = !dateOnly(value);
  const date = new Date(showTime ? value : isoTime(value, '12:00:00'));
  return `<time datetime="${escape(value)}">${dateText.format(date)}${showTime ? ` a las ${timeText.format(date)} (Colombia)` : ''}</time>`;
}

function select(label, name, choices) {
  return `<label>${label} <select name="${name}"><option value="">Todos</option>${Object.entries(choices)
    .map(([id, text]) => `<option value="${id}">${text}</option>`).join('')}</select></label>`;
}

export function opportunityMarkup() {
  const entries = JSON.parse(readFileSync(sourcesFile, 'utf8'));
  const ids = new Set();
  const rows = entries.map(entry => {
    const { id, title, type, organizer, description, requirements, location, mode, opens, closes, verified, url } = entry;
    assert(typeof id === 'string' && /^[a-z\d]+(?:-[a-z\d]+)*$/.test(id) && !ids.has(id), `ID de oportunidad inválido: ${id}`);
    ids.add(id);
    assert(Object.hasOwn(types, type) && [title, organizer, description, requirements].every(value =>
      typeof value === 'string' && value.trim()), `Oportunidad incompleta: ${id}`);
    const source = new URL(url);
    assert(source.protocol === 'https:' && !source.username && !source.password, `Fuente inválida: ${id}`);
    assert(dateOnly(verified), `Fecha de verificación inválida: ${id}`);
    const dated = opens !== undefined || closes !== undefined;
    if (dated) {
      assert(dateOnly(opens) && (dateOnly(closes) || (typeof closes === 'string' &&
        /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d-05:00$/.test(closes) &&
        dateOnly(closes.slice(0, 10)))) && opens <= closes, `Cronograma inválido: ${id}`);
    }
    const opening = dated ? isoTime(opens, '00:00:00') : '';
    const closing = dated ? dateOnly(closes) ? isoTime(closes, '23:59:59') : closes : '';
    let state = 'canal';
    if (dated) {
      if (verified > closes.slice(0, 10)) state = 'cerrada';
      else if (verified < opens) state = 'proxima';
      else state = entry.confirmAvailability ? 'confirmar' : 'vigente';
    }
    return `<li data-opportunity data-type="${type}" data-state="${state}" data-opening="${opening}" data-closing="${closing}" data-id="${id}" data-deadline="${dated ? closes : ''}" data-confirm="${Boolean(entry.confirmAvailability)}">
<article>
<p class="opportunity-label"><span>${types[type]}</span> · <span data-opportunity-state>${states[state]}</span></p>
<h3>${escape(title)}</h3>
<p>${escape(description)}</p>
<dl>
<div><dt>Organiza</dt><dd>${escape(organizer)}</dd></div>
<div><dt>Requisitos</dt><dd>${escape(requirements)}</dd></div>
<div><dt>Cierre de inscripciones</dt><dd>${dated ? timeElement(closes) : 'Según cada convocatoria'}</dd></div>
${mode ? `<div><dt>Modalidad</dt><dd>${escape(mode)}</dd></div>` : ''}
${location ? `<div><dt>Ubicación</dt><dd>${escape(location)}</dd></div>` : ''}
</dl>
<p class="opportunity-source"><a href="${escape(source.href)}">Fuente oficial<span class="opportunity-sr"> de ${escape(title)}</span></a>
<span>Verificada el ${timeElement(verified)}</span></p>
${dated ? '<button type="button" data-opportunity-reminder hidden>Descargar recordatorio (.ics)</button>' : ''}
<button type="button" data-opportunity-save aria-pressed="false" aria-label="Guardar ${escape(title)}" hidden>Guardar</button>
</article>
</li>`;
  }).join('\n');

  return `<section aria-labelledby="oportunidades-catalogo">
<h2 id="oportunidades-catalogo">Convocatorias y canales oficiales</h2>
<p>Los canales oficiales reúnen oportunidades con fechas propias. Consulta la fuente para confirmar cupos y cambios de cronograma.</p>
<form id="opportunity-filters" class="public-search" role="search" aria-label="Filtrar oportunidades" hidden>
<label>Buscar oportunidades<input type="search" name="q" maxlength="120" placeholder="Nombre, organizador o tema"></label>
${select('Tipo', 'type', types)}
${select('Estado', 'state', states)}
<label class="opportunity-saved-filter"><input type="checkbox" name="saved"> Guardadas en este navegador</label>
<button type="reset">Limpiar filtros</button>
</form>
<p id="opportunity-count" role="status"></p>
<p id="opportunity-save-status" role="status" hidden></p>
<p id="opportunity-reminder-status" role="status" hidden></p>
<p id="opportunity-empty" hidden>Prueba otra búsqueda o limpia los filtros.</p>
<noscript><p>Los estados corresponden al día de verificación indicado en cada ficha.</p></noscript>
<ul id="opportunity-list" class="public-list">${rows}</ul>
</section>`;
}
