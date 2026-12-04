const form = document.querySelector('[data-tool]');
const mode = form.dataset.tool;
const fields = form.querySelector('fieldset');
const result = form.querySelector('[data-result]');
const summary = form.querySelector('[data-material-summary], [data-instrument-summary], [data-requirement-summary]');
const empty = form.querySelector('[data-material-empty], [data-instrument-empty], [data-requirement-empty]');
const list = form.querySelector('[data-material-list], [data-instrument-list], [data-requirement-list]');
const field = name => form.elements.namedItem(name);
const filter = field('filter');
const storageKey = `ou-${mode}-v1`;
const maximum = 200;

function text(value, length) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= length;
}

function integer(value, minimum, maximumValue = 10000) {
  return Number.isSafeInteger(value) && value >= minimum && value <= maximumValue;
}

function valid(entry) {
  if (!entry || typeof entry.id !== 'string') return false;
  if (mode === 'lista-materiales') {
    return text(entry.subject, 90) && text(entry.item, 120) &&
      integer(entry.required, 1) && integer(entry.available, 0);
  }
  if (mode === 'organizador-instrumental') {
    return text(entry.item, 100) && text(entry.kit, 80) && text(entry.location, 100) &&
      integer(entry.quantity, 1) && typeof entry.located === 'boolean';
  }
  return text(entry.activity, 120) && integer(entry.target, 1) && integer(entry.completed, 0);
}

let entries = [];
try {
  const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(stored)) entries = stored.filter(valid).slice(0, maximum);
} catch (_) {
  result.textContent = 'No se pudo leer la lista guardada. Puedes trabajar durante esta visita.';
}

function save(message) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(entries));
    result.textContent = message;
  } catch (_) {
    result.textContent = `${message} Los cambios solo estarán disponibles durante esta visita.`;
  }
}

function updateFilters() {
  if (!filter) return;
  const selected = filter.value;
  const key = mode === 'lista-materiales' ? 'subject' : 'kit';
  const values = [...new Set(entries.map(entry => entry[key]))].sort((a, b) => a.localeCompare(b, 'es'));
  filter.replaceChildren(new Option(mode === 'lista-materiales' ? 'Todas las asignaturas' : 'Todos los estuches', ''));
  for (const value of values) filter.add(new Option(value, value));
  if (values.includes(selected)) filter.value = selected;
}

function addNumberControl(entry, property, labelText) {
  const label = document.createElement('label');
  label.className = 'tools-field';
  label.textContent = labelText;
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.max = '10000';
  input.step = '1';
  input.value = entry[property];
  input.addEventListener('change', () => {
    const next = input.valueAsNumber;
    if (!integer(next, 0)) {
      input.value = entry[property];
      result.textContent = 'Introduce una cantidad entera entre 0 y 10.000.';
      return;
    }
    entry[property] = next;
    save('Cantidad actualizada.');
    render();
    list.querySelector(`[data-entry-id="${entry.id}"] input[type=number]`)?.focus();
  });
  label.append(input);
  return label;
}

function render() {
  updateFilters();
  const visible = filter && filter.value ? entries.filter(entry =>
    (mode === 'lista-materiales' ? entry.subject : entry.kit) === filter.value) : entries;
  empty.hidden = visible.length > 0;
  if (mode === 'lista-materiales') {
    const remaining = visible.reduce((total, entry) => total + Math.max(0, entry.required - entry.available), 0);
    summary.textContent = `${visible.length} materiales · ${remaining} ${remaining === 1 ? 'unidad pendiente' : 'unidades pendientes'}`;
  } else if (mode === 'organizador-instrumental') {
    const located = visible.reduce((total, entry) => total + (entry.located ? entry.quantity : 0), 0);
    summary.textContent = `${visible.length} instrumentos · ${located} unidades localizadas`;
  } else {
    const remaining = visible.reduce((total, entry) => total + Math.max(0, entry.target - entry.completed), 0);
    summary.textContent = `${visible.length} objetivos · ${remaining} ${remaining === 1 ? 'actividad pendiente' : 'actividades pendientes'} según tus metas`;
  }
  list.replaceChildren();
  for (const entry of visible) {
    const row = document.createElement('li');
    row.className = 'tools-task tools-inventory-row';
    row.dataset.entryId = entry.id;
    const details = document.createElement('div');
    details.className = 'tools-inventory-details';
    const name = document.createElement('strong');
    name.textContent = entry.item || entry.activity;
    const context = document.createElement('span');
    if (mode === 'lista-materiales') {
      context.textContent = `${entry.subject} · Necesarias: ${entry.required}`;
      details.append(name, context, addNumberControl(entry, 'available', 'Disponibles'));
    } else if (mode === 'organizador-instrumental') {
      context.textContent = `${entry.kit} · ${entry.location} · ${entry.quantity} unidades`;
      const label = document.createElement('label');
      label.className = 'tools-inventory-check';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = entry.located;
      checkbox.addEventListener('change', () => {
        entry.located = checkbox.checked;
        save(entry.located ? 'Instrumento marcado como localizado.' : 'Instrumento marcado como pendiente de localizar.');
        render();
        list.querySelector(`[data-entry-id="${entry.id}"] input[type=checkbox]`)?.focus();
      });
      label.append(checkbox, 'Localizado');
      details.append(name, context, label);
    } else {
      context.textContent = `Meta: ${entry.target} · Restantes: ${Math.max(0, entry.target - entry.completed)}`;
      details.append(name, context, addNumberControl(entry, 'completed', 'Completadas'));
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tools-button secondary';
    remove.textContent = 'Quitar';
    remove.setAttribute('aria-label', `Quitar ${entry.item || entry.activity}`);
    remove.addEventListener('click', () => {
      entries = entries.filter(item => item.id !== entry.id);
      save('Entrada retirada.');
      render();
      (filter || field('item') || field('activity')).focus();
    });
    row.append(details, remove);
    list.append(row);
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const entry = { id: crypto.randomUUID() };
  if (mode === 'lista-materiales') {
    Object.assign(entry, {
      subject: field('subject').value.trim(), item: field('item').value.trim(),
      required: field('required').valueAsNumber, available: field('available').valueAsNumber
    });
  } else if (mode === 'organizador-instrumental') {
    Object.assign(entry, {
      item: field('item').value.trim(), kit: field('kit').value.trim(),
      location: field('location').value.trim(), quantity: field('quantity').valueAsNumber,
      located: false
    });
  } else {
    Object.assign(entry, {
      activity: field('activity').value.trim(), target: field('target').valueAsNumber,
      completed: field('completed').valueAsNumber
    });
  }
  if (!valid(entry) || entries.length >= maximum) {
    result.textContent = entries.length >= maximum ? 'La lista admite hasta 200 entradas.' : 'Revisa los datos de la entrada.';
    return;
  }
  entries.push(entry);
  save('Entrada agregada.');
  render();
  const first = field('subject') || field('item') || field('activity');
  first.value = '';
  if (mode === 'lista-materiales') field('item').value = '';
  if (mode === 'organizador-instrumental') {
    field('kit').value = '';
    field('location').value = '';
  }
  if (mode === 'requisitos-clinicos') field('completed').value = 0;
  if (mode === 'lista-materiales') field('available').value = 0;
  first.focus();
});
filter?.addEventListener('input', render);
fields.disabled = false;
render();
