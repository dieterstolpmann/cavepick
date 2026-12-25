// Verdrahtung: Runde, Berührung, Zeichnen, Ton, Menü und die Anzeigen über dem Spielfeld.
(function () {
  const $ = id => document.getElementById(id);
  const E = store.einstellungen, t = (k, v) => i18n.t(k, v);
  const jetzt = () => performance.now();
  const LOSEN_MS = 3000;
  // Sechs Los-Effekte mit je eigener Musik; bei jedem Los zufällig einer, nie zweimal derselbe hintereinander
  const STILE = Ton.stile;
  // nur für Tests: erzwingt einen Stil, zeigt die Einladung, löst „neue Version“ aus
  const pruefhilfe = { stilFest: null, einladung: () => einladung, neueVersion: () => { neueVersion = true; letzter = ''; } };
  let stil = 0, letzterStil = -1;
  let vorigeRundeFertig = false;   // Hintergrund wechselt erst, wenn schon eine Runde bis zum Ergebnis lief
  function stilWaehlen() {
    if (Number.isInteger(pruefhilfe.stilFest)) return pruefhilfe.stilFest % STILE;
    return Runde.naechsterStil(letzterStil, STILE);
  }

  const klemme = (x, a, b) => Math.max(a, Math.min(b, x));
  let neuBis = 0;                  // bis dahin zeigt der Hinweis „Countdown beginnt neu“
  let neueVersion = false;         // eine neuere Fassung der App ist schon im Gerät (Service Worker)
  let einladung = 0, leerSeit = null;   // 0..1: Einladung auf dem leeren Feld (Ringe, die zum Auflegen einladen)
  Ton.lautstaerke(E.lautstaerke);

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
      } else if (d.phase === 'ergebnis') {
        vorigeRundeFertig = true;
        E.gespielt = (E.gespielt | 0) + 1; store.sichern();
        $('ansage').textContent = ansageText();
      }
      if (d.phase === 'warten' || d.phase === 'zaehlen') $('ansage').textContent = '';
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
    } else if (art === 'finger') {
      if (d.art === 'auf') vib(10);
      // Der Countdown lief schon spürbar und beginnt jetzt wegen einer geänderten Fingerzahl von vorn: sichtbar und hörbar machen.
      // (Finger, die gleichzeitig aufgelegt werden, lösen das nicht aus: dann lief der Countdown noch nicht.)
      if (runde.phase === 'zaehlen' && !document.hidden && (d.art === 'auf' || d.anzahl >= 2) && runde.fortschritt() * runde.countdownMs >= 500) {
        neuBis = jetzt() + 1700; Zeichner.zucken(jetzt()); vib([25, 35, 25]);
        if (E.ton) Ton.tick();
      }
    } else if (art === 'voll') {
      meldung(t('maximum', { n: d.max }));
    }
  }
  // Ansage des Ergebnisses für Screenreader: Farbe der Kugel(n); ohne Screenreader unsichtbar
  function ansageText() {
    const fl = runde.finger(), namen = t('farbNamen');
    if (!fl.length || runde.gewinnerPlatz < 0) return '';
    const name = f => namen[f.farbe % namen.length];
    if (E.modus === 'erster') return t('ansageErster', { farbe: name(fl[runde.gewinnerPlatz]) });
    return t('ansageReihenfolge', { liste: fl.slice().sort((a, b) => a.rang - b.rang).map(f => f.rang + '. ' + name(f)).join(', ') });
  }
  // Randstreifen: Finger ganz am Rand werden nicht angelegt (Wischgesten des Geräts), die App sagt es
  Beruehrung($('feld'), runde, { rand: 20, beiRand: () => { meldung(t('randHinweis')); vib(20); } });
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
    if (runde.phase === 'ergebnis') $('ansage').textContent = ansageText();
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
    else if (was === 'lautstaerke') { Ton.lautstaerke(E.lautstaerke); if (E.ton) Ton.ping(); }   // kurz vorhören
    else if (was === 'hgWechsel' && !E.hgWechsel) Hintergrund.zuruecksetzen();
    letzter = '';
  });

  // ---- Texte (bei Sprachwechsel neu) ----
  function texte() {
    $('modusErster').textContent = t('modusErster');
    $('modusReihenfolge').textContent = t('modusReihenfolge');
    $('modus').setAttribute('aria-label', t('modusFrage'));
    $('nochmal').textContent = t('nochmal');
    $('updateHinweis').textContent = t('updateHinweis');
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
    else if (p === 'zaehlen') { hinweis = t(jetzt() < neuBis ? 'hinweisNeu' : 'hinweisZaehlen'); zahl = String(runde.restSekunden()); }
    else if (p === 'losen') hinweis = t('hinweisLosen');
    const tonFrei = Ton.bereit();
    const schluessel = [p, n, hinweis, zahl, E.modus, tonFrei, E.ton, i18n.aktuelle(), neueVersion].join('|');
    if (schluessel === letzter) return;
    letzter = schluessel;

    $('hinweis').textContent = hinweis;
    $('zahl').textContent = zahl;
    const zaehler = $('zaehler');
    zaehler.hidden = !liegt;
    if (liegt) zaehler.textContent = t('fingerErkannt')[n === 1 ? 'eins' : 'mehr'].replace('{n}', n);
    $('wasserzeichen').hidden = !(p === 'warten' && n === 0);
    $('nochmal').hidden = p !== 'ergebnis';
    $('updateHinweis').hidden = !(neueVersion && p === 'warten' && n === 0);   // nie mitten im Spiel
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
      // Einladung: erst nach einer kurzen Pause auf dem leeren Feld (bei geübten Spielern nach 5 s), dann weich einblenden
      const leer = runde.phase === 'warten' && runde.anzahl === 0 && !Menue.offen() && !$('splash');
      if (!leer) leerSeit = null; else if (leerSeit === null) leerSeit = jetzt();
      einladung = leer ? klemme((jetzt() - leerSeit - (E.gespielt >= 3 ? 5000 : 700)) / 900, 0, 1) : 0;
      Zeichner.bild({
        einladung,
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
    // Hatte die Seite schon einen Service Worker, als sie geladen wurde, dann bedeutet ein späterer Wechsel: Es gibt eine neuere
    // Fassung. Die laufende Seite zeigt noch die alte, deshalb der Hinweis „Neue Version bereit“ (nie mitten im Spiel).
    const hatteWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatteWorker) { neueVersion = true; letzter = ''; } });
    navigator.serviceWorker.register('sw.js').then(reg => {
      // Eine offen gebliebene App fragt beim Zurückkehren nach, ob es etwas Neues gibt
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => { /* ohne Offline-Speicher weiter */ });
  }
  $('updateHinweis').addEventListener('click', () => location.reload());
})();
