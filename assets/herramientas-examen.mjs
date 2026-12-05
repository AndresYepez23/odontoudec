const form = document.querySelector('[data-tool="simulador-examen"]');
const setup = form.querySelector('.tools-flash-fields');
const status = form.querySelector('[data-result]');
const session = form.querySelector('[data-exam-session]');
const timer = form.querySelector('[data-exam-timer]');
const position = form.querySelector('[data-exam-position]');
const prompt = form.querySelector('[data-exam-question]');
const options = form.querySelector('[data-exam-options]');
const previous = form.querySelector('[data-exam-prev]');
const next = form.querySelector('[data-exam-next]');
const finish = form.querySelector('[data-exam-finish]');
const review = form.querySelector('[data-exam-review]');
const reviewList = form.querySelector('[data-exam-review-list]');

function valid(item) {
  return item && typeof item.question === 'string' && item.question.trim().length > 0 &&
    item.question.length <= 300 && Array.isArray(item.options) && item.options.length === 4 &&
    item.options.every(option => typeof option === 'string' && option.trim() && option.length <= 180) &&
    Number.isInteger(item.correct) && item.correct >= 0 && item.correct < 4;
}

let bank = [];
try {
  const stored = JSON.parse(localStorage.getItem('ou-cuestionarios-v1') || '[]');
  if (Array.isArray(stored)) bank = stored.filter(valid).slice(0, 80);
} catch (_) {
  status.textContent = 'No se pudo leer tu banco de preguntas. Revísalo en el Creador de cuestionarios.';
}

let questions = [];
let answers = [];
let index = 0;
let deadline = 0;
let interval = null;

function displayQuestion() {
  const question = questions[index];
  position.textContent = `Pregunta ${index + 1} de ${questions.length} · ${answers.filter(answer => answer !== null).length} respondidas`;
  prompt.textContent = question.question;
  options.replaceChildren(options.querySelector('legend'));
  question.options.forEach((option, answerIndex) => {
    const label = document.createElement('label');
    label.className = 'tools-quiz-option';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'exam-answer';
    radio.value = String(answerIndex);
    radio.checked = answers[index] === answerIndex;
    radio.addEventListener('change', () => {
      answers[index] = answerIndex;
      position.textContent = `Pregunta ${index + 1} de ${questions.length} · ${answers.filter(answer => answer !== null).length} respondidas`;
    });
    label.append(radio, document.createTextNode(option));
    options.append(label);
  });
  previous.disabled = index === 0;
  next.disabled = index + 1 === questions.length;
}

function showTime() {
  const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  timer.textContent = `Tiempo restante: ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  if (seconds === 0) complete(true);
}

function complete(expired = false) {
  if (session.hidden) return;
  clearInterval(interval);
  interval = null;
  session.hidden = true;
  review.hidden = false;
  const correct = questions.reduce((sum, question, questionIndex) =>
    sum + Number(answers[questionIndex] === question.correct), 0);
  status.textContent = `${expired ? 'Se terminó el tiempo. ' : ''}Resultado: ${correct} de ${questions.length} respuestas correctas.`;
  reviewList.replaceChildren();
  questions.forEach((question, questionIndex) => {
    const item = document.createElement('li');
    const heading = document.createElement('strong');
    heading.textContent = question.question;
    const answer = document.createElement('p');
    const chosen = answers[questionIndex];
    answer.textContent = `Tu respuesta: ${chosen === null ? 'Sin responder' : question.options[chosen]}. Respuesta correcta: ${question.options[question.correct]}.`;
    item.append(heading, answer);
    reviewList.append(item);
  });
  setup.disabled = false;
  review.scrollIntoView({ block: 'nearest' });
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const count = Number(form.elements.count.value);
  const minutes = Number(form.elements.minutes.value);
  if (!Number.isInteger(count) || count < 1 || count > 80 ||
      !Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
    status.textContent = 'Elige entre 1 y 80 preguntas y un tiempo de 1 a 120 minutos.';
    return;
  }
  if (bank.length < count) {
    status.textContent = `Tu banco tiene ${bank.length} preguntas. Crea más preguntas o reduce la cantidad solicitada.`;
    return;
  }
  questions = [...bank];
  for (let i = questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [questions[i], questions[j]] = [questions[j], questions[i]];
  }
  questions = questions.slice(0, count);
  answers = Array(count).fill(null);
  index = 0;
  deadline = Date.now() + minutes * 60000;
  setup.disabled = true;
  review.hidden = true;
  session.hidden = false;
  status.textContent = 'Práctica iniciada. Puedes cambiar de pregunta antes de terminar.';
  displayQuestion();
  showTime();
  interval = setInterval(showTime, 1000);
  options.querySelector('input')?.focus();
});

previous.addEventListener('click', () => { if (index > 0) { index -= 1; displayQuestion(); } });
next.addEventListener('click', () => { if (index + 1 < questions.length) { index += 1; displayQuestion(); } });
finish.addEventListener('click', () => complete());
setup.disabled = false;
status.textContent ||= bank.length === 1 ? 'Hay 1 pregunta disponible.' : `${bank.length} preguntas disponibles en tu banco.`;
