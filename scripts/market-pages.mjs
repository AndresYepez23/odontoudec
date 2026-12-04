import { page } from './public-shell.mjs';

export const marketRoute = {
  path: '/mercado.html',
  title: 'Mercado estudiantil',
  description: 'Instrumental, materiales, libros y artículos académicos publicados por estudiantes de OdontoUdeC.'
};
export const marketAdminRoute = {
  path: '/mercado-admin.html',
  title: 'Moderación del mercado',
  description: 'Revisión administrativa de anuncios y reportes del mercado estudiantil.'
};

export const marketMarkup = `<header class="public-intro">
<h1>Mercado estudiantil</h1>
<p>Explora artículos compartidos por estudiantes y contacta al vendedor mediante su perfil de OdontoUdeC.</p>
</header>
<p class="market-policy">Cada anuncio pasa por revisión antes de aparecer aquí. Se prohíben medicamentos regulados, instrumental contaminado, artículos robados y ofertas engañosas. No hay pagos dentro de OdontoUdeC.</p>
<section aria-labelledby="market-list-title">
<h2 id="market-list-title">Anuncios</h2>
<form id="market-filters" class="public-search" role="search" aria-label="Filtrar anuncios">
<label>Buscar por título<input type="search" name="search" maxlength="80"></label>
<label>Categoría<select name="category"><option value="">Todas</option><option value="instrumental">Instrumental</option><option value="materiales">Materiales</option><option value="uniformes">Uniformes</option><option value="libros">Libros</option><option value="academicos">Artículos académicos</option><option value="habitaciones">Habitaciones</option><option value="compartir-vivienda">Compartir vivienda</option><option value="servicios">Servicios permitidos</option></select></label>
<label>Precio máximo en COP<input type="number" name="maximum" min="0" max="999999999" step="1"></label>
<button type="submit">Buscar</button>
</form>
<p id="market-status" role="status">Cargando anuncios…</p>
<div id="market-list" class="market-list"></div>
<button id="market-more" type="button" class="market-button" hidden>Ver más anuncios</button>
</section>
<section id="market-personal" aria-labelledby="market-personal-title" hidden>
<h2 id="market-personal-title">Mis anuncios</h2>
<p id="market-my-status" role="status"></p>
<div id="market-my-list" class="market-list"></div>
<h3>Publicar un anuncio</h3>
<form id="market-create" class="market-form">
<label>Título<input name="title" maxlength="100" minlength="8" required></label>
<label>Categoría<select name="category" required><option value="">Selecciona una categoría</option><option value="instrumental">Instrumental</option><option value="materiales">Materiales</option><option value="uniformes">Uniformes</option><option value="libros">Libros</option><option value="academicos">Artículos académicos</option><option value="habitaciones">Habitaciones</option><option value="compartir-vivienda">Compartir vivienda</option><option value="servicios">Servicios permitidos</option></select></label>
<label>Precio en pesos colombianos<input name="price" type="number" min="0" max="999999999" step="1" required></label>
<label>Descripción<textarea name="description" minlength="20" maxlength="1200" rows="5" required></textarea></label>
<label>Fotografía opcional, JPEG o WebP de hasta 3 MB<input name="photo" type="file" accept="image/jpeg,image/webp"></label>
<p>Describe el estado real del artículo. Retira la foto si contiene documentos, información clínica o datos personales visibles. Se mostrará tu perfil público para facilitar el contacto.</p>
<button type="submit" class="market-button">Enviar a revisión</button>
<p id="market-create-status" role="status"></p>
</form>
</section>
<p id="market-login">Para publicar, guardar o reportar un anuncio, <a href="/#acceso">inicia sesión</a>.</p>
<dialog id="market-report-dialog" aria-labelledby="market-report-title">
<form id="market-report" class="market-form">
<h2 id="market-report-title">Reportar un anuncio</h2>
<label>Motivo<select name="reason" required><option value="">Selecciona un motivo</option><option value="prohibido">Artículo prohibido</option><option value="fraude">Posible fraude</option><option value="spam">Publicidad o spam</option><option value="informacion">Información incorrecta</option><option value="otro">Otro</option></select></label>
<label>Detalles opcionales<textarea name="details" maxlength="300" rows="3"></textarea></label>
<div class="market-actions"><button class="market-button" type="submit">Enviar reporte</button><button class="market-button secondary" type="button" id="market-report-cancel">Cancelar</button></div>
<p id="market-report-status" role="status"></p>
</form>
</dialog>`;

export const marketAdminMarkup = `<header class="public-intro"><h1>Moderación del mercado</h1><p>Revisa el contenido y las fotografías antes de publicar. Atiende los reportes sin revelar datos de estudiantes.</p></header>
<p id="market-admin-status" role="status">Comprobando permisos…</p>
<div id="market-admin-content" hidden>
<section aria-labelledby="market-pending-title"><h2 id="market-pending-title">Anuncios pendientes</h2><div id="market-pending-list" class="market-list"></div></section>
<section aria-labelledby="market-reports-title"><h2 id="market-reports-title">Reportes pendientes</h2><div id="market-reports-list" class="market-list"></div></section>
</div>`;

export const marketHead = '<link rel="stylesheet" href="/assets/market.css">\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2" defer></script>\n<script src="/assets/market.js" defer></script>';
export const marketAdminHead = '<link rel="stylesheet" href="/assets/market.css">\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2" defer></script>\n<script src="/assets/market-admin.js" defer></script>';

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(new URL('../mercado.html', import.meta.url), page({ ...marketRoute, body: marketMarkup, robots: 'noindex, follow', head: marketHead }));
  writeFileSync(new URL('../mercado-admin.html', import.meta.url), page({ ...marketAdminRoute, body: marketAdminMarkup, robots: 'noindex, follow', head: marketAdminHead }));
}
