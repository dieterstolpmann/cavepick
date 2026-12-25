// Musik und Klänge, im Gerät selbst erzeugt (Web Audio): keine Musikdateien, keine Lizenzfragen, offline nutzbar.
// Browser lassen Ton erst nach einer Berührung zu, die der Finger LOSLÄSST (iPhone und Android-Chrome):
// freischalten() wird deshalb bei jedem pointerup/touchend aufgerufen. Das Bild wartet nie auf den Ton.
window.Ton = (function () {
  let ctx = null, entsperrt = false, musik = null, lautstaerkeFaktor = 1;

  function holen() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; }
    return ctx;
  }

  function freischalten() {
    const c = holen();
    if (!c) return;
    if (c.state !== 'running') c.resume().catch(function () { /* nächster Versuch bei der nächsten Berührung */ });
    if (!entsperrt) {
      // iPhone: erst ein (stiller) Klang aus der Berührung heraus schaltet den Ton wirklich frei
      try {
        const puffer = c.createBuffer(1, 1, 22050), quelle = c.createBufferSource();
        quelle.buffer = puffer; quelle.connect(c.destination); quelle.start(0);
        entsperrt = true;
      } catch (e) { /* ohne Ton weiter */ }
    }
  }
  const bereit = () => !!ctx && ctx.state === 'running';
  const unterstuetzt = () => !!(window.AudioContext || window.webkitAudioContext);

  // Ein Ton mit weichem Anschlag und Ausklang
  function note(c, ziel, art, freq, start, dauer, pegel) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = art; o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(pegel, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dauer);
    o.connect(g); g.connect(ziel);
    o.start(start); o.stop(start + dauer + 0.05);
  }

  // Rauschen als Klangquelle (Donner, Grollen, Hi-Hat): braun = dumpf, weiß = hell
  function rauschen(c, sek, braun) {
    const n = Math.floor(c.sampleRate * sek), puffer = c.createBuffer(1, n, c.sampleRate), d = puffer.getChannelData(0);
    let letzter = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (braun) { letzter = (letzter + 0.02 * w) / 1.02; d[i] = letzter * 3.5; } else d[i] = w;
    }
    return puffer;
  }
  function rauschQuelle(c, sek, braun, ziel, pegel, start, schleife) {
    const q = c.createBufferSource(), g = c.createGain();
    q.buffer = rauschen(c, sek, braun); q.loop = !!schleife;
    g.gain.value = pegel;
    q.connect(g); g.connect(ziel);
    q.start(start);
    return { quelle: q, regler: g };
  }
  // Trommel: Sinus, der schnell von hoch nach tief fällt
  function trommel(c, ziel, start, hoch, pegel) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(hoch, start); o.frequency.exponentialRampToValueAtTime(45, start + 0.2);
    g.gain.setValueAtTime(pegel, start); g.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);
    o.connect(g); g.connect(ziel); o.start(start); o.stop(start + 0.3);
  }
  // Glöckchen einer Spieluhr: Grundton plus ein unharmonischer Oberton
  function glocke(c, ziel, freq, start, pegel) {
    note(c, ziel, 'sine', freq, start, 1.0, pegel);
    note(c, ziel, 'sine', freq * 2.76, start, 0.45, pegel * 0.3);
  }
  // Eigene Zeitfolgen: nicht öfter als `abstand` Sekunden, damit dichte Sprünge am Anfang nicht knattern
  function ausduennen(sprung, abstand) {
    const aus = []; let letzter = -1e9;
    (sprung || []).forEach(function (ms) { if (ms - letzter >= abstand * 1000) { aus.push(ms); letzter = ms; } });
    return aus;
  }

  // Sechs Klangstile, passend zu den sechs Bildeffekten (Nummer = Stil in app.js/zeichnen.js).
  // k: { c, f: Filter (Klangfarbe), m: Hauptregler, t0, d, sprung: Sprungzeiten in ms, q: Quellen zum späteren Stoppen }
  const STILE = [
    // 0 Lichtkegel: warme Klangfläche, Pentatonik-Tonfolge, die schneller und höher wird, leises Ticken
    { filter: [500, 2600], bauen: function (k) {
      const c = k.c;
      [[130.81, 0], [196.0, 0], [329.63, 0], [196.0, 5], [261.63, -5]].forEach(function (p) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.value = p[0]; o.detune.value = p[1];
        g.gain.value = 0.07; o.connect(g); g.connect(k.f);
        o.start(k.t0); o.stop(k.t0 + k.d + 0.3); k.q.push(o);
      });
      const leiter = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
      let t = k.t0 + 0.1, i = 0, richtung = 1;
      while (t < k.t0 + k.d - 0.15) {
        const anteil = (t - k.t0) / k.d;
        note(c, k.f, 'sine', leiter[i], t, 0.32, 0.05 + 0.04 * anteil);
        if (i + richtung < 0 || i + richtung >= Math.min(leiter.length, 5 + Math.floor(anteil * 5))) richtung = -richtung;
        i = Math.max(0, i + richtung);
        t += 0.22 - 0.13 * anteil;
      }
      k.sprung.forEach(function (ms) { note(c, k.m, 'triangle', 820, k.t0 + ms / 1000, 0.05, 0.05); });
    } },
    // 1 Blitz: dunkles Brummen, anschwellendes Grollen, Zisch-Töne bei jedem Sprung, Donner beim Landen
    { filter: [260, 1600], bauen: function (k) {
      const c = k.c;
      [[55, -6], [82.41, 6], [110, 0]].forEach(function (p) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sawtooth'; o.frequency.value = p[0]; o.detune.value = p[1];
        g.gain.value = 0.05; o.connect(g); g.connect(k.f);
        o.start(k.t0); o.stop(k.t0 + k.d + 0.3); k.q.push(o);
      });
      const r = rauschQuelle(c, 1.5, true, k.f, 0.0001, k.t0, true);
      r.regler.gain.exponentialRampToValueAtTime(0.35, k.t0 + k.d * 0.8);
      k.q.push(r.quelle);
      ausduennen(k.sprung, 0.045).forEach(function (ms) {
        const s = k.t0 + ms / 1000;
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(2200, s); o.frequency.exponentialRampToValueAtTime(260, s + 0.09);
        g.gain.setValueAtTime(0.045, s); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.11);
        o.connect(g); g.connect(k.m); o.start(s); o.stop(s + 0.13);
      });
      const donner = rauschQuelle(c, 1.2, true, k.m, 0.0001, k.t0 + k.d * 0.8, false);
      donner.regler.gain.setValueAtTime(0.6, k.t0 + k.d * 0.8);
      donner.regler.gain.exponentialRampToValueAtTime(0.0001, k.t0 + k.d * 0.8 + 1.1);
      k.q.push(donner.quelle);
    } },
    // 2 Sonar-Wellen: ruhige Moll-Fläche, Sonar-Pings mit Echo, einzelne weiche Töne
    { filter: [700, 3000], bauen: function (k) {
      const c = k.c;
      [146.83, 220.0, 349.23].forEach(function (fr) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = fr; g.gain.value = 0.09;
        o.connect(g); g.connect(k.f); o.start(k.t0); o.stop(k.t0 + k.d + 0.3); k.q.push(o);
      });
      const bus = c.createGain(), echo = c.createDelay(1), rueck = c.createGain();
      echo.delayTime.value = 0.19; rueck.gain.value = 0.38;
      bus.connect(k.m); bus.connect(echo); echo.connect(rueck); rueck.connect(echo); echo.connect(k.m);
      ausduennen(k.sprung, 0.085).forEach(function (ms) {
        const anteil = ms / (k.d * 1000);
        note(c, bus, 'sine', 700 + 520 * anteil, k.t0 + ms / 1000, 0.45, 0.05);
      });
      const leiter = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33];
      let t = k.t0 + 0.2;
      while (t < k.t0 + k.d - 0.3) {
        const anteil = (t - k.t0) / k.d;
        note(c, k.f, 'sine', leiter[Math.floor(Math.random() * leiter.length)], t, 0.6, 0.035);
        t += 0.46 - 0.2 * anteil;
      }
    } },
    // 3 Feuer: Trommeln, die schneller werden, ein tiefer Grundton und leises Holzklopfen bei den Sprüngen
    { filter: [700, 2400], bauen: function (k) {
      const c = k.c;
      [[55, 'sine', 0.09], [82.41, 'triangle', 0.05]].forEach(function (p) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = p[1]; o.frequency.value = p[0]; g.gain.value = p[2];
        o.connect(g); g.connect(k.f); o.start(k.t0); o.stop(k.t0 + k.d + 0.3); k.q.push(o);
      });
      let t = k.t0 + 0.05, schlag = 0;
      while (t < k.t0 + k.d - 0.1) {
        const anteil = (t - k.t0) / k.d;
        trommel(c, k.m, t, schlag % 4 === 0 ? 120 : 175, schlag % 4 === 0 ? 0.42 : 0.26);
        if (schlag % 2 === 1) note(c, k.m, 'triangle', 1100, t + 0.02, 0.03, 0.03);
        t += 0.3 - 0.16 * anteil; schlag++;
      }
      ausduennen(k.sprung, 0.07).forEach(function (ms) { note(c, k.m, 'triangle', 640, k.t0 + ms / 1000, 0.04, 0.03); });
    } },
    // 4 Sternschnuppen: Spieluhr, die aufsteigend perlt, funkelndes Schimmern, Glitzern bei den Sprüngen
    { filter: [1500, 6000], bauen: function (k) {
      const c = k.c;
      const leiter = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98];
      let t = k.t0 + 0.05, i = 0;
      while (t < k.t0 + k.d - 0.15) {
        const anteil = (t - k.t0) / k.d;
        glocke(c, k.f, leiter[i % leiter.length], t, 0.05 + 0.03 * anteil);
        i++; if (i >= 4 + Math.floor(anteil * 6)) i = 0;
        t += 0.17 - 0.08 * anteil;
      }
      [1046.5, 1567.98].forEach(function (fr, j) {
        const o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = 'sine'; o.frequency.value = fr; o.detune.value = j ? 7 : -7; g.gain.value = 0.02;
        lfo.frequency.value = 5 + j; lg.gain.value = 0.012; lfo.connect(lg); lg.connect(g.gain);
        o.connect(g); g.connect(k.f);
        o.start(k.t0); o.stop(k.t0 + k.d + 0.3); lfo.start(k.t0); lfo.stop(k.t0 + k.d + 0.3); k.q.push(o, lfo);
      });
      ausduennen(k.sprung, 0.07).forEach(function (ms) {
        note(c, k.m, 'sine', 2093 + 1000 * Math.random(), k.t0 + ms / 1000, 0.14, 0.022);
      });
    } },
    // 5 Disco: Rechteck-Arpeggio zu Am-F-C-G, pumpender Bass, Hi-Hat, „Münz“-Piepser bei den Sprüngen
    { filter: [1200, 4500], bauen: function (k) {
      const c = k.c;
      const akkorde = [[220.0, 261.63, 329.63], [174.61, 220.0, 261.63], [261.63, 329.63, 392.0], [196.0, 246.94, 293.66]];
      const muster = [0, 1, 2, 1, 0, 1, 2, 2];
      const hoch = c.createBiquadFilter(); hoch.type = 'highpass'; hoch.frequency.value = 6500; hoch.connect(k.m);
      let t = k.t0 + 0.05, schritt = 0;
      while (t < k.t0 + k.d - 0.12) {
        const anteil = (t - k.t0) / k.d;
        const akkord = akkorde[Math.floor(schritt / 8) % akkorde.length];
        note(c, k.f, 'square', akkord[muster[schritt % 8]] * 2, t, 0.1, 0.03);
        if (schritt % 4 === 0) note(c, k.f, 'square', akkord[0] / 2, t, 0.2, 0.06);
        if (schritt % 2 === 1) {
          const h = rauschQuelle(c, 0.06, false, hoch, 0.0001, t, false);
          h.regler.gain.setValueAtTime(0.05, t); h.regler.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          k.q.push(h.quelle);
        }
        t += 0.125 - 0.03 * anteil; schritt++;
      }
      ausduennen(k.sprung, 0.09).forEach(function (ms) {
        const s = k.t0 + ms / 1000;
        note(c, k.m, 'square', 988, s, 0.05, 0.022);
        note(c, k.m, 'square', 1319, s + 0.05, 0.08, 0.022);
      });
    } }
  ];
  const ANZAHL_STILE = STILE.length;

  // Leise Musik für die Dauer des Loses im gewählten Stil (0 bis 5)
  function musikStart(dauerMs, sprungZeiten, stil) {
    musikStopp();
    if (!bereit()) return;
    const st = STILE[(stil | 0) % ANZAHL_STILE] || STILE[0];
    const c = ctx, t0 = c.currentTime + 0.05, d = dauerMs / 1000;
    const meister = c.createGain(), spitze = 0.5 * lautstaerkeFaktor;
    meister.gain.setValueAtTime(0.0001, t0);
    meister.gain.exponentialRampToValueAtTime(spitze, t0 + 0.35);
    meister.gain.setValueAtTime(spitze, t0 + d - 0.35);
    meister.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.1);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(st.filter[0], t0);
    filter.frequency.exponentialRampToValueAtTime(st.filter[1], t0 + d);
    filter.connect(meister); meister.connect(c.destination);
    const quellen = [];
    try {
      st.bauen({ c: c, f: filter, m: meister, t0: t0, d: d, sprung: sprungZeiten || [], q: quellen });
    } catch (e) { /* Klangfehler dürfen das Los nie stören */ }
    musik = { meister: meister, quellen: quellen };
  }
  function musikStopp() {
    if (!musik || !ctx) { musik = null; return; }
    const m = musik; musik = null;
    try {
      const jetzt = ctx.currentTime;
      m.meister.gain.cancelScheduledValues(jetzt);
      m.meister.gain.setValueAtTime(Math.max(m.meister.gain.value, 0.0001), jetzt);
      m.meister.gain.exponentialRampToValueAtTime(0.0001, jetzt + 0.15);
      m.quellen.forEach(function (o) { try { o.stop(jetzt + 0.2); } catch (e) { /* schon gestoppt */ } });
    } catch (e) { /* ohne Ton weiter */ }
  }

  // Heller Glockenton, dahinter eine Quinte höher
  function ping() {
    if (!bereit()) return;
    const c = ctx, t0 = c.currentTime + 0.02;
    const meister = c.createGain();
    meister.gain.value = 0.42 * lautstaerkeFaktor;
    meister.connect(c.destination);
    [[880, 0], [1318.5, 0.13]].forEach(function (n) {
      [[1, 0.32, 1.7], [2.0, 0.14, 1.1], [3.01, 0.08, 0.7], [4.2, 0.04, 0.4]].forEach(function (p) {
        note(c, meister, 'sine', n[0] * p[0], t0 + n[1], p[2], p[1]);
      });
    });
  }

  // Kurzes „Tock“ in zwei fallenden Tönen: Der Countdown beginnt neu, weil sich die Fingerzahl geändert hat
  function tick() {
    if (!bereit()) return;
    const c = ctx, t0 = c.currentTime + 0.01;
    const meister = c.createGain();
    meister.gain.value = 0.5 * lautstaerkeFaktor;
    meister.connect(c.destination);
    note(c, meister, 'triangle', 392, t0, 0.1, 0.16);
    note(c, meister, 'triangle', 294, t0 + 0.08, 0.14, 0.16);
  }
  // Prozent aus den Einstellungen (10 bis 150); 100 = so laut wie bisher
  function lautstaerke(prozent) {
    const p = Number(prozent);
    lautstaerkeFaktor = (isFinite(p) ? Math.max(10, Math.min(150, p)) : 100) / 100;
  }

  return { freischalten: freischalten, bereit: bereit, unterstuetzt: unterstuetzt, musikStart: musikStart, musikStopp: musikStopp, ping: ping, tick: tick, lautstaerke: lautstaerke, stile: ANZAHL_STILE };
})();
