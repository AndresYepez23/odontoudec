const areas = {
  universidad: 'Universidad', cartagena: 'Cartagena', odontologia: 'Odontología',
  oportunidades: 'Oportunidades', pacientes: 'Pacientes', actualidad: 'Actualidad',
  biblioteca: 'Biblioteca'
};
const statuses = {
  draft: 'Borrador', review: 'En revisión', approved: 'Aprobado para exportar', archived: 'Archivado'
};
const newsCategories = {
  universidad: 'Universidad de Cartagena', cartagena: 'Cartagena', educacion: 'Educación',
  odontologia: 'Odontología', salud: 'Salud', investigacion: 'Investigación',
  tecnologia: 'Tecnología', movilidad: 'Movilidad', eventos: 'Eventos', oportunidades: 'Oportunidades'
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action, className) {
  const node = element('button', label, `ou-admin-btn ${className || 'ou-admin-btn-light'}`);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function mountEditorial({ api, toast, formatDate }) {
  const slot = document.querySelector('#ouAdminEditorialSlot');
  if (!slot || slot.dataset.mounted) return;
  slot.dataset.mounted = 'true';
  slot.innerHTML = `<div class="ou-admin-section-heading"><div><h3>Contenido editorial</h3>
<p>Prepara guías y artículos con fuentes y revisiones. La publicación se realiza al exportar el contenido aprobado y actualizar el sitio.</p></div></div>
<div class="ou-editorial-layout">
<section class="ou-admin-card"><h4>Redactar o editar</h4>
<form class="ou-admin-form" id="ouEditorialForm">
<label>Sección<select name="area" required>${Object.entries(areas).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
<label>Dirección corta<input name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="90" required placeholder="ejemplo-de-lectura"></label>
<label>Título<input name="title" minlength="8" maxlength="150" required></label>
<label>Descripción para catálogo y buscadores<textarea name="description" minlength="30" maxlength="300" required></textarea></label>
<div id="ouEditorialNewsFields" hidden>
<label>Autoría real de la noticia<input name="authorName" minlength="4" maxlength="100" placeholder="Nombre de quien redactó la noticia"></label>
<label>Categoría<select name="category"><option value="">Selecciona una categoría</option>${Object.entries(newsCategories).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
<p>Comprueba la autoría con la persona que redactó el artículo antes de aprobarlo.</p>
</div>
<div><h5>Secciones</h5><p>Separa los párrafos con una línea en blanco.</p><div id="ouEditorialSections"></div>
<button type="button" class="ou-admin-btn ou-admin-btn-light" id="ouAddEditorialSection">Agregar sección</button></div>
<div><h5>Fuentes</h5><div id="ouEditorialSources"></div>
<button type="button" class="ou-admin-btn ou-admin-btn-light" id="ouAddEditorialSource">Agregar fuente</button></div>
<div class="ou-admin-form-actions"><button type="submit" class="ou-admin-btn ou-admin-btn-primary">Guardar borrador</button>
<button type="button" class="ou-admin-btn ou-admin-btn-light" id="ouEditorialPreviewButton">Vista previa</button>
<button type="button" class="ou-admin-btn ou-admin-btn-light" id="ouEditorialReset">Nueva lectura</button></div>
<p role="status" id="ouEditorialFormStatus"></p>
</form></section>
<section class="ou-admin-card"><div class="ou-editorial-list-head"><h4>Lecturas en preparación</h4>
<button type="button" class="ou-admin-btn ou-admin-btn-light" id="ouEditorialRefresh">Actualizar</button></div>
<p role="status" id="ouEditorialListStatus"></p><div class="ou-admin-list" id="ouEditorialList"></div>
<div class="ou-admin-form-actions"><button type="button" class="ou-admin-btn ou-admin-btn-light" id="ouEditorialPrevious">Anterior</button>
<span id="ouEditorialPage"></span><button type="button" class="ou-admin-btn ou-admin-btn-light" id="ouEditorialNext">Siguiente</button></div>
</section></div>
<dialog id="ouEditorialPreview"><div class="ou-editorial-preview-inner"><div id="ouEditorialPreviewBody"></div>
<button type="button" class="ou-admin-btn ou-admin-btn-primary" id="ouEditorialClose">Cerrar</button></div></dialog>`;

  const form = slot.querySelector('#ouEditorialForm');
  const formStatus = slot.querySelector('#ouEditorialFormStatus');
  const listStatus = slot.querySelector('#ouEditorialListStatus');
  const list = slot.querySelector('#ouEditorialList');
  const sections = slot.querySelector('#ouEditorialSections');
  const sources = slot.querySelector('#ouEditorialSources');
  const preview = slot.querySelector('#ouEditorialPreview');
  const newsFields = slot.querySelector('#ouEditorialNewsFields');
  let currentPage = 1;
  let lastTotal = 0;
  let busy = false;

  function updateNewsFields() {
    const isNews = form.elements.area.value === 'actualidad';
    newsFields.hidden = !isNews;
    form.elements.authorName.required = isNews;
    form.elements.category.required = isNews;
  }

  function sectionField(section = {}) {
    const row = element('div', undefined, 'ou-editorial-fieldset');
    row.innerHTML = `<label>Encabezado<input name="section-title" maxlength="130" required></label>
<label>Párrafos<textarea name="section-text" rows="5" required></textarea></label>`;
    row.querySelector('[name="section-title"]').value = section.title || '';
    row.querySelector('[name="section-text"]').value = (section.paragraphs || []).join('\n\n');
    row.append(button('Quitar sección', () => {
      if (sections.children.length > 2) row.remove();
      else formStatus.textContent = 'Cada lectura necesita al menos dos secciones.';
    }));
    sections.append(row);
  }

  function sourceField(source = {}) {
    const row = element('div', undefined, 'ou-editorial-fieldset');
    row.innerHTML = `<label>Nombre de la fuente<input name="source-label" maxlength="160" required></label>
<label>Enlace HTTPS<input name="source-url" type="url" pattern="https://.*" maxlength="1200" required></label>`;
    row.querySelector('[name="source-label"]').value = source.label || '';
    row.querySelector('[name="source-url"]').value = source.url || '';
    row.append(button('Quitar fuente', () => {
      if (sources.children.length > 1) row.remove();
      else formStatus.textContent = 'Cada lectura necesita al menos una fuente.';
    }));
    sources.append(row);
  }

  function resetForm() {
    form.reset();
    updateNewsFields();
    delete form.dataset.id;
    delete form.dataset.revision;
    sections.replaceChildren();
    sources.replaceChildren();
    sectionField();
    sectionField();
    sourceField();
    formStatus.textContent = '';
  }

  function readForm() {
    const paragraphs = value => value.trim().split(/\n\s*\n/).map(text => text.trim()).filter(Boolean);
    return {
      ...(form.dataset.id ? { id: form.dataset.id, revision: Number(form.dataset.revision) } : {}),
      area: form.elements.area.value, slug: form.elements.slug.value.trim(),
      title: form.elements.title.value.trim(), description: form.elements.description.value.trim(),
      ...(form.elements.area.value === 'actualidad' ? {
        authorName: form.elements.authorName.value.trim(), category: form.elements.category.value
      } : {}),
      sections: [...sections.children].map(row => ({
        title: row.querySelector('[name="section-title"]').value.trim(),
        paragraphs: paragraphs(row.querySelector('[name="section-text"]').value)
      })),
      sources: [...sources.children].map(row => ({
        label: row.querySelector('[name="source-label"]').value.trim(),
        url: row.querySelector('[name="source-url"]').value.trim()
      }))
    };
  }

  function showPreview(entry) {
    const body = slot.querySelector('#ouEditorialPreviewBody');
    body.replaceChildren();
    body.append(element('small', `${areas[entry.area] || entry.area} · ${statuses[entry.status] || 'Vista previa'}`));
    body.append(element('h3', entry.title));
    body.append(element('p', entry.description));
    if (entry.area === 'actualidad') body.append(element('p', `${newsCategories[entry.category] || 'Sin categoría'} · Autoría: ${entry.authorName || entry.author_name || 'Sin autoría'}`));
    for (const section of entry.sections || []) {
      body.append(element('h4', section.title));
      for (const paragraph of section.paragraphs || []) body.append(element('p', paragraph));
    }
    body.append(element('h4', 'Fuentes'));
    const sourceList = element('ul');
    for (const source of entry.sources || []) {
      const row = element('li');
      const link = element('a', source.label);
      try {
        const url = new URL(source.url);
        if (url.protocol === 'https:') link.href = url.href;
      } catch (_) {}
      row.append(link);
      sourceList.append(row);
    }
    body.append(sourceList);
    if (!preview.open) preview.showModal();
  }

  async function editEntry(id) {
    const { entry } = await api('editorial-item', 'GET', null, { id });
    resetForm();
    form.dataset.id = entry.id;
    form.dataset.revision = entry.revision;
    form.elements.area.value = entry.area;
    updateNewsFields();
    form.elements.slug.value = entry.slug;
    form.elements.title.value = entry.title;
    form.elements.description.value = entry.description;
    form.elements.authorName.value = entry.author_name || '';
    form.elements.category.value = entry.category || '';
    sections.replaceChildren();
    sources.replaceChildren();
    entry.sections.forEach(sectionField);
    entry.sources.forEach(sourceField);
    formStatus.textContent = `Editando revisión ${entry.revision}. Al guardar volverá a borrador para una nueva revisión.`;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    form.elements.title.focus();
  }

  async function changeStatus(entry, status) {
    let scheduled_at = null;
    if (status === 'approved') {
      const answer = window.prompt('Fecha y hora para exportar en Colombia (AAAA-MM-DD HH:MM). Deja vacío para aprobar de inmediato.', '');
      if (answer === null) return;
      if (answer.trim()) {
        const parsed = new Date(answer.trim().replace(' ', 'T') + '-05:00');
        if (Number.isNaN(parsed.getTime())) {
          toast('La fecha de programación no es válida.', true);
          return;
        }
        scheduled_at = parsed.toISOString();
      }
    }
    await api('editorial-status', 'POST', { id: entry.id, revision: entry.revision, status, scheduled_at });
    toast('Estado editorial actualizado.');
    await refreshList();
  }

  async function exportEntry(entry) {
    const { content } = await api('editorial-export', 'GET', null, { id: entry.id });
    const blob = new Blob([JSON.stringify(content, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = element('a');
    link.href = url;
    link.download = `${entry.slug}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Lectura aprobada descargada para revisión de la publicación.');
  }

  async function showHistory(entry) {
    const { revisions } = await api('editorial-history', 'GET', null, { id: entry.id });
    const body = slot.querySelector('#ouEditorialPreviewBody');
    body.replaceChildren(element('h3', `Historial de ${entry.title}`));
    for (const item of revisions) {
      const wrapper = element('div', undefined, 'ou-editorial-history-item');
      wrapper.append(element('b', `Revisión ${item.revision} · ${formatDate(item.recorded_at, true)}`));
      wrapper.append(element('p', `Estado guardado: ${statuses[item.snapshot.status] || item.snapshot.status}`));
      wrapper.append(button('Ver esta revisión', () => showPreview(item.snapshot)));
      body.append(wrapper);
    }
    if (!preview.open) preview.showModal();
  }

  function action(label, operation) {
    return button(label, async () => {
      try { await operation(); } catch (error) { toast(error.message || 'La operación no se pudo completar.', true); }
    }, 'ou-admin-btn-light ou-admin-btn-small');
  }

  async function refreshList() {
    if (busy) return;
    busy = true;
    listStatus.textContent = 'Cargando lecturas…';
    try {
      const data = await api('editorial', 'GET', null, { page: currentPage });
      lastTotal = data.total;
      list.replaceChildren();
      if (!data.entries.length) list.append(element('p', 'Todavía no hay lecturas en esta página.', 'ou-admin-empty'));
      for (const entry of data.entries) {
        const card = element('article', undefined, 'ou-admin-item');
        card.append(element('span', `${areas[entry.area]} · ${statuses[entry.status]} · Revisión ${entry.revision}`, 'ou-admin-tag'));
        card.append(element('h5', entry.title));
        if (entry.area === 'actualidad') card.append(element('small', `${newsCategories[entry.category] || 'Sin categoría'} · ${entry.author_name || 'Sin autoría'}`, 'ou-admin-muted'));
        card.append(element('p', entry.description, 'ou-admin-item-copy'));
        card.append(element('small', `Actualizado ${formatDate(entry.updated_at, true)}${entry.scheduled_at ? ` · Exportable desde ${formatDate(entry.scheduled_at, true)}` : ''}`, 'ou-admin-muted'));
        const actions = element('div', undefined, 'ou-admin-item-actions');
        actions.append(action('Editar', () => editEntry(entry.id)));
        actions.append(action('Historial', () => showHistory(entry)));
        if (entry.status === 'draft') actions.append(action('Enviar a revisión', () => changeStatus(entry, 'review')));
        if (entry.status === 'review') {
          actions.append(action('Devolver a borrador', () => changeStatus(entry, 'draft')));
          actions.append(action('Aprobar', () => changeStatus(entry, 'approved')));
        }
        if (entry.status === 'approved') {
          actions.append(action('Exportar JSON', () => exportEntry(entry)));
          actions.append(action('Archivar', () => changeStatus(entry, 'archived')));
        }
        if (entry.status === 'archived') actions.append(action('Reabrir', () => changeStatus(entry, 'draft')));
        card.append(actions);
        list.append(card);
      }
      slot.querySelector('#ouEditorialPage').textContent = `Página ${currentPage} de ${Math.max(1, Math.ceil(lastTotal / 25))}`;
      slot.querySelector('#ouEditorialPrevious').disabled = currentPage === 1;
      slot.querySelector('#ouEditorialNext').disabled = currentPage * 25 >= lastTotal;
      listStatus.textContent = `${lastTotal} lecturas en la cola editorial.`;
    } catch (error) {
      listStatus.textContent = error.message || 'No se pudo cargar el contenido editorial.';
    } finally { busy = false; }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    formStatus.textContent = 'Guardando…';
    try {
      const { entry } = await api('editorial-save', 'POST', readForm());
      form.dataset.id = entry.id;
      form.dataset.revision = entry.revision;
      formStatus.textContent = `Borrador guardado. Revisión ${entry.revision}.`;
      await refreshList();
    } catch (error) { formStatus.textContent = error.message || 'No se pudo guardar el borrador.'; }
    finally { submit.disabled = false; }
  });
  form.elements.area.addEventListener('change', updateNewsFields);
  slot.querySelector('#ouEditorialPreviewButton').addEventListener('click', () => {
    if (form.reportValidity()) showPreview(readForm());
  });
  slot.querySelector('#ouEditorialClose').addEventListener('click', () => preview.close());
  slot.querySelector('#ouEditorialReset').addEventListener('click', resetForm);
  slot.querySelector('#ouEditorialRefresh').addEventListener('click', refreshList);
  slot.querySelector('#ouAddEditorialSection').addEventListener('click', () => {
    if (sections.children.length < 12) sectionField();
  });
  slot.querySelector('#ouAddEditorialSource').addEventListener('click', () => {
    if (sources.children.length < 12) sourceField();
  });
  slot.querySelector('#ouEditorialPrevious').addEventListener('click', () => {
    if (currentPage > 1) { currentPage -= 1; refreshList(); }
  });
  slot.querySelector('#ouEditorialNext').addEventListener('click', () => {
    if (currentPage * 25 < lastTotal) { currentPage += 1; refreshList(); }
  });
  resetForm();
  refreshList();
}
