(function () {
  const storageKey = "ou-analytics-preference-v1";
  const identifierPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

  function identifier() {
    if (navigator.globalPrivacyControl === true) return null;
    try {
      const value = localStorage.getItem(storageKey);
      return value && identifierPattern.test(value) ? value : null;
    } catch (_) {
      return null;
    }
  }

  window.OdontoPrivacy = Object.freeze({ analyticsIdentifier: identifier });

  const form = document.getElementById("ou-privacy-preferences");
  if (!form) return;
  const status = document.getElementById("ou-privacy-status");
  const controls = form.querySelector("fieldset");

  function render() {
    controls.disabled = navigator.globalPrivacyControl === true;
    status.textContent = controls.disabled
      ? "Tu navegador tiene activado el Control Global de Privacidad. La analítica está desactivada."
      : identifier() ? "Analítica activada en este navegador." : "Analítica desactivada en este navegador.";
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!event.submitter || controls.disabled) return;
    try {
      if (event.submitter.value === "enable") {
        localStorage.setItem(storageKey, identifier() || crypto.randomUUID());
      } else {
        localStorage.removeItem(storageKey);
      }
      render();
    } catch (_) {
      status.textContent = "Tu navegador no permitió guardar la preferencia. Revisa los permisos de almacenamiento del sitio.";
    }
  });

  window.addEventListener("storage", render);
  render();
})();
