// Sprachwahl und Texte holen. Fehlt ein Text in einer Sprache, springt er auf Deutsch ein.
(function () {
  const E = store.einstellungen;
  const aktuelle = () => (window.SPRACHEN[E.sprache] ? E.sprache : 'de');

  function t(schluessel, werte) {
    let s = window.SPRACHEN[aktuelle()][schluessel];
    if (s === undefined) s = window.SPRACHEN.de[schluessel];
    if (s === undefined) return schluessel;
    if (typeof s === 'string' && werte) s = s.replace(/\{(\w+)\}/g, (m, k) => (werte[k] !== undefined ? werte[k] : m));
    return s;
  }
  function setze(sprache) {
    if (!window.SPRACHEN[sprache]) return;
    E.sprache = sprache;
    store.sichern();
    document.documentElement.lang = sprache;
    document.dispatchEvent(new CustomEvent('cavepick:sprache'));
  }

  // Bedeutung von C.A.V.E.: Anfangsbuchstabe fett, Rest normal
  const BEDEUTUNG = {
    de: [['C', 'leveres '], ['A', 'uslosen '], ['V', 'om '], ['E', 'rsten']],
    en: [['C', 'hoose, '], ['A', 'ssign, '], ['V', 'ote & '], ['E', 'ngage']]
  };
  // Baut die Zeile als echte Elemente (nicht per textContent), damit die fetten Buchstaben erhalten bleiben
  function bedeutungInto(ziel) {
    ziel.textContent = '';
    (BEDEUTUNG[aktuelle()] || BEDEUTUNG.de).forEach(function (p) {
      const b = document.createElement('b'); b.textContent = p[0];
      ziel.appendChild(b);
      ziel.appendChild(document.createTextNode(p[1]));
    });
  }

  document.documentElement.lang = aktuelle();
  window.i18n = { t, aktuelle, setze, bedeutungInto, sprachen: () => Object.keys(window.SPRACHEN) };
})();
