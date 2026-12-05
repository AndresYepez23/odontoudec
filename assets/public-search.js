(() => {
  const form = document.querySelector('form[role="search"]');
  const input = form.elements.q;
  const summary = document.querySelector('#search-summary');
  const results = document.querySelector('#search-results');
  const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

  input.value = (new URLSearchParams(location.search).get('q') || '').slice(0, 120);
  summary.textContent = 'Cargando el catálogo…';

  fetch('/assets/public-search-index.json')
    .then(response => {
      if (!response.ok) throw new Error('Catálogo no disponible');
      return response.json();
    })
    .then(routes => {
      const words = normalize(input.value).trim().split(/\s+/).filter(Boolean);
      const matches = routes.filter(route => {
        const content = normalize(`${route.title} ${route.description}`);
        return words.every(word => content.includes(word));
      });
      summary.textContent = matches.length === 1 ? '1 resultado' : `${matches.length} resultados`;
      if (!matches.length) {
        results.textContent = 'Prueba con otro tema, asignatura o herramienta.';
        return;
      }
      const list = document.createElement('ul');
      list.className = 'public-list';
      for (const match of matches) {
        const link = document.createElement('a');
        link.href = match.path;
        link.textContent = match.title;
        const heading = document.createElement('h2');
        heading.append(link);
        const description = document.createElement('p');
        description.textContent = match.description;
        const entry = document.createElement('li');
        entry.append(heading, description);
        list.append(entry);
      }
      results.replaceChildren(list);
    })
    .catch(() => {
      summary.textContent = 'El catálogo no está disponible en este momento.';
      const link = document.createElement('a');
      link.href = '/';
      link.textContent = 'Explorar desde la portada';
      results.replaceChildren(link);
    });
})();
