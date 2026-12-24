// Startbild wie bei CAVEcast: geht nach 2 Sekunden weg; solange ein Finger (oder die Maus) gedrückt ist, bleibt es stehen.
// ?splash=aus überspringt es (für Tests), ?splash=an erzwingt es.
// Kommt man zurück (App weggewischt oder von Android entladen), gibt es den Verlaufsstand noch: dann gleich weiter ohne Startbild.
(function () {
  const el = document.getElementById('splash');
  const q = location.search;
  const zurueck = !!(history.state && history.state.sk);
  history.replaceState({ sk: 'spiel' }, '');
  const aus = store.einstellungen.startbild === false;
  if (q.includes('splash=aus') || (navigator.webdriver && !q.includes('splash=an')) || ((zurueck || aus) && !q.includes('splash=an'))) {
    el.remove();
    return;
  }

  function texte() {
    el.querySelectorAll('[data-text]').forEach(x => { x.textContent = i18n.t(x.dataset.text); });
    document.getElementById('splashTitel').textContent = MARKE.name;
    document.getElementById('splashVersion').textContent = 'v' + MARKE.version;
    i18n.bedeutungInto(document.getElementById('splashBedeutung'));
  }
  texte();

  let uhr, weg = false;
  const halten = () => clearTimeout(uhr);
  function ausblenden() {
    if (weg) return;
    weg = true;
    clearTimeout(uhr);
    removeEventListener('pointerdown', halten);
    removeEventListener('pointerup', ausblenden);
    removeEventListener('pointercancel', ausblenden);
    el.classList.add('splash-weg');
    setTimeout(() => el.remove(), 500);
  }
  addEventListener('pointerdown', halten);
  addEventListener('pointerup', ausblenden);
  addEventListener('pointercancel', ausblenden);
  el.addEventListener('contextmenu', e => e.preventDefault());
  uhr = setTimeout(ausblenden, 2000);
})();
