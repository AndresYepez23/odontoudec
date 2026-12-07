import assert from 'node:assert/strict';
import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { escape, navigationLinks, origin, page } from './public-shell.mjs';
import { toolingRoutes } from './generate-herramientas.mjs';
import { libraryMarkup, libraryRoute } from './public-library.mjs';
import { opportunityHead, opportunityMarkup } from './public-opportunities.mjs';
import { communityLibraryBody, communityLibraryHead, communityLibraryRoute } from './community-library.mjs';
import { marketRoute, marketMarkup, marketHead, marketAdminRoute, marketAdminMarkup, marketAdminHead } from './market-pages.mjs';
import { guideGroups } from './public-guide-groups.mjs';
import { guidePractice } from './public-guide-practice.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const disk = path => path === '/' ? 'index.html' : path.endsWith('/') ? `${path.slice(1)}index.html` : path.slice(1);
const check = process.argv.includes('--check');
const planned = new Map();
const removed = [];

function output(path, text) {
  const target = new URL(path, root);
  if (check) assert.equal(readFileSync(target, 'utf8'), text, `${path} está desactualizado`);
  else planned.set(path, text);
}

const areas = {
  universidad: ['Universidad de Cartagena', 'Guías para entender la oferta académica, preparar trámites y encontrar los servicios de la Universidad de Cartagena.'],
  cartagena: ['Vida estudiantil en Cartagena', 'Organiza tus desplazamientos, presupuesto y vida universitaria en Cartagena con fuentes que puedes consultar directamente.'],
  odontologia: ['Guías de odontología', 'Temas de estudio y recursos para complementar lo que aprendes en la Academia de OdontoUdeC.'],
  oportunidades: ['Oportunidades para estudiantes', 'Consulta becas, prácticas, formación y convocatorias con sus fuentes, fechas verificadas y guías de postulación.'],
  pacientes: ['Salud oral para pacientes', 'Información educativa para preparar una consulta odontológica y entender conceptos de salud oral.'],
  comunidad: ['Comunidad estudiantil', 'Participa con cuidado en grupos de estudio, recursos y conversaciones de OdontoUdeC.'],
  biblioteca: [libraryRoute.title, libraryRoute.description],
  actualidad: ['Actualidad universitaria', 'Canales para consultar avisos de la Universidad de Cartagena y novedades que afectan la vida estudiantil.']
};
const newsCategories = {
  universidad: 'Universidad de Cartagena', cartagena: 'Cartagena', educacion: 'Educación',
  odontologia: 'Odontología', salud: 'Salud', investigacion: 'Investigación',
  tecnologia: 'Tecnología', movilidad: 'Movilidad', eventos: 'Eventos', oportunidades: 'Oportunidades'
};
const areaPath = area => `/${area}.html`;
const routes = [];
const generated = new Set();

function add(route, body, options = {}) {
  assert(!generated.has(route.path), `Ruta duplicada: ${route.path}`);
  generated.add(route.path);
  const html = page({ ...route, ...options, body });
  output(disk(route.path), html.replace('<!doctype html>', '<!doctype html>\n<!-- Generado por scripts/generate-public-site.mjs -->'));
  if (!options.robots?.includes('noindex')) routes.push(route);
}

