const form = document.querySelector('[data-tool]');
const fields = form.querySelector('fieldset');
const result = form.querySelector('[data-result]');
const list = form.querySelector('[data-entries]');
const period = form.elements.period;
const expenses = form.dataset.tool === 'registro-gastos';
const key = `ou-${form.dataset.tool}-v1`;
const categories = ['Alimentación', 'Transporte', 'Materiales', 'Alojamiento', 'Otro'];
const dayText = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'UTC' });
const money = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const isoDay = date => date.toISOString().slice(0, 10);
const dateFor = value => new Date(`${value}T00:00:00Z`);
const validDate = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) &&
  Number.isFinite(dateFor(value).getTime()) && isoDay(dateFor(value)) === value;

function validEntry(entry) {
  return entry && typeof entry.id === 'string' && validDate(entry.date) &&
    typeof entry.title === 'string' && entry.title.trim() && entry.title.length <= 100 &&
    Number.isSafeInteger(entry.amount) && entry.amount >= 1 &&
    (expenses ? entry.amount <= 999999999 && categories.includes(entry.category) :
      entry.amount <= 720 && typeof entry.done === 'boolean');
}

let entries = [];
try {
  const saved = JSON.parse(localStorage.getItem(key) || '[]');
  if (Array.isArray(saved)) entries = saved.filter(validEntry);
} catch (_) {
  // Entries can still be managed for the current visit.
}

function save(message) {
  try {
    localStorage.setItem(key, JSON.stringify(entries));
    result.textContent = message;
  } catch (_) {
    result.textContent = `${message} El navegador solo conservará el cambio durante esta visita.`;
  }
}

function visibleEntries() {
  if (expenses) return entries.filter(entry => entry.date.slice(0, 7) === period.value);
  if (!validDate(period.value)) return [];
  const start = dateFor(period.value);
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 7);
  return entries.filter(entry => {
    const date = dateFor(entry.date);
    return date >= start && date < end;
  });
}

function render() {
  const visible = visibleEntries().sort((a, b) => a.date.localeCompare(b.date));
  const total = visible.reduce((sum, entry) => sum + entry.amount, 0);
  form.querySelector('[data-summary]').textContent = expenses
    ? `Total del mes: ${money.format(total)}`
    : `${visible.filter(entry => entry.done).length} de ${visible.length} sesiones completadas · ${total} min previstos`;
  form.querySelector('[data-empty]').hidden = visible.length > 0;
  list.replaceChildren();
  for (const entry of visible) {
    const item = document.createElement('li');
    item.className = 'tools-task';
    const details = document.createElement(expenses ? 'div' : 'label');
    const text = document.createElement('span');
    text.textContent = `${entry.title} · ${dayText.format(dateFor(entry.date))} · ${expenses
      ? `${entry.category} · ${money.format(entry.amount)}` : `${entry.amount} min`}`;
    if (!expenses) {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = entry.done;
      checkbox.addEventListener('change', () => {
        entry.done = checkbox.checked;
        save(entry.done ? 'Sesión completada.' : 'Sesión pendiente.');
        render();
        list.querySelectorAll('input')[visible.indexOf(entry)]?.focus();
      });
      details.append(checkbox);
    }
    details.append(text);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tools-button secondary';
    remove.textContent = 'Quitar';
    remove.setAttribute('aria-label', `Quitar ${entry.title}`);
    remove.addEventListener('click', () => {
      entries = entries.filter(item => item.id !== entry.id);
      save(expenses ? 'Gasto retirado.' : 'Sesión retirada.');
      render();
      period.focus();
    });
    item.append(details, remove);
    list.append(item);
  }
}

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
period.value = expenses ? today.slice(0, 7) : today;
form.elements.date.value = today;
form.addEventListener('submit', event => {
  event.preventDefault();
  const entry = {
    id: crypto.randomUUID(), title: form.elements.description.value.trim(),
    date: form.elements.date.value, amount: form.elements.amount.valueAsNumber,
    ...(expenses ? { category: form.elements.category.value } : { done: false })
  };
  if (!validEntry(entry) || entries.length >= 500) {
    result.textContent = entries.length >= 500 ? 'El registro admite hasta 500 entradas. Quita alguna antes de agregar otra.' :
      'Revisa la descripción, la fecha y la cantidad.';
    return;
  }
  entries.push(entry);
  period.value = expenses ? entry.date.slice(0, 7) : entry.date;
  form.elements.description.value = '';
  form.elements.amount.value = '';
  save(expenses ? 'Gasto agregado.' : 'Sesión agregada.');
  render();
  form.elements.description.focus();
});
period.addEventListener('input', render);
fields.disabled = false;
render();
