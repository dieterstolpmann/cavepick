// Zeichnet das Spielfeld: Glut im Hintergrund, Kugeln, Countdown-Ringe, Lichtkegel, Gewinner mit Strahlen, Ziffern.
// Bekommt in jedem Bild einen fertigen „Zustand“ von app.js und entscheidet nichts selbst.
window.Zeichner = (function () {
  const TAU = Math.PI * 2;
  const GOLD = '#F4B31E', GOLD_HELL = '#FFE28A', TINTE = '#2a1c12';
  const klemme = (x, a, b) => Math.max(a, Math.min(b, x));
  const ausBack = u => { const s = 1.70158; u -= 1; return u * u * ((s + 1) * u + s) + 1; };

  let cv, c, w = 0, h = 0, dpr = 1, letzteZeit = 0;
  let reduziert = false;
  let farbe = { text: '#2b2119', dunkel: false };
  let glut = [], funken = [], licht = [], funkenGezuendet = false;
  const erst = new Map();   // id -> Zeitpunkt des ersten Zeichnens (für das Aufpoppen)

  function farbenLesen() {
    const s = getComputedStyle(document.documentElement);
    farbe.text = s.getPropertyValue('--text').trim() || '#2b2119';
    farbe.dunkel = document.documentElement.getAttribute('data-thema') === 'dunkel';
  }
  function glutNeu() {
    const n = Math.round(klemme(w * h / 22000, 14, 40));
    glut = [];
    for (let i = 0; i < n; i++) glut.push({ x: Math.random() * w, y: Math.random() * h, r: 1.4 + Math.random() * 2.2,
      v: 6 + Math.random() * 14, ph: Math.random() * TAU, a: 0.35 + Math.random() * 0.45 });
  }
  function groesse() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const r = cv.getBoundingClientRect();
    w = r.width; h = r.height;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    glutNeu();
  }
  function start(canvas) {
    cv = canvas; c = cv.getContext('2d');
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduziert = rm.matches;
    if (rm.addEventListener) rm.addEventListener('change', e => { reduziert = e.matches; });
    farbenLesen();
    groesse();
    addEventListener('resize', groesse);
    addEventListener('orientationchange', () => setTimeout(groesse, 200));
    document.addEventListener('geruest:thema', farbenLesen);
  }

  // Kugelgröße: mindestens deutlich größer als eine Fingerkuppe, bei vielen Fingern kleiner
  const radius = n => klemme(Math.sqrt(w * h / (Math.max(n, 2) + 3)) / 3.4, 30, 58);
  // Zeichenort einer Kugel: bleibt ganz im Bild, im Ergebnis zusätzlich über den Knöpfen unten (`unten` = Platz dafür)
  const lage = (f, ring, unten) => {
    const m = ring + 6, u = unten || 0;
    return [w < 2 * m ? w / 2 : klemme(f.x, m, w - m), h < 2 * m + u ? (h - u) / 2 : klemme(f.y, m, h - m - u)];
  };

  // ---- Hintergrund: aufsteigende Glutpünktchen wie Lichtstaub in der Höhle ----
  function gluten(dt, t, tempo, hell) {
    const rgb = farbe.dunkel ? '255,190,95' : '205,135,40';
    const basis = (farbe.dunkel ? 0.75 : 0.55) * hell;
    for (const g of glut) {
      if (!reduziert) {
        g.y -= g.v * dt * tempo;
        g.x += Math.sin(g.ph + t * 0.0007) * 8 * dt;
        if (g.y < -8) { g.y = h + 8; g.x = Math.random() * w; }
        if (g.x < -8) g.x = w + 8; else if (g.x > w + 8) g.x = -8;
      }
      const puls = reduziert ? 0.8 : 0.55 + 0.45 * Math.sin(t * 0.0016 + g.ph);
      const a = g.a * puls * basis;
      c.fillStyle = 'rgba(' + rgb + ',' + (a * 0.28).toFixed(3) + ')';
      c.beginPath(); c.arc(g.x, g.y, g.r * 3.2, 0, TAU); c.fill();
      c.fillStyle = 'rgba(' + rgb + ',' + a.toFixed(3) + ')';
      c.beginPath(); c.arc(g.x, g.y, g.r, 0, TAU); c.fill();
    }
  }

  // ---- Bausteine ----
  function ring(x, y, r, breite, stil, alpha) {
    c.globalAlpha = alpha; c.strokeStyle = stil; c.lineWidth = breite;
    c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.stroke(); c.globalAlpha = 1;
  }
  // Eine Kugel im Holzschnitt-Stil: Farbe, Lichtfleck, ein paar Schnittstriche, dicke dunkle Kontur, heller Saum
  function kugel(x, y, r, farbCode, alpha) {
    r = Math.max(0.5, r);
    c.globalAlpha = alpha;
    const kontur = Math.max(3, r * 0.09);
    ring(x, y, r + kontur * 1.1, 1.6, 'rgba(255,255,255,.75)', alpha * 0.9);
    c.globalAlpha = alpha;
    c.fillStyle = farbCode; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.ellipse(x - r * 0.32, y - r * 0.36, r * 0.34, r * 0.2, -0.7, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(42,28,18,.3)'; c.lineWidth = 2; c.lineCap = 'round';
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(x, y, r * (0.58 + i * 0.1), 0.35 + i * 0.12, 1.2 + i * 0.1); c.stroke(); }
    c.strokeStyle = TINTE; c.lineWidth = kontur; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.globalAlpha = 1;
  }
  function ziffer(text, x, y, groesse, alpha) {
    c.globalAlpha = alpha;
    c.font = '800 ' + groesse + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = Math.max(3, groesse * 0.16); c.strokeStyle = TINTE;
    c.strokeText(text, x, y);
    c.fillStyle = '#fff'; c.fillText(text, x, y);
    c.globalAlpha = 1;
  }
  // Kleine Marke am Ring: bleibt sichtbar, auch wenn der Finger die Mitte der Kugel verdeckt
  function plakette(text, x, y, r, alpha) {
    c.globalAlpha = alpha;
    c.fillStyle = '#FFF6E2'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.strokeStyle = TINTE; c.lineWidth = 2.5; c.stroke();
    c.font = '800 ' + (r * 1.25) + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = TINTE; c.fillText(text, x, y + r * 0.04);
    c.globalAlpha = 1;
  }
  function strahlen(x, y, r, t, alpha) {
    c.lineCap = 'round';
    const dreh = reduziert ? 0 : t * 0.00028;
    for (let i = 0; i < 28; i++) {
      const wi = i / 28 * TAU + dreh, lang = i % 2 ? 1.95 : 2.5, p = 1.5 + (reduziert ? 0 : 0.04 * Math.sin(t * 0.004 + i));
      const x0 = x + Math.cos(wi) * r * p, y0 = y + Math.sin(wi) * r * p, x1 = x + Math.cos(wi) * r * lang, y1 = y + Math.sin(wi) * r * lang;
      c.globalAlpha = alpha * 0.85; c.strokeStyle = TINTE; c.lineWidth = 5.5; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.globalAlpha = alpha; c.strokeStyle = GOLD; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    }
    c.globalAlpha = 1;
  }
  function schein(x, y, r, staerke) {
    const g = c.createRadialGradient(x, y, r * 0.5, x, y, r * 3.4);
    g.addColorStop(0, 'rgba(255,214,102,' + (0.75 * staerke).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,214,102,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.4, 0, TAU); c.fill();
  }

  // Im Ergebnis liegen die Kugeln dort, wo die Finger waren, aber nie übereinander: Berühren sich zwei, rücken sie auseinander.
  let ergLage = null;
  function ergebnisLagen(z, R, RR, GRUND, unten) {
    const p = z.finger.map((f, i) => {
      const gew = i === z.gewinnerPlatz, rand = gew ? GRUND : RR;
      const [x, y] = lage(f, rand, unten);
      return { x, y, rand, r: gew ? R * 1.75 : R * 1.2 };
    });
    for (let durchgang = 0; durchgang < 60; durchgang++) {
      let bewegt = false;
      for (let a = 0; a < p.length; a++) {
        for (let b = a + 1; b < p.length; b++) {
          let dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, d = Math.hypot(dx, dy);
          const mind = p[a].r + p[b].r;
          if (d >= mind) continue;
          if (d < 0.01) { dx = 1; dy = 0; d = 1; }
          const s = (mind - d) / 2 / d;
          p[a].x -= dx * s; p[a].y -= dy * s; p[b].x += dx * s; p[b].y += dy * s;
          bewegt = true;
        }
      }
      for (const q of p) { const [x, y] = lage(q, q.rand, unten); q.x = x; q.y = y; }
      if (!bewegt) break;
    }
    return p;
  }

  // ---- ein Bild ----
  // z: t (ms), phase, finger [{id,x,y,farbe,rang}], modus, fortschritt, lichtPlatz, losenZeit, ergebnisZeit, gewinnerPlatz, losenMs
  function bild(z) {
    if (!c) return;
    const dt = Math.min(0.05, Math.max(0.001, (z.t - letzteZeit) / 1000 || 0.016));
    letzteZeit = z.t;
    c.clearRect(0, 0, w, h);

    const losen = z.phase === 'losen', ergebnis = z.phase === 'ergebnis';
    gluten(dt, z.t, losen ? 3.2 : 1, losen ? 1.5 : ergebnis ? 1.2 : 1);

    const n = z.finger.length;
    if (!n) { erst.clear(); licht = []; funken = []; funkenGezuendet = false; return; }
    const R = radius(n), RR = R * 1.3;
    const FARBEN = window.Runde.FARBEN;

    // Aufräumen: Kugeln, die nicht mehr da sind, vergessen (damit sie beim nächsten Auflegen wieder aufpoppen)
    if (!losen && !ergebnis) { const da = new Set(z.finger.map(f => f.id)); for (const id of erst.keys()) if (!da.has(id)) erst.delete(id); }

    if (losen || ergebnis) {
      // Licht-Nachglühen: jede Kugel hat einen Helligkeitswert, der dem Kegel folgt und langsam verblasst
      if (licht.length !== n) licht = new Array(n).fill(0);
      const k = 1 - Math.exp(-dt / 0.11);
      for (let i = 0; i < n; i++) licht[i] += ((i === z.lichtPlatz ? 1 : 0) - licht[i]) * k;
    }

    const unten = ergebnis ? 90 : 0;            // Platz für die Zeile mit Modus-Schalter und „Nochmal“
    const GRUND = R * 2.3;                      // Gewinner samt Strahlen und Marke braucht mehr Rand

    let LP = null;                              // Orte der Kugeln im Ergebnis (nach dem Auseinanderrücken)
    if (ergebnis) {
      const schl = z.finger.map(f => f.id).join(',') + '|' + z.gewinnerPlatz + '|' + w + 'x' + h;
      if (!ergLage || ergLage.schl !== schl) ergLage = { schl, p: ergebnisLagen(z, R, RR, GRUND, unten) };
      LP = ergLage.p;
    } else ergLage = null;

    // Glanz und Strahlen des Gewinners zuerst: Sie liegen hinter allen Kugeln
    if (ergebnis && z.gewinnerPlatz >= 0) {
      const g = LP[z.gewinnerPlatz];
      schein(g.x, g.y, R * 1.35, 0.9 + (reduziert ? 0 : 0.1 * Math.sin(z.t * 0.004)));
      strahlen(g.x, g.y, R * 1.35, z.t, klemme(z.ergebnisZeit / 300, 0, 1));
    }

    // Reihenfolge: Gewinner zuletzt, damit seine Kugel oben liegt
    const reihe = z.finger.map((f, i) => i).sort((a, b) => (ergebnis && a === z.gewinnerPlatz) - (ergebnis && b === z.gewinnerPlatz));
    for (const i of reihe) {
      const f = z.finger[i];
      if (!erst.has(f.id)) erst.set(f.id, z.t);
      const pop = reduziert ? 1 : ausBack(klemme((z.t - erst.get(f.id)) / 240, 0, 1));
      const gewinner = ergebnis && i === z.gewinnerPlatz;
      const [x, y] = ergebnis ? [LP[i].x, LP[i].y] : lage(f, RR, 0);
      const col = FARBEN[f.farbe % FARBEN.length];

      if (!losen && !ergebnis) {
        // Auflegen und Countdown: Ring um jeden Finger, der Fortschritt läuft als Bogen herum
        const atmen = reduziert ? 0 : 3 * Math.sin(z.t * 0.006 + i);
        const rr = Math.max(1, RR * pop + atmen);   // nie negativ, auch im allerersten Bild der Kugel
        ring(x, y, rr, 2, farbe.text, 0.35);
        if (z.phase === 'zaehlen') {
          c.globalAlpha = 0.95; c.strokeStyle = farbe.text; c.lineWidth = 5; c.lineCap = 'round';
          c.beginPath(); c.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + z.fortschritt * TAU); c.stroke(); c.globalAlpha = 1;
        }
        kugel(x, y, R * pop, col, 1);
      } else if (losen) {
        const l = licht[i];
        if (l > 0.02) schein(x, y, R, l);
        const sz = 1 + 0.12 * l;
        kugel(x, y, R * sz, col, 0.82 + 0.18 * l);
        if (l > 0.05) ring(x, y, RR * sz, 3 + 2 * l, GOLD, l);
      } else {
        const alter = z.ergebnisZeit;
        if (gewinner) {
          const einsatz = reduziert ? 1 : ausBack(klemme(alter / 520, 0, 1));
          const puls = reduziert ? 0 : 0.04 * Math.sin(z.t * 0.005);
          const gr = R * 1.35 * einsatz * (1 + puls);
          ring(x, y, gr * 1.22, 6, col, 1);          // die eigene Farbe des Spielers bleibt als Ring erkennbar
          kugel(x, y, gr, GOLD, 1);
          c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(x - gr * 0.3, y - gr * 0.34, gr * 0.32, gr * 0.18, -0.7, 0, TAU); c.fill();
          if (z.modus === 'reihenfolge') {
            ziffer('1.', x, y, gr * 0.95, 1);
            plakette('1.', x + gr * 1.32 * 0.72, y - gr * 1.32 * 0.72, R * 0.46, 1);
          }
        } else if (z.modus === 'erster') {
          kugel(x, y, R * 0.85, col, 0.28);
        } else {
          const a = reduziert ? 1 : klemme((alter - 80 * f.rang) / 300, 0, 1);
          ring(x, y, RR, 2, farbe.text, 0.35);
          kugel(x, y, R, col, 1);
          ziffer(f.rang + '.', x, y, R * 0.95, a);
          plakette(f.rang + '.', x + RR * 0.72, y - RR * 0.72, R * 0.42, a);
        }
      }
    }

    // Funken beim Ergebnis
    if (ergebnis && !funkenGezuendet && !reduziert && z.gewinnerPlatz >= 0) {
      funkenGezuendet = true;
      const gx = LP[z.gewinnerPlatz].x, gy = LP[z.gewinnerPlatz].y;
      for (let i = 0; i < 44; i++) { const wi = Math.random() * TAU, v = 90 + Math.random() * 260;
        funken.push({ x: gx, y: gy, vx: Math.cos(wi) * v, vy: Math.sin(wi) * v - 40, leben: 1, r: 1.8 + Math.random() * 2.6, gold: Math.random() < 0.7 }); }
    }
    if (!ergebnis) funkenGezuendet = false;
    for (let i = funken.length - 1; i >= 0; i--) {
      const s = funken[i];
      s.leben -= dt * 0.9; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 220 * dt; s.vx *= 0.985;
      if (s.leben <= 0) { funken.splice(i, 1); continue; }
      c.globalAlpha = s.leben; c.fillStyle = s.gold ? GOLD : GOLD_HELL;
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }

  return { start, bild, radius, groesse: () => ({ w, h }) };
})();
