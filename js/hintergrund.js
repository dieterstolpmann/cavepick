// Hintergrundbild hinter dem Spielfeld: ohne, eines der mitgelieferten oder ein eigenes Bild vom Gerät.
// Das eigene Bild wird verkleinert (längste Seite 1600 px) und in IndexedDB gespeichert: dort ist viel mehr Platz als im
// localStorage, den sich alle Apps unter github.io teilen. Es verlässt das Gerät nie.
window.Hintergrund = (function () {
  const E = store.einstellungen;
  const el = document.getElementById('hg');
  const NAMEN = ['tisch', 'karte', 'landschaft', 'pastell', 'aquarell', 'wiese', 'nacht', 'holzschnitt'];   // mitgelieferte Bilder, Reihenfolge wie im Menü
  const FERTIG = {}; NAMEN.forEach(n => { FERTIG[n] = 'img/hg/' + n + '.jpg'; });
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

  let angezeigt = E.hintergrund, auftrag = 0;
  async function adresseVon(w) {
    return w === 'eigen' ? ((await eigenUrl()) || '') : (FERTIG[w] || '');
  }
  function setzen(adresse, name) {
    document.documentElement.dataset.bild = name || '';   // z. B. data-bild="nacht" (nicht data-hg: das Menü sucht per closest() danach): das Spielfeld zeichnet dort in hellen Farben
    el.style.backgroundImage = adresse ? 'url("' + adresse + '")' : 'none';
    document.documentElement.classList.toggle('mit-hg', !!adresse);
    document.dispatchEvent(new CustomEvent('cavepick:hintergrund'));
  }
  // Zeigt das gewählte Hintergrundbild (E.hintergrund) oder, mit `name`, vorübergehend ein anderes (ohne es zu merken)
  async function anwenden(name) {
    const w = name || E.hintergrund, mein = ++auftrag;
    const adresse = await adresseVon(w);
    if (mein !== auftrag) return;
    angezeigt = w;
    setzen(adresse, w);
  }

  // Bei jeder neuen Runde ein anderes Bild: weich ausblenden, Bild wechseln, weich einblenden (ohne Animation bei „Bewegung reduzieren“)
  const WECHSEL = NAMEN;
  async function wechseln() {
    const pool = WECHSEL.concat(E.hgEigen ? ['eigen'] : []);
    const w = pool[Runde.naechsterStil(pool.indexOf(angezeigt), pool.length)];
    const mein = ++auftrag;
    const adresse = await adresseVon(w);
    if (mein !== auftrag) return;
    if (adresse) await new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = adresse; });   // vorladen, sonst blitzt es
    if (mein !== auftrag) return;
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; await new Promise(ok => setTimeout(ok, 320)); if (mein !== auftrag) { el.style.opacity = '1'; return; } }
    angezeigt = w;
    setzen(adresse, w);
    el.style.opacity = '1';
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
  return { waehlen, eigenes, entfernen, eigenUrl, wechseln, zuruecksetzen: () => { el.style.opacity = '1'; return anwenden(); }, aktuell: () => angezeigt, namen: ['ohne'].concat(NAMEN) };
})();
