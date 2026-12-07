(() => {
  const form = document.querySelector('#opportunity-filters');
  const count = document.querySelector('#opportunity-count');
  const empty = document.querySelector('#opportunity-empty');
  const reminderStatus = document.querySelector('#opportunity-reminder-status');
  const saveStatus = document.querySelector('#opportunity-save-status');
  const storageKey = 'ou-oportunidades-guardadas-v1';
  const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const states = Object.fromEntries(Array.from(form.elements.state.options, option => [option.value, option.textContent]));
  const opportunities = Array.from(document.querySelectorAll('[data-opportunity]'), row => ({
    row,
    searchText: normalize(row.textContent),
    stateLabel: row.querySelector('[data-opportunity-state]'),
    reminder: row.querySelector('[data-opportunity-reminder]'),
    saveButton: row.querySelector('[data-opportunity-save]')
  }));
  const knownIds = new Set(opportunities.map(({ row }) => row.dataset.id));
  const saved = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(stored)) stored.filter(id => knownIds.has(id)).forEach(id => saved.add(id));
  } catch (_) {
    // La consulta pública continúa si el almacenamiento está bloqueado o dañado.
  }

  function currentState(row, now) {
    if (!row.dataset.opening) return 'canal';
    if (now >= Date.parse(row.dataset.closing)) return 'cerrada';
    if (now < Date.parse(row.dataset.opening)) return 'proxima';
    return row.dataset.confirm === 'true' ? 'confirmar' : 'vigente';
  }

  const calendarText = value => value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
  const utcStamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const encoder = new TextEncoder();

  function foldLine(value) {
    let line = '';
    let size = 0;
    for (const character of value) {
      const length = encoder.encode(character).length;
      if (size + length > 75) {
        line += '\r\n ';
        size = 1;
      }
      line += character;
      size += length;
    }
    return line;
  }

  function downloadReminder(row) {
    const now = new Date();
    if (currentState(row, now) === 'cerrada') {
      render();
      reminderStatus.textContent = 'El cierre indicado en la convocatoria ya pasó.';
      reminderStatus.hidden = false;
      return;
    }
    const { deadline, id } = row.dataset;
    const title = row.querySelector('h3').textContent;
    const source = row.querySelector('.opportunity-source a').href;
    const starts = deadline.length === 10
      ? `DTSTART;VALUE=DATE:${deadline.replaceAll('-', '')}`
      : `DTSTART:${utcStamp(new Date(deadline))}`;
    const file = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OdontoUdeC//Oportunidades//ES',
      'BEGIN:VEVENT', `UID:cierre-${id}@odontoudec.online`, `DTSTAMP:${utcStamp(now)}`, starts,
      `SUMMARY:${calendarText(`Cierre previsto · ${title}`)}`,
      `DESCRIPTION:${calendarText(`Confirma la disponibilidad y el horario en la fuente oficial: ${source}`)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D',
      'DESCRIPTION:Revisa la convocatoria en la fuente oficial', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''
    ].map(foldLine).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
    link.download = `convocatoria-${id}.ics`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    reminderStatus.textContent = 'Importa el archivo descargado en tu calendario para guardar la fecha prevista de cierre y su alerta.';
    reminderStatus.hidden = false;
  }

  function render() {
    const values = new FormData(form);
    const query = normalize(values.get('q')).trim().split(/\s+/).filter(Boolean);
    const type = values.get('type');
    const selectedState = values.get('state');
    const now = Date.now();
    let matches = 0;
    for (const { row, searchText, stateLabel, reminder, saveButton } of opportunities) {
      const state = currentState(row, now);
      if (row.dataset.state !== state) {
        stateLabel.textContent = states[state];
        row.dataset.state = state;
      }
      if (reminder) reminder.hidden = state === 'cerrada';
      const isSaved = saved.has(row.dataset.id);
      saveButton.setAttribute('aria-pressed', String(isSaved));
      saveButton.textContent = isSaved ? 'Guardada' : 'Guardar';
      const visible = (!type || type === row.dataset.type) && (!selectedState || selectedState === state) &&
        query.every(word => searchText.includes(word)) && (!values.has('saved') || isSaved);
      row.hidden = !visible;
      if (visible) matches += 1;
    }
    count.textContent = matches === 1 ? '1 oportunidad o canal' : `${matches} oportunidades o canales`;
    empty.hidden = matches !== 0;
  }

  for (const { row, reminder, saveButton } of opportunities) {
    reminder?.addEventListener('click', () => downloadReminder(row));
    saveButton.hidden = false;
    saveButton.addEventListener('click', () => {
      const id = row.dataset.id;
      const removing = saved.delete(id);
      if (!removing) saved.add(id);
      saveStatus.hidden = false;
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved]));
        saveStatus.textContent = removing ? 'Oportunidad retirada de tus guardadas.' : 'Oportunidad guardada en este navegador.';
      } catch (_) {
        saveStatus.textContent = 'El navegador no permitió conservar el cambio para la próxima visita.';
      }
      render();
      if (row.hidden) form.elements.saved.focus();
    });
  }
  form.addEventListener('input', render);
  form.addEventListener('reset', () => requestAnimationFrame(render));
  form.addEventListener('submit', event => event.preventDefault());
  window.addEventListener('pageshow', render);
  form.hidden = false;
  render();
})();