const areaIcon = (area, className) => `<svg class="${className}" aria-hidden="true" viewBox="0 0 128 128"><use href="/assets/public-editorial-icons.svg#${area}"></use></svg>`;
const landingPhotos = {
  universidad: {
    path: '/assets/editorial/universidad-cartagena.webp', width: 800, height: 600,
    alt: 'Patio arbolado y galerías del claustro de la Universidad de Cartagena',
    author: 'María Cristina Garzón Cifuentes',
    source: 'https://commons.wikimedia.org/wiki/File:UNIVERSIDAD_DE_CARTAGENA.JPG'
  },
  cartagena: {
    path: '/assets/editorial/torre-reloj-cartagena.webp', width: 800, height: 600,
    alt: 'Torre del Reloj y entrada a la ciudad amurallada de Cartagena de Indias',
    author: 'Jestrada17',
    source: 'https://commons.wikimedia.org/wiki/File:Torre_del_Reloj_-_Cartagena_de_Indias.jpg'
  }
};
const intro = (title, description, area, kind, photo) => area ? `<header class="public-intro public-intro-illustrated${photo ? ' public-intro-photo' : ''}">
<div class="public-hero-copy">
${kind ? `<span class="public-eyebrow">${escape(kind)}</span>` : ''}
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
</div>
${photo ? `<figure class="public-hero-photo">
<img src="${escape(photo.path)}" width="${photo.width}" height="${photo.height}" alt="${escape(photo.alt)}">
<figcaption><a href="${escape(photo.source)}">Foto de ${escape(photo.author)}</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> · Redimensionada y convertida a WebP</figcaption>
</figure>` : `<div class="public-hero-illustration">${areaIcon(area, 'public-hero-icon')}</div>`}
</header>` : `<header class="public-intro">
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
</header>`;
const list = (items, heading = 'h2') => `<ul class="public-list">${items.map(item =>
  `<li><${heading}><a href="${escape(item.path)}">${escape(item.title)}</a></${heading}><p>${escape(item.description)}</p></li>`
).join('\n')}</ul>`;
const jumps = (sections, label) => `<nav class="public-jumps" aria-label="${escape(label)}"><ul>${sections
  .map(({ id, title }) => `<li><a href="#${escape(id)}">${escape(title)}</a></li>`).join('')}</ul></nav>`;
const landingSection = ({ id, title, description, items }) => `<section class="public-topic" aria-labelledby="${id}">
<h2 id="${id}">${escape(title)}</h2>
${description ? `<p>${escape(description)}</p>` : ''}
${list(items, 'h3')}
</section>`;

function groupedLandings(area, items) {
  const remaining = new Map(items.filter(item => item.slug).map(item => [item.slug, item]));
  const sections = guideGroups[area].map(({ id, title, description, slugs }) => ({
    id, title, description, items: slugs.map(slug => {
      const guide = remaining.get(slug);
      assert(guide, `Guía fuera de área o repetida en ${id}: ${slug}`);
      remaining.delete(slug);
      return guide;
    })
  }));
  if (remaining.size) sections.push({ id: 'otras-guias', title: 'Otras guías', items: [...remaining.values()] });
  const resources = items.filter(item => !item.slug);
  if (resources.length) sections.push({ id: 'recursos', title: 'Recursos para seguir estudiando', items: resources });
  return jumps(sections, 'Temas de la sección') + sections.map(landingSection).join('\n');
}

const guides = [];
for (const file of readdirSync(new URL('content/', root)).filter(file => file.endsWith('.json')).sort()) {
  for (const item of JSON.parse(read(`content/${file}`))) {
    if (item.draft === true) continue;
    const { slug, area, title, description, sections, sources, reviewedAt } = item;
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug), `Identificador inválido: ${slug}`);
    assert(Object.hasOwn(areas, area), `Área desconocida: ${area}`);
    assert(title?.trim() && description?.trim() && sections?.length >= 2 && sources?.length, `Guía incompleta: ${slug}`);
    assert(/^\d{4}-\d{2}-\d{2}$/.test(reviewedAt) && Number.isFinite(Date.parse(reviewedAt)), `Fecha inválida: ${slug}`);
    assert(sections.every(section => section.title?.trim() && section.paragraphs?.length && section.paragraphs.every(p => p.trim())),
      `Sección vacía: ${slug}`);
    const words = sections.flatMap(section => section.paragraphs).join(' ').match(/[\p{L}\p{N}]+/gu)?.length || 0;
    assert(words >= 200, `Guía demasiado breve (${words} palabras): ${slug}`);
    assert(sources.every(source => source.label?.trim() && new URL(source.url).protocol === 'https:'), `Fuente inválida: ${slug}`);
    assert(new Set(sources.map(source => source.url)).size === sources.length, `Fuentes repetidas: ${slug}`);
    assert(Array.isArray(item.related) && item.related.length >= 1 && item.related.length <= 3,
      `La guía necesita lecturas relacionadas curadas: ${slug}`);
    if (area === 'actualidad') {
      assert(typeof item.authorName === 'string' && item.authorName.trim().length >= 4 && item.authorName.length <= 100,
        `La noticia necesita autoría real: ${slug}`);
      assert(Object.hasOwn(newsCategories, item.category), `Categoría de noticia inválida: ${slug}`);
    }
    const path = `/lectura-${slug}.html`;
    guides.push({ ...item, path });
  }
}

