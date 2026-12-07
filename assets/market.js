(() => {
  const $ = id => document.getElementById(id);
  const status = $('market-status');
  if (!window.supabase?.createClient) {
    status.textContent = 'No se pudo cargar el mercado. Recarga la página e inténtalo de nuevo.';
    return;
  }
  const db = window.supabase.createClient('https://jqbrheonqqsiijrprsqs.supabase.co',
    'sb_publishable_bXfNGlIlersAhrUNR99wlA_golwgRC8');
  const currency = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  const categories = {
    instrumental: 'Instrumental', materiales: 'Materiales', uniformes: 'Uniformes', libros: 'Libros',
    academicos: 'Artículos académicos', habitaciones: 'Habitaciones',
    'compartir-vivienda': 'Compartir vivienda', servicios: 'Servicios permitidos'
  };
  const pageSize = 12;
  const filters = $('market-filters');
  const list = $('market-list');
  const more = $('market-more');
  const personal = $('market-personal');
  const ownList = $('market-my-list');
  const createForm = $('market-create');
  const reportDialog = $('market-report-dialog');
  const reportForm = $('market-report');
  let user = null;
  let offset = 0;
  let searchVersion = 0;
  let reportId = null;

  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };

  function button(label, action, className = 'market-button secondary') {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  async function signedPhoto(path) {
    if (!path) return null;
    const { data, error } = await db.storage.from('market-photos').createSignedUrl(path, 600);
    return error ? null : data.signedUrl;
  }

  async function renderListings(rows, host, owned = false) {
    const ids = [...new Set(rows.map(row => row.seller_id))];
    const profiles = ids.length ? await db.from('profiles')
      .select('id,display_name,profile_visibility').eq('profile_visibility', 'public').in('id', ids) : { data: [] };
    const byId = new Map((profiles.data || []).map(profile => [profile.id, profile]));
    const favorites = user && !owned && rows.length ? await db.from('market_favorites')
      .select('listing_id').eq('user_id', user.id).in('listing_id', rows.map(row => row.id)) : { data: [] };
    const saved = new Set((favorites.data || []).map(entry => entry.listing_id));
    const cards = await Promise.all(rows.map(async row => {
      const card = element('article', 'market-card');
      const photo = await signedPhoto(row.image_path);
      if (photo) {
        const image = document.createElement('img');
        image.src = photo;
        image.alt = `Fotografía del anuncio ${row.title}`;
        image.loading = 'lazy';
        card.append(image);
      }
      card.append(element('p', 'market-meta', `${categories[row.category] || row.category} · ${owned ? row.status : 'Disponible'}`));
      card.append(element('h3', '', row.title));
      card.append(element('p', 'market-price', currency.format(row.price_cop)));
      card.append(element('p', '', row.description));
      if (!owned) {
        const profile = byId.get(row.seller_id);
        card.append(element('p', 'market-meta', `Publicado por ${profile?.display_name || 'Estudiante'}`));
        const contact = element('a', 'market-button', 'Ver perfil y contactar');
        contact.href = `/estudiante.html?id=${encodeURIComponent(row.seller_id)}`;
        const actions = element('div', 'market-actions');
        actions.append(contact);
        if (user) {
          const favorite = button(saved.has(row.id) ? 'Quitar de guardados' : 'Guardar', async () => {
            favorite.disabled = true;
            const result = saved.has(row.id) ? await db.from('market_favorites')
              .delete().eq('user_id', user.id).eq('listing_id', row.id) : await db.from('market_favorites')
              .insert({ user_id: user.id, listing_id: row.id });
            favorite.disabled = false;
            if (result.error) {
              status.textContent = 'No se pudo actualizar el guardado. Inténtalo de nuevo.';
              return;
            }
            if (saved.has(row.id)) saved.delete(row.id);
            else saved.add(row.id);
            favorite.textContent = saved.has(row.id) ? 'Quitar de guardados' : 'Guardar';
            favorite.setAttribute('aria-pressed', String(saved.has(row.id)));
          });
          favorite.setAttribute('aria-pressed', String(saved.has(row.id)));
          actions.append(favorite);
          if (user.id !== row.seller_id) actions.append(button('Reportar', () => {
            reportId = row.id;
            reportForm.reset();
            $('market-report-status').textContent = '';
            reportDialog.showModal();
          }));
        }
        card.append(actions);
      } else {
        const actions = element('div', 'market-actions');
        if (row.status === 'published') actions.append(button('Marcar vendido', () => changeStatus(row, 'sold')));
        if (row.status === 'published' || row.status === 'pending') actions.append(button('Retirar', () => changeStatus(row, 'removed')));
        card.append(actions);
      }
      return card;
    }));
    host.append(...cards);
  }

  async function loadPublished(reset = true) {
    const version = ++searchVersion;
    if (reset) {
      offset = 0;
      list.replaceChildren();
      more.hidden = true;
    }
    status.textContent = 'Buscando anuncios…';
    const values = new FormData(filters);
    const query = String(values.get('search') || '').trim().replace(/[%_*(),]/g, '').slice(0, 80);
    const max = Number(values.get('maximum'));
    let request = db.from('market_listings')
      .select('id,seller_id,title,description,category,price_cop,status,image_path,created_at', { count: 'exact' })
      .eq('status', 'published').order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (query) request = request.ilike('title', `%${query}%`);
    if (values.get('category')) request = request.eq('category', values.get('category'));
    if (values.get('maximum') !== '' && Number.isSafeInteger(max) && max >= 0) request = request.lte('price_cop', max);
    const { data, error, count } = await request;
    if (version !== searchVersion) return;
    if (error) {
      status.textContent = error.code === '42P01' ? 'El mercado está en preparación. Vuelve a consultar más adelante.' :
        'No se pudieron cargar los anuncios. Comprueba tu conexión e inténtalo de nuevo.';
      return;
    }
    await renderListings(data || [], list);
    offset += data?.length || 0;
    more.hidden = offset >= (count || 0);
    status.textContent = count === 1 ? '1 anuncio disponible' : `${count || 0} anuncios disponibles`;
  }

  async function loadOwn() {
    if (!user) return;
    const response = await db.from('market_listings')
      .select('id,seller_id,title,description,category,price_cop,status,image_path,created_at')
      .eq('seller_id', user.id).order('created_at', { ascending: false }).limit(30);
    ownList.replaceChildren();
    if (response.error) {
      $('market-my-status').textContent = 'No se pudieron cargar tus anuncios.';
      return;
    }
    $('market-my-status').textContent = response.data.length === 1 ? '1 anuncio' : `${response.data.length} anuncios`;
    await renderListings(response.data, ownList, true);
  }

  async function changeStatus(row, target) {
    if (!user) return;
    const response = await db.from('market_listings').update({ status: target })
      .eq('id', row.id).eq('seller_id', user.id).select('id,status').single();
    if (response.error || response.data?.status !== target) {
      $('market-my-status').textContent = 'No se pudo actualizar el anuncio.';
      return;
    }
    await Promise.all([loadOwn(), loadPublished()]);
  }

  async function processPhoto(file) {
    if (!['image/jpeg', 'image/webp'].includes(file.type) || file.size > 3145728 || file.size === 0) {
      throw new Error('Elige una fotografía JPEG o WebP de hasta 3 MB.');
    }
    const bitmap = await createImageBitmap(file);
    if (!bitmap.width || !bitmap.height || bitmap.width > 10000 || bitmap.height > 10000) {
      bitmap.close();
      throw new Error('La fotografía tiene dimensiones no admitidas.');
    }
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', .82));
    if (!blob || blob.size > 3145728) throw new Error('No se pudo preparar la fotografía. Prueba con otra imagen.');
    return blob;
  }

  createForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!user) return;
    const submit = createForm.querySelector('[type=submit]');
    const message = $('market-create-status');
    const values = new FormData(createForm);
    const title = String(values.get('title') || '').trim();
    const description = String(values.get('description') || '').trim();
    const category = String(values.get('category') || '');
    const price = Number(values.get('price'));
    if (title.length < 8 || title.length > 100 || description.length < 20 || description.length > 1200 ||
        !Object.hasOwn(categories, category) || !Number.isSafeInteger(price) || price < 0 || price > 999999999) {
      message.textContent = 'Revisa el título, la categoría, el precio y la descripción.';
      return;
    }
    submit.disabled = true;
    message.textContent = 'Preparando el anuncio…';
    try {
      const file = createForm.elements.photo.files[0];
      const photo = file ? await processPhoto(file) : null;
      const { data, error } = await db.from('market_listings')
        .insert({ seller_id: user.id, title, description, category, price_cop: price })
        .select('id,status').single();
      if (error || data?.status !== 'pending') throw new Error('No se pudo registrar el anuncio. Comprueba tu perfil público o inténtalo más tarde.');
      if (photo) {
        const path = `${user.id}/${data.id}/${crypto.randomUUID()}.webp`;
        const assigned = await db.from('market_listings').update({ image_path: path })
          .eq('id', data.id).eq('seller_id', user.id).select('id,image_path').single();
        if (assigned.error || assigned.data?.image_path !== path) {
          message.textContent = 'El anuncio quedó pendiente, pero no se pudo asociar la fotografía. Puedes retirar el anuncio desde tu lista.';
          await loadOwn();
          return;
        }
        const uploaded = await db.storage.from('market-photos').upload(path, photo, { contentType: 'image/webp', upsert: false });
        if (uploaded.error) {
          message.textContent = 'El anuncio quedó pendiente sin fotografía. Puedes retirarlo desde tu lista.';
          await loadOwn();
          return;
        }
      }
      createForm.reset();
      message.textContent = `Anuncio ${data.id} registrado y pendiente de revisión.`;
      await loadOwn();
    } catch (error) {
      message.textContent = error?.message || 'No se pudo registrar el anuncio.';
    } finally {
      submit.disabled = false;
    }
  });

  reportForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!user || !reportId) return;
    const submit = reportForm.querySelector('[type=submit]');
    const reason = reportForm.elements.reason.value;
    const details = reportForm.elements.details.value.trim();
    if (!['prohibido', 'fraude', 'spam', 'informacion', 'otro'].includes(reason) || details.length > 300) return;
    submit.disabled = true;
    const { error } = await db.from('market_reports').insert({ listing_id: reportId,
      reporter_id: user.id, reason, details });
    submit.disabled = false;
    $('market-report-status').textContent = error ? (error.code === '23505' ?
      'Ya reportaste este anuncio.' : 'No se pudo enviar el reporte.') : 'Reporte registrado para revisión.';
    if (!error) setTimeout(() => reportDialog.close(), 1000);
  });
  $('market-report-cancel').addEventListener('click', () => reportDialog.close());
  filters.addEventListener('submit', event => { event.preventDefault(); void loadPublished(); });
  more.addEventListener('click', () => { more.disabled = true; loadPublished(false).finally(() => { more.disabled = false; }); });

  async function initialize() {
    await loadPublished();
    const { data } = await db.auth.getSession();
    user = data.session?.user || null;
    personal.hidden = !user;
    $('market-login').hidden = Boolean(user);
    if (user) await Promise.all([loadOwn(), loadPublished()]);
    db.auth.onAuthStateChange((event, session) => {
      const next = session?.user || null;
      if (next?.id === user?.id) return;
      user = next;
      personal.hidden = !user;
      $('market-login').hidden = Boolean(user);
      ownList.replaceChildren();
      if (user) void loadOwn();
      void loadPublished();
    });
  }
  void initialize();
})();
