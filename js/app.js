// Verdrahtung: Runde, Berührung, Zeichnen, Ton, Menü und die Anzeigen über dem Spielfeld.
(function () {
  const $ = id => document.getElementById(id);
  const E = store.einstellungen, t = (k, v) => i18n.t(k, v);
  const jetzt = () => performance.now();
  const LOSEN_MS = 3000;
  // Sechs Los-Effekte mit je eigener Musik; bei jedem Los zufällig einer, nie zweimal derselbe hintereinander
  const STILE = Ton.stile;
  const pruefhilfe = { stilFest: null };   // nur für Tests: erzwingt einen Stil
  let stil = 0, letzterStil = -1;
  let vorigeRundeFertig = false;   // Hintergrund wechselt erst, wenn schon eine Runde bis zum Ergebnis lief
  function stilWaehlen() {
    if (Number.isInteger(pruefhilfe.stilFest)) return pruefhilfe.stilFest % STILE;
    return Runde.naechsterStil(letzterStil, STILE);
  }

  // ---- Rückmeldungen: Vibration (nur Android), kurze Meldung ----
  const vib = muster => { if (E.vibration && navigator.vibrate) { try { navigator.vibrate(muster); } catch (e) { /* nicht erlaubt */ } } };
  let meldungUhr;
  function meldung(text) {
    const m = $('meldung');
    m.textContent = text; m.hidden = false;
    clearTimeout(meldungUhr);
    meldungUhr = setTimeout(() => { m.hidden = true; }, 2200);
  }

  // ---- Runde ----
  const runde = Runde.neu({ jetzt, countdownMs: E.countdown * 1000, losenMs: LOSEN_MS, an: ereignis });
  function ereignis(art, d) {
    if (art === 'phase') {
      if (d.phase === 'zaehlen' && d.alt !== 'zaehlen') {
        if (E.hgWechsel && vorigeRundeFertig) Hintergrund.wechseln();
        vorigeRundeFertig = false;
      } else if (d.phase === 'ergebnis') vorigeRundeFertig = true;
      if (d.phase === 'losen') {
        vib(60);
        stil = stilWaehlen(); letzterStil = stil;
        if (E.ton) Ton.musikStart(LOSEN_MS, Runde.sprungZeiten(runde.finger().length, LOSEN_MS), stil);
      } else if (d.phase === 'ergebnis') {
        vib([90, 50, 220]);
        if (E.ton) Ton.ping();
      } else if (d.phase === 'warten') {
        Ton.musikStopp();
      }
    } else if (art === 'finger' && d.art === 'auf') {
      vib(10);
    } else if (art === 'voll') {
      meldung(t('maximum', { n: d.max }));
    }
  }
  Beruehrung($('feld'), runde);
  Zeichner.start($('feld'));

  // ---- Ton freischalten: jede losgelassene Berührung versucht es ----
  ['pointerup', 'touchend', 'click'].forEach(n => document.addEventListener(n, Ton.freischalten, true));

  // ---- Bildschirm anlassen ----
  let sperre = null;
  async function wachHalten() {
    if (!E.wach || !navigator.wakeLock || sperre || document.hidden) return;
    try {
      sperre = await navigator.wakeLock.request('screen');
      sperre.addEventListener('release', () => { sperre = null; });
    } catch (e) { /* nicht erlaubt, z. B. Energiesparmodus */ }
  }
  function wachFreigeben() { if (sperre) { sperre.release().catch(() => {}); sperre = null; } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wachHalten(); });
  wachHalten();

  // ---- Knöpfe ----
  function setzeModus(m) {
    if (runde.phase === 'zaehlen' || runde.phase === 'losen') return;
    E.modus = m; store.sichern(); letzter = '';
  }
  $('modus').addEventListener('click', e => {
    const b = e.target.closest('[data-modus]');
    if (b) setzeModus(b.dataset.modus);
  });
  $('nochmal').addEventListener('click', () => { Ton.musikStopp(); runde.neu(); letzter = ''; });
  $('menueKnopf').addEventListener('click', () => {
    Ton.musikStopp(); runde.alleAbheben(); runde.neu();
    Menue.oeffnen();
  });
  Menue.beiAenderung(was => {
    if (was === 'countdown') runde.countdownMs = E.countdown * 1000;
    else if (was === 'wach') { if (E.wach) wachHalten(); else wachFreigeben(); }
    else if (was === 'ton' && !E.ton) Ton.musikStopp();
    else if (was === 'hgWechsel' && !E.hgWechsel) Hintergrund.zuruecksetzen();
    letzter = '';
  });

  // ---- Texte (bei Sprachwechsel neu) ----
  function texte() {
    $('modusErster').textContent = t('modusErster');
    $('modusReihenfolge').textContent = t('modusReihenfolge');
    $('modus').setAttribute('aria-label', t('modusFrage'));
    $('nochmal').textContent = t('nochmal');
    $('tonHinweis').textContent = t('tonTippen');
    $('menueKnopf').setAttribute('aria-label', t('menue'));
    document.title = MARKE.name;
    letzter = '';
  }
  document.addEventListener('cavepick:sprache', texte);

  // ---- Anzeigen über dem Spielfeld: nur ändern, wenn sich etwas geändert hat ----
  let letzter = '';
  function ui() {
    const p = runde.phase, n = runde.anzahl;
    const liegt = (p === 'warten' || p === 'zaehlen') && n > 0;
    let hinweis = '', zahl = '';
    if (p === 'warten') hinweis = t(n === 1 ? 'hinweisEiner' : 'hinweisWarten');
    else if (p === 'zaehlen') { hinweis = t('hinweisZaehlen'); zahl = String(runde.restSekunden()); }
    else if (p === 'losen') hinweis = t('hinweisLosen');
    const tonFrei = Ton.bereit();
    const schluessel = [p, n, hinweis, zahl, E.modus, tonFrei, E.ton, i18n.aktuelle()].join('|');
    if (schluessel === letzter) return;
    letzter = schluessel;

    $('hinweis').textContent = hinweis;
    $('zahl').textContent = zahl;
    const zaehler = $('zaehler');
    zaehler.hidden = !liegt;
    if (liegt) zaehler.textContent = t('fingerErkannt')[n === 1 ? 'eins' : 'mehr'].replace('{n}', n);
    $('wasserzeichen').hidden = !(p === 'warten' && n === 0);
    $('nochmal').hidden = p !== 'ergebnis';
    $('tonHinweis').hidden = !(E.ton && Ton.unterstuetzt() && !tonFrei && p === 'warten' && n === 0);
    // Solange Finger auf dem Feld liegen oder das Los läuft, reagieren Knöpfe nicht: Berührungen gehen dann ans Spielfeld
    const gesperrt = p === 'losen' || liegt;
    $('unten').classList.toggle('gesperrt', gesperrt);
    $('menueKnopf').classList.toggle('gesperrt', gesperrt);
    $('modus').classList.toggle('inaktiv', p === 'zaehlen' || p === 'losen');
    document.querySelectorAll('#modus [data-modus]').forEach(b => {
      const an = b.dataset.modus === E.modus;
      b.classList.toggle('an', an); b.setAttribute('aria-pressed', String(an));
    });
  }

  // ---- Bild für Bild ----
  // Ein Fehler in einem Bild darf die Schleife nie anhalten: sonst läuft weder der Countdown noch das Los weiter.
  function schleife() {
    requestAnimationFrame(schleife);
    try {
      runde.tick();
      Zeichner.bild({
        t: jetzt(), phase: runde.phase, finger: runde.finger(), modus: E.modus,
        fortschritt: runde.fortschritt(), lichtPlatz: runde.lichtPlatz(), stil,
        ergebnisZeit: runde.ergebnisZeit(), gewinnerPlatz: runde.gewinnerPlatz, losenMs: LOSEN_MS
      });
      ui();
    } catch (fehler) {
      console.error(fehler);
    }
  }
  texte();
  requestAnimationFrame(schleife);

  // Für Tests im Browser
  window.CAVEpick = { runde, einstellungen: E, stil: () => stil, pruefhilfe };

  // ---- Nach einem Update einmal „Was ist neu“ zeigen (nicht bei Tests; ?neu=aus unterdrückt, ?neu=an erzwingt) ----
  (function neuNachUpdate() {
    const q = location.search;
    if (q.includes('neu=aus') || (navigator.webdriver && !q.includes('neu=an'))) return;
    if (E.neuGesehen === MARKE.version && !q.includes('neu=an')) return;
    const uhr = setInterval(() => {
      if (document.getElementById('splash')) return;            // erst nach dem Startbild
      if (runde.phase !== 'warten' || runde.anzahl > 0 || Menue.offen()) return;
      clearInterval(uhr);
      E.neuGesehen = MARKE.version; store.sichern();
      Menue.neuOeffnen();
    }, 400);
  })();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !location.search.includes('sw=aus')) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline-Speicher weiter */ });
  }
})();