const existing = [
  ['/', 'Inicio de OdontoUdeC', 'Agenda, recursos académicos, herramientas y enlaces de la comunidad estudiantil.'],
  ['/academia.html', 'Academia interactiva', 'Explora el pensum de Odontología, el atlas dental, el microscopio virtual y la trivia.'],
  ['/literatura-cientifica.html', 'Literatura científica', 'Busca literatura científica odontológica y biomédica desde OdontoUdeC.'],
  ['/laboratorio-ia.html', 'Laboratorio IA', 'Explora el asistente y las herramientas de inteligencia artificial de la comunidad.'],
  ['/privacidad.html', 'Política de privacidad', 'Tratamiento de datos personales y preferencias de privacidad en OdontoUdeC.'],
  ['/terminos.html', 'Términos de uso', 'Condiciones de participación y uso de los recursos de OdontoUdeC.'],
  ['/guias/', 'Guías de odontología en Cartagena', 'Colección de guías previas sobre estudio y recursos odontológicos en Cartagena.']
].map(([path, title, description]) => ({ path, title, description }));
routes.push(...existing);

const supplemental = {
  odontologia: [...existing.slice(1, 4), libraryRoute, existing.at(-1)],
  universidad: [
    { path: '/#agenda', title: 'Calendario de la comunidad', description: 'Agenda compartida por estudiantes. Confirma las fechas con la dependencia o asignatura correspondiente.' },
    libraryRoute
  ],
  actualidad: [
    { path: '/#anuncios', title: 'Avisos de OdontoUdeC', description: 'Consulta los avisos publicados en la portada de la comunidad.' },
    { path: '/#agenda', title: 'Agenda académica', description: 'Revisa el calendario que comparte la comunidad estudiantil.' },
    { path: 'https://www.unicartagena.edu.co/', title: 'Universidad de Cartagena', description: 'Consulta el portal oficial de la Universidad para verificar anuncios y comunicados.' },
    { path: 'https://www.cartagena.gov.co/', title: 'Alcaldía de Cartagena', description: 'Consulta los canales distritales para novedades de la ciudad.' }
  ],
  comunidad: [
    { path: '/grupos-estudio.html', title: 'Grupos de estudio', description: 'Encuentra o crea un grupo con tu cuenta y acuerda objetivos y reglas de participación.' },
    { path: '/mensajes.html', title: 'Mensajes privados', description: 'Continúa conversaciones de tu cuenta sin publicar información personal en espacios abiertos.' },
    { path: '/biblioteca-comunidad.html', title: 'Recursos de la comunidad', description: 'Consulta aportes ya publicados y guarda recursos en tu cuenta cuando tengas sesión.' },
    { path: '/#comunidad', title: 'Espacio comunitario en la portada', description: 'Accede a los módulos de participación existentes desde la página de inicio.' }
  ]
};

