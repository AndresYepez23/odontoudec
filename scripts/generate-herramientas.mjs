import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { page } from './public-shell.mjs';
import { scheduleDays } from '../assets/herramientas-academicas.mjs';

const hub = {
  path: '/herramientas.html',
  title: 'Herramientas estudiantiles',
  description: 'Calcula notas, organiza tus tareas y prepara tu presupuesto con herramientas gratuitas de OdontoUdeC.'
};

const numeric = (name, label, { min = 0, max, step = '0.01', value } = {}) =>
  `<label class="tools-field">${label}<input type="number" name="${name}" inputmode="${step === '1' ? 'numeric' : 'decimal'}" min="${min}"${max === undefined ? '' : ` max="${max}"`} step="${step}"${value === undefined ? '' : ` value="${value}"`} required></label>`;

const maxGrade = numeric('maximum', 'Nota máxima de tu escala', { min: 0.01, max: 1000 });
const targetGrade = numeric('target', 'Nota final que quieres alcanzar', { max: 1000 });
const grade = numeric('row-grade', 'Nota', { max: 1000 });
const credit = numeric('row-weight', 'Créditos', { min: 0.01, max: 1000 });
const weight = numeric('row-weight', 'Peso (%)', { min: 0.01, max: 100 });
const form = (fields, action = 'Calcular') => `${fields}<button class="tools-button" type="submit">${action}</button><div class="tools-result" data-result role="status"></div>`;

const rows = (legend, fields, minimum = 2) => `<div class="tools-rows" data-rows data-min="${minimum}"></div>
<template data-row-template><fieldset class="tools-row"><legend>${legend}</legend>${fields}
<button class="tools-button secondary" type="button" data-remove-row>Quitar</button></fieldset></template>
<button class="tools-button secondary" type="button" data-add-row>Agregar ${legend.toLowerCase()}</button>`;

const text = (name, label, required = false, length = 160) =>
  `<label class="tools-field">${label}<input type="text" name="${name}" maxlength="${length}"${required ? ' required' : ''}></label>`;

const authors = rows('Autor', text('row-surname', 'Apellidos', true) + text('row-initials', 'Iniciales (ejemplo, AM)', true, 25), 1);
const referenceFields = (journalLabel) => form(authors +
  numeric('year', 'Año de publicación', { min: 1000, max: 9999, step: '1' }) +
  text('title', 'Título del artículo', true, 300) +
  text('journal', journalLabel, true) +
  text('volume', 'Volumen', false, 20) +
  text('issue', 'Número', false, 20) +
  text('pages', 'Páginas o número de artículo', false, 35) +
  text('doi', 'DOI (opcional)', false, 200), 'Generar referencia');

const scheduleFields = rows('Clase',
  text('row-class', 'Asignatura o actividad', true, 100) +
  `<label class="tools-field">Día<select name="row-day">${scheduleDays.map((day, index) => `<option value="${index}">${day}</option>`).join('')}</select></label>` +
  '<label class="tools-field">Hora de inicio<input type="time" name="row-start" required></label><label class="tools-field">Hora de fin<input type="time" name="row-end" required></label>',
  1);

const recordsFields = ({ inputLabel, amount, submit, periodType, periodLabel, empty, category = '' }) => `<fieldset class="tools-flash-fields" disabled>
${text('description', inputLabel, true, 100)}
<label class="tools-field">Fecha<input type="date" name="date" required></label>
${amount}${category}
<button class="tools-button" type="submit">${submit}</button>
<label class="tools-field">${periodLabel}<input type="${periodType}" name="period"></label>
</fieldset>
<div class="tools-result" data-result role="status"></div>
<p data-summary role="status"></p>
<p data-empty>${empty}</p>
<ul class="tools-tasks tools-records" data-entries></ul>`;

