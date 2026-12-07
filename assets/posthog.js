// OdontoUdeC · Analítica opcional de páginas y herramientas.
(function () {
  if (window.__ODONTO_POSTHOG_INITIALIZED) return;
  window.__ODONTO_POSTHOG_INITIALIZED = true;

  const pages = new Map([
    ["/", "Inicio"], ["/index.html", "Inicio"], ["/academia.html", "Academia"],
    ["/grupos-estudio.html", "Grupos de estudio"],
    ["/laboratorio-ia.html", "Laboratorio de IA"]
  ]);
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  const production = /^(www\.)?odontoudec\.online$/i.test(window.location.hostname);
  const analytics = window.OdontoPrivacy;
  if (!production || !pages.has(pathname) || !analytics?.analyticsIdentifier()) return;

  const pathFeatures = new Map([...pages].filter(([path]) => path !== "/" && path !== "/index.html"));
  pathFeatures.set("/chat.html", "Chat comunitario");
  const hashFeatures = new Map([
    ["#comunidad", "Comunidad"], ["#academia", "Academia"], ["#recursos", "Biblioteca académica"],
    ["#calendario", "Calendario académico"], ["#odonto-bot", "OdontoBot"], ["#trivia", "OdontoTrivia"],
    ["#atlas", "Atlas dental"], ["#pensum", "Pensum interactivo"],
    ["#acceso", "Acceso y registro"], ["#memoria-estudiantil", "Memoria estudiantil"]
  ]);
  const allowedFeatures = new Set([...pathFeatures.values(), ...hashFeatures.values()]);
  const environment = "production";
  const pageName = pages.get(pathname);
  const url = window.location.origin + pathname;
  let referrer = "";
  try {
    const from = new URL(document.referrer);
    if (from.origin !== window.location.origin && ["http:", "https:"].includes(from.protocol)) {
      referrer = from.origin;
    }
  } catch (_) {}

  !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.referrerPolicy="no-referrer",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+" (stub)"}}),o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagResult isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags resetPersonProperties get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);

  const projectToken = "phc_yW6VUSFfzqUnwFetjmcooH9qNUcdm3wRMBPkHypEuiAK";
  window.posthog.init(projectToken, {
    api_host: "https://us.i.posthog.com",
    defaults: "2026-08-30",
    persistence: "memory",
    request_batching: false,
    person_profiles: "never",
    advanced_disable_flags: true,
    disable_external_dependency_loading: true,
    disable_surveys: true,
    disable_session_recording: true,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    capture_performance: false,
    before_send: function (event) {
      const identifier = analytics.analyticsIdentifier();
      if (!event || !identifier) return null;
      const properties = {
        token: projectToken,
        distinct_id: identifier,
        $geoip_disable: true,
        $process_person_profile: false,
        $current_url: url,
        $pathname: pathname,
        $referrer: referrer,
        page_name: pageName,
        environment: environment
      };
      if (event.event === "ou_feature_opened" && allowedFeatures.has(event.properties?.feature)) {
        properties.feature = event.properties.feature;
      } else if (event.event !== "$pageview") {
        return null;
      }
      return { ...event, properties };
    },
    loaded: function (ph) {
      if (analytics.analyticsIdentifier()) ph.capture("$pageview");
    }
  });

  window.OdontoAnalytics = Object.freeze({
    trackFeature: function (feature) {
      if (allowedFeatures.has(feature) && analytics.analyticsIdentifier()) {
        window.posthog.capture("ou_feature_opened", { feature: feature });
      }
    }
  });

  document.addEventListener("click", function (event) {
    const target = event.target instanceof Element
      ? event.target.closest("a[href], [data-ph-feature]")
      : null;
    if (!target) return;
    const explicitFeature = target.getAttribute("data-ph-feature");
    if (allowedFeatures.has(explicitFeature)) {
      window.OdontoAnalytics.trackFeature(explicitFeature);
      return;
    }
    const href = target.getAttribute("href");
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:")) return;
    try {
      const link = new URL(href, window.location.href);
      if (link.origin !== window.location.origin) return;
      const feature = hashFeatures.get(link.hash) || pathFeatures.get(link.pathname);
      if (feature) window.OdontoAnalytics.trackFeature(feature);
    } catch (_) {}
  }, true);
})();
