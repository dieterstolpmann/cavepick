// Zeichnet das Spielfeld: Glut im Hintergrund, Kugeln, Countdown-Ringe, sechs Los-Effekte (Lichtkegel, Blitz, Sonar, Feuer,
// Sternschnuppen, Disco), Gewinner mit Strahlen, Ziffern.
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
  // Los-Effekte: Wellen (Sonar), Bahnen (Blitz, Sternschnuppe), Teilchen (Flammen, Konfetti, Glitzer)
  let wellen = [], bahnen = [], teil = [];
  let vorherPos = null, letzteLicht = -2, blitzT = -1e9, letzteBahn = -1e9, letzteWelle = -1e9, regen = 0;
  let zuckT = -1e9;   // Zeitpunkt, an dem der Countdown wegen einer geänderten Fingerzahl neu begann (Ring zuckt kurz)
  // Farben je Stil: rgb = Leuchten unter der Kugel, ring = Farbe des Rings um die leuchtende Kugel
  const STIL = [
    { rgb: '255,214,102', ring: GOLD },        // 0 Lichtkegel
    { rgb: '110,170,255', ring: '#3b8fe0' },   // 1 Blitz
    { rgb: '70,190,195', ring: '#2aa3aa' },    // 2 Sonar-Wellen
    { rgb: '255,140,40', ring: '#ff8a1e' },    // 3 Feuer
    { rgb: '255,236,150', ring: '#f2c230' },   // 4 Sternschnuppen
    { rgb: '255,120,200', ring: '#ff5ec4' }    // 5 Disco (der Ring wird bunt gezeichnet)
  ];
  const erst = new Map();   // id -> Zeitpunkt des ersten Zeichnens (für das Aufpoppen)

  function farbenLesen() {
    const s = getComputedStyle(document.documentElement);
    farbe.text = s.getPropertyValue('--text').trim() || '#2b2119';
    farbe.dunkel = document.documentElement.getAttribute('data-thema') === 'dunkel';
    if (document.documentElement.dataset.bild === 'nacht') { farbe.text = '#f2e6d2'; farbe.dunkel = true; }   // dunkles Bild: helle Ringe, helle Glut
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
    document.addEventListener('cavepick:hintergrund', farbenLesen);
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
  function schein(x, y, r, staerke, rgb) {
    rgb = rgb || '255,214,102';
    const g = c.createRadialGradient(x, y, r * 0.5, x, y, r * 3.4);
    g.addColorStop(0, 'rgba(' + rgb + ',' + (0.75 * staerke).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.4, 0, TAU); c.fill();
  }


  // ---- Los-Effekte ----
  // Zickzack-Linie von a nach b (Blitz): Eckpunkte seitlich versetzt
  function zickzack(ax, ay, bx, by) {
    const len = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / len, ny = (bx - ax) / len, pts = [[ax, ay]];
    for (let k = 1; k < 9; k++) {
      const u = k / 9, v = (Math.random() - 0.5) * len * 0.2;
      pts.push([ax + (bx - ax) * u + nx * v, ay + (by - ay) * u + ny * v]);
    }
    pts.push([bx, by]);
    return pts;
  }
  const stern4 = (x, y, r) => {
    c.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.28 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath();
  };
  function bunterRing(x, y, r, l, t, i) {
    const N = 14;
    c.lineCap = 'butt';
    for (let k = 0; k < N; k++) {
      c.globalAlpha = l; c.strokeStyle = 'hsl(' + Math.round((k * 360 / N + t * 0.35 + i * 40) % 360) + ',90%,55%)'; c.lineWidth = 3 + 3 * l;
      c.beginPath(); c.arc(x, y, Math.max(0, r), k * TAU / N, (k + 1) * TAU / N + 0.03); c.stroke();
    }
    c.globalAlpha = 1;
  }
  // Der Lichtkegel springt: je nach Stil entsteht dabei etwas Neues (Blitz, Welle, Komet, Funken, Konfetti)
  function sprung(stil, z, pos, R, FARBEN) {
    const ziel = pos[z.lichtPlatz];
    if (!ziel) return;
    const von = vorherPos || [ziel[0] + (Math.random() - 0.5) * 60, -20];   // der erste Sprung kommt von oben
    vorherPos = ziel;
    const farbCode = FARBEN[z.finger[z.lichtPlatz].farbe % FARBEN.length];
    if (stil === 1 && z.t - letzteBahn > 45) {
      letzteBahn = z.t; bahnen.push({ art: 'blitz', t0: z.t, leben: 280, pts: zickzack(von[0], von[1], ziel[0], ziel[1]) });
      if (!reduziert && z.t - blitzT > 340) blitzT = z.t;       // höchstens 3 Aufheller pro Sekunde, nur leicht
    } else if (stil === 2 && z.t - letzteWelle > 60) {
      letzteWelle = z.t; wellen.push({ x: ziel[0], y: ziel[1], t0: z.t, farbe: farbCode });
      if (wellen.length > 16) wellen.shift();
    } else if (stil === 3 && !reduziert) {
      for (let i = 0; i < 5; i++) teil.push({ x: ziel[0] + (Math.random() - 0.5) * R, y: ziel[1] - R * 0.6, vx: (Math.random() - 0.5) * 90, vy: -60 - Math.random() * 110,
        g: 60, leben: 1, zerfall: 1.1, r: 2 + Math.random() * 2.4, art: 'glut' });
    } else if (stil === 4 && z.t - letzteBahn > 30) {
      letzteBahn = z.t; bahnen.push({ art: 'komet', t0: z.t, leben: 520, ax: von[0], ay: von[1], bx: ziel[0], by: ziel[1] });
      if (!reduziert) for (let i = 0; i < 4; i++) { const u = Math.random();
        teil.push({ x: von[0] + (ziel[0] - von[0]) * u, y: von[1] + (ziel[1] - von[1]) * u, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
          g: 0, leben: 1, zerfall: 1.6, r: 3 + Math.random() * 4, art: 'stern' }); }
    } else if (stil === 5 && !reduziert && z.t - letzteBahn > 50) {
      letzteBahn = z.t;
      for (let i = 0; i < 7; i++) { const wi = Math.random() * TAU, v = 70 + Math.random() * 150;
        teil.push({ x: ziel[0], y: ziel[1], vx: Math.cos(wi) * v, vy: Math.sin(wi) * v - 50, g: 260, leben: 1, zerfall: 0.9, r: 2.6 + Math.random() * 2.6,
          art: 'konfetti', hue: Math.round(Math.random() * 360) }); }
    }
  }
  // Hinter den Kugeln: Aufheller (Blitz), Wellen (Sonar), bunter Schimmer (Disco)
  function effektHinten(stil, z, pos, R, losen) {
    if (stil === 1 && !reduziert) {
      const a = 0.14 * Math.max(0, 1 - (z.t - blitzT) / 170);
      if (a > 0.004) { c.fillStyle = 'rgba(235,245,255,' + a.toFixed(3) + ')'; c.fillRect(0, 0, w, h); }
    }
    for (let i = wellen.length - 1; i >= 0; i--) {
      const q = wellen[i], u = (z.t - q.t0) / 850;
      if (u >= 1) { wellen.splice(i, 1); continue; }
      ring(q.x, q.y, R * 1.3 + u * R * 4.6, 1 + 4 * (1 - u), q.farbe, 0.6 * (1 - u));
      ring(q.x, q.y, R * 1.3 + u * R * 3.2, 1.5, '#2aa3aa', 0.4 * (1 - u));
    }
    if (stil === 5 && losen && pos) {
      for (let i = 0; i < pos.length; i++) {
        const l = licht[i];
        if (l < 0.04) continue;
        const g = c.createRadialGradient(pos[i][0], pos[i][1], R * 0.4, pos[i][0], pos[i][1], R * 6);
        const hue = Math.round((z.t * 0.12 + i * 47) % 360);
        g.addColorStop(0, 'hsla(' + hue + ',95%,60%,' + (0.34 * l).toFixed(3) + ')'); g.addColorStop(1, 'hsla(' + hue + ',95%,60%,0)');
        c.fillStyle = g; c.beginPath(); c.arc(pos[i][0], pos[i][1], R * 6, 0, TAU); c.fill();
      }
    }
  }
  // Flammen steigen von jeder leuchtenden Kugel auf (Feuer)
  function flammen(z, pos, R, dt) {
    if (reduziert) return;
    for (let i = 0; i < pos.length; i++) {
      const l = licht[i];
      if (l < 0.25) continue;
      const soll = l * dt * 75;
      let k = Math.floor(soll) + (Math.random() < soll % 1 ? 1 : 0);
      while (k-- > 0) teil.push({ x: pos[i][0] + (Math.random() - 0.5) * R * 1.2, y: pos[i][1] - R * 0.7, vx: (Math.random() - 0.5) * 26, vy: -70 - Math.random() * 90,
        g: -30, leben: 1, zerfall: 1.4 + Math.random() * 0.8, r: R * (0.17 + Math.random() * 0.15), art: 'flamme' });
    }
  }
  // Vor den Kugeln: Blitze und Kometenschweife, dann alle Teilchen
  function effektVorn(z, dt) {
    for (let i = bahnen.length - 1; i >= 0; i--) {
      const b = bahnen[i], u = (z.t - b.t0) / b.leben;
      if (u >= 1) { bahnen.splice(i, 1); continue; }
      c.lineCap = 'round'; c.lineJoin = 'round';
      if (b.art === 'blitz') {
        const fl = reduziert ? 1 : 0.65 + 0.35 * Math.random(), a = (1 - u) * fl;
        c.beginPath(); b.pts.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
        c.globalAlpha = a * 0.45; c.strokeStyle = '#58a6ff'; c.lineWidth = 11 * (1 - u) + 2; c.stroke();
        c.globalAlpha = a * 0.85; c.strokeStyle = TINTE; c.lineWidth = 5 * (1 - u) + 1.5; c.stroke();
        c.globalAlpha = a; c.strokeStyle = '#f4faff'; c.lineWidth = 2.4 * (1 - u) + 0.8; c.stroke();
      } else {
        const g = c.createLinearGradient(b.ax, b.ay, b.bx, b.by);
        g.addColorStop(0, 'rgba(240,180,0,0)'); g.addColorStop(1, 'rgba(240,180,0,1)');
        c.globalAlpha = (1 - u) * 0.55; c.strokeStyle = TINTE; c.lineWidth = 8 * (1 - u) + 2; c.beginPath(); c.moveTo(b.ax, b.ay); c.lineTo(b.bx, b.by); c.stroke();
        c.globalAlpha = 1 - u; c.strokeStyle = g; c.lineWidth = 5 * (1 - u) + 1; c.beginPath(); c.moveTo(b.ax, b.ay); c.lineTo(b.bx, b.by); c.stroke();
        c.globalAlpha = 1 - u; c.fillStyle = GOLD_HELL; c.strokeStyle = TINTE; c.lineWidth = 2; stern4(b.bx, b.by, 26 * (1 - u * 0.6)); c.fill(); c.stroke();
      }
    }
    c.globalAlpha = 1;
    for (let i = teil.length - 1; i >= 0; i--) {
      const q = teil[i];
      q.leben -= dt * q.zerfall; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt;
      if (q.leben <= 0) { teil.splice(i, 1); continue; }
      const L = q.leben;
      if (q.art === 'flamme') {
        c.fillStyle = 'rgba(255,' + Math.round(70 + 150 * L) + ',' + Math.round(30 * L) + ',' + (0.85 * L).toFixed(3) + ')';
        c.beginPath(); c.arc(q.x, q.y, Math.max(0.5, q.r * (0.35 + 0.65 * L)), 0, TAU); c.fill();
      } else if (q.art === 'glut') {
        c.globalAlpha = L; c.fillStyle = '#ffb02e'; c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill();
      } else if (q.art === 'stern') {
        c.globalAlpha = L; c.fillStyle = GOLD_HELL; c.strokeStyle = TINTE; c.lineWidth = 1.2; stern4(q.x, q.y, q.r * (0.5 + 0.5 * L)); c.fill(); c.stroke();
      } else {
        c.globalAlpha = L; c.fillStyle = 'hsl(' + q.hue + ',90%,58%)'; c.strokeStyle = TINTE; c.lineWidth = 1;
        c.beginPath(); c.arc(q.x, q.y, q.r, 0, TAU); c.fill(); c.stroke();
      }
      c.globalAlpha = 1;
    }
  }

  // Einladung auf dem leeren Feld: drei gestrichelte Ringe, jeder mit einer leisen Welle, zeigen, wo Finger hinkommen.
  // z.einladung (0 bis 1) blendet sie ein; ohne Bewegung (reduzierte Bewegung) stehen sie ruhig da.
  const EINLADUNG = [[0.27, 0.66], [0.73, 0.66], [0.5, 0.79]];
  function einladung(z) {
    const a = z.einladung || 0;
    if (a < 0.01) return;
    const RR = radius(3) * 1.3;
    EINLADUNG.forEach((p, i) => {
      const x = p[0] * w, y = klemme(p[1] * h, RR + 10, Math.max(RR + 10, h - 100 - RR));
      const welle = reduziert ? 0 : (z.t * 0.00045 + i / 3) % 1;
      c.setLineDash([9, 9]);
      ring(x, y, RR * (1 + (reduziert ? 0 : 0.04 * Math.sin(z.t * 0.003 + i * 2))), 2.5, farbe.text, 0.5 * a);
      c.setLineDash([]);
      if (!reduziert) ring(x, y, RR * (1 + welle * 0.8), 2, farbe.text, 0.38 * (1 - welle) * a);
      c.globalAlpha = 0.07 * a; c.fillStyle = farbe.text; c.beginPath(); c.arc(x, y, RR * 0.55, 0, TAU); c.fill(); c.globalAlpha = 1;
    });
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
    if (!n) {
      erst.clear(); licht = []; funken = []; funkenGezuendet = false; wellen = []; bahnen = []; teil = []; vorherPos = null; letzteLicht = -2;
      if (z.phase === 'warten') einladung(z);
      return;
    }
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

    const stil = ((z.stil | 0) % STIL.length + STIL.length) % STIL.length, sf = STIL[stil];
    let pos = null;                             // Orte der Kugeln während des Loses
    if (losen) {
      pos = z.finger.map(f => lage(f, RR, 0));
      if (z.lichtPlatz !== letzteLicht) { sprung(stil, z, pos, R, FARBEN); letzteLicht = z.lichtPlatz; }
      if (stil === 3) flammen(z, pos, R, dt);
    } else { vorherPos = null; letzteLicht = -2; }

    const unten = ergebnis ? 90 : 0;            // Platz für die Zeile mit Modus-Schalter und „Nochmal“
    const GRUND = R * 2.3;                      // Gewinner samt Strahlen und Marke braucht mehr Rand

    let LP = null;                              // Orte der Kugeln im Ergebnis (nach dem Auseinanderrücken)
    if (ergebnis) {
      const schl = z.finger.map(f => f.id).join(',') + '|' + z.gewinnerPlatz + '|' + w + 'x' + h;
      if (!ergLage || ergLage.schl !== schl) ergLage = { schl, p: ergebnisLagen(z, R, RR, GRUND, unten) };
      LP = ergLage.p;
    } else ergLage = null;

    effektHinten(stil, z, pos, R, losen);

    // Glanz und Strahlen des Gewinners zuerst: Sie liegen hinter allen Kugeln
    if (ergebnis && z.gewinnerPlatz >= 0) {
      const g = LP[z.gewinnerPlatz];
      schein(g.x, g.y, R * 1.35, 0.9 + (reduziert ? 0 : 0.1 * Math.sin(z.t * 0.004)));
      strahlen(g.x, g.y, R * 1.35, z.t, klemme(z.ergebnisZeit / 300, 0, 1));
      // Goldene Ringe laufen vom Gewinner nach außen, damit man ihn auch aus der Ferne findet
      if (!reduziert) for (let k = 0; k < 2; k++) {
        const u = (z.t / 1700 + k * 0.5) % 1;
        ring(g.x, g.y, R * 1.35 * 1.3 + u * R * 2.8, 1 + 5 * (1 - u), GOLD, 0.75 * (1 - u) * klemme(z.ergebnisZeit / 400, 0, 1));
      }
    }
    // Zuck-Faktor des Countdown-Rings: 1 direkt nach der Änderung der Fingerzahl, fällt in 0,4 s auf 0
    const zk = Math.max(0, 1 - (z.t - zuckT) / 400);

    // Reihenfolge: Gewinner zuletzt, damit seine Kugel oben liegt
    const reihe = z.finger.map((f, i) => i).sort((a, b) => (ergebnis && a === z.gewinnerPlatz) - (ergebnis && b === z.gewinnerPlatz));
    for (const i of reihe) {
      const f = z.finger[i];
      if (!erst.has(f.id)) erst.set(f.id, z.t);
      const pop = reduziert ? 1 : ausBack(klemme((z.t - erst.get(f.id)) / 240, 0, 1));
      const gewinner = ergebnis && i === z.gewinnerPlatz;
      const [x, y] = ergebnis ? [LP[i].x, LP[i].y] : lage(f, RR, 0);
      if (gewinner) {
        // Der Rest des Bildes wird sanft abgedunkelt, nur die Umgebung des Gewinners bleibt hell (Gewinner liegt als letzte Kugel oben)
        const gd = c.createRadialGradient(x, y, R * 3.4, x, y, Math.max(w, h) * 0.95);
        gd.addColorStop(0, 'rgba(20,12,6,0)'); gd.addColorStop(1, 'rgba(20,12,6,' + (0.36 * klemme(z.ergebnisZeit / 500, 0, 1)).toFixed(3) + ')');
        c.fillStyle = gd; c.fillRect(0, 0, w, h);
      }
      const col = FARBEN[f.farbe % FARBEN.length];

      if (!losen && !ergebnis) {
        // Auflegen und Countdown: Ring um jeden Finger, der Fortschritt läuft als Bogen herum
        const atmen = reduziert ? 0 : 3 * Math.sin(z.t * 0.006 + i);
        const rr = Math.max(1, RR * pop + atmen + (reduziert ? 0 : 9 * zk));   // nie negativ, auch im allerersten Bild der Kugel
        ring(x, y, rr, 2, farbe.text, 0.35);
        if (zk > 0.01 && z.phase === 'zaehlen') ring(x, y, rr + 6 + 14 * (1 - zk), 4, '#e0562f', 0.85 * zk);   // kurzer roter Hinweisring
        if (z.phase === 'zaehlen') {
          c.globalAlpha = 0.95; c.strokeStyle = farbe.text; c.lineWidth = 5; c.lineCap = 'round';
          c.beginPath(); c.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + z.fortschritt * TAU); c.stroke(); c.globalAlpha = 1;
        }
        kugel(x, y, R * pop, col, 1);
      } else if (losen) {
        const l = licht[i];
        if (l > 0.02) schein(x, y, R, l, sf.rgb);
        const sz = 1 + 0.12 * l;
        kugel(x, y, R * sz, col, 0.82 + 0.18 * l);
        if (l > 0.05) { if (stil === 5) bunterRing(x, y, RR * sz, l, z.t, i); else ring(x, y, RR * sz, 3 + 2 * l, sf.ring, l); }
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
          }
        } else if (z.modus === 'erster') {
          kugel(x, y, R * 0.85, col, 0.28);
        } else {
          const a = reduziert ? 1 : klemme((alter - 80 * f.rang) / 300, 0, 1);
          ring(x, y, RR, 2, farbe.text, 0.35);
          kugel(x, y, R, col, 1);
          ziffer(f.rang + '.', x, y, R * 0.95, a);
        }
      }
    }

    effektVorn(z, dt);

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

  return { start, bild, radius, zucken: t => { zuckT = t; }, groesse: () => ({ w, h }) };
})();
