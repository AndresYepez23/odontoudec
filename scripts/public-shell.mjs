export const origin = 'https://odontoudec.online';
export const crest = '/assets/download-removebg-preview%20(2).png';
export const navigation = [
  ['Inicio', '/'], ['Academia', '/academia.html'], ['Comunidad', '/comunidad.html'],
  ['Mi espacio', '/mi-espacio.html'], ['Universidad', '/universidad.html'],
  ['Cartagena', '/cartagena.html'], ['Actualidad', '/actualidad.html'],
  ['Oportunidades', '/oportunidades.html']
];

export const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export function navigationLinks(active = '', { mobile = false, currentKind = 'page' } = {}) {
  const compact = new Set(['/', '/academia.html', '/comunidad.html', '/mi-espacio.html']);
  return navigation.filter(([, path]) => !mobile || !compact.has(path)).map(([label, path]) => {
    const attributes = [
      path === active && `aria-current="${currentKind}"`,
      mobile && 'class="more-section-link"'
    ].filter(Boolean).join(' ');
    return `<a href="${path}"${attributes ? ` ${attributes}` : ''}>${label}</a>`;
  }).join('\n');
}

export function metadata({ path, title, description, robots, type = 'website' }) {
  const fullUrl = new URL(path, origin).href;
  return `<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${fullUrl}">
<meta name="robots" content="${escape(robots || 'index, follow')}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="OdontoUdeC">
<meta property="og:locale" content="es_CO">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${fullUrl}">
<meta property="og:image" content="${origin}${crest}">
<meta name="twitter:card" content="summary">`;
}

export function page({ path, title, description, body, crumbs = [], area, robots, type, head = '', mainClass = '' }) {
  const entries = [['Inicio', '/'], ...crumbs, [title, path]];
  const navLinks = navigationLinks(area || path, { currentKind: area && area !== path ? 'location' : 'page' });
  const breadcrumbData = JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: entries.map(([name, url], index) => ({
      '@type': 'ListItem', position: index + 1, name, item: new URL(url, origin).href
    }))
  }).replaceAll('<', '\\u003c');
  return `<!doctype html>
<html lang="es-CO">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#32105f">
<title>${escape(title)} | OdontoUdeC</title>
${metadata({ path, title, description, robots, type })}
<link rel="icon" href="/assets/pwa-icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/public-site.css">
${head}
<script type="application/ld+json">${breadcrumbData}</script>
</head>
<body class="public-site">
<a class="public-skip" href="#contenido">Saltar al contenido</a>
<header class="public-header">
  <div class="public-wrap public-header-row">
    <a class="public-brand" href="/"><img src="/assets/escudo-odontoudec-128.webp" width="42" height="42" alt="">OdontoUdeC</a>
    <a class="public-search-link" href="/buscar.html">Buscar</a>
    <nav class="public-nav" aria-label="Navegación principal">${navLinks}</nav>
    <details class="public-nav-mobile">
      <summary>Menú</summary>
      <nav aria-label="Navegación principal">${navLinks}</nav>
    </details>
  </div>
</header>
<main id="contenido" class="public-wrap ${escape(mainClass)}">
<nav class="public-crumbs" aria-label="Ruta de navegación">
  <ol>${entries.map(([label, url], index) => index === entries.length - 1
    ? `<li aria-current="page">${escape(label)}</li>`
    : `<li><a href="${escape(url)}">${escape(label)}</a></li>`).join('')}</ol>
</nav>
${body}
</main>
<footer class="public-footer">
<div class="public-wrap">
  <p>OdontoUdeC · Comunidad estudiantil independiente de la Universidad de Cartagena</p>
  <nav aria-label="Enlaces del sitio">
    <a href="/sobre-odontoudec.html">Sobre OdontoUdeC</a>
    <a href="/politica-editorial.html">Política editorial y contacto</a>
    <a href="/privacidad.html">Privacidad</a>
    <a href="/terminos.html">Términos</a>
  </nav>
</div>
</footer>
</body>
</html>
`;
}
