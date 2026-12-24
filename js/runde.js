// Ablauf einer Runde: Finger verwalten, Countdown, Los, Ergebnis. Kein Zeichnen, kein Bildschirm:
// Uhr und Zufall werden hineingereicht, damit tests/runde.test.js alles prüfen kann.
//
// Phasen:  warten -> zaehlen -> losen -> ergebnis -> (neu) warten
//   warten    weniger als 2 Finger liegen
//   zaehlen   mindestens 2 Finger, Countdown läuft; jede Änderung der Fingerzahl startet ihn von vorn
//   losen     Teilnehmer und Reihenfolge stehen fest, der Lichtkegel läuft (nur noch Anzeige)
//   ergebnis  Gewinner und Ränge stehen da, bis „Nochmal“
(function (wurzel, bauen) {
  if (typeof module === 'object' && module.exports) module.exports = bauen();
  else wurzel.Runde = bauen();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_FINGER = 10;

  // Matte, gut unterscheidbare Farben. Gold bleibt dem Gewinner vorbehalten.
  const FARBEN = ['#3B76C4', '#D1493B', '#4C9A4A', '#8553B5', '#25A3A3', '#D2548F', '#B0702E', '#6B7A99', '#8A9A3B', '#C98BD0'];

  // Zufallszahl 0 bis n-1 aus dem Zufall des Geräts. Verwerfen statt Rest, damit keine Zahl bevorzugt wird.
  function zufallsZahl(n) {
    const grenze = Math.floor(0x100000000 / n) * n;
    const feld = new Uint32Array(1);
    let x;
    do { globalThis.crypto.getRandomValues(feld); x = feld[0]; } while (x >= grenze);
    return x % n;
  }

  // Fisher-Yates: jede Reihenfolge ist gleich wahrscheinlich.
  function mischen(liste, zufall) {
    const a = liste.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = zufall(i + 1);
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---- Lichtkegel beim Los: springt von Kugel zu Kugel, wird langsamer, landet auf dem Gewinner ----
  const LANDEN = 0.8; // Anteil der Los-Zeit, nach dem der Kegel stehen bleibt
  const sprungZahl = n => Math.max(12, n * 2 + 6);
  // Zeitpunkt (ms ab Start des Loses) des k-ten Sprungs: anfangs schnell, dann immer langsamer
  function sprungZeit(k, n, losenMs) {
    const H = sprungZahl(n), u = k / H;
    return LANDEN * losenMs * (0.1 * u + 0.9 * Math.pow(u, 2.4));
  }
  function sprungZeiten(n, losenMs) {
    const z = [];
    for (let k = 1; k <= sprungZahl(n); k++) z.push(sprungZeit(k, n, losenMs));
    return z;
  }
  // Welche Kugel (Platz in der Teilnehmerliste) leuchtet nach t ms? Endet immer beim Gewinner.
  function lichtIndex(t, n, gewinner, losenMs) {
    const H = sprungZahl(n);
    let k = 0;
    while (k < H && sprungZeit(k + 1, n, losenMs) <= t) k++;
    return ((gewinner - (H - k)) % n + n) % n;
  }

  // Los-Effekt für die nächste Runde: zufällig aus `anzahl` Stilen, aber nie derselbe wie `letzter` (-1 = noch keiner)
  function naechsterStil(letzter, anzahl, zufall) {
    zufall = zufall || zufallsZahl;
    if (anzahl < 2) return 0;
    if (letzter < 0 || letzter >= anzahl) return zufall(anzahl);
    const s = zufall(anzahl - 1);          // eine Zahl aus den übrigen Stilen, ohne Verwerfen
    return s >= letzter ? s + 1 : s;
  }

  function neu(optionen) {
    const o = Object.assign({
      jetzt: () => Date.now(),
      zufall: zufallsZahl,
      countdownMs: 3000,
      losenMs: 3000,
      sperreMs: 900,        // so lange nach dem Ergebnis startet ein neu aufgelegter Finger noch keine neue Runde
      max: MAX_FINGER,
      an: null              // an(ereignis, daten): 'phase', 'finger', 'voll'
    }, optionen);

    let phase = 'warten';
    const liegen = new Map();   // alle Finger, die gerade auf dem Feld liegen: id -> {id, x, y, farbe}
    let zaehlStart = 0, losenStart = 0, ergebnisStart = 0;
    let teilnehmer = [], gewinnerPlatz = -1;
    const melde = (e, d) => { if (o.an) o.an(e, d); };

    function setzePhase(neue) {
      if (neue === phase) return;
      const alt = phase;
      phase = neue;
      melde('phase', { phase: neue, alt });
    }
    function freieFarbe() {
      const belegt = new Set([...liegen.values()].map(f => f.farbe));
      for (let i = 0; i < FARBEN.length; i++) if (!belegt.has(i)) return i;
      return liegen.size % FARBEN.length;
    }
    // Nach jeder Änderung der Fingerzahl: Phase warten/zaehlen nachziehen
    function fingerzahlGeaendert() {
      if (phase === 'warten' && liegen.size >= 2) { zaehlStart = o.jetzt(); setzePhase('zaehlen'); }
      else if (phase === 'zaehlen') {
        if (liegen.size < 2) setzePhase('warten');
        else zaehlStart = o.jetzt();   // Countdown von vorn
      }
    }
    function zuruecksetzen() {
      teilnehmer = []; gewinnerPlatz = -1;
      setzePhase('warten');
      fingerzahlGeaendert();
    }

    const r = {
      FARBEN,
      get phase() { return phase; },
      get anzahl() { return liegen.size; },
      get max() { return o.max; },
      get gewinnerPlatz() { return gewinnerPlatz; },
      get countdownMs() { return o.countdownMs; },
      set countdownMs(ms) { o.countdownMs = ms; },
      get losenMs() { return o.losenMs; },

      // Finger, die gerade liegen (im Los und im Ergebnis: die eingefrorenen Teilnehmer)
      finger() { return phase === 'losen' || phase === 'ergebnis' ? teilnehmer : [...liegen.values()]; },
      // Fortschritt des Countdowns 0..1 (nur in „zaehlen“)
      fortschritt() { return phase === 'zaehlen' ? Math.min(1, (o.jetzt() - zaehlStart) / o.countdownMs) : 0; },
      restSekunden() { return phase === 'zaehlen' ? Math.max(1, Math.ceil((o.countdownMs - (o.jetzt() - zaehlStart)) / 1000)) : 0; },
      losenZeit() { return phase === 'losen' ? o.jetzt() - losenStart : phase === 'ergebnis' ? o.losenMs : 0; },
      ergebnisZeit() { return phase === 'ergebnis' ? o.jetzt() - ergebnisStart : 0; },
      lichtPlatz() { return phase === 'losen' ? lichtIndex(o.jetzt() - losenStart, teilnehmer.length, gewinnerPlatz, o.losenMs) : phase === 'ergebnis' ? gewinnerPlatz : -1; },

      // 'ok', 'voll' (zu viele Finger) oder 'ignoriert'
      auflegen(id, x, y) {
        if (liegen.has(id)) { liegen.get(id).x = x; liegen.get(id).y = y; return 'ok'; }
        if (liegen.size >= o.max) { melde('voll', { max: o.max }); return 'voll'; }
        const f = { id, x, y, farbe: freieFarbe() };
        liegen.set(id, f);
        melde('finger', { art: 'auf', anzahl: liegen.size });
        if (phase === 'losen') return 'ignoriert';
        if (phase === 'ergebnis') {
          // Ein neuer Finger nach einer kurzen Sperre startet die nächste Runde
          if (o.jetzt() - ergebnisStart >= o.sperreMs) { zuruecksetzen(); return 'ok'; }
          return 'ignoriert';
        }
        fingerzahlGeaendert();
        return 'ok';
      },
      bewegen(id, x, y) {
        const f = liegen.get(id);
        if (f) { f.x = x; f.y = y; }
      },
      abheben(id) {
        if (!liegen.delete(id)) return;
        melde('finger', { art: 'ab', anzahl: liegen.size });
        if (phase === 'warten' || phase === 'zaehlen') fingerzahlGeaendert();
      },
      alleAbheben() { [...liegen.keys()].forEach(id => r.abheben(id)); },

      // „Nochmal“: aus dem Ergebnis (oder jederzeit) zurück auf Anfang. Noch liegende Finger zählen sofort wieder.
      neu() { zuruecksetzen(); },

      // Regelmäßig aufrufen (jedes Bild)
      tick() {
        const jetzt = o.jetzt();
        if (phase === 'zaehlen' && jetzt - zaehlStart >= o.countdownMs) {
          // Teilnehmer einfrieren und die ganze Reihenfolge jetzt auslosen
          teilnehmer = [...liegen.values()].map(f => ({ id: f.id, x: f.x, y: f.y, farbe: f.farbe, rang: 0 }));
          const reihe = mischen(teilnehmer, o.zufall);
          reihe.forEach((f, i) => { f.rang = i + 1; });
          gewinnerPlatz = teilnehmer.indexOf(reihe[0]);
          losenStart = jetzt;
          setzePhase('losen');
        } else if (phase === 'losen' && jetzt - losenStart >= o.losenMs) {
          ergebnisStart = jetzt;
          setzePhase('ergebnis');
        }
      }
    };
    return r;
  }

  return { neu, FARBEN, MAX_FINGER, mischen, zufallsZahl, lichtIndex, sprungZeiten, sprungZahl, naechsterStil };
});
