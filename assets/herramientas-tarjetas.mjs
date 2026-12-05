const form = document.querySelector('[data-tool="tarjetas"]');
const question = form.elements.question;
const answer = form.elements.answer;
const output = form.querySelector('[data-result]');
const deck = form.querySelector('[data-flash-deck]');
const empty = form.querySelector('[data-flash-empty]');
const position = form.querySelector('[data-flash-position]');
const cardQuestion = form.querySelector('[data-flash-question]');
const cardAnswer = form.querySelector('[data-flash-answer]');
const reveal = form.querySelector('[data-flash-reveal]');
const previous = form.querySelector('[data-flash-prev]');
const next = form.querySelector('[data-flash-next]');
const remove = form.querySelector('[data-flash-remove]');
const key = 'odontoudec:tarjetas-estudio:v1';
const limit = 100;
let cards = [];
let current = 0;
let local = true;

function report(message, error = false) {
  output.textContent = message;
  output.toggleAttribute('data-error', error);
}

function readCards() {
  const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(stored)) throw new TypeError();
  return stored.filter(card => (
    typeof card?.id === 'string' &&
    typeof card.question === 'string' && card.question.trim() && card.question.length <= question.maxLength &&
    typeof card.answer === 'string' && card.answer.trim() && card.answer.length <= answer.maxLength
  )).slice(0, limit);
}

function toggleAnswer(expanded) {
  cardAnswer.hidden = !expanded;
  reveal.setAttribute('aria-expanded', String(expanded));
  reveal.textContent = expanded ? 'Ocultar respuesta' : 'Mostrar respuesta';
}

function render() {
  const card = cards[current];
  deck.hidden = !card;
  empty.hidden = !!card;
  position.textContent = card ? `Tarjeta ${current + 1} de ${cards.length}` : '';
  cardQuestion.textContent = card?.question ?? '';
  cardAnswer.textContent = card?.answer ?? '';
  previous.disabled = current === 0;
  next.disabled = current >= cards.length - 1;
  toggleAnswer(false);
}

function update(change, message) {
  const selected = cards[current]?.id;
  if (local) {
    try {
      cards = readCards();
    } catch {
      local = false;
    }
  }

  const changed = change(selected);
  if (local && changed) {
    try {
      localStorage.setItem(key, JSON.stringify(cards));
    } catch {
      local = false;
    }
  }

  current = Math.max(0, Math.min(current, cards.length - 1));
  render();
  if (changed) {
    report(local ? message : `${message} Los cambios solo estarán disponibles en esta pestaña.`, !local);
  }
  return changed;
}

try {
  cards = readCards();
} catch {
  local = false;
  report('No se pudo leer el almacenamiento local. Puedes repasar tus tarjetas en esta pestaña.', true);
}

render();
if (local) window.addEventListener('storage', event => {
  if (!local || (event.key !== key && event.key !== null)) return;
  const selected = cards[current]?.id;
  try {
    cards = readCards();
    const index = cards.findIndex(card => card.id === selected);
    current = index < 0 ? Math.max(0, Math.min(current, cards.length - 1)) : index;
    render();
  } catch {
    local = false;
    report('No se pudo leer el almacenamiento local. Puedes repasar tus tarjetas en esta pestaña.', true);
  }
});

for (const field of [question, answer]) {
  field.addEventListener('input', () => field.setCustomValidity(''));
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const blank = [question, answer].find(field => !field.value.trim());
  if (blank) {
    blank.setCustomValidity('Completa la pregunta y la respuesta de la tarjeta.');
    blank.reportValidity();
    return;
  }

  const added = update(() => {
    if (cards.length >= limit) {
      report(`Puedes guardar hasta ${limit} tarjetas. Quita una para agregar otra.`, true);
      return false;
    }
    cards.push({ id: crypto.randomUUID(), question: question.value.trim(), answer: answer.value.trim() });
    current = cards.length - 1;
    return true;
  }, 'Tarjeta agregada.');
  if (added) {
    form.reset();
    question.focus();
  }
});

reveal.addEventListener('click', () => toggleAnswer(cardAnswer.hidden));
previous.addEventListener('click', () => {
  current -= 1;
  render();
  if (previous.disabled) reveal.focus();
});
next.addEventListener('click', () => {
  current += 1;
  render();
  if (next.disabled) reveal.focus();
});
remove.addEventListener('click', () => {
  if (!window.confirm('¿Quieres quitar esta tarjeta de tu lista de repaso?')) return;
  update(selected => {
    cards = cards.filter(card => card.id !== selected);
    return true;
  }, 'Tarjeta quitada.');
  if (!cards.length) question.focus();
});
form.querySelector('[data-flash-fields]').disabled = false;
