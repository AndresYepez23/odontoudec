(() => {
  const form = document.querySelector('#library-filters');
  const list = document.querySelector('#library-resources');
  const status = document.querySelector('#library-status');
  const empty = document.querySelector('#library-empty');
  const storageNotice = document.querySelector('#library-storage');
  const storageKey = 'ou-biblioteca-guardados-v1';
  const collectionKey = 'ou-biblioteca-colecciones-v1';
  const collectionPanel = document.querySelector('#library-collections');
  const collectionForm = document.querySelector('#library-collection-create');
  const collectionList = document.querySelector('#library-collection-list');
  const collectionFilter = form.elements.collection;
  const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const resources = Array.from(list.querySelectorAll('[data-resource]'), row => ({
    row,
    id: row.dataset.resource,
    searchText: normalize(['h3', '[data-resource-description]', '[data-resource-meta]']
      .map(selector => row.querySelector(selector).textContent).join(' ')),
    saveButton: row.querySelector('[data-library-save]'),
    assign: row.querySelector('[data-library-assign]')
  }));
  const knownIds = new Set(resources.map(resource => resource.id));
  const saved = new Set();
  const collections = [];
  const assignments = {};

  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(stored)) stored.filter(id => knownIds.has(id)).forEach(id => saved.add(id));
  } catch (_) {
    // The catalog continues to work when storage is disabled or invalid.
  }
  try {
    const stored = JSON.parse(localStorage.getItem(collectionKey) || '{}');
    if (Array.isArray(stored.names)) {
      for (const name of stored.names) {
        if (typeof name === 'string' && name.trim() === name && name.length <= 40 &&
          name.length && !collections.some(other => other.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'))) collections.push(name);
      }
    }
    if (stored.assignments && typeof stored.assignments === 'object' && !Array.isArray(stored.assignments)) {
      for (const [id, name] of Object.entries(stored.assignments)) {
        if (knownIds.has(id) && saved.has(id) && collections.includes(name)) assignments[id] = name;
      }
    }
  } catch (_) {
    // An unreadable collection state must not block the public catalog.
  }

  function persist() {
    storageNotice.hidden = false;
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]));
      localStorage.setItem(collectionKey, JSON.stringify({ names: collections, assignments }));
      return true;
    } catch (_) {
      storageNotice.textContent = 'El navegador no permitió conservar el cambio para la próxima visita.';
      return false;
    }
  }

  function collectionOptions(select, value, firstLabel) {
    select.replaceChildren();
    select.add(new Option(firstLabel, ''));
    for (const name of collections) select.add(new Option(name, name));
    select.value = collections.includes(value) ? value : '';
  }

  function renderCollections() {
    collectionOptions(collectionFilter, collectionFilter.value, 'Todas las colecciones');
    for (const { assign, id } of resources) collectionOptions(assign, assignments[id], 'Sin colección');
    collectionList.replaceChildren();
    for (const name of collections) {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${name} · ${Object.values(assignments).filter(value => value === name).length} recursos`;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Eliminar';
      button.setAttribute('aria-label', `Eliminar colección ${name}`);
      button.addEventListener('click', () => {
        collections.splice(collections.indexOf(name), 1);
        for (const [id, assigned] of Object.entries(assignments)) if (assigned === name) delete assignments[id];
        renderCollections();
        render();
        if (persist()) storageNotice.textContent = `Colección ${name} eliminada. Los recursos siguen guardados.`;
        collectionForm.elements.name.focus();
      });
      item.append(label, button);
      collectionList.append(item);
    }
  }

  function render() {
    const filters = new FormData(form);
    const words = normalize(filters.get('q')).trim().split(/\s+/).filter(Boolean);
    const keys = ['topic', 'type', 'access', 'language'];
    let shown = 0;
    for (const { row, id, searchText, saveButton, assign } of resources) {
      const isSaved = saved.has(id);
      const matches = keys.every(key => !filters.get(key) || row.dataset[key] === filters.get(key)) &&
        words.every(word => searchText.includes(word)) && (!filters.has('saved') || isSaved) &&
        (!filters.get('collection') || assignments[id] === filters.get('collection'));
      row.hidden = !matches;
      saveButton.setAttribute('aria-pressed', String(isSaved));
      saveButton.textContent = isSaved ? 'Guardado' : 'Guardar';
      assign.closest('label').hidden = !isSaved;
      if (matches) shown += 1;
    }
    empty.hidden = shown !== 0;
    status.textContent = shown === 1 ? '1 recurso' : `${shown} recursos`;
  }

  for (const { id, saveButton, assign } of resources) {
    saveButton.hidden = false;
    saveButton.addEventListener('click', () => {
      const removing = saved.delete(id);
      if (removing) delete assignments[id];
      else saved.add(id);
      if (persist()) storageNotice.textContent = removing ? 'Recurso retirado de tus guardados.' : 'Recurso guardado en este navegador.';
      renderCollections();
      render();
      if (saveButton.closest('li').hidden) {
        const activeCollection = new FormData(form).get('collection');
        (activeCollection ? collectionFilter : form.elements.saved).focus();
      }
    });
    assign.addEventListener('change', () => {
      if (assign.value) assignments[id] = assign.value;
      else delete assignments[id];
      if (persist()) storageNotice.textContent = assign.value ? `Recurso asignado a ${assign.value}.` : 'Recurso retirado de la colección.';
      renderCollections();
      render();
      if (assign.closest('li').hidden) collectionFilter.focus();
    });
  }

  collectionForm.addEventListener('submit', event => {
    event.preventDefault();
    const name = collectionForm.elements.name.value.trim().replace(/\s+/g, ' ');
    if (!name || name.length > 40) {
      storageNotice.hidden = false;
      storageNotice.textContent = 'Usa un nombre de 1 a 40 caracteres.';
      return;
    }
    if (collections.some(other => other.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'))) {
      storageNotice.hidden = false;
      storageNotice.textContent = 'Ya existe una colección con ese nombre.';
      return;
    }
    collections.push(name);
    collectionForm.reset();
    renderCollections();
    if (persist()) storageNotice.textContent = `Colección ${name} creada. Asigna un recurso guardado desde su ficha.`;
  });

  form.addEventListener('input', render);
  form.addEventListener('reset', () => setTimeout(render, 0));
  form.addEventListener('submit', event => event.preventDefault());
  form.hidden = false;
  collectionPanel.hidden = false;
  renderCollections();
  render();
})();
