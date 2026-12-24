// Fingerverfolgung auf dem Spielfeld (Pointer Events). Nur Finger, die auf dem Spielfeld beginnen, zählen als Spieler:
// Knöpfe und Menü liegen außerhalb, das Startbild fängt seine eigenen Berührungen ab.
window.Beruehrung = function (feld, runde) {
  const gesehen = new Set();   // Finger, die auf dem Spielfeld liegen (auch die, die über dem Maximum waren)

  function lage(e) {
    const r = feld.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function auf(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { feld.setPointerCapture(e.pointerId); } catch (x) { /* nicht überall möglich */ }
    gesehen.add(e.pointerId);
    const p = lage(e);
    runde.auflegen(e.pointerId, p[0], p[1]);
  }
  function bewegt(e) {
    if (!gesehen.has(e.pointerId)) return;
    e.preventDefault();
    const p = lage(e);
    runde.bewegen(e.pointerId, p[0], p[1]);
  }
  // Loslassen und Abbrechen (Systemgeste, Anruf, Handballen) zählen gleich: Finger weg
  function ab(e) {
    if (!gesehen.delete(e.pointerId)) return;
    runde.abheben(e.pointerId);
  }
  feld.addEventListener('pointerdown', auf);
  feld.addEventListener('pointermove', bewegt);
  feld.addEventListener('pointerup', ab);
  feld.addEventListener('pointercancel', ab);
  feld.addEventListener('lostpointercapture', ab);

  // Alles, was der Browser sonst mit Fingern macht, abschalten (zusätzlich zu touch-action: none im CSS):
  // Zoomen, Wischen, Neuladen durch Ziehen, Textmarkierung, Menü beim langen Drücken. Die iPhone-Safari braucht das.
  const nicht = { passive: false };
  const stopp = e => e.preventDefault();
  feld.addEventListener('touchstart', stopp, nicht);
  feld.addEventListener('touchmove', stopp, nicht);
  feld.addEventListener('contextmenu', stopp);
  feld.addEventListener('selectstart', stopp);
  feld.addEventListener('dragstart', stopp);
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, stopp, nicht));

  // App im Hintergrund, Fenster ohne Fokus: Finger gelten als weg, sonst bleiben sie als „Geister“ liegen
  const alleWeg = () => { gesehen.clear(); runde.alleAbheben(); };
  addEventListener('blur', alleWeg);
  document.addEventListener('visibilitychange', () => { if (document.hidden) alleWeg(); });

  return { gesehen: () => gesehen.size };
};
