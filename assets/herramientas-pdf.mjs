const form = document.querySelector('[data-tool="comprimir-pdf-escaneado"]');
const fields = form.querySelector('fieldset');
const status = form.querySelector('[data-result]');
const progress = form.querySelector('[data-pdf-progress]');
const cancel = form.querySelector('[data-pdf-cancel]');
const download = form.querySelector('[data-pdf-download]');
const submit = form.querySelector('button[type="submit"]');
const maximumBytes = 25 * 1024 * 1024;
const maximumPages = 30;
let active = false;
let cancelRequested = false;
let objectUrl = null;

function clearOutput() {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  download.hidden = true;
  download.removeAttribute('href');
}

function size(bytes) { return `${(bytes / (1024 * 1024)).toFixed(2)} MB`; }

function jpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo comprimir una página.')),
      'image/jpeg', quality);
  });
}

cancel.addEventListener('click', () => {
  cancelRequested = true;
  cancel.disabled = true;
  progress.textContent = 'Cancelando al terminar la página actual…';
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (active) return;
  clearOutput();
  progress.textContent = '';
  const file = form.elements.document.files[0];
  const quality = Number(form.elements.quality.value);
  if (!file || !/\.pdf$/i.test(file.name) || file.size < 10 || file.size > maximumBytes ||
      ![0.55, 0.68, 0.82].includes(quality)) {
    status.textContent = 'Selecciona un PDF de hasta 25 MB y una calidad válida.';
    return;
  }
  active = true;
  cancelRequested = false;
  submit.disabled = true;
  cancel.disabled = false;
  cancel.hidden = false;
  status.textContent = 'Preparando el procesamiento local…';
  let loadingTask;
  let sourcePdf;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder('ascii').decode(bytes.slice(0, 5)) !== '%PDF-') {
      throw new Error('El archivo no tiene un encabezado PDF válido.');
    }
    const [pdfjs, pdfLib] = await Promise.all([
      import('/assets/vendor/pdfjs-6.5.438/pdf.min.mjs'),
      import('/assets/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js')
    ]);
    pdfjs.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdfjs-6.5.438/pdf.worker.min.mjs';
    loadingTask = pdfjs.getDocument({ data: bytes });
    sourcePdf = await loadingTask.promise;
    if (sourcePdf.numPages < 1 || sourcePdf.numPages > maximumPages) {
      throw new Error(`Esta herramienta admite de 1 a ${maximumPages} páginas.`);
    }
    const output = await pdfLib.PDFDocument.create();
    for (let number = 1; number <= sourcePdf.numPages; number++) {
      if (cancelRequested) throw new Error('Proceso cancelado. No se creó ningún archivo.');
      progress.textContent = `Revisando página ${number} de ${sourcePdf.numPages}…`;
      await new Promise(requestAnimationFrame);
      const page = await sourcePdf.getPage(number);
      const text = await page.getTextContent();
      if (text.items.some(item => typeof item.str === 'string' && item.str.trim())) {
        throw new Error('El PDF contiene texto seleccionable u OCR. Para no perderlo, esta herramienta solo procesa escaneos sin capa de texto.');
      }
      const original = page.getViewport({ scale: 1 });
      if (!(original.width > 0 && original.height > 0)) throw new Error('Una página tiene dimensiones inválidas.');
      const scale = Math.min(1.5, 1500 / Math.max(original.width, original.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('El navegador no pudo crear el lienzo de trabajo.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      progress.textContent = `Comprimiendo página ${number} de ${sourcePdf.numPages}…`;
      await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise;
      if (cancelRequested) throw new Error('Proceso cancelado. No se creó ningún archivo.');
      const imageBlob = await jpeg(canvas, quality);
      const image = await output.embedJpg(await imageBlob.arrayBuffer());
      const destination = output.addPage([original.width, original.height]);
      destination.drawImage(image, { x: 0, y: 0, width: original.width, height: original.height });
      canvas.width = 0;
      canvas.height = 0;
      page.cleanup();
    }
    if (cancelRequested) throw new Error('Proceso cancelado. No se creó ningún archivo.');
    progress.textContent = 'Guardando el documento reducido…';
    const reduced = await output.save({ useObjectStreams: true });
    if (reduced.byteLength >= file.size) {
      status.textContent = `No se logró reducir el archivo: ${size(file.size)} original y ${size(reduced.byteLength)} procesado. Conserva el original o prueba otra calidad.`;
      progress.textContent = '';
      return;
    }
    objectUrl = URL.createObjectURL(new Blob([reduced], { type: 'application/pdf' }));
    download.href = objectUrl;
    const stem = file.name.replace(/\.pdf$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 70) || 'documento';
    download.download = `${stem}-reducido.pdf`;
    download.hidden = false;
    const reduction = Math.round((1 - reduced.byteLength / file.size) * 100);
    status.textContent = `PDF preparado: ${size(file.size)} → ${size(reduced.byteLength)} (${reduction} % menos). Comprueba la legibilidad de todas las páginas antes de usarlo.`;
    progress.textContent = `${sourcePdf.numPages} páginas procesadas en este navegador.`;
  } catch (error) {
    status.textContent = error?.message || 'No se pudo procesar el PDF. Comprueba que no esté protegido o dañado.';
    progress.textContent = '';
  } finally {
    active = false;
    submit.disabled = false;
    cancel.hidden = true;
    try {
      const cleanup = sourcePdf ? sourcePdf.destroy() : loadingTask?.destroy();
      if (cleanup?.catch) void cleanup.catch(() => {});
    } catch (_) { /* La limpieza no debe bloquear otro intento. */ }
  }
});

window.addEventListener('pagehide', clearOutput);
fields.disabled = false;
