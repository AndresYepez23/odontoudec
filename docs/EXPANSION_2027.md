# Expansión de OdontoUdeC 2026–2027

Corte del 3 de diciembre de 2026. Rama `expansion/odontoudec-2027`, a partir de `main` en `fc4f9c5`. Cambios preparados para revisión en GitHub. El sitio de producción se consultó en modo de lectura.

## Auditoría inicial

| Área | Arquitectura y observación |
| --- | --- |
| Portada y Academia | Sitio multipágina estático con HTML, CSS y JavaScript sin compilación previa. La portada concentra acceso, recursos, calendario, comunidad y administración. Usa `site-shell.css` y `home-refinement.*`. Academia conserva pensum, atlas, microscopio, trivia y vínculos a OdontoBot. El calendario y la biblioteca llamaban a una función de normalización ausente en la portada, lo que interrumpía su renderizado. |
| Cuenta y comunidad | Supabase gestiona autenticación y perfiles. `estudiante.html`, `perfil-academico.html`, `mi-espacio.html`, `grupos-estudio.html`, `chat.html` y `mensajes.html` conservan sus URLs y flujos. `community-dock.js`, `notifications.js` y OneSignal mantienen sus puntos de integración. |
| Biblioteca y herramientas existentes | La biblioteca de la portada usa recursos publicados en Supabase. `biblioteca-upload.html` gestiona aportes, `literatura-cientifica.html` funciona como buscador bibliográfico y `laboratorio-ia.html` reúne las herramientas de IA. El bucket actual de biblioteca es público, tiene límite de 15 MiB y lista de tipos permitidos. Las políticas de Storage restringen escrituras del bucket al rol administrador. Los metadatos publicados de recursos se pueden leer públicamente. |
| Encuestas y administración | El Edge Function `survey-submissions` valida el cuestionario y la identidad. La compatibilidad existente continúa por `survey_key` y por la ruta MCP. La restricción única evita más de una respuesta por cuenta y encuesta. En el flujo anterior, una respuesta HTTP perdida dejaba al usuario sin constancia verificable, y el listado administrativo dependía de un límite de filas. |
| Banco de pacientes | Las cuatro tablas de pacientes tienen RLS en el catálogo consultado y excluyen lectura directa de los roles anónimo y autenticado. La RPC existente permite que perfiles autenticados vean el resumen en texto libre. Antes de ampliar el acceso clínico, hace falta acordar el alcance institucional y revisar quién puede consultar dichos resúmenes. Se consultaron políticas y permisos sin leer registros. |
| Mensajería | Las políticas de mensajes privados comprueban pertenencia a la conversación y asocian el remitente con el usuario autenticado. El bucket `chat-media` es privado y sus reglas de lectura comprueban pertenencia al grupo o conversación. |
| Hosting | El dominio respondió a `/_cloudflare/health` con estado correcto y 85 archivos de KV. Las rutas heredadas `/.netlify/functions/*` siguen activas en el Worker. Una ruta inventada devolvió HTTP 404. El Worker usa una copia separada de archivos públicos, según la rama de migración. |
| SEO y ramas relevantes | La reversión `891afcb` retiró de `main` guías, páginas legales y sitemap, aunque seguían en el dominio. Se revisaron las puntas de las ramas de migración, SEO, seguridad y MCP. Se recuperaron las guías y páginas legales del respaldo para mantener las URLs públicas. El sitemap anterior incluía banco y grupos, que quedan fuera del nuevo catálogo. |

## Qué incluye la rama

El catálogo tiene 72 URLs indexables verificadas. El sitemap es el inventario de esas rutas y `assets/public-search-index.json` alimenta el buscador. La portada, las nuevas páginas públicas y su menú comparten las definiciones de navegación en `scripts/public-shell.mjs`. El menú móvil mantiene accesos principales y concentra el resto en «Más». Las páginas nuevas incorporan canónica absoluta, Open Graph, idioma, migas de pan y enlaces de lectura. Las rutas privadas o sensibles revisadas usan `noindex` y siguen sus propios controles de acceso.

| Contenido | Alcance |
| --- | --- |
| Lecturas nuevas | 21 guías con fuentes en `content/guias.json`, tres guías de investigación en `content/biblioteca-guias.json` y 16 fichas de pregrado con enlaces oficiales en `content/programas.json`. Incluyen orientación sobre calendario 2027-1, trámites, estudio odontológico, vida estudiantil, oportunidades y prevención en salud oral. |
| Páginas de sección | Universidad, Cartagena, Odontología, Oportunidades, Actualidad y Salud oral. Actualidad enlaza avisos, agenda y canales institucionales. |
| Herramientas | Directorio y 15 herramientas públicas para notas, promedio ponderado, nota necesaria, simulación del semestre, asistencia, días académicos, horario semanal, presupuesto, tareas, concentración, referencias APA/Vancouver para artículos, tarjetas de estudio, planificación semanal y registro de gastos en COP. Las tareas, tarjetas, sesiones y gastos se guardan en el navegador. |
| Biblioteca pública | Catálogo estático de 15 recursos oficiales con enlaces de origen, filtros por tema, tipo, idioma y modalidad de acceso, y favoritos locales. Enlaza a los materiales comunitarios, la carga existente y el canal de correcciones. |
| Oportunidades | Ocho fichas con organizador, requisitos, fuente oficial y fecha de verificación. Cuatro incluyen cronograma y cuatro remiten a canales oficiales. Los filtros distinguen convocatorias de canales y recalculan los estados con la fecha del navegador. Las convocatorias con un cierre futuro admiten descarga de recordatorio en formato ICS para importar al calendario personal. |
| Transparencia | Información de la plataforma, política editorial con canal de correcciones, privacidad y términos. Preferencias de medición revocables. |
| Rutas recuperadas | Se preservaron `/guias/` y sus 21 lecturas históricas para los enlaces existentes. Esas lecturas históricas quedan fuera del recuento de 72, a la espera de revisar vigencia y solapamientos. |
| Borradores | Siete propuestas con fuentes fechadas en `content/actualidad.json`. Solo se distribuyen con el código de revisión. Una entrada con `draft: true` queda fuera de la generación pública, del buscador y del sitemap. |