for (const [area, [title, description]] of Object.entries(areas)) {
  const items = [...guides.filter(guide => guide.area === area), ...(supplemental[area] || [])];
  const landingClass = `public-landing public-area-${area}`;
  if (area === 'biblioteca') {
    const resources = JSON.parse(read('content/biblioteca/recursos.json'));
    const sections = [
      { id: 'recursos-titulo', title: 'Recursos seleccionados' },
      { id: 'biblioteca-guias', title: 'Guías para investigar' },
      { id: 'biblioteca-comunidad', title: 'Materiales de la comunidad' }
    ];
    add(libraryRoute, intro(title, description, area) + jumps(sections, 'En la biblioteca') + libraryMarkup(resources, items), {
      head: '<link rel="stylesheet" href="/assets/public-library.css">\n<script src="/assets/public-library.js" defer></script>',
      mainClass: landingClass
    });
    continue;
  }
  if (area === 'oportunidades') {
    const guidesSection = { id: 'guias-postulacion', title: 'Guías para postularte', items };
    add({ path: areaPath(area), title, description },
      intro(title, description, area) + jumps([
        { id: 'oportunidades-catalogo', title: 'Convocatorias y canales' }, guidesSection
      ], 'Explorar oportunidades') + opportunityMarkup() + landingSection(guidesSection),
      { head: opportunityHead, mainClass: landingClass });
    continue;
  }
  if (area === 'actualidad') {
    const published = guides.filter(guide => guide.area === area);
    const byCategory = Object.entries(newsCategories).map(([key, label]) => {
      const entries = published.filter(guide => guide.category === key);
      return entries.length ? `<section><h3>${escape(label)}</h3>${list(entries, 'h4')}</section>` : '';
    }).join('');
    add({ path: areaPath(area), title, description }, intro(title, description, area) +
      (published.length ? `<h2>Noticias publicadas</h2>${byCategory}` : '<p>Las noticias están en revisión editorial. Consulta los canales oficiales para información reciente.</p>') +
      `<section class="public-reading" aria-labelledby="verificar-aviso">
<h2 id="verificar-aviso">Cómo comprobar un aviso antes de actuar</h2>
<ol>
<li>Abre el enlace original de la dependencia que publica el aviso y confirma que la página o el documento sea oficial.</li>
<li>Revisa la fecha de publicación, la fecha límite y a qué programa, sede o grupo se dirige. Un aviso anterior puede haber sido reemplazado.</li>
<li>Comprueba requisitos, documentos y forma de inscripción en el texto completo. Si un enlace compartido en redes no abre, busca el anuncio en el portal de la entidad.</li>
</ol>
<p>Para fechas de clases y evaluaciones, contrasta la información con tu programa o docente. Si encuentras una discrepancia en OdontoUdeC, comparte el enlace y la fuente mediante el canal de <a href="/politica-editorial.html">correcciones editoriales</a>.</p>
</section>` +
      '<h2>Canales para verificar avisos</h2>' + list(supplemental.actualidad), { mainClass: landingClass });
    continue;
  }
  if (area === 'comunidad') {
    const communityGuides = guides.filter(guide => guide.area === area);
    add({ path: areaPath(area), title, description }, intro(title, description, area) +
      '<p>Los espacios participativos pueden requerir una cuenta. Antes de compartir datos de otras personas, revisa las normas y la privacidad de cada módulo.</p>' +
      '<h2>Espacios de participación</h2>' + list(supplemental.comunidad) +
      (communityGuides.length ? '<h2>Guías para participar con cuidado</h2>' + list(communityGuides) : ''), { mainClass: landingClass });
    continue;
  }
  const photo = landingPhotos[area];
  let catalogue;
  if (area === 'universidad') {
    const sections = [
      { id: 'tramites', title: 'Trámites y servicios', items: items.filter(item => !item.slug?.startsWith('programa-')) },
      { id: 'programas', title: 'Programas de pregrado', items: items.filter(item => item.slug?.startsWith('programa-')) }
    ];
    catalogue = jumps(sections, 'Universidad de Cartagena') + sections.map(landingSection).join('\n');
  } else if (Object.hasOwn(guideGroups, area)) {
    catalogue = groupedLandings(area, items);
  } else {
    catalogue = landingSection({ id: 'guias', title: 'Guías para preparar tu consulta', items });
  }
  if (items.length) add({ path: areaPath(area), title, description },
    intro(title, description, area, null, photo) + catalogue, { mainClass: landingClass });
}

