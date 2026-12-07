const form = document.querySelector('[data-tool="odontograma-educativo"]');
const chart = form.querySelector('[data-odontogram]');
const result = form.querySelector('[data-result]');

const positions = [
  'incisivo central', 'incisivo lateral', 'canino', 'primer premolar',
  'segundo premolar', 'primer molar', 'segundo molar', 'tercer molar'
];
const quadrants = [
  { number: 1, location: 'superior derecho', order: [8, 7, 6, 5, 4, 3, 2, 1] },
  { number: 2, location: 'superior izquierdo', order: [1, 2, 3, 4, 5, 6, 7, 8] },
  { number: 4, location: 'inferior derecho', order: [8, 7, 6, 5, 4, 3, 2, 1] },
  { number: 3, location: 'inferior izquierdo', order: [1, 2, 3, 4, 5, 6, 7, 8] }
];

for (const quadrant of quadrants) {
  const group = document.createElement('section');
  group.className = 'tools-odontogram-quadrant';
  const title = document.createElement('h3');
  title.textContent = `Cuadrante ${quadrant.number} · ${quadrant.location}`;
  group.append(title);
  const teeth = document.createElement('div');
  teeth.className = 'tools-odontogram-teeth';
  for (const position of quadrant.order) {
    const code = `${quadrant.number}${position}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = code;
    button.setAttribute('aria-label', `${code}: ${positions[position - 1]} permanente ${quadrant.location}`);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      chart.querySelectorAll('button[aria-pressed="true"]').forEach(active => active.setAttribute('aria-pressed', 'false'));
      button.setAttribute('aria-pressed', 'true');
      result.textContent = `${code}: ${positions[position - 1]} permanente ${quadrant.location}. El ${quadrant.number} indica el cuadrante y el ${position} la posición desde la línea media.`;
    });
    teeth.append(button);
  }
  group.append(teeth);
  chart.append(group);
}