Se corrigió el guardado de encuestas para devolver constancia de la fila persistida, reconocer una respuesta preexistente tras un fallo de conexión y paginar la vista administrativa con conteo exacto. La consulta heredada de MCP conserva el contrato sin parámetro de página. El banco de pacientes mantiene sus entradas y solo limpia los formularios tras recibir un identificador de registro válido. Los fallos conservan los datos ingresados.

PostHog se inicia en las páginas expresamente habilitadas del dominio cuando el navegador tiene consentimiento. Los eventos permitidos usan un identificador aleatorio local y excluyen parámetros de URL, textos ingresados y grabación de sesión. El cambio reduce la cobertura de las métricas históricas y los visitantes medidos pasan a representar navegadores que autorizan la medición. La suscripción a OneSignal sigue su flujo existente.

## Generación y regresión

Desde la raíz, con Node.js 24:

```sh
node scripts/generate-herramientas.mjs
node scripts/generate-public-site.mjs
node scripts/generate-public-site.mjs --check
node scripts/validate-herramientas.mjs
node scripts/validate-survey-contract.mjs
node --test scripts/test-survey-reliability.mjs scripts/validate-privacy-contract.mjs
```

- El generador valida canónicas, H1, unicidad de rutas y exclusiones de indexación. Un rastreo local comprobó las páginas del catálogo, búsqueda, 404, guías recuperadas y 218 destinos internos sin enlaces rotos.
- Chromium verificó portada, menú móvil, búsqueda con y sin resultados, lectura y enlace de WhatsApp a 320, 390, 768 y 1280 px. El servidor de prueba devuelve HTTP 404 para rutas inexistentes.
- Una prueba de carga sin sesión a 390 px abrió 14 rutas existentes, incluidas cuenta, recuperación, mensajería, biblioteca y banco de pacientes, con HTTP 200 y sin errores JavaScript observados.
- Se probaron las 15 herramientas con Chromium a 320 px, incluidas entradas inválidas, cruce de horarios, referencias, temporizador, guardado de tareas y creación, repaso y borrado de tarjetas. Se comprobó el cambio de semana o mes, el cálculo de totales, el borrado y la recuperación de sesiones y gastos tras recargar a 320 y 1280 px.
- Chromium probó la biblioteca a 320, 390 y 1280 px, incluidos filtros, favoritos tras recargar, recuperación del foco tras quitar un favorito y acceso al catálogo sin JavaScript.
- Chromium probó oportunidades a 320, 390 y 1280 px, incluidos filtros, expiración del cronograma con reloj de prueba y consulta sin JavaScript. La descarga ICS se probó para cierres con y sin hora publicada.
- Encuestas se probaron con API simulada y Chromium en móvil y escritorio, incluidos reintento por fallo de red, constancia, recarga y navegación administrativa.
- Se probaron el consentimiento de analítica, su revocación y el fallo y éxito de la solicitud de pacientes en un navegador con red interceptada. El SDK de PostHog se comprobó con ingestión interceptada.
- Se contrastaron la política del programa AdSense y las políticas antispam de Google Search. La rama incorpora transparencias editoriales y rutas públicas. Sigue pendiente la revisión completa de cumplimiento y la eventual solicitud de monetización. [Políticas de AdSense](https://support.google.com/adsense/answer/48182?hl=es) · [Políticas de Google Search](https://developers.google.com/search/docs/essentials/spam-policies?hl=es)

## Continuidad y despliegue

No hay migraciones de base de datos. Los registros existentes, PWA, URLs de entrada y configuración de hosting se conservan. Se mantienen los cambios separados en commits de encuestas, privacidad, herramientas, catálogo, biblioteca y oportunidades.

Antes de desplegar se necesita un entorno autorizado con cuentas de prueba y permisos representativos. Verifica registro, recuperación, login/OAuth, perfil, grupos, chat, mensajería, biblioteca, encuestas, banco de pacientes y administración contra ese entorno. Confirma respaldos y procedimiento de reversión antes de cualquier futura migración. Revisa la autorización de acceso a resúmenes clínicos y los canales formales de privacidad. Los flujos autenticados contra la infraestructura vigente quedan pendientes de esta validación.

Con autorización y pruebas superadas, actualiza primero los Edge Functions `survey-submissions` y `patient-bank-intake` y después los archivos públicos. El Worker debe publicar solo los artefactos públicos requeridos. Excluye `content/`, `docs/`, scripts y código de funciones. Comprueba la resolución de las rutas nuevas y el tipo MIME de `.mjs`, JSON, WebP y XML en el Worker. Configura que las rutas ausentes devuelvan `404.html` con estado HTTP 404. Verifica las respuestas con caché, el alcance del service worker de OneSignal, el sitemap y las canónicas en el dominio antes de la apertura.

Para la siguiente entrega quedan el panel editorial con roles e historial, revisión y programación de noticias, guardado en cuenta y notificaciones de oportunidades, perfiles de otros programas sin afectar el progreso de Odontología, colecciones y gestión administrativa de la biblioteca, mercado moderado y observatorio con publicación de agregados protegidos. También quedan herramientas adicionales, revisión de accesibilidad y rendimiento autenticado y la expansión gradual hacia 220 páginas. Las experiencias estudiantiles y los protocolos clínicos requieren revisión editorial o profesional según el contenido.
