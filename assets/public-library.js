(() => {
  const form = document.querySelector('#library-filters');
  const list = document.querySelector('#library-resources');
  const status = document.querySelector('#library-status');
  const empty = document.querySelector('#library-empty');
  const storageNotice = document.querySelector('#library-storage');
  const storageKey = 'ou-biblioteca-guardados-v1';
  const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const resources = Array.from(list.querySelectorAll('[data-resource]'), row => ({
    row,
    id: row.dataset.resource,
    searchText: normalize(['h3', '[data-resource-description]', '[data-resource-meta]']
      .map(selector => row.querySelector(selector).textContent).join(' ')),
    saveButton: row.querySelector('[data-library-save]')
  }));
  const knownIds = new Set(resources.map(resource => resource.id));
  const saved = new Set();

  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(stored)) stored.filter(id => knownIds.has(id)).forEach(id => saved.add(id));
  } catch (_) {
    // The catalog continues to work when storage is disabled or invalid.
  }

  function render() {
    const filters = new FormData(form);
    const words = normalize(filters.get('q')).trim().split(/\s+/).filter(Boolean);
    const keys = ['topic', 'type', 'access', 'language'];
    let shown = 0;
    for (const { row, id, searchText, saveButton } of resources) {
      const isSaved = saved.has(id);
      const matches = keys.every(key => !filters.get(key) || row.dataset[key] === filters.get(key)) &&
        words.every(word => searchText.includes(word)) && (!filters.has('saved') || isSaved);
      row.hidden = !matches;
      saveButton.setAttribute('aria-pressed', String(isSaved));
      if (matches) shown += 1;
    }
    empty.hidden = shown !== 0;
    status.textContent = shown === 1 ? '1 recurso' : `${shown} recursos`;
  }

  for (const { id, saveButton } of resources) {
    saveButton.hidden = false;
    saveButton.addEventListener('click', () => {
      const removing = saved.delete(id);
      if (!removing) saved.add(id);
      storageNotice.hidden = false;
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved]));
        storageNotice.textContent = removing ? 'Recurso retirado de tus guardados.' : 'Recurso guardado en este navegador.';
      } catch (_) {
        storageNotice.textContent = 'El navegador no permitió guardar el cambio para la próxima visita.';
      }
      render();
      if (saveButton.closest('li').hidden) form.elements.saved.focus();
    });
  }

  form.addEventListener('input', render);
  form.addEventListener('reset', () => setTimeout(render, 0));
  form.addEventListener('submit', event => event.preventDefault());
  form.hidden = false;
  render();
})();
