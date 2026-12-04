(() => {
  const status = document.getElementById('market-admin-status');
  if (!window.supabase?.createClient) {
    status.textContent = 'No se pudo cargar la conexión. Recarga la página.';
    return;
  }
  const db = window.supabase.createClient('https://jqbrheonqqsiijrprsqs.supabase.co',
    'sb_publishable_bXfNGlIlersAhrUNR99wlA_golwgRC8');
  const pendingList = document.getElementById('market-pending-list');
  const reportsList = document.getElementById('market-reports-list');
  const content = document.getElementById('market-admin-content');
  let admin = null;

  function node(tag, value, className) {
    const item = document.createElement(tag);
    if (value !== undefined) item.textContent = value;
    if (className) item.className = className;
    return item;
  }

  function action(label, handler) {
    const button = node('button', label, 'market-button secondary');
    button.type = 'button';
    button.addEventListener('click', async () => {
      button.disabled = true;
      try { await handler(); } finally { button.disabled = false; }
    });
    return button;
  }

  async function review(listing, state) {
    if (state === 'published' && !window.confirm('¿Revisaste el texto, la fotografía y la categoría de este anuncio?')) return;
    const { data, error } = await db.from('market_listings')
      .update({ status: state }).eq('id', listing.id).eq('status', 'pending').select('id,status').single();
    if (error || data?.status !== state) {
      status.textContent = 'No se pudo guardar la revisión del anuncio.';
      return;
    }
    status.textContent = state === 'published' ? 'Anuncio publicado.' : 'Anuncio rechazado.';
    await load();
  }

  async function resolve(report, listing, remove) {
    if (remove) {
      if (!window.confirm('¿Retirar el anuncio después de revisar el reporte?')) return;
      const result = await db.from('market_listings').update({ status: 'removed' })
        .eq('id', listing.id).select('id,status').single();
      if (result.error || result.data?.status !== 'removed') {
        status.textContent = 'No se pudo retirar el anuncio.';
        return;
      }
    }
    const { data, error } = await db.from('market_reports')
      .update({ resolved_at: new Date().toISOString(), resolved_by: admin.id })
      .eq('id', report.id).is('resolved_at', null).select('id,resolved_at').single();
    if (error || !data?.resolved_at) {
      status.textContent = 'El anuncio se actualizó, pero el reporte sigue pendiente. Vuelve a revisarlo.';
      await load();
      return;
    }
    status.textContent = remove ? 'Anuncio retirado y reporte atendido.' : 'Reporte atendido.';
    await load();
  }

  async function cardFor(listing, report) {
    const card = node('article', undefined, 'market-card');
    if (listing.image_path) {
      const { data } = await db.storage.from('market-photos').createSignedUrl(listing.image_path, 600);
      if (data?.signedUrl) {
        const image = node('img');
        image.src = data.signedUrl;
        image.alt = `Fotografía del anuncio ${listing.title}`;
        image.loading = 'lazy';
        card.append(image);
      }
    }
    card.append(node('h3', listing.title));
    card.append(node('p', listing.description));
    card.append(node('p', `${listing.category} · ${listing.price_cop.toLocaleString('es-CO')} COP · ${listing.status}`, 'market-meta'));
    const actions = node('div', undefined, 'market-actions');
    if (report) {
      card.append(node('p', `Reporte: ${report.reason}. ${report.details || ''}`));
      actions.append(action('Descartar reporte', () => resolve(report, listing, false)));
      if (listing.status === 'published') actions.append(action('Retirar anuncio', () => resolve(report, listing, true)));
    } else {
      actions.append(action('Aprobar', () => review(listing, 'published')));
      actions.append(action('Rechazar', () => review(listing, 'rejected')));
    }
    card.append(actions);
    return card;
  }

  async function load() {
    const [pending, reports] = await Promise.all([
      db.from('market_listings').select('id,title,description,category,price_cop,image_path,status')
        .eq('status', 'pending').order('created_at', { ascending: true }).limit(50),
      db.from('market_reports').select('id,listing_id,reason,details,created_at')
        .is('resolved_at', null).order('created_at', { ascending: true }).limit(50)
    ]);
    if (pending.error || reports.error) {
      status.textContent = 'No se pudieron cargar los anuncios o reportes. Comprueba la conexión y vuelve a intentar.';
      return;
    }
    const reportIds = [...new Set(reports.data.map(item => item.listing_id))];
    const listings = reportIds.length ? await db.from('market_listings')
      .select('id,title,description,category,price_cop,image_path,status').in('id', reportIds) : { data: [], error: null };
    if (listings.error) {
      status.textContent = 'No se pudieron cargar los anuncios reportados.';
      return;
    }
    const byId = new Map(listings.data.map(item => [item.id, item]));
    pendingList.replaceChildren(...await Promise.all(pending.data.map(item => cardFor(item))));
    reportsList.replaceChildren(...await Promise.all(reports.data
      .filter(item => byId.has(item.listing_id)).map(item => cardFor(byId.get(item.listing_id), item))));
    if (!pending.data.length) pendingList.append(node('p', 'No hay anuncios pendientes.'));
    if (!reports.data.length) reportsList.append(node('p', 'No hay reportes pendientes.'));
    status.textContent = `${pending.data.length} anuncios y ${reports.data.length} reportes pendientes de revisión.`;
  }

  async function initialize() {
    const { data: sessionData, error: sessionError } = await db.auth.getSession();
    admin = sessionData.session?.user || null;
    if (sessionError || !admin) {
      status.textContent = 'Inicia sesión con una cuenta administradora para revisar el mercado.';
      return;
    }
    const { data: allowed, error } = await db.rpc('is_admin');
    if (error || allowed !== true) {
      status.textContent = 'Tu cuenta no tiene permisos de moderación.';
      return;
    }
    content.hidden = false;
    await load();
    db.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        admin = null;
        content.hidden = true;
        status.textContent = 'La sesión se cerró.';
      }
    });
  }
  void initialize();
})();