for (const guide of guides) {
  const { title, path, description, area, sections, sources, reviewedAt } = guide;
  const sameKind = item => area !== 'universidad' ||
    item.slug.startsWith('programa-') === guide.slug.startsWith('programa-');
  const candidates = guides.filter(item => item !== guide && item.area === area && sameKind(item));
  const related = guide.related?.map(slug => {
    const item = candidates.find(candidate => candidate.slug === slug);
    assert(item, `Lectura relacionada inválida en ${guide.slug}: ${slug}`);
    return item;
  }) || candidates.slice(0, 3);
  assert(related.length <= 3 && new Set(related.map(item => item.slug)).size === related.length,
    `Lecturas relacionadas repetidas o excesivas: ${guide.slug}`);
  const article = sections.map((section, index) => `<section id="seccion-${index + 1}" class="public-article-section"><h2>${escape(section.title)}</h2>
${section.paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join('\n')}</section>`).join('\n');
  const practice = guidePractice[guide.slug];
  const tocItems = `<ol>${sections.map((section, index) =>
    `<li><a href="#seccion-${index + 1}">${escape(section.title)}</a></li>`).join('')}
<li><a href="#fuentes">Fuentes</a></li></ol>`;
  const toc = `<nav class="public-toc" aria-label="Contenido de la guía">
<p class="public-toc-title">En esta guía</p>${tocItems}
</nav>
<details class="public-toc-mobile">
<summary>Ir a un apartado</summary>
<nav aria-label="Contenido de la guía">${tocItems}</nav>
</details>`;
  const guideKind = guide.slug.startsWith('programa-') ? 'Programa de pregrado' : null;
  const practicePanel = practice ? `<section class="public-practice" aria-labelledby="pasos-titulo">
<h2 id="pasos-titulo">${escape(practice.title)}</h2>
<ol>${practice.steps.map(({ label, text }) => `<li><strong>${escape(label)}</strong> ${escape(text)}</li>`).join('')}</ol>
${practice.link ? `<a href="${escape(practice.link.path)}">${escape(practice.link.label)}</a>` : ''}
</section>` : '';
  const contextNotice = area === 'pacientes'
    ? '<aside class="public-context" aria-label="Alcance de esta guía">Información educativa general. No sustituye una valoración odontológica individual ni confirma disponibilidad de atención. Ante síntomas urgentes, utiliza los servicios de salud de tu localidad.</aside>\n'
    : area === 'odontologia'
      ? '<aside class="public-context" aria-label="Alcance de esta guía">Material de estudio. No es un protocolo clínico ni acredita competencia para atender pacientes; sigue la supervisión y las normas de tu institución.</aside>\n'
      : '';
  const share = new URL('https://wa.me/');
  share.searchParams.set('text', `${title} ${new URL(path, origin).href}`);
  add({ path, title, description, reviewedAt },
    `${intro(title, description, area, guideKind)}
<article class="public-reading public-article-layout">
${toc}
<div class="public-article-body">
<div class="public-article-meta"><span>Revisado el <time datetime="${reviewedAt}">${new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long', timeZone: 'UTC'
}).format(new Date(reviewedAt))}</time></span><a href="#fuentes">Ver ${sources.length === 1 ? 'la fuente' : `las ${sources.length} fuentes`}</a>${area === 'actualidad' ? `<span>${escape(newsCategories[guide.category])} · ${escape(guide.authorName)}</span>` : ''}</div>
${contextNotice}${practicePanel}${article}
<section id="fuentes"><h2>Fuentes</h2><ul>${sources.map(source =>
  `<li><a href="${escape(source.url)}">${escape(source.label)}</a></li>`).join('')}</ul></section>
${related.length ? `<section><h2>Lecturas relacionadas</h2><ul>${related.map(item =>
    `<li><a href="${item.path}">${escape(item.title)}</a></li>`).join('')}</ul></section>` : ''}
<p class="public-share"><a href="${escape(share.href)}">Compartir por WhatsApp</a></p>
</div>
</article>`, { crumbs: [[areas[area][0], areaPath(area)]], area: areaPath(area), type: 'article',
      mainClass: `public-article public-area-${area}` });
}

