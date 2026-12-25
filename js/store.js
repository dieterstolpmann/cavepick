// Einstellungen merken. Nur auf diesem Gerät. Der Vorsatz „cavepick.“ trennt sie von den anderen Apps,
// weil sich alle Web-Apps unter github.io denselben Browser-Speicher teilen.
(function () {
  const SCHLUESSEL = 'cavepick.einstellungen';
  const vorgabe = {
    sprache: (navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en',
    modus: 'reihenfolge',   // 'erster' = nur der Erste, 'reihenfolge' = alle bekommen eine Ziffer
    countdown: 3,           // Sekunden, die alle Finger still liegen müssen
    ton: true,              // Musik beim Losen und Ping
    lautstaerke: 100,       // Prozent: Lautstärke von Musik und Ping (100 = Grundeinstellung)
    gespielt: 0,            // Runden bis zum Ergebnis auf diesem Gerät (die Einladung auf dem leeren Feld wird dann zurückhaltender)
    vibration: true,        // nur Android
    wach: true,             // Bildschirm anlassen
    startbild: true,
    hintergrund: 'tisch',   // 'ohne', 'tisch', 'karte', 'landschaft' oder 'eigen'
    hgEigen: false,         // liegt ein eigenes Bild im Gerätespeicher?
    hgWechsel: false,       // bei jeder neuen Runde ein anderes Hintergrundbild
    neuGesehen: ''          // Version, für die „Was ist neu“ schon einmal gezeigt wurde
  };
  let gespeichert = {};
  try { gespeichert = JSON.parse(localStorage.getItem(SCHLUESSEL)) || {}; } catch (e) { /* kein Speicher */ }
  const einstellungen = Object.assign({}, vorgabe, gespeichert);

  window.store = {
    einstellungen,
    sichern() {
      try { localStorage.setItem(SCHLUESSEL, JSON.stringify(einstellungen)); } catch (e) { /* Speicher voll oder gesperrt */ }
    }
  };
})();
