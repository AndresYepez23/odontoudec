import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { attendance, budget, countAcademicDays, requiredGrade, semesterScenario, weightedAverage } from '../assets/herramientas-calculos.mjs';
import { journalReference, weeklySchedule } from '../assets/herramientas-academicas.mjs';
import { origin } from './public-shell.mjs';
import { toolingRoutes } from './generate-herramientas.mjs';

assert.equal(weightedAverage([{ grade: 4, weight: 3 }, { grade: 3, weight: 2 }], 5), 3.6);
assert.throws(() => weightedAverage([{ grade: 6, weight: 3 }], 5), RangeError);
assert.throws(() => weightedAverage([], 5), RangeError);
assert.equal(semesterScenario([{ grade: 4, weight: 40 }, { grade: 3, weight: 60 }], 5), 3.4);
assert.throws(() => semesterScenario([{ grade: 4, weight: 99 }], 5), RangeError);
assert.deepEqual(requiredGrade([{ grade: 3.5, weight: 60 }], 5, 4), { needed: 4.75, pending: 40, possible: true });
assert.deepEqual(requiredGrade([{ grade: 5, weight: 80 }], 5, 4), { needed: 0, pending: 20, possible: true });
assert.equal(requiredGrade([{ grade: 1, weight: 70 }], 5, 4).possible, false);
assert.throws(() => requiredGrade([{ grade: 5, weight: 100 }], 5, 4), RangeError);
assert.deepEqual(attendance(16, 12, 80), { rate: 75, minimum: 13, difference: -1 });
assert.deepEqual(attendance(10, 0, 0), { rate: 0, minimum: 0, difference: 0 });
assert.throws(() => attendance(16, 17, 80), RangeError);
assert.deepEqual(budget(850000, [400000, 150000, 240000]), { expenses: 790000, balance: 60000 });
assert.deepEqual(budget(0.3, [0.1, 0.2]), { expenses: 0.3, balance: 0 });
assert.deepEqual(countAcademicDays('2026-12-07', '2026-12-13', ['2026-12-08', '2026-12-08', '2026-12-12']), { count: 7, weekdays: 4 });
assert.deepEqual(countAcademicDays('2028-02-29', '2028-02-29'), { count: 1, weekdays: 1 });
assert.throws(() => countAcademicDays('2027-02-29', '2027-03-30'), RangeError);
assert.throws(() => countAcademicDays('2026-12-13', '2026-12-07'), RangeError);

const firstSession = { title: 'Lectura', day: 0, start: '08:00', end: '10:00' };
const secondSession = { title: 'Monitoría', day: 0, start: '09:30', end: '10:00' };
const thirdSession = { title: 'Práctica', day: 0, start: '10:00', end: '11:00' };
assert.deepEqual(weeklySchedule([thirdSession, secondSession, firstSession]), {
  ordered: [firstSession, secondSession, thirdSession],
  overlaps: [{ first: firstSession, second: secondSession }]
});
assert.throws(() => weeklySchedule([{ ...thirdSession, end: '09:00' }]), RangeError);
const reference = {
  authors: [{ surname: 'Apellido', initials: 'A. M.' }, { surname: 'Otro', initials: 'LD' }],
  title: 'Título del artículo', journal: 'Nombre de la revista',
  year: '2026', volume: '12', issue: '2', pages: '123-129', doi: 'https://doi.org/10.1234/ejemplo'
};
assert.deepEqual(journalReference(reference, 'apa'), {
  prefix: 'Apellido, A. M., & Otro, L. D. (2026). Título del artículo. ',
  italic: 'Nombre de la revista, 12',
  suffix: '(2), 123–129. https://doi.org/10.1234/ejemplo'
});
assert.equal(journalReference(reference, 'vancouver'), 'Apellido AM, Otro LD. Título del artículo. Nombre de la revista. 2026;12(2):123-9. doi: 10.1234/ejemplo.');
assert.throws(() => journalReference({ ...reference, doi: 'URL inválida' }, 'apa'), RangeError);

const [hub, ...pages] = toolingRoutes;
const hubHtml = await readFile(new URL(`..${hub.path}`, import.meta.url), 'utf8');
for (const { path, title } of pages) {
  assert.ok(hubHtml.includes(`href="${path}"`), `Falta enlazar ${path} en el directorio`);
  const html = await readFile(new URL(`..${path}`, import.meta.url), 'utf8');
  assert.ok(html.includes(`<h1>${title}</h1>`), `Falta el título visible de ${path}`);
  assert.ok(html.includes(`href="${origin}${path}"`), `Falta canonical de ${path}`);
  assert.ok(html.includes('role="status"'), `Falta el anuncio accesible del resultado de ${path}`);
}
console.log(`Herramientas verificadas: ${pages.length} rutas y cálculos de regresión.`);