const tools = [
  {
    slug: 'calculadora-notas',
    title: 'Calculadora de notas',
    category: 'Rendimiento académico',
    description: 'Combina las notas y porcentajes de una asignatura para obtener tu nota final.',
    explanation: 'Multiplica cada nota por su peso, suma los productos y divide entre 100. Los pesos deben sumar 100 %. Usa la escala de tu asignatura.',
    example: 'En una escala de 0 a 5, una nota de 4 con peso de 40 % y una de 3 con peso de 60 % dan una nota final de 3,4.',
    fields: form(maxGrade + rows('Evaluación', grade + weight))
  },
  {
    slug: 'promedio-ponderado',
    title: 'Calculadora de promedio ponderado',
    category: 'Rendimiento académico',
    description: 'Calcula el promedio de tus asignaturas según los créditos de cada una.',
    explanation: 'Cada nota se multiplica por los créditos de su asignatura. Se suman esos productos y se dividen entre el total de créditos ingresados. Incluye las materias que correspondan según tu reglamento.',
    example: 'En una escala de 0 a 5, una nota de 4 en una asignatura de 3 créditos y una de 3 en otra de 2 créditos dan un promedio de 3,6.',
    fields: form(maxGrade + rows('Asignatura', grade + credit, 1))
  },
  {
    slug: 'nota-necesaria',
    title: 'Calculadora de nota necesaria',
    category: 'Rendimiento académico',
    description: 'Averigua qué promedio necesitas en las evaluaciones pendientes para llegar a tu meta.',
    explanation: 'Ingresa únicamente las evaluaciones que ya tienen nota. La herramienta resta su aporte de tu meta y divide el resultado por la proporción pendiente. Si hay varias evaluaciones pendientes, el resultado es su promedio ponderado necesario.',
    example: 'Si llevas 3,5 en el 60 % de una asignatura y tu meta es 4 en una escala de 0 a 5, necesitas 4,75 en el 40 % pendiente.',
    fields: form(maxGrade + targetGrade + rows('Evaluación calificada', grade + weight, 1))
  },
  {
    slug: 'simulador-semestre',
    title: 'Simulador de promedio semestral',
    category: 'Rendimiento académico',
    description: 'Compara dos escenarios de notas y observa cuánto cambiaría tu promedio del semestre.',
    explanation: 'Usa los mismos créditos en ambos escenarios. Para las asignaturas que ya terminaron, repite la nota. Para las pendientes, escribe la nota esperada en cada escenario.',
    example: 'Si en una materia de 4 créditos propones 3,5 y 4,5, y en otra de 2 créditos mantienes 4 en ambos escenarios, los promedios serán 3,67 y 4,33.',
    fields: form(maxGrade + rows('Asignatura', numeric('row-first', 'Nota del escenario A', { max: 1000 }) + numeric('row-second', 'Nota del escenario B', { max: 1000 }) + credit, 1), 'Comparar escenarios')
  },
  {
    slug: 'asistencia',
    title: 'Calculadora de asistencia',
    category: 'Rendimiento académico',
    description: 'Compara tus asistencias con una meta que puedes configurar.',
    explanation: 'Divide tus asistencias entre el total de sesiones del período que elegiste. Para calcular el mínimo de sesiones de una meta, multiplica el total por su porcentaje y redondea hacia arriba. Usa el mismo período para ambos conteos.',
    example: 'En 16 sesiones, una meta del 80 % requiere por lo menos 13 asistencias.',
    fields: form(numeric('total', 'Sesiones del período', { min: 1, max: 10000, step: '1' }) + numeric('attended', 'Sesiones asistidas', { max: 10000, step: '1' }) + numeric('goal', 'Meta de asistencia (%)', { max: 100 }))
  },
  {
    slug: 'presupuesto',
    title: 'Calculadora de presupuesto estudiantil',
    category: 'Organización personal',
    description: 'Compara tus ingresos y gastos en pesos colombianos para planear el mes.',
    explanation: 'Incluye ingresos y gastos del mismo período. El saldo es la diferencia entre los ingresos y el total de gastos. Un saldo negativo indica cuánto falta para cubrir los gastos previstos.',
    example: 'Con ingresos de $850.000 y gastos de $400.000 en alojamiento, $150.000 en transporte y $240.000 en comida, quedan $60.000.',
    fields: form(numeric('income', 'Ingresos del mes (COP)', { max: 1_000_000_000 }) + rows('Gasto', '<label class="tools-field">Concepto (opcional)<input type="text" maxlength="100" autocomplete="off"></label>' + numeric('row-expense', 'Valor (COP)', { max: 1_000_000_000 }), 1))
  },
  {
    slug: 'dias-academicos',
    title: 'Contador de días académicos',
    category: 'Organización personal',
    description: 'Cuenta los días de lunes a viernes entre dos fechas y descuenta las fechas sin clase.',
    explanation: 'Se incluyen las dos fechas del intervalo. Para excluir un festivo, receso o día sin clase que caiga de lunes a viernes, agrega su fecha. Consulta el calendario oficial para saber qué días debes descontar.',
    example: 'Del lunes 7 al domingo 13 de diciembre de 2026 hay siete días calendario y cinco entre semana. Al descontar el martes 8, quedan cuatro entre semana.',
    fields: form('<label class="tools-field">Fecha inicial<input type="date" name="start" required></label><label class="tools-field">Fecha final<input type="date" name="end" required></label>' + rows('Fecha sin clase', '<label class="tools-field">Fecha<input type="date" name="row-exclusion" required></label>', 0))
  },
  {
    slug: 'horario',
    title: 'Generador de horario semanal',
    category: 'Organización personal',
    description: 'Ordena tus clases por día y hora y comprueba si hay cruces entre actividades.',
    explanation: 'Agrega una fila por sesión. Si una asignatura se reúne en varios días, registra cada sesión por separado. Los cruces se señalan cuando dos sesiones del mismo día tienen tiempo en común; una clase puede empezar justo cuando termina la anterior.',
    example: 'Una clase el lunes de 08:00 a 10:00 y una monitoría el lunes de 09:00 a 11:00 se cruzan. Una actividad que comienza a las 10:00 puede ir después de la primera clase.',
    fields: form(scheduleFields, 'Organizar horario')
  },
  {
    slug: 'referencias-apa',
    title: 'Generador de referencias APA',
    category: 'Escritura académica',
    description: 'Da formato APA 7 a la referencia de un artículo de revista con sus autores, año y datos de publicación.',
    explanation: 'Ingresa cada autor en el orden del artículo. Conserva los apellidos, tildes y mayúsculas del original. Escribe el nombre completo de la revista y el título del artículo con las mayúsculas indicadas por APA. El DOI puede ingresarse como identificador o enlace.',
    example: 'Como modelo de formato, una referencia sigue este orden: Apellido, A. A. (Año). Título del artículo. Nombre de la revista, volumen(número), páginas. https://doi.org/DOI',
    fields: referenceFields('Nombre completo de la revista')
  },
  {
    slug: 'referencias-vancouver',
    title: 'Generador de referencias Vancouver',
    category: 'Escritura académica',
    description: 'Da formato Vancouver a la referencia de un artículo de revista usando la abreviatura de la publicación.',
    explanation: 'Ingresa los autores en el orden del artículo y usa la abreviatura de la revista indicada en el catálogo de la NLM. Esta variante usa los seis primeros autores y «et al.» si hay más. Si tu revista exige una variante, adapta el resultado a sus instrucciones.',
    example: 'Como modelo de formato, una referencia sigue este orden: Apellido AA. Título del artículo. Abrev Rev. Año;volumen(número):páginas. doi: DOI.',
    fields: referenceFields('Abreviatura de la revista')
  },
  {
    slug: 'temporizador',
    title: 'Temporizador de concentración',
    category: 'Organización personal',
    description: 'Configura un bloque de concentración con un temporizador que puedes pausar y reanudar.',
    explanation: 'Elige la duración del bloque antes de comenzar. Puedes pausarlo, reanudarlo o reiniciarlo. Mantén esta página abierta para conservar el temporizador.',
    example: 'Configura 25 minutos para leer un capítulo. Cuando termine el bloque, elige la duración del descanso y vuelve a iniciar.',
    fields: `${numeric('minutes', 'Duración en minutos', { min: 1, max: 180, step: '1', value: 25 })}
<div class="tools-timer" data-timer role="timer" aria-live="off">25:00</div>
<div class="tools-actions"><button class="tools-button" type="submit" data-start>Iniciar</button>
<button class="tools-button secondary" type="button" data-reset>Reiniciar</button></div>
<div class="tools-result" data-result role="status"></div>`
  },
  {
    slug: 'tareas',
    title: 'Organizador de tareas',
    category: 'Organización personal',
    description: 'Crea una lista de tareas y marca los pendientes que termines.',
    explanation: 'Las tareas se guardan en este navegador cuando está disponible el almacenamiento local. Elimina una entrada con el botón Quitar. Usa esta lista para apuntar recordatorios y materiales que debes preparar.',
    example: 'Agrega «Confirmar el horario de la monitoría», «Revisar requisitos de la convocatoria» y «Preparar instrumental para la práctica».',
    fields: `${form('<label class="tools-field">Nueva tarea<input type="text" name="task" maxlength="180" autocomplete="off" required></label>', 'Agregar tarea')}
<p data-empty>No tienes tareas en la lista.</p><ul class="tools-tasks" data-tasks aria-label="Tareas"></ul>`
  },
  {
    slug: 'planificador-estudio',
    title: 'Planificador semanal de estudio',
    category: 'Organización personal',
    heading: 'Organiza tus sesiones',
    module: 'herramientas-registros.mjs',
    description: 'Organiza sesiones de estudio por semana, calcula el tiempo previsto y marca las que completes.',
    explanation: 'Asigna una fecha y una duración a cada sesión. Selecciona cualquier día para ver su semana, de lunes a domingo. El plan se guarda en este navegador cuando el almacenamiento local está disponible.',
    example: 'Programa 45 minutos para repasar anatomía el lunes y 30 minutos de ejercicios el miércoles. Tendrás 75 minutos previstos esa semana.',
    fields: recordsFields({
      inputLabel: 'Tema o actividad',
      amount: numeric('amount', 'Duración en minutos', { min: 1, max: 720, step: '1' }),
      submit: 'Agregar sesión', periodType: 'date', periodLabel: 'Ver semana de esta fecha',
      empty: 'Todavía no hay sesiones para esta semana.'
    })
  },
  {
    slug: 'registro-gastos',
    title: 'Registro mensual de gastos',
    category: 'Organización personal',
    heading: 'Anota tus gastos',
    module: 'herramientas-registros.mjs',
    description: 'Registra gastos en pesos colombianos y consulta el total de cada mes sin iniciar sesión.',
    explanation: 'Anota el valor en pesos enteros y la categoría de cada gasto. Elige un mes para consultar sus movimientos y su total. Los registros se guardan en este navegador. Evita incluir nombres, cuentas o datos bancarios.',
    example: 'Un viaje de 3.500 COP y un almuerzo de 12.000 COP en el mismo mes suman 15.500 COP.',
    fields: recordsFields({
      inputLabel: 'Concepto del gasto',
      amount: numeric('amount', 'Valor en pesos colombianos', { min: 1, max: 999999999, step: '1' }),
      category: '<label class="tools-field">Categoría<select name="category"><option>Alimentación</option><option>Transporte</option><option>Materiales</option><option>Alojamiento</option><option>Otro</option></select></label>',
      submit: 'Agregar gasto', periodType: 'month', periodLabel: 'Ver mes',
      empty: 'Todavía no hay gastos para este mes.'
    })
  },
  {
    slug: 'cuestionarios',
    title: 'Creador de cuestionarios',
    category: 'Organización personal',
    heading: 'Crea tus preguntas',
    module: 'herramientas-cuestionarios.mjs',
    description: 'Crea preguntas con cuatro opciones, responde el cuestionario y revisa tu resultado.',
    explanation: 'Escribe una pregunta con cuatro respuestas posibles y señala la correcta. Repite para construir tu banco. Al iniciar, se presentan las preguntas una por una y se muestra el resultado al terminar. El banco se guarda en este navegador.',
    example: 'Pregunta: ¿Cuántas superficies presenta la corona de un incisivo? Escribe cuatro opciones y selecciona la correcta según tu material de clase.',
    fields: `<fieldset class="tools-flash-fields" disabled>
<label class="tools-field">Pregunta<textarea name="question" maxlength="300" rows="2" required></textarea></label>
<label class="tools-field">Opción A<input name="option-a" maxlength="180" required></label>
<label class="tools-field">Opción B<input name="option-b" maxlength="180" required></label>
<label class="tools-field">Opción C<input name="option-c" maxlength="180" required></label>
<label class="tools-field">Opción D<input name="option-d" maxlength="180" required></label>
<label class="tools-field">Respuesta correcta<select name="correct"><option value="0">A</option><option value="1">B</option><option value="2">C</option><option value="3">D</option></select></label>
<button class="tools-button" type="submit">Guardar pregunta</button>
</fieldset>
<div class="tools-result" data-result role="status"></div>
<p data-quiz-count></p>
<ul class="tools-tasks" data-quiz-list aria-label="Preguntas guardadas"></ul>
<button class="tools-button" type="button" data-quiz-start>Iniciar cuestionario</button>
<section data-quiz-session hidden aria-live="polite">
<h3>Responde el cuestionario</h3>
<p data-quiz-position></p>
<p data-quiz-question></p>
<fieldset data-quiz-options><legend>Elige una respuesta</legend></fieldset>
<button class="tools-button" type="button" data-quiz-answer>Comprobar respuesta</button>
<button class="tools-button secondary" type="button" data-quiz-next hidden>Siguiente pregunta</button>
<p data-quiz-feedback role="status"></p>
</section>`
  },
  {
    slug: 'lista-materiales',
    title: 'Lista de materiales por asignatura',
    category: 'Organización personal',
    heading: 'Organiza tus materiales',
    module: 'herramientas-inventarios.mjs',
    description: 'Apunta los materiales que necesitas en cada asignatura y registra cuántos tienes.',
    explanation: 'Indica la asignatura, el material y la cantidad necesaria. Cambia la cantidad disponible cuando revises tus insumos. El filtro muestra una asignatura o todas. Esta lista personal se guarda en tu navegador.',
    example: 'Para una asignatura puedes anotar dos cuadernos y marcar uno disponible. El resumen mostrará uno pendiente.',
    fields: `<fieldset class="tools-flash-fields" disabled>
${text('subject', 'Asignatura', true, 90)}
${text('item', 'Material', true, 120)}
${numeric('required', 'Cantidad necesaria', { min: 1, max: 10000, step: '1' })}
${numeric('available', 'Cantidad disponible', { max: 10000, step: '1', value: 0 })}
<button class="tools-button" type="submit">Agregar material</button>
<label class="tools-field">Ver asignatura<select name="filter"><option value="">Todas las asignaturas</option></select></label>
</fieldset>
<div class="tools-result" data-result role="status"></div><p data-material-summary></p>
<p data-material-empty>No hay materiales para mostrar.</p><ul class="tools-tasks tools-records" data-material-list></ul>`
  },
  {
    slug: 'organizador-instrumental',
    title: 'Organizador de instrumental',
    category: 'Organización personal',
    heading: 'Organiza tu inventario',
    module: 'herramientas-inventarios.mjs',
    description: 'Crea un inventario personal de instrumental por estuche y ubicación.',
    explanation: 'Anota la cantidad de cada instrumento, el estuche y dónde lo guardas. Marca los artículos que tienes localizados. El inventario se guarda en este navegador. Para cualquier uso clínico comprueba aparte el estado, la limpieza y las indicaciones de tu supervisor.',
    example: 'Registra un espejo en el estuche de exploración y anota en qué compartimiento lo guardas.',
    fields: `<fieldset class="tools-flash-fields" disabled>
${text('item', 'Instrumento', true, 100)}
${text('kit', 'Estuche o grupo', true, 80)}
${text('location', 'Ubicación de guardado', true, 100)}
${numeric('quantity', 'Unidades', { min: 1, max: 10000, step: '1' })}
<button class="tools-button" type="submit">Agregar al inventario</button>
<label class="tools-field">Ver estuche<select name="filter"><option value="">Todos los estuches</option></select></label>
</fieldset>
<div class="tools-result" data-result role="status"></div><p data-instrument-summary></p>
<p data-instrument-empty>No hay instrumentos para mostrar.</p><ul class="tools-tasks tools-records" data-instrument-list></ul>`
  },
  {
    slug: 'requisitos-clinicos',
    title: 'Control personal de requisitos clínicos',
    category: 'Organización personal',
    heading: 'Registra tus metas',
    module: 'herramientas-inventarios.mjs',
    description: 'Configura objetivos de actividades clínicas y registra tu avance personal sin datos de pacientes.',
    explanation: 'Define una actividad, su meta y lo que llevas completado. Puedes actualizar el avance para ver el restante. Usa solamente nombres de actividades generales. Confirma requisitos oficiales y validaciones con tu docente o coordinación.',
    example: 'Si tu docente indica una meta de 5 ejercicios y llevas 2 registrados, quedarán 3 por completar.',
    fields: `<fieldset class="tools-flash-fields" disabled>
${text('activity', 'Actividad general', true, 120)}
${numeric('target', 'Meta', { min: 1, max: 10000, step: '1' })}
${numeric('completed', 'Completadas', { max: 10000, step: '1', value: 0 })}
<button class="tools-button" type="submit">Agregar objetivo</button>
</fieldset>
<div class="tools-result" data-result role="status"></div><p data-requirement-summary></p>
<p data-requirement-empty>No hay objetivos registrados.</p><ul class="tools-tasks tools-records" data-requirement-list></ul>`
  },
  {
    slug: 'calendario-personal',
    title: 'Calendario personal de entregas',
    category: 'Organización personal',
    heading: 'Organiza tus fechas',
    module: 'herramientas-calendario.mjs',
    description: 'Anota entregas y actividades por fecha, consulta cada mes y exporta tus eventos al calendario.',
    explanation: 'Registra una fecha y un título sin datos sensibles. Elige un mes para revisar tus eventos. Se guardan solo en este navegador; puedes exportarlos como archivo ICS e importarlos en tu calendario. Verifica siempre las fechas oficiales con la institución.',
    example: 'Anota «Entrega de trabajo de histología» para el 12 de marzo. Al consultar marzo verás la actividad ordenada por fecha.',
    fields: `<fieldset class="tools-flash-fields" disabled>
${text('title', 'Actividad o entrega', true, 100)}
<label class="tools-field">Fecha<input type="date" name="date" required></label>
<label class="tools-field">Tipo<select name="category"><option>Entrega</option><option>Examen</option><option>Actividad</option><option>Otro</option></select></label>
<button class="tools-button" type="submit">Agregar fecha</button>
<label class="tools-field">Ver mes<input type="month" name="period"></label>
</fieldset>
<div class="tools-result" data-result role="status"></div><p data-calendar-summary></p>
<p data-calendar-empty>No hay fechas registradas para este mes.</p>
<ul class="tools-tasks tools-records" data-calendar-list></ul>
<button class="tools-button secondary" type="button" data-calendar-export>Exportar todas las fechas (ICS)</button>`
  },
  {
    slug: 'simulador-examen',
    title: 'Simulador personal de examen',
    category: 'Rendimiento académico',
    heading: 'Configura tu práctica',
    module: 'herramientas-examen.mjs',
    description: 'Practica con las preguntas de tu banco en orden aleatorio y con un tiempo límite.',
    explanation: 'Utiliza las preguntas que creaste en el cuestionario personal. Elige cuántas responder y el límite de tiempo. Durante la práctica puedes cambiar tus respuestas, pero las soluciones aparecen solo al terminar o cuando se acaba el tiempo. Es un ejercicio personal, no una calificación oficial.',
    example: 'Con 10 preguntas y un límite de 15 minutos, el simulador muestra una pregunta a la vez y resume aciertos y respuestas al finalizar.',
    fields: `<fieldset class="tools-flash-fields" disabled>
<label class="tools-field">Número de preguntas<input type="number" name="count" min="1" max="80" step="1" value="10" required></label>
<label class="tools-field">Tiempo límite en minutos<input type="number" name="minutes" min="1" max="120" step="1" value="15" required></label>
<button class="tools-button" type="submit">Iniciar práctica</button>
</fieldset>
<p>El banco de preguntas se administra en <a href="/herramientas/cuestionarios.html">Creador de cuestionarios</a>.</p>
<div class="tools-result" data-result role="status"></div>
<section data-exam-session hidden>
<h3>Práctica en curso</h3><p data-exam-timer role="timer" aria-live="off"></p>
<p data-exam-position></p><p data-exam-question></p>
<fieldset data-exam-options><legend>Elige una respuesta</legend></fieldset>
<div class="tools-actions"><button class="tools-button secondary" type="button" data-exam-prev>Anterior</button>
<button class="tools-button secondary" type="button" data-exam-next>Siguiente</button>
<button class="tools-button" type="button" data-exam-finish>Terminar y revisar</button></div>
</section>
<section data-exam-review hidden aria-labelledby="exam-review-title"><h3 id="exam-review-title">Revisión</h3><ol data-exam-review-list></ol></section>`
  },
  {
    slug: 'odontograma-educativo',
    title: 'Odontograma educativo FDI',
    category: 'Rendimiento académico',
    heading: 'Identifica la dentición permanente',
    module: 'herramientas-odontograma.mjs',
    description: 'Explora los 32 dientes permanentes mediante la nomenclatura FDI de dos dígitos.',
    explanation: 'El primer dígito identifica el cuadrante desde la perspectiva de la persona: 1 superior derecho, 2 superior izquierdo, 3 inferior izquierdo y 4 inferior derecho. El segundo indica la posición desde la línea media, del 1 al 8. Selecciona un número para ver el nombre y la ubicación. Es un esquema de estudio, no un registro clínico ni un diagnóstico.',
    example: 'El 26 corresponde al primer molar permanente superior izquierdo: cuadrante 2 y posición 6 desde la línea media.',
    fields: `<p>Vista frontal de la dentición permanente; derecha e izquierda corresponden a la persona representada.</p>
<div class="tools-odontogram" data-odontogram></div>
<div class="tools-result" data-result role="status">Selecciona un número dental para ver su identificación.</div>
<p>Referencia: <a href="https://www.fdiworlddental.org/" target="_blank" rel="noopener noreferrer">FDI World Dental Federation</a>. Verifica los criterios clínicos con tu docente.</p>`
  },
  {
    slug: 'anatomia-dental-interactiva',
    title: 'Anatomía dental interactiva',
    category: 'Rendimiento académico',
    heading: 'Explora los tejidos del diente',
    module: 'herramientas-anatomia.mjs',
    description: 'Selecciona esmalte, dentina, pulpa y cemento en un esquema educativo de corona y raíz.',
    explanation: 'El esquema representa un diente de una raíz sin proporciones clínicas. Selecciona cada tejido para ubicarlo y leer su función general. Complementa la vista con láminas histológicas y los materiales de tu asignatura; la forma real varía entre dientes y personas.',
    example: 'Selecciona cemento y comprueba que se sitúa sobre la raíz; después selecciona esmalte y compara la cubierta de la corona.',
    fields: `<p>Esquema simplificado de un diente permanente de una raíz. No se usa para diagnóstico ni planificación clínica.</p>
<div data-anatomy-diagram class="tools-anatomy-diagram"></div>
<div data-anatomy-controls class="tools-anatomy-controls" aria-label="Tejidos dentales"></div>
<div class="tools-result" data-result role="status">Selecciona un tejido para ver su ubicación.</div>
<p>Fuente de estudio: <a href="https://www.ncbi.nlm.nih.gov/books/NBK279619/">NCBI Bookshelf · Dientes y periodonto</a>.</p>`
  },
  {
    slug: 'convertir-apuntes-html',
    title: 'Convertir apuntes TXT a HTML',
    category: 'Organización personal',
    heading: 'Prepara tu documento',
    module: 'herramientas-convertir.mjs',
    description: 'Convierte un archivo de texto o Markdown básico en una página HTML legible y descargable.',
    explanation: 'El archivo se procesa dentro de tu navegador y no se envía a OdontoUdeC. Se admiten archivos TXT y MD UTF-8 de hasta 1 MB. Las líneas que empiezan con # se convierten en encabezados y las que empiezan con - en listas; el resto se conserva como párrafos. El HTML descargado puede abrirse sin conexión o imprimirse como PDF desde el navegador. Revisa el resultado antes de compartirlo.',
    example: 'Un apunte con «# Histología», una explicación y tres líneas iniciadas por «-» se convierte en una página con título, párrafo y lista.',
    fields: `<fieldset class="tools-flash-fields" disabled>
<label class="tools-field">Archivo TXT o MD, máximo 1 MB<input name="document" type="file" accept=".txt,.md,text/plain,text/markdown" required></label>
<button class="tools-button" type="submit">Convertir en este navegador</button>
</fieldset>
<div class="tools-result" data-result role="status"></div>
<p data-convert-summary></p>
<iframe data-convert-preview class="tools-convert-preview" title="Vista previa del apunte convertido" sandbox="" hidden></iframe>
<a data-convert-download class="tools-button" download hidden>Descargar HTML</a>`
  },
  {
    slug: 'comprimir-pdf-escaneado',
    title: 'Comprimir PDF escaneado',
    category: 'Organización personal',
    heading: 'Reduce un documento escaneado',
    module: 'herramientas-pdf.mjs',
    description: 'Reduce el tamaño de un PDF de imágenes en el navegador y descárgalo solo si queda más pequeño.',
    explanation: 'El PDF se procesa en tu dispositivo y no se envía al sitio. La herramienta convierte cada página escaneada en una imagen JPEG de hasta 1500 píxeles por lado y crea un PDF nuevo. Esto puede reducir documentos escaneados grandes, pero elimina capas OCR, enlaces, formularios y anotaciones. Se rechazan PDFs con texto seleccionable. Usa el original para archivo y comprueba que el resultado siga siendo legible.',
    example: 'Un escaneo de dos páginas con imágenes sin comprimir puede reducirse al elegir calidad equilibrada. Un PDF ya optimizado puede no disminuir y, en ese caso, no se ofrece una copia mayor.',
    fields: `<fieldset class="tools-flash-fields" disabled>
<label class="tools-field">PDF escaneado, máximo 25 MB y 30 páginas<input name="document" type="file" accept="application/pdf,.pdf" required></label>
<label class="tools-field">Calidad de imagen<select name="quality"><option value="0.55">Mayor reducción</option><option value="0.68" selected>Equilibrada</option><option value="0.82">Mayor nitidez</option></select></label>
<button class="tools-button" type="submit">Comprimir en este navegador</button>
<button class="tools-button secondary" type="button" data-pdf-cancel hidden>Cancelar</button>
</fieldset>
<div class="tools-result" data-result role="status"></div>
<p data-pdf-progress></p>
<a data-pdf-download class="tools-button" download hidden>Descargar PDF reducido</a>`
  },
  {
    slug: 'tarjetas',
    title: 'Tarjetas de estudio',
    category: 'Organización personal',
    heading: 'Crea una tarjeta',
    module: 'herramientas-tarjetas.mjs',
    description: 'Crea preguntas y respuestas para practicar de memoria y repasa tus tarjetas desde el mismo navegador.',
    explanation: 'Agrega una pregunta y su respuesta. Intenta contestarla antes de mostrar el reverso. Usa Anterior y Siguiente para recorrer tus tarjetas. Se guardan en este navegador cuando el almacenamiento local está disponible. En equipos compartidos, usa preguntas sin datos personales.',
    example: 'Pregunta: ¿Qué representa el denominador de una proporción? Respuesta: El total del grupo respecto al cual se calcula.',
    fields: `<fieldset class="tools-flash-fields" data-flash-fields disabled>
<label class="tools-field">Pregunta<textarea name="question" rows="2" maxlength="250" required></textarea></label>
<label class="tools-field">Respuesta<textarea name="answer" rows="3" maxlength="600" required></textarea></label>
<button class="tools-button" type="submit">Agregar tarjeta</button>
</fieldset>
<div class="tools-result" data-result role="status"></div>
<section class="tools-flash-review" aria-labelledby="flash-review-heading">
<h3 id="flash-review-heading">Repasa tus tarjetas</h3>
<p data-flash-empty>Agrega una tarjeta para comenzar el repaso.</p>
<div data-flash-deck hidden>
<div class="tools-flash-card" aria-live="polite" aria-atomic="true">
<p class="tools-flash-position" data-flash-position></p>
<p data-flash-question></p>
<p id="flash-answer" data-flash-answer hidden></p>
</div>
<div class="tools-actions">
<button class="tools-button" type="button" data-flash-reveal aria-controls="flash-answer" aria-expanded="false">Mostrar respuesta</button>
<button class="tools-button secondary" type="button" data-flash-prev>Anterior</button>
<button class="tools-button secondary" type="button" data-flash-next>Siguiente</button>
<button class="tools-button secondary" type="button" data-flash-remove>Quitar tarjeta</button>
</div>
</div>
</section>`
  }
];

