import { attendance, budget, countAcademicDays, requiredGrade, semesterScenario, weightedAverage } from './herramientas-calculos.mjs';
import { journalReference, scheduleDays, weeklySchedule } from './herramientas-academicas.mjs';

const form = document.querySelector('[data-tool]');
const output = form.querySelector('[data-result]');
const decimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 4 });
const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });

function show(message = '', error = false) {
  if (typeof message === 'string') output.textContent = message;
  else {
    const italic = document.createElement('i');
    italic.textContent = message.italic;
    output.replaceChildren(message.prefix, italic, message.suffix);
  }
  output.toggleAttribute('data-error', error);
}

function setupRows() {
  const rows = form.querySelector('[data-rows]');
  if (!rows) return;
  const template = form.querySelector('[data-row-template]');
  const add = form.querySelector('[data-add-row]');
  const minimum = Number(rows.dataset.min);
  const limit = 50;

  function refresh() {
    Array.from(rows.children).forEach((row, index) => {
      const legend = row.querySelector('legend');
      legend.textContent = `${legend.dataset.label} ${index + 1}`;
      const remove = row.querySelector('[data-remove-row]');
      remove.disabled = rows.children.length <= minimum;
      remove.setAttribute('aria-label', `Quitar ${legend.textContent.toLowerCase()}`);
    });
    add.disabled = rows.children.length >= limit;
  }

  function appendRow(focus) {
    const row = template.content.firstElementChild.cloneNode(true);
    const legend = row.querySelector('legend');
    legend.dataset.label = legend.textContent;
    row.querySelector('[data-remove-row]').addEventListener('click', () => {
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      show();
      refresh();
      (next?.querySelector('input') || add).focus();
    });
    rows.append(row);
    refresh();
    if (focus) row.querySelector('input').focus();
  }

  for (let index = 0; index < minimum; index += 1) appendRow(false);
  add.addEventListener('click', () => {
    if (rows.children.length < limit) {
      show();
      appendRow(true);
    }
  });
}

function gradeRows(data, name = 'row-grade') {
  const weights = data.getAll('row-weight');
  return data.getAll(name).map((grade, index) => ({ grade: Number(grade), weight: Number(weights[index]) }));
}

function reference(data, format) {
  const value = name => data.get(name).trim();
  const initials = data.getAll('row-initials');
  return journalReference({
    authors: data.getAll('row-surname').map((surname, index) => ({ surname: surname.trim(), initials: initials[index] })),
    title: value('title'),
    journal: value('journal'),
    year: value('year'),
    volume: value('volume'),
    issue: value('issue'),
    pages: value('pages'),
    doi: value('doi')
  }, format);
}

const calculators = {
  'calculadora-notas': data => {
    const maximum = Number(data.get('maximum'));
    return `Nota final estimada: ${decimal.format(semesterScenario(gradeRows(data), maximum))} / ${decimal.format(maximum)}.`;
  },
  'promedio-ponderado': data => {
    const maximum = Number(data.get('maximum'));
    return `Promedio ponderado: ${decimal.format(weightedAverage(gradeRows(data), maximum))} / ${decimal.format(maximum)}.`;
  },
  'nota-necesaria': data => {
    const maximum = Number(data.get('maximum'));
    const { needed, pending, possible } = requiredGrade(gradeRows(data), maximum, Number(data.get('target')));
    const amount = decimal.format(needed);
    const percent = decimal.format(pending);
    if (!possible) return `La meta requiere ${amount} en el ${percent} % pendiente, por encima de la nota máxima de la escala.`;
    if (!needed) return `El aporte de tus notas registradas ya alcanza la meta, incluso con 0 en el ${percent} % pendiente.`;
    return `Necesitas un promedio de ${amount} / ${decimal.format(maximum)} en el ${percent} % pendiente.`;
  },
  'simulador-semestre': data => {
    const maximum = Number(data.get('maximum'));
    const first = weightedAverage(gradeRows(data, 'row-first'), maximum);
    const second = weightedAverage(gradeRows(data, 'row-second'), maximum);
    return `Escenario A: ${decimal.format(first)}. Escenario B: ${decimal.format(second)}. Cambio de A a B: ${decimal.format(second - first)} puntos.`;
  },
  asistencia: data => {
    const { rate, minimum, difference } = attendance(Number(data.get('total')), Number(data.get('attended')), Number(data.get('goal')));
    const summary = difference < 0 ? `Te faltaron ${-difference} sesiones para la meta del período.` : 'Alcanzaste la meta del período.';
    return `Asistencia: ${decimal.format(rate)} %. Mínimo para la meta: ${minimum}. ${summary}`;
  },
  presupuesto: data => {
    const { expenses, balance } = budget(Number(data.get('income')), data.getAll('row-expense').map(Number));
    return `Gastos: ${currency.format(expenses)}. Saldo del mes: ${currency.format(balance)}.`;
  },
  horario: data => {
    const days = data.getAll('row-day');
    const starts = data.getAll('row-start');
    const ends = data.getAll('row-end');
    const { ordered, overlaps } = weeklySchedule(data.getAll('row-class').map((title, index) => ({
      title: title.trim(), day: Number(days[index]), start: starts[index], end: ends[index]
    })));
    const entries = ordered.map(({ title, day, start, end }) => `${scheduleDays[day]}, ${start}–${end}. ${title}`);
    const conflicts = overlaps.map(({ first, second }) => `Cruce el ${scheduleDays[first.day].toLowerCase()}: ${first.title} y ${second.title}.`);
    return [...entries, '', ...(conflicts.length ? conflicts : ['Sin cruces.'])].join('\n');
  },
  'referencias-apa': data => reference(data, 'apa'),
  'referencias-vancouver': data => reference(data, 'vancouver'),
  'dias-academicos': data => {
    const { count, weekdays } = countAcademicDays(data.get('start'), data.get('end'), data.getAll('row-exclusion'));
    return `Días calendario: ${count}. Días entre semana, con los descuentos: ${weekdays}.`;
  }
};

