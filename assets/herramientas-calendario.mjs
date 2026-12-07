const form = document.querySelector('[data-tool="calendario-personal"]');
const fields = form.querySelector('fieldset');
const status = form.querySelector('[data-result]');
const summary = form.querySelector('[data-calendar-summary]');
const empty = form.querySelector('[data-calendar-empty]');
const list = form.querySelector('[data-calendar-list]');
const exportButton = form.querySelector('[data-calendar-export]');
const key = 'ou-calendario-personal-v1';
const categories = new Set(['Entrega', 'Examen', 'Actividad', 'Otro']);
const maximum = 200;

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1900 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function valid(entry) {
  return entry && typeof entry.id === 'string' && typeof entry.title === 'string' &&
    entry.title.trim().length >= 2 && entry.title.length <= 100 &&
    validDate(entry.date) && categories.has(entry.category);
}

let entries = [];
try {
  const stored = JSON.parse(localStorage.getItem(key) || '[]');
  if (Array.isArray(stored)) entries = stored.filter(valid).slice(0, maximum);
} catch (_) {
  status.textContent = 'No se pudieron leer las fechas guardadas. Puedes registrar nuevas actividades.';
}

function save(message) {
  try {
    localStorage.setItem(key, JSON.stringify(entries));
    status.textContent = message;
  } catch (_) {
    status.textContent = `${message} El navegador conservará el cambio solo durante esta visita.`;
  }
}

function render() {
  const month = form.elements.period.value;
  const visible = entries.filter(entry => entry.date.startsWith(month))
    .sort((first, second) => first.date.localeCompare(second.date) || first.title.localeCompare(second.title, 'es'));
  list.replaceChildren();
  for (const entry of visible) {
    const item = document.createElement('li');
    item.className = 'tools-task';
    const label = document.createElement('span');
    const [year, monthNumber, day] = entry.date.split('-').map(Number);
    const formatted = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date(year, monthNumber - 1, day));
    label.textContent = `${formatted} · ${entry.category} · ${entry.title}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tools-button secondary';
    remove.textContent = 'Quitar';
    remove.setAttribute('aria-label', `Quitar ${entry.title} del ${formatted}`);
    remove.addEventListener('click', () => {
      entries = entries.filter(saved => saved.id !== entry.id);
      save('Fecha retirada.');
      render();
    });
    item.append(label, remove);
    list.append(item);
  }
  summary.textContent = `${visible.length} fechas en este mes · ${entries.length} en total`;
  empty.hidden = visible.length > 0;
  exportButton.disabled = entries.length === 0;
}

function icsText(value) {
  return value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;');
}

function icsDate(value) { return value.replaceAll('-', ''); }

function nextDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + 1));
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}`;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const title = form.elements.title.value.trim();
  const date = form.elements.date.value;
  const category = form.elements.category.value;
  const entry = { id: crypto.randomUUID(), title, date, category };
  if (!valid(entry)) {
    status.textContent = 'Escribe una actividad de 2 a 100 caracteres y elige una fecha válida.';
    return;
  }
  if (entries.length >= maximum) {
    status.textContent = `Puedes guardar hasta ${maximum} fechas. Quita una antes de agregar otra.`;
    return;
  }
  entries.push(entry);
  form.elements.period.value = date.slice(0, 7);
  form.elements.title.value = '';
  save('Fecha registrada.');
  render();
  form.elements.title.focus();
});

form.elements.period.addEventListener('change', render);
exportButton.addEventListener('click', () => {
  if (!entries.length) return;
  const stamp = new Date().toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OdontoUdeC//Calendario personal//ES', 'CALSCALE:GREGORIAN'];
  for (const entry of [...entries].sort((a, b) => a.date.localeCompare(b.date))) {
    lines.push('BEGIN:VEVENT', `UID:${entry.id}@odontoudec.com`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(entry.date)}`, `DTEND;VALUE=DATE:${nextDate(entry.date)}`,
      `SUMMARY:${icsText(entry.title)}`, `CATEGORIES:${icsText(entry.category)}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  const url = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'calendario-personal-odontoudec.ics';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = `${entries.length} fechas preparadas para importar en tu calendario.`;
});

const today = new Date();
form.elements.period.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
fields.disabled = false;
render();
