export const communityLibraryRoute = {
  path: '/biblioteca-comunidad.html',
  title: 'Materiales de la comunidad',
  description: 'Busca apuntes y recursos compartidos por la comunidad de OdontoUdeC por título, asignatura, semestre y tipo.'
};

export const communityLibraryHead = `<link rel="stylesheet" href="/assets/community-library.css">
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2" defer></script>
<script src="/assets/community-library.js" defer></script>`;

export const communityLibraryBody = `<header class="public-intro">
<h1>Materiales de la comunidad</h1>
<p>Consulta los enlaces académicos compartidos en OdontoUdeC. Filtra por asignatura, semestre y tipo de material.</p>
</header>
<div class="public-reading">
<p>Los recursos son aportes de la comunidad. Revisa la fuente y las condiciones de uso antes de descargar o compartir un archivo. Los materiales guardados en tu cuenta también se pueden organizar en <a href="/mi-espacio.html">Mi espacio</a>.</p>
</div>
<form id="community-library-filters" class="public-search" role="search" aria-label="Buscar materiales de la comunidad">
  <label>Título<input name="title" type="search" maxlength="80" placeholder="Busca por título"></label>
  <label>Asignatura<input name="subject" type="search" maxlength="80" placeholder="Ej. Anatomía"></label>
  <label>Semestre<select name="semester">
    <option value="">Todos</option>
    <option value="general">General</option>
    ${Array.from({ length: 10 }, (_, index) => `<option value="${index + 1}">${index + 1}.º semestre</option>`).join('')}
  </select></label>
  <label>Tipo<select name="type">
    <option value="">Todos</option>
    <option>Apuntes</option><option>Guía</option><option>Video</option>
    <option>Artículo</option><option>Libro</option><option>Otro</option>
  </select></label>
  <button type="submit">Buscar</button>
  <button type="reset">Limpiar filtros</button>
</form>
<p id="community-library-account">Puedes consultar el catálogo sin iniciar sesión. <a href="/#acceso">Accede a tu cuenta</a> para guardar materiales.</p>
<p id="community-library-status" role="status">Cargando materiales…</p>
<div id="community-library-results" class="community-library-results"></div>
<nav class="community-library-pages" aria-label="Páginas de materiales">
  <button type="button" id="community-library-prev" disabled>Anterior</button>
  <span id="community-library-page"></span>
  <button type="button" id="community-library-next" disabled>Siguiente</button>
</nav>
<noscript><p>Activa JavaScript para consultar los materiales comunitarios. También puedes explorar los <a href="/biblioteca.html">recursos seleccionados de la biblioteca</a>.</p></noscript>
<p><a href="/biblioteca.html">Recursos seleccionados y guías de investigación</a> · <a href="/politica-editorial.html">Reportar un recurso o solicitar una corrección</a></p>`;