function setupTimer() {
  const display = form.querySelector('[data-timer]');
  const start = form.querySelector('[data-start]');
  const reset = form.querySelector('[data-reset]');
  const minutes = form.elements.minutes;
  let remaining = minutes.valueAsNumber * 60_000;
  let deadline = 0;
  let interval;

  function paint() {
    const seconds = Math.max(0, Math.ceil(remaining / 1000));
    display.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }

  function stop() {
    window.clearInterval(interval);
    deadline = 0;
  }

  function tick() {
    if (!deadline) return;
    remaining = Math.max(0, deadline - Date.now());
    paint();
    if (remaining === 0) {
      stop();
      start.textContent = 'Iniciar';
      minutes.disabled = false;
      show('Terminó el bloque de concentración.');
    }
  }

  function restoreDuration() {
    stop();
    remaining = minutes.validity.valid ? minutes.valueAsNumber * 60_000 : 0;
    minutes.disabled = false;
    start.textContent = 'Iniciar';
    paint();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (deadline) {
      tick();
      if (!deadline) return;
      stop();
      start.textContent = 'Reanudar';
      show('Temporizador en pausa.');
      return;
    }
    if (!remaining) restoreDuration();
    deadline = Date.now() + remaining;
    interval = window.setInterval(tick, 150);
    minutes.disabled = true;
    start.textContent = 'Pausar';
    show('Temporizador en marcha.');
  });
  reset.addEventListener('click', () => {
    restoreDuration();
    show('Temporizador reiniciado.');
  });
  minutes.addEventListener('input', () => {
    restoreDuration();
    show();
  });
  document.addEventListener('visibilitychange', tick);
}

function setupTasks() {
  const key = 'odontoudec:tareas-estudiantiles:v1';
  const list = form.querySelector('[data-tasks]');
  const empty = form.querySelector('[data-empty]');
  const input = form.elements.task;
  const limit = 100;
  let tasks = [];
  let storageAvailable = true;
  let loaded = true;

  function read() {
    try {
      const items = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (!Array.isArray(items)) throw new TypeError();
      tasks = items.filter(item => (
        typeof item?.id === 'string' && typeof item.text === 'string' && typeof item.done === 'boolean'
      )).slice(0, limit);
    } catch {
      storageAvailable = false;
      show('No se pudo leer la lista guardada. Las tareas nuevas estarán disponibles en esta pestaña.', true);
      loaded = false;
    }
  }

  function save(message) {
    if (storageAvailable) {
      try {
        localStorage.setItem(key, JSON.stringify(tasks));
      } catch {
        storageAvailable = false;
      }
    }
    show(storageAvailable ? message : `${message} Los cambios solo están disponibles en esta pestaña.`, !storageAvailable);
  }

  function render() {
    list.replaceChildren();
    empty.hidden = tasks.length > 0;
    for (const task of tasks) {
      const row = document.createElement('li');
      row.className = 'tools-task';
      const label = document.createElement('label');
      const done = document.createElement('input');
      done.type = 'checkbox';
      done.checked = task.done;
      done.addEventListener('change', () => {
        task.done = done.checked;
        save(task.done ? 'Tarea completada.' : 'Tarea marcada como pendiente.');
      });
      const name = document.createElement('span');
      name.textContent = task.text;
      label.append(done, name);
      const remove = document.createElement('button');
      remove.className = 'tools-button secondary';
      remove.type = 'button';
      remove.textContent = 'Quitar';
      remove.setAttribute('aria-label', `Quitar tarea: ${task.text}`);
      remove.addEventListener('click', () => {
        tasks = tasks.filter(item => item.id !== task.id);
        row.remove();
        empty.hidden = tasks.length > 0;
        save('Tarea quitada.');
        input.focus();
      });
      row.append(label, remove);
      list.append(row);
    }
  }

  read();
  render();
  if (loaded) window.addEventListener('storage', event => {
    if (storageAvailable && (event.key === key || event.key === null)) {
      read();
      render();
    }
  });
  input.addEventListener('input', () => input.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) {
      input.setCustomValidity('Escribe una tarea.');
      input.reportValidity();
      return;
    }
    if (tasks.length >= limit) {
      show(`La lista admite hasta ${limit} tareas. Quita una tarea antes de agregar otra.`, true);
      return;
    }
    tasks.push({ id: crypto.randomUUID(), text: value, done: false });
    save('Tarea agregada.');
    render();
    input.value = '';
    input.focus();
  });
}

const calculator = calculators[form.dataset.tool];
if (calculator) {
  setupRows();
  output.toggleAttribute('data-multiline', form.dataset.tool === 'horario');
  form.addEventListener('input', () => show());
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      show(calculator(new FormData(form)));
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      show(error.message, true);
    }
  });
} else if (form.dataset.tool === 'temporizador') {
  setupTimer();
} else {
  setupTasks();
}
