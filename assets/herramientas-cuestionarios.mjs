const form = document.querySelector('[data-tool="cuestionarios"]');
const fields = form.querySelector('fieldset');
const status = form.querySelector('[data-result]');
const list = form.querySelector('[data-quiz-list]');
const count = form.querySelector('[data-quiz-count]');
const start = form.querySelector('[data-quiz-start]');
const session = form.querySelector('[data-quiz-session]');
const position = form.querySelector('[data-quiz-position]');
const prompt = form.querySelector('[data-quiz-question]');
const options = form.querySelector('[data-quiz-options]');
const answer = form.querySelector('[data-quiz-answer]');
const next = form.querySelector('[data-quiz-next]');
const feedback = form.querySelector('[data-quiz-feedback]');
const key = 'ou-cuestionarios-v1';
const maximum = 80;

function valid(item) {
  return item && typeof item.id === 'string' && typeof item.question === 'string' &&
    item.question.trim().length > 0 && item.question.length <= 300 &&
    Array.isArray(item.options) && item.options.length === 4 &&
    item.options.every(option => typeof option === 'string' && option.trim() && option.length <= 180) &&
    Number.isInteger(item.correct) && item.correct >= 0 && item.correct < 4;
}

let questions = [];
try {
  const stored = JSON.parse(localStorage.getItem(key) || '[]');
  if (Array.isArray(stored)) questions = stored.filter(valid).slice(0, maximum);
} catch (_) {
  status.textContent = 'El banco guardado no se pudo leer. Puedes crear preguntas en esta pestaña.';
}

let quiz = [];
let index = 0;
let score = 0;
let checked = false;

function save(message) {
  try {
    localStorage.setItem(key, JSON.stringify(questions));
    status.textContent = message;
  } catch (_) {
    status.textContent = `${message} El navegador conservará el cambio solo durante esta visita.`;
  }
}

function renderBank() {
  count.textContent = questions.length === 1 ? '1 pregunta guardada' : `${questions.length} preguntas guardadas`;
  start.disabled = questions.length === 0;
  list.replaceChildren();
  for (const question of questions) {
    const item = document.createElement('li');
    item.className = 'tools-task';
    const title = document.createElement('span');
    title.textContent = question.question;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tools-button secondary';
    remove.textContent = 'Quitar';
    remove.setAttribute('aria-label', `Quitar pregunta ${question.question}`);
    remove.addEventListener('click', () => {
      questions = questions.filter(saved => saved.id !== question.id);
      save('Pregunta eliminada.');
      renderBank();
      form.elements.question.focus();
    });
    item.append(title, remove);
    list.append(item);
  }
}

function showQuestion() {
  checked = false;
  const question = quiz[index];
  position.textContent = `Pregunta ${index + 1} de ${quiz.length}`;
  prompt.textContent = question.question;
  feedback.textContent = '';
  options.replaceChildren(options.querySelector('legend'));
  question.options.forEach((option, optionIndex) => {
    const label = document.createElement('label');
    label.className = 'tools-quiz-option';
    const control = document.createElement('input');
    control.type = 'radio';
    control.name = 'quiz-answer';
    control.value = String(optionIndex);
    label.append(control, document.createTextNode(option));
    options.append(label);
  });
  answer.hidden = false;
  next.hidden = true;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const question = {
    id: crypto.randomUUID(), question: form.elements.question.value.trim(),
    options: ['a', 'b', 'c', 'd'].map(letter => form.elements[`option-${letter}`].value.trim()),
    correct: Number(form.elements.correct.value)
  };
  if (!valid(question) || new Set(question.options.map(option => option.toLocaleLowerCase('es'))).size !== 4) {
    status.textContent = 'Escribe una pregunta y cuatro opciones distintas.';
    return;
  }
  if (questions.length >= maximum) {
    status.textContent = `El banco admite hasta ${maximum} preguntas. Quita una antes de agregar otra.`;
    return;
  }
  questions.push(question);
  save('Pregunta guardada.');
  renderBank();
  form.elements.question.value = '';
  for (const letter of ['a', 'b', 'c', 'd']) form.elements[`option-${letter}`].value = '';
  form.elements.question.focus();
});

start.addEventListener('click', () => {
  quiz = [...questions];
  index = 0;
  score = 0;
  session.hidden = false;
  showQuestion();
  options.querySelector('input').focus();
});

answer.addEventListener('click', () => {
  if (checked) return;
  const selected = options.querySelector('input:checked');
  if (!selected) {
    feedback.textContent = 'Elige una opción para continuar.';
    return;
  }
  checked = true;
  const correct = Number(selected.value) === quiz[index].correct;
  if (correct) score += 1;
  feedback.textContent = correct ? 'Respuesta correcta.' : `La respuesta correcta era ${'ABCD'[quiz[index].correct]}.`;
  options.querySelectorAll('input').forEach(control => { control.disabled = true; });
  answer.hidden = true;
  next.textContent = index + 1 === quiz.length ? 'Ver resultado' : 'Siguiente pregunta';
  next.hidden = false;
});

next.addEventListener('click', () => {
  index += 1;
  if (index === quiz.length) {
    feedback.textContent = `Resultado: ${score} de ${quiz.length} respuestas correctas.`;
    options.replaceChildren(options.querySelector('legend'));
    prompt.textContent = '';
    position.textContent = 'Cuestionario terminado';
    next.hidden = true;
    return;
  }
  showQuestion();
  options.querySelector('input').focus();
});

fields.disabled = false;
renderBank();
