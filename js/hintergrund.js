// Hintergrundbild hinter dem Spielfeld: ohne, eines der mitgelieferten oder ein eigenes Bild vom Gerät.
// Das eigene Bild wird verkleinert (längste Seite 1600 px) und in IndexedDB gespeichert: dort ist viel mehr Platz als im
// localStorage, den sich alle Apps unter github.io teilen. Es verlässt das Gerät nie.
window.Hintergrund = (function () {
  const E = store.einstellungen;
  const el = document.getElementById('hg');
  const FERTIG = { tisch: 'img/hg/tisch.jpg', karte: 'img/hg/karte.jpg', landschaft: 'img/hg/landschaft.jpg' };
  const MAX_KANTE = 1600;
  let eigenUrlWert = null;

  // ---- kleiner Speicher für das eigene Bild ----
  function db() {
    return new Promise((ok, nein) => {
      const r = indexedDB.open('cavepick', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('bilder');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => nein(r.error);
    });
  }
  async function aufgabe(art, f) {
    const d = await db();
    return new Promise((ok, nein) => {
      const tx = d.transaction('bilder', art), res = f(tx.objectStore('bilder'));
      tx.oncomplete = () => { d.close(); ok(res && res.result); };
      tx.onerror = tx.onabort = () => { d.close(); nein(tx.error); };
    });
  }
  const lesen = () => aufgabe('readonly', s => s.get('eigen'));
  const schreiben = blob => aufgabe('readwrite', s => s.put(blob, 'eigen'));
  const loeschen = () => aufgabe('readwrite', s => s.delete('eigen'));

  // Adresse des gespeicherten eigenen Bildes (oder null)
  async function eigenUrl() {
    if (eigenUrlWert) return eigenUrlWert;
    try {
      const blob = await lesen();
      if (blob) eigenUrlWert = URL.createObjectURL(blob);
    } catch (e) { /* kein Speicher */ }
    return eigenUrlWert;
  }
  function eigenUrlVergessen() {
    if (eigenUrlWert) URL.revokeObjectURL(eigenUrlWert);
    eigenUrlWert = null;
  }

  async function anwenden() {
    const w = E.hintergrund;
    let adresse = FERTIG[w] || '';
    if (w === 'eigen') adresse = (await eigenUrl()) || '';
    el.style.backgroundImage = adresse ? 'url("' + adresse + '")' : 'none';
    document.documentElement.classList.toggle('mit-hg', !!adresse);
    document.dispatchEvent(new CustomEvent('cavepick:hintergrund'));
  }

  function waehlen(name) {
    E.hintergrund = name;
    store.sichern();
    return anwenden();
  }

  // Bild vom Gerät übernehmen. Gibt true zurück, wenn es geklappt hat.
  async function eigenes(datei) {
    try {
      const bild = await createImageBitmap(datei);
      const s = Math.min(1, MAX_KANTE / Math.max(bild.width, bild.height));
      const leinwand = document.createElement('canvas');
      leinwand.width = Math.max(1, Math.round(bild.width * s));
      leinwand.height = Math.max(1, Math.round(bild.height * s));
      leinwand.getContext('2d').drawImage(bild, 0, 0, leinwand.width, leinwand.height);
      if (bild.close) bild.close();
      const blob = await new Promise(ok => leinwand.toBlob(ok, 'image/jpeg', 0.82));
      if (!blob) return false;
      await schreiben(blob);
      eigenUrlVergessen();
      E.hgEigen = true;
      await waehlen('eigen');
      return true;
    } catch (e) {
      return false;   // z. B. Format, das der Browser nicht lesen kann, oder kein Speicher
    }
  }
  async function entfernen() {
    try { await loeschen(); } catch (e) { /* war nichts da */ }
    eigenUrlVergessen();
    E.hgEigen = false;
    if (E.hintergrund === 'eigen') E.hintergrund = 'tisch';
    store.sichern();
    await anwenden();
  }

  anwenden();
  return { waehlen, eigenes, entfernen, eigenUrl, namen: ['ohne', 'tisch', 'karte', 'landschaft'] };
})();