export const toolingRoutes = [
  hub,
  ...tools.map(({ slug, title, description }) => ({ path: `/herramientas/${slug}.html`, title, description }))
];

const urlFor = ({ slug }) => `/herramientas/${slug}.html`;
const categories = [...new Set(tools.map(({ category }) => category))];
const area = '/academia.html';

function renderHub() {
  return page({
    ...hub,
    area,
    head: '<link rel="stylesheet" href="/assets/herramientas.css">',
    body: `<div>
<header class="tools-intro"><h1>${hub.title}</h1><p>${hub.description}</p></header>
<div class="tools-directory">
${categories.map(category => `<section><h2>${category}</h2><ul>${tools.filter(tool => tool.category === category)
  .map(tool => `<li><a href="${urlFor(tool)}">${tool.title}</a><p>${tool.description}</p></li>`).join('')}</ul></section>`).join('\n')}
</div></div>`
  });
}

function renderTool(tool) {
  const related = tools.filter(item => item.category === tool.category && item !== tool).slice(0, 3);
  return page({
    ...tool,
    path: urlFor(tool),
    area,
    crumbs: [[hub.title, hub.path]],
    head: `<link rel="stylesheet" href="/assets/herramientas.css"><script type="module" src="/assets/${tool.module || 'herramientas.mjs'}"></script>`,
    body: `<div>
<header class="tools-intro"><h1>${tool.title}</h1><p>${tool.description}</p></header>
<div class="tools-layout">
<section class="tools-panel" aria-labelledby="tool-heading">
<h2 id="tool-heading">${tool.heading || (tool.slug === 'tareas' ? 'Tu lista' : 'Datos de entrada')}</h2>
<noscript><p>Activa JavaScript para usar esta herramienta.</p></noscript>
<form class="tools-form" data-tool="${tool.slug}"${tool.module ? ' method="post"' : ''}>${tool.fields}</form>
</section>
<aside aria-label="Ayuda de la herramienta">
<h2>Cómo funciona</h2><p>${tool.explanation}</p>
<h2>Ejemplo</h2><p>${tool.example}</p>
<h2>Herramientas relacionadas</h2>
<ul>${related.map(item => `<li><a href="${urlFor(item)}">${item.title}</a></li>`).join('')}</ul>
<p><a href="${hub.path}">Ver todas las herramientas</a></p>
</aside>
</div></div>`
  });
}

export async function generateTooling() {
  await mkdir(new URL('../herramientas/', import.meta.url), { recursive: true });
  const write = (path, body) => writeFile(new URL(`..${path}`, import.meta.url), body, 'utf8');
  await Promise.all([
    write(hub.path, renderHub()),
    ...tools.map(tool => write(urlFor(tool), renderTool(tool)))
  ]);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await generateTooling();
