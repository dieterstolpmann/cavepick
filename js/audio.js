// Musik und Klänge, im Gerät selbst erzeugt (Web Audio): keine Musikdateien, keine Lizenzfragen, offline nutzbar.
// Browser lassen Ton erst nach einer Berührung zu, die der Finger LOSLÄSST (iPhone und Android-Chrome):
// freischalten() wird deshalb bei jedem pointerup/touchend aufgerufen. Das Bild wartet nie auf den Ton.
window.Ton = (function () {
  let ctx = null, entsperrt = false, musik = null;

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

  // Leise Musik für die Dauer des Loses: warme Klangfläche, darüber eine Tonfolge, die schneller und höher wird,
  // und ein dezentes Ticken bei jedem Sprung des Lichtkegels.
  function musikStart(dauerMs, sprungZeiten) {
    musikStopp();
    if (!bereit()) return;
    const c = ctx, t0 = c.currentTime + 0.05, d = dauerMs / 1000;
    const meister = c.createGain();
    meister.gain.setValueAtTime(0.0001, t0);
    meister.gain.exponentialRampToValueAtTime(0.5, t0 + 0.35);
    meister.gain.setValueAtTime(0.5, t0 + d - 0.35);
    meister.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.1);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, t0);
    filter.frequency.exponentialRampToValueAtTime(2600, t0 + d);
    filter.connect(meister); meister.connect(c.destination);

    const quellen = [];
    // Klangfläche: C-Dur mit hoher Terz, leicht verstimmt für Wärme
    [[130.81, 0], [196.0, 0], [329.63, 0], [196.0, 5], [261.63, -5]].forEach(function (p) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = p[0]; o.detune.value = p[1];
      g.gain.value = 0.07;
      o.connect(g); g.connect(filter);
      o.start(t0); o.stop(t0 + d + 0.3);
      quellen.push(o);
    });
    // Tonfolge in C-Dur-Pentatonik: wandert auf und ab, Abstand schrumpft von 0,22 s auf 0,09 s
    const leiter = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    let t = t0 + 0.1, i = 0, richtung = 1;
    while (t < t0 + d - 0.15) {
      const anteil = (t - t0) / d;
      note(c, filter, 'sine', leiter[i], t, 0.32, 0.05 + 0.04 * anteil);
      if (i + richtung < 0 || i + richtung >= Math.min(leiter.length, 5 + Math.floor(anteil * 5))) richtung = -richtung;
      i = Math.max(0, i + richtung);
      t += 0.22 - 0.13 * anteil;
    }
    // Ticken beim Springen des Lichtkegels
    (sprungZeiten || []).forEach(function (ms) {
      const s = t0 + ms / 1000;
      if (s < t0 + d) note(c, meister, 'triangle', 820, s, 0.05, 0.05);
    });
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
    meister.gain.value = 0.42;
    meister.connect(c.destination);
    [[880, 0], [1318.5, 0.13]].forEach(function (n) {
      [[1, 0.32, 1.7], [2.0, 0.14, 1.1], [3.01, 0.08, 0.7], [4.2, 0.04, 0.4]].forEach(function (p) {
        note(c, meister, 'sine', n[0] * p[0], t0 + n[1], p[2], p[1]);
      });
    });
  }

  return { freischalten: freischalten, bereit: bereit, unterstuetzt: unterstuetzt, musikStart: musikStart, musikStopp: musikStopp, ping: ping };
})();
