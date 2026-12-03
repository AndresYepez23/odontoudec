export const scheduleDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function weeklySchedule(sessions) {
  for (const { title, day, start, end } of sessions) {
    if (!title.trim()) throw new RangeError('Escribe el nombre de cada actividad.');
    if (!scheduleDays[day]) throw new RangeError('Selecciona un día de la semana.');
    if (start >= end) throw new RangeError(`En «${title}», la hora final debe ser posterior a la inicial.`);
  }
  const ordered = [...sessions].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  const overlaps = [];
  for (const [index, session] of ordered.entries()) {
    for (const next of ordered.slice(index + 1)) {
      if (session.day !== next.day || next.start >= session.end) break;
      overlaps.push({ first: session, second: next });
    }
  }
  return { ordered, overlaps };
}

function normalizeInitials(value) {
  const initials = [...value.replace(/[.\s]/g, '').toLocaleUpperCase('es')];
  if (!initials.length || initials.length > 10 || !initials.every(letter => /^\p{L}$/u.test(letter))) {
    throw new RangeError('Escribe hasta 10 letras para las iniciales de cada autor.');
  }
  return initials;
}

function endWithPeriod(value) {
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function normalizeDoi(value) {
  const candidate = value.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
  if (candidate && !/^10\.\d{4,9}\/[\x21-\x7E]+$/i.test(candidate)) {
    throw new RangeError('Verifica el DOI. Debe comenzar con 10. y contener una barra seguida de un identificador.');
  }
  return candidate;
}

function compactPages(value) {
  return value.replace(/^(\d+)\s*[-–]\s*(\d+)$/, (_, first, last) => {
    let shared = 0;
    while (first[shared] === last[shared] && shared < last.length - 1) shared += 1;
    return `${first}-${last.slice(shared)}`;
  });
}

export function journalReference({ authors, title, journal, year, volume, issue, pages, doi }, format) {
  if (!title || !journal || !authors.length) throw new RangeError('Completa el título, la revista y los autores.');
  const people = authors.map(({ surname, initials }) => {
    if (!surname) throw new RangeError('Escribe el apellido de cada autor.');
    const letters = normalizeInitials(initials);
    return format === 'apa' ? `${surname}, ${letters.join('. ')}.` : `${surname} ${letters.join('')}`;
  });
  const validDoi = normalizeDoi(doi);
  const number = issue ? `(${issue})` : '';
  if (format === 'apa') {
    let peopleText = people[0];
    if (people.length > 20) peopleText = `${people.slice(0, 19).join(', ')}, … ${people.at(-1)}`;
    else if (people.length > 1) peopleText = `${people.slice(0, -1).join(', ')}, & ${people.at(-1)}`;
    const pageRange = pages.replace(/^(\d+)\s*[-–]\s*(\d+)$/, '$1–$2');
    return {
      prefix: `${peopleText} (${year}). ${endWithPeriod(title)} `,
      italic: volume ? `${journal}, ${volume}` : journal,
      suffix: `${number}${pageRange ? `, ${pageRange}` : ''}.${validDoi ? ` https://doi.org/${validDoi}` : ''}`
    };
  }
  const peopleText = people.length > 6 ? `${people.slice(0, 6).join(', ')}, et al.` : `${people.join(', ')}.`;
  const publication = `${year}${volume || number ? `;${volume}${number}` : ''}${pages ? `:${compactPages(pages)}` : ''}.`;
  return `${peopleText} ${endWithPeriod(title)} ${endWithPeriod(journal)} ${publication}${validDoi ? ` doi: ${endWithPeriod(validDoi)}` : ''}`;
}
