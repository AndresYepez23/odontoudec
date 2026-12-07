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
    if (collections.length >= 1000) {
      storageNotice.hidden = false;
      storageNotice.textContent = 'Alcanzaste el límite de 1000 colecciones.';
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

  document.querySelector('#library-export').addEventListener('click', () => {
    const backup = {
      kind: 'odontoudec-library', version: 1,
      saved: [...saved].sort(),
      collections: collections.map(name => ({ name, resources: Object.entries(assignments)
        .filter(([id, assigned]) => saved.has(id) && assigned === name).map(([id]) => id).sort() }))
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2) + '\n'], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'odontoudec-biblioteca.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    storageNotice.hidden = false;
    storageNotice.textContent = 'Respaldo descargado. Guárdalo en un lugar privado.';
  });

  document.querySelector('#library-import').addEventListener('change', async event => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    storageNotice.hidden = false;
    try {
      if (file.size > 262144) throw new Error('El archivo supera 256 KiB.');
      const backup = JSON.parse(await file.text());
      if (backup?.kind !== 'odontoudec-library' || backup.version !== 1 ||
        !Array.isArray(backup.saved) || !Array.isArray(backup.collections) ||
        backup.saved.length > knownIds.size || backup.collections.length > 1000 ||
        backup.saved.some(id => typeof id !== 'string') ||
        backup.collections.some(group => !group || typeof group.name !== 'string' ||
          !group.name.length || group.name.length > 40 || group.name.trim() !== group.name ||
          !Array.isArray(group.resources) || group.resources.length > knownIds.size ||
          group.resources.some(id => typeof id !== 'string'))) throw new Error('Formato de respaldo inválido.');
      const importedSaved = new Set(backup.saved.filter(id => knownIds.has(id)));
      const names = new Set();
      const importedGroups = [];
      for (const group of backup.collections) {
        const key = group.name.toLocaleLowerCase('es');
        if (names.has(key)) throw new Error('El respaldo contiene colecciones repetidas.');
        names.add(key);
        if (group.resources.some(id => !backup.saved.includes(id))) throw new Error('El respaldo tiene asignaciones sin recurso guardado.');
        importedGroups.push({ name: group.name, resources: group.resources.filter(id => knownIds.has(id)) });
      }
      const newCount = importedGroups.filter(group => !collections.some(existing =>
        existing.toLocaleLowerCase('es') === group.name.toLocaleLowerCase('es'))).length;
      if (collections.length + newCount > 1000) throw new Error('La importación superaría el límite de 1000 colecciones.');
      const priorNames = [...collections];
      const priorAssignments = { ...assignments };
      const priorSaved = new Set(saved);
      for (const id of importedSaved) saved.add(id);
      let importedCollections = 0;
      for (const group of importedGroups) {
        let name = collections.find(existing => existing.toLocaleLowerCase('es') === group.name.toLocaleLowerCase('es'));
        if (!name) {
          name = group.name;
          collections.push(name);
          importedCollections++;
        }
        for (const id of group.resources) if (!assignments[id]) assignments[id] = name;
      }
      if (!persist()) {
        saved.clear(); priorSaved.forEach(id => saved.add(id));
        collections.splice(0, collections.length, ...priorNames);
        for (const id of Object.keys(assignments)) delete assignments[id];
        Object.assign(assignments, priorAssignments);
        throw new Error('El navegador no permitió guardar el respaldo importado.');
      }
      renderCollections(); render();
      storageNotice.textContent = `Respaldo importado: ${importedSaved.size} recursos reconocidos y ${importedCollections} colecciones nuevas. Se conservaron tus guardados actuales.`;
    } catch (error) {
      storageNotice.textContent = error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message;
    } finally {
      input.value = '';
    }
  });

  form.addEventListener('input', render);
  form.addEventListener('reset', () => setTimeout(render, 0));
  form.addEventListener('submit', event => event.preventDefault());
  form.hidden = false;
  collectionPanel.hidden = false;
  renderCollections();
  render();
})();