add(marketRoute, marketMarkup, { head: marketHead, robots: 'noindex, follow' });
add(marketAdminRoute, marketAdminMarkup, { head: marketAdminHead, robots: 'noindex, follow' });

add(communityLibraryRoute, communityLibraryBody, {
  head: communityLibraryHead, robots: 'noindex, follow',
  crumbs: [[libraryRoute.title, libraryRoute.path]]
});

const about = { path: '/sobre-odontoudec.html', title: 'Sobre OdontoUdeC', description: 'Conoce la comunidad estudiantil, sus recursos y sus canales de participación.' };
add(about, `${intro(about.title, about.description)}
<div class="public-reading">
<p>OdontoUdeC es una comunidad estudiantil independiente. Reúne recursos de estudio, herramientas académicas y espacios de participación para estudiantes de Odontología y de otros programas en Cartagena.</p>
<h2>Qué puedes encontrar</h2>
<p>Consulta las <a href="/odontologia.html">guías de odontología</a>, explora la <a href="/academia.html">Academia interactiva</a> y revisa las <a href="/universidad.html">guías universitarias</a>. En <a href="/mi-espacio.html">Mi espacio</a> puedes acceder a las funciones de tu cuenta.</p>
<h2>Por dónde empezar</h2>
<p>Si necesitas preparar una materia, comienza por <a href="/herramientas.html">Herramientas estudiantiles</a>: puedes calcular una nota, organizar tus tareas o crear un horario. Si buscas una beca o convocatoria, revisa las <a href="/oportunidades.html">oportunidades</a> y entra a su fuente original antes de postularte. Para orientarte en la ciudad, las <a href="/cartagena.html">guías de Cartagena</a> reúnen transporte, presupuesto y servicios útiles para la vida estudiantil.</p>
<h2>Canales oficiales</h2>
<p>La <a href="https://www.unicartagena.edu.co/">Universidad de Cartagena</a> publica sus propios comunicados, fechas y requisitos. Para reportes del sitio, consulta la <a href="/politica-editorial.html">política editorial</a>.</p>
</div>`);

const editorial = { path: '/politica-editorial.html', title: 'Política editorial y contacto', description: 'Cómo se preparan las guías de OdontoUdeC y cómo solicitar una corrección.' };
add(editorial, `${intro(editorial.title, editorial.description)}
<div class="public-reading">
<h2>Fuentes y actualizaciones</h2>
<p>Las guías identifican las fuentes y la fecha de actualización. Las fechas, tarifas y requisitos deben verificarse en el canal que los publica. Las experiencias personales requieren atribución y autorización de quien las comparte.</p>
<h2>Información de salud</h2>
<p>Los contenidos de salud oral tienen un fin educativo. Busca valoración profesional para decisiones sobre tu tratamiento. La publicación de protocolos clínicos requiere revisión profesional.</p>
<h2>Correcciones y reportes</h2>
<p>Escribe a la <a href="https://www.instagram.com/cefouc_udc/">representación estudiantil C.E.F.O.U.C.</a> por su canal público e indica que tu solicitud se refiere a OdontoUdeC. Incluye el enlace, el texto que requiere revisión y la fuente que permite verificar el cambio. Evita adjuntar datos de pacientes y documentos privados.</p>
<p>Consulta la <a href="/privacidad.html">política de privacidad</a> y administra tus <a href="/preferencias-privacidad.html">preferencias de medición</a>.</p>
</div>`);

for (const file of readdirSync(root).filter(file => /^lectura-[a-z0-9-]+\.html$/.test(file))) {
  if (generated.has(`/${file}`) || !read(file).includes('<!-- Generado por scripts/generate-public-site.mjs -->')) continue;
  assert(!check, `Lectura retirada que sigue en el directorio público: ${file}`);
  removed.push(file);
}

routes.push(...toolingRoutes);

const studyPrograms = guides.filter(guide => guide.slug.startsWith('programa-') && guide.area === 'universidad')
  .map(({ slug, title, path }) => ({ slug, title, path }));
