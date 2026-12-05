const form = document.querySelector('[data-tool="anatomia-dental-interactiva"]');
const diagram = form.querySelector('[data-anatomy-diagram]');
const controls = form.querySelector('[data-anatomy-controls]');
const result = form.querySelector('[data-result]');
const svgNS = 'http://www.w3.org/2000/svg';
const makeSvg = (tag, attributes = {}) => {
  const node = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
};

const layers = [
  {
    id: 'cemento', label: 'Cemento', color: '#c39a55',
    path: 'M75 139 Q83 158 92 173 L99 297 Q100 314 111 322 Q121 327 130 315 L145 173 Q158 154 165 139 L143 149 L131 290 Q124 305 118 294 L108 148 Z',
    explanation: 'El cemento cubre la superficie de la raíz y participa en la unión del diente con los tejidos de soporte.'
  },
  {
    id: 'esmalte', label: 'Esmalte', color: '#c9eaf4',
    path: 'M67 66 Q75 32 104 31 Q120 23 136 31 Q165 32 173 66 Q181 100 164 146 L150 163 L90 163 L76 146 Q59 100 67 66 Z',
    explanation: 'El esmalte recubre la corona. No es el nombre de la cubierta de la raíz.'
  },
  {
    id: 'dentina', label: 'Dentina', color: '#efd990',
    path: 'M82 72 Q90 47 109 52 Q120 47 131 52 Q150 47 158 72 Q166 103 149 141 L136 161 L130 290 Q123 307 117 290 L104 161 L91 141 Q74 103 82 72 Z',
    explanation: 'La dentina constituye gran parte del diente, tanto en la corona como en la raíz, y rodea la pulpa.'
  },
  {
    id: 'pulpa', label: 'Pulpa', color: '#ec8f97',
    path: 'M107 86 Q120 76 133 86 Q142 105 131 136 L125 156 L122 275 Q120 283 118 275 L115 156 L109 136 Q98 105 107 86 Z',
    explanation: 'La pulpa es tejido blando en la parte central del diente; contiene vasos sanguíneos y nervios.'
  }
];

const svg = makeSvg('svg', {
  viewBox: '0 0 240 340', role: 'img',
  'aria-label': 'Esquema simplificado de corona, raíz, esmalte, dentina, pulpa y cemento'
});
const shapes = new Map();
for (const layer of layers) {
  const path = makeSvg('path', { d: layer.path, fill: layer.color, stroke: '#5d5360', 'stroke-width': '1.5' });
  path.dataset.tissue = layer.id;
  shapes.set(layer.id, path);
  svg.append(path);
}
const divider = makeSvg('path', { d: 'M24 165 H215', stroke: '#6b5f72', 'stroke-width': '2', 'stroke-dasharray': '5 5', fill: 'none' });
svg.append(divider);
for (const [label, y] of [['Corona', 54], ['Raíz', 232]]) {
  const text = makeSvg('text', { x: '192', y: String(y), fill: '#32105f', 'font-size': '13', 'font-weight': '700', 'text-anchor': 'middle' });
  text.textContent = label;
  svg.append(text);
}
diagram.append(svg);

for (const layer of layers) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tools-button secondary';
  button.textContent = layer.label;
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    controls.querySelectorAll('button').forEach(other => other.setAttribute('aria-pressed', 'false'));
    button.setAttribute('aria-pressed', 'true');
    shapes.forEach(path => path.classList.toggle('is-selected', path.dataset.tissue === layer.id));
    result.textContent = `${layer.label}: ${layer.explanation}`;
  });
  controls.append(button);
}
