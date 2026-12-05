(() => {
  'use strict';

  const form = document.querySelector('#community-library-filters');
  const results = document.querySelector('#community-library-results');
  const status = document.querySelector('#community-library-status');
  const account = document.querySelector('#community-library-account');
  const previous = document.querySelector('#community-library-prev');
  const next = document.querySelector('#community-library-next');
  const pageLabel = document.querySelector('#community-library-page');
  const pageSize = 20;
  const allowedTypes = new Set(['Apuntes', 'Guía', 'Video', 'Artículo', 'Libro', 'Otro']);
  const safeQuery = /^[\p{L}\p{N}\s.,-]{0,80}$/u;
  const supabase = window.supabase?.createClient(
    'https://jqbrheonqqsiijrprsqs.supabase.co',
    'sb_publishable_bXfNGlIlersAhrUNR99wlA_golwgRC8'
  );
  if (!supabase) {
    status.textContent = 'No se pudo cargar la biblioteca. Intenta de nuevo más tarde.';
    return;
  }

  let user = null;
  let currentPage = 0;
  let total = 0;
  let requestNumber = 0;
  let rows = [];
  let savedIds = new Map();
  let favoritesAvailable = false;

  function filters() {
    const values = new FormData(form);
    const title = values.get('title').trim();
    const subject = values.get('subject').trim();
    const semester = values.get('semester');
    const type = values.get('type');
    if (!safeQuery.test(title) || !safeQuery.test(subject)) {
      throw new Error('Usa letras y números para buscar por título o asignatura.');
    }
    if (semester && semester !== 'general' && !/^(10|[1-9])$/.test(semester)) {
      throw new Error('Selecciona un semestre válido.');
    }
    if (type && !allowedTypes.has(type)) {
      throw new Error('Selecciona un tipo de recurso válido.');
    }
    return { title, subject, semester, type };
  }

  function addText(parent, tag, text, className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  }

  function buttonFor(row, article) {
    if (!user || !favoritesAvailable) return;
    const button = addText(article, 'button', savedIds.has(String(row.id)) ? 'Quitar de guardados' : 'Guardar en Mi espacio');
    button.type = 'button';
    button.addEventListener('click', async () => {
      button.disabled = true;
      const resourceId = String(row.id);
      const signedInUser = user;
      try {
        if (savedIds.has(resourceId)) {
          const savedId = savedIds.get(resourceId);
          const { data, error } = await supabase.from('saved_resources')
            .delete().eq('id', savedId).eq('user_id', signedInUser.id).select('id');
          if (error || data?.length !== 1) throw error || new Error('No se confirmó el cambio.');
          if (user?.id === signedInUser.id) {
            savedIds.delete(resourceId);
            button.textContent = 'Guardar en Mi espacio';
            status.textContent = 'Recurso retirado de tus guardados.';
          }
        } else {
          const { data, error } = await supabase.from('saved_resources')
            .insert({ user_id: signedInUser.id, resource_id: resourceId })
            .select('id').single();
          if (error) throw error;
          if (!data?.id) throw new Error('No se confirmó el guardado.');
          if (user?.id === signedInUser.id) {
            savedIds.set(resourceId, data.id);
            button.textContent = 'Quitar de guardados';
            status.textContent = 'Recurso guardado en Mi espacio.';
          }
        }
      } catch (_) {
        status.textContent = 'No se pudo actualizar el recurso guardado. Revisa tu sesión e intenta de nuevo.';
      } finally {
        button.disabled = false;
      }
    });
  }

  function render() {
    results.replaceChildren();
    if (!rows.length) {
      addText(results, 'p', 'No se encontraron materiales con estos filtros.');
    }
    for (const row of rows) {
      const article = document.createElement('article');
      article.className = 'community-library-item';
      addText(article, 'h2', row.title || 'Recurso sin título');
      addText(article, 'p', [row.subject || 'Asignatura general',
        row.semester ? `Semestre ${row.semester}` : 'General', row.resource_type || 'Material']
        .join(' · '), 'community-library-meta');
      if (row.description) addText(article, 'p', row.description);
      try {
        const target = new URL(row.url);
        if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Enlace inválido');
        const link = addText(article, 'a', 'Abrir recurso ↗');
        link.href = target.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } catch (_) {
        addText(article, 'p', 'El enlace de este recurso necesita revisión.');
      }
      buttonFor(row, article);
      results.append(article);
    }
    const pages = Math.ceil(total / pageSize);
    pageLabel.textContent = pages ? `Página ${currentPage + 1} de ${pages} · ${total} materiales` :
      '0 materiales';
    previous.disabled = currentPage === 0;
    next.disabled = currentPage + 1 >= pages;
  }

  async function savedFor(pageRows, activeUser) {
    if (!activeUser || !pageRows.length) return new Map();
    const ids = pageRows.map(row => String(row.id));
    const { data, error } = await supabase.from('saved_resources').select('id,resource_id')
      .eq('user_id', activeUser.id).in('resource_id', ids);
    if (error) throw error;
    return new Map((data || []).map(saved => [String(saved.resource_id), saved.id]));
  }

  async function loadPage() {
    const request = ++requestNumber;
    let selected;
    try {
      selected = filters();
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    previous.disabled = true;
    next.disabled = true;
    status.textContent = 'Buscando materiales…';
    let query = supabase.from('academic_resources')
      .select('id,title,subject,description,url,resource_type,semester,created_at', { count: 'exact' });
    if (selected.title) query = query.ilike('title', `%${selected.title}%`);
    if (selected.subject) query = query.ilike('subject', `%${selected.subject}%`);
    if (selected.semester === 'general') query = query.is('semester', null);
    else if (selected.semester) query = query.eq('semester', Number(selected.semester));
    if (selected.type) query = query.eq('resource_type', selected.type);
    const { data, count, error } = await query.order('created_at', { ascending: false })
      .order('id', { ascending: false }).range(currentPage * pageSize, (currentPage + 1) * pageSize - 1);
    if (request !== requestNumber) return;
    if (error || count === null) {
      status.textContent = 'No se pudieron cargar los materiales. Intenta de nuevo.';
      return;
    }
    const pageRows = data || [];
    if (currentPage > 0 && !pageRows.length && count) {
      currentPage = Math.ceil(count / pageSize) - 1;
      loadPage();
      return;
    }
    const activeUser = user;
    let pageSaved = new Map();
    let savedError = false;
    try {
      pageSaved = await savedFor(pageRows, activeUser);
    } catch (_) {
      savedError = true;
    }
    if (request !== requestNumber || activeUser?.id !== user?.id) return;
    total = count;
    rows = pageRows;
    savedIds = pageSaved;
    favoritesAvailable = !savedError;
    render();
    status.textContent = savedError ? 'Se cargaron los materiales, pero no tus guardados. Recarga la página para intentar de nuevo.' :
      count === 1 ? '1 material encontrado.' : `${count} materiales encontrados.`;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    currentPage = 0;
    loadPage();
  });
  form.addEventListener('reset', () => {
    currentPage = 0;
    setTimeout(loadPage, 0);
  });
  previous.addEventListener('click', () => {
    if (currentPage > 0) {
      currentPage -= 1;
      loadPage();
    }
  });
  next.addEventListener('click', () => {
    if ((currentPage + 1) * pageSize < total) {
      currentPage += 1;
      loadPage();
    }
  });

  supabase.auth.onAuthStateChange((_event, session) => {
    const before = user?.id;
    user = session?.user || null;
    if (before === user?.id) return;
    savedIds = new Map();
    if (user) {
      account.textContent = 'Sesión activa. Puedes guardar materiales en Mi espacio.';
    } else {
      const link = document.createElement('a');
      link.href = '/#acceso';
      link.textContent = 'Accede a tu cuenta';
      account.replaceChildren('Puedes consultar el catálogo sin iniciar sesión. ', link,
        ' para guardar materiales.');
    }
    loadPage();
  });
  loadPage();
})();