output('assets/study-programs.json', `${JSON.stringify(studyPrograms, null, 2)}\n`);

routes.sort((a, b) => a.path.localeCompare(b.path));
const search = { path: '/buscar.html', title: 'Buscar en OdontoUdeC', description: 'Encuentra guías, herramientas y recursos públicos de OdontoUdeC.' };
add(search, `${intro(search.title, search.description)}
<form action="/buscar.html" class="public-search" role="search">
  <label>¿Qué quieres encontrar? <input type="search" name="q" maxlength="120"></label>
  <button type="submit">Buscar</button>
</form>
<p id="search-summary" role="status"></p>
<div id="search-results"><noscript><p>Los filtros requieren JavaScript. Puedes explorar las páginas públicas desde esta lista.</p>${list(routes)}</noscript></div>`,
{ robots: 'noindex, follow', head: '<script src="/assets/public-search.js" defer></script>' });

const missing = { path: '/404.html', title: 'Página no encontrada', description: 'La dirección no está disponible. Vuelve al inicio o busca el recurso que necesitas.' };
add(missing, `${intro(missing.title, missing.description)}
<p><a href="/buscar.html">Buscar en OdontoUdeC</a> · <a href="/">Volver al inicio</a></p>`, { robots: 'noindex, follow' });

const paths = new Set();
for (const route of routes) {
  assert(/^\/(?:[a-z0-9][a-z0-9/-]*(?:\.html|\/))?$/.test(route.path), `Ruta pública inválida: ${route.path}`);
  assert(!paths.has(route.path), `Ruta pública repetida: ${route.path}`);
  paths.add(route.path);
  const html = planned.get(disk(route.path)) || read(disk(route.path));
  const canonical = new URL(route.path, origin).href;
  assert(html.includes(`rel="canonical" href="${canonical}"`), `Canónica incorrecta: ${route.path}`);
  assert(!/<meta\b[^>]*\bname="robots"[^>]*\bnoindex/i.test(html), `Ruta no indexable: ${route.path}`);
  assert.equal((html.match(/<h1\b/gi) || []).length, 1, `Número de encabezados H1 incorrecto: ${route.path}`);
}
output('assets/public-search-index.json', `${JSON.stringify(routes.map(({ path, title, description }) => ({
  path, title, description
})), null, 2)}\n`);
output('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map(route => `  <url><loc>${new URL(route.path, origin).href}</loc>${route.reviewedAt ? `<lastmod>${route.reviewedAt}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);
output('robots.txt', `User-agent: *
Allow: /
Sitemap: ${origin}/sitemap.xml
`);

const home = read('index.html');
const homeLinks = [
  '<a href="/" class="current" aria-current="page">Inicio</a>',
  '<a href="#agenda">Calendario</a>',
  '<a href="#biblioteca">Biblioteca</a>',
  '<a href="/academia.html">Academia</a>',
  '<a href="/comunidad.html">Comunidad</a>',
  '<a href="/mi-espacio.html">Mi espacio</a>'
];
const nav = `<!-- public-home-nav:start -->\n${homeLinks.join('\n')}\n<!-- public-home-nav:end -->`;
assert(home.includes('<!-- public-home-nav:start -->'), 'Falta el marcador del menú principal de portada');
const mobileNav = `<!-- public-mobile-nav:start -->\n${navigationLinks('', { mobile: true })}\n<!-- public-mobile-nav:end -->`;
assert(home.includes('<!-- public-mobile-nav:start -->'), 'Falta el marcador del menú móvil de portada');
output('index.html', home
  .replace(/<!-- public-home-nav:start -->[\s\S]*?<!-- public-home-nav:end -->/, nav)
  .replace(/<!-- public-mobile-nav:start -->[\s\S]*?<!-- public-mobile-nav:end -->/, mobileNav));

if (!check) {
  for (const [path, content] of planned) writeFileSync(new URL(path, root), content);
  for (const file of removed) unlinkSync(new URL(file, root));
}
console.log(`${routes.length} rutas públicas e indexables verificadas en ${fileURLToPath(root)}`);
