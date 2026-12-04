const form = document.querySelector('[data-tool="convertir-apuntes-html"]');
const fieldset = form.querySelector('fieldset');
const status = form.querySelector('[data-result]');
const summary = form.querySelector('[data-convert-summary]');
const preview = form.querySelector('[data-convert-preview]');
const download = form.querySelector('[data-convert-download]');
const maximumBytes = 1024 * 1024;
let objectUrl = null;

const escapeHtml = value => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function convert(source, title) {
  const output = [];
  let paragraph = [];
  let list = [];
  const flushParagraph = () => {
    if (paragraph.length) output.push(`<p>${escapeHtml(paragraph.join(' '))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) output.push(`<ul>${list.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`);
    list = [];
  };
  for (const raw of source.split(/\r\n|\n|\r/)) {
    const line = raw.trim();
    if (!line) { flushParagraph(); flushList(); continue; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph(); flushList();
      output.push(`<h${heading[1].length + 1}>${escapeHtml(heading[2])}</h${heading[1].length + 1}>`);
    } else if (/^[-*]\s+/.test(line)) {
      flushParagraph();
      list.push(line.slice(2).trim());
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph(); flushList();
  if (!output.length) throw new Error('El archivo no contiene texto para convertir.');
  const safeTitle = escapeHtml(title);
  const html = `<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${safeTitle}</title><style>body{font:1rem/1.6 system-ui,sans-serif;max-width:68ch;margin:2rem auto;padding:0 1rem;color:#20192a}h1,h2,h3,h4{line-height:1.25;color:#32105f}li{margin:.4rem 0}p,li{overflow-wrap:anywhere}@media print{body{margin:0;max-width:none}}</style></head><body><main><h1>${safeTitle}</h1>${output.join('')}</main></body></html>\n`;
  return { html, blocks: output.length };
}

function clearOutput() {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  preview.hidden = true;
  preview.removeAttribute('srcdoc');
  download.hidden = true;
  download.removeAttribute('href');
  summary.textContent = '';
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  clearOutput();
  const file = form.elements.document.files[0];
  if (!file || !/\.(txt|md)$/i.test(file.name) || file.size === 0 || file.size > maximumBytes) {
    status.textContent = 'Elige un archivo TXT o MD de hasta 1 MB que contenga texto.';
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  status.textContent = 'Convirtiendo en este navegador…';
  try {
    const bytes = await file.arrayBuffer();
    const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (source.includes('\0')) throw new Error('El archivo contiene datos binarios y no parece texto UTF-8.');
    const title = file.name.replace(/\.(txt|md)$/i, '').trim().slice(0, 100) || 'Apuntes';
    const converted = convert(source, title);
    objectUrl = URL.createObjectURL(new Blob([converted.html], { type: 'text/html;charset=utf-8' }));
    preview.srcdoc = converted.html;
    preview.hidden = false;
    download.href = objectUrl;
    download.download = `${title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'apuntes'}.html`;
    download.hidden = false;
    summary.textContent = `${converted.blocks} bloques de contenido preparados. Revisa la vista previa antes de descargar.`;
    status.textContent = 'Conversión completada. Ningún archivo salió de este navegador.';
  } catch (error) {
    status.textContent = error?.message || 'No se pudo convertir el archivo.';
  } finally {
    button.disabled = false;
  }
});

window.addEventListener('pagehide', clearOutput);
fieldset.disabled = false;
