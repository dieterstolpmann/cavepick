// Prüft die Ablauf-Logik (js/runde.js). Aufruf im Ordner der App:  node --test tests
// Braucht nur Node.js, keine zusätzlichen Pakete.
const test = require('node:test');
const assert = require('node:assert/strict');
const Runde = require('../js/runde.js');

// Eine Runde mit selbst gestellter Uhr und festem Zufall.
function bauen(extra) {
  const uhr = { t: 1000 };
  const ereignisse = [];
  const r = Runde.neu(Object.assign({
    jetzt: () => uhr.t,
    zufall: () => 0,
    countdownMs: 3000, losenMs: 3000, sperreMs: 900,
    an: (e, d) => ereignisse.push([e, d])
  }, extra));
  const weiter = ms => { uhr.t += ms; r.tick(); };
  return { r, uhr, weiter, ereignisse };
}

test('ein Finger allein startet nichts, zwei starten den Countdown', () => {
  const { r } = bauen();
  r.auflegen(1, 10, 10);
  assert.equal(r.phase, 'warten');
  r.auflegen(2, 50, 50);
  assert.equal(r.phase, 'zaehlen');
});

test('Countdown startet von vorn, wenn ein Finger dazukommt oder weggeht', () => {
  const { r, weiter } = bauen();
  r.auflegen(1, 0, 0); r.auflegen(2, 0, 0);
  weiter(2500);
  assert.equal(r.phase, 'zaehlen');
  r.auflegen(3, 0, 0);               // neuer Finger: von vorn
  weiter(2500);
  assert.equal(r.phase, 'zaehlen');  // 2,5 s nach dem Neustart: noch nicht fertig
  r.abheben(3);                      // Finger weg: wieder von vorn
  weiter(2500);
  assert.equal(r.phase, 'zaehlen');
  weiter(600);
  assert.equal(r.phase, 'losen');
});

test('weniger als zwei Finger brechen den Countdown ab', () => {
  const { r, weiter } = bauen();
  r.auflegen(1, 0, 0); r.auflegen(2, 0, 0);
  weiter(1000);
  r.abheben(2);
  assert.equal(r.phase, 'warten');
  weiter(5000);
  assert.equal(r.phase, 'warten');
});

test('alleAbheben (z. B. App im Hintergrund) bricht den Countdown ab', () => {
  const { r } = bauen();
  r.auflegen(1, 0, 0); r.auflegen(2, 0, 0); r.auflegen(3, 0, 0);
  r.alleAbheben();
  assert.equal(r.phase, 'warten');
  assert.equal(r.anzahl, 0);
});

test('ab dem Los sind Teilnehmer und Ränge festgelegt, Abheben ändert nichts', () => {
  const { r, weiter } = bauen();
  [1, 2, 3, 4].forEach(id => r.auflegen(id, id * 10, id * 10));
  weiter(3000);
  assert.equal(r.phase, 'losen');
  const vorher = JSON.stringify(r.finger());
  [1, 2, 3, 4].forEach(id => r.abheben(id));
  assert.equal(r.phase, 'losen');
  assert.equal(JSON.stringify(r.finger()), vorher);
  r.auflegen(9, 0, 0);               // neuer Finger im Los: ignoriert
  assert.equal(r.finger().length, 4);
  weiter(3000);
  assert.equal(r.phase, 'ergebnis');
  const raenge = r.finger().map(f => f.rang).sort((a, b) => a - b);
  assert.deepEqual(raenge, [1, 2, 3, 4]);
  assert.equal(r.finger()[r.gewinnerPlatz].rang, 1);
});

test('Startspieler und Reihenfolge widersprechen sich nie', () => {
  for (let lauf = 0; lauf < 200; lauf++) {
    const { r, weiter } = bauen({ zufall: Runde.zufallsZahl });
    const n = 2 + (lauf % 9);
    for (let i = 0; i < n; i++) r.auflegen(i, i, i);
    weiter(3000); weiter(3000);
    assert.equal(r.phase, 'ergebnis');
    const alle = r.finger();
    assert.equal(alle.length, n);
    assert.equal(new Set(alle.map(f => f.rang)).size, n);
    assert.equal(alle.filter(f => f.rang === 1).length, 1);
    assert.equal(alle[r.gewinnerPlatz].rang, 1);
  }
});

test('mehr als 10 Finger werden abgelehnt, abgehobene Plätze werden wieder frei', () => {
  const { r } = bauen();
  for (let i = 0; i < 10; i++) assert.equal(r.auflegen(i, 0, 0), 'ok');
  assert.equal(r.auflegen(99, 0, 0), 'voll');
  assert.equal(r.anzahl, 10);
  r.abheben(3);
  assert.equal(r.auflegen(99, 0, 0), 'ok');
});

test('jeder Finger bekommt eine eigene Farbe, freie Farben werden wiederverwendet', () => {
  const { r } = bauen();
  for (let i = 0; i < 10; i++) r.auflegen(i, 0, 0);
  const farben = r.finger().map(f => f.farbe);
  assert.equal(new Set(farben).size, 10);
  const frei = r.finger().find(f => f.id === 4).farbe;
  r.abheben(4);
  r.auflegen(50, 0, 0);
  assert.equal(r.finger().find(f => f.id === 50).farbe, frei);
});

test('nach dem Ergebnis: neuer Finger startet erst nach der Sperre eine neue Runde', () => {
  const { r, weiter } = bauen();
  r.auflegen(1, 0, 0); r.auflegen(2, 0, 0);
  weiter(3000); weiter(3000);
  assert.equal(r.phase, 'ergebnis');
  r.abheben(1); r.abheben(2);
  weiter(300);
  r.auflegen(3, 0, 0);               // zu früh: ignoriert
  assert.equal(r.phase, 'ergebnis');
  r.abheben(3);
  weiter(1000);
  r.auflegen(4, 0, 0);               // nach der Sperre: neue Runde mit diesem Finger
  assert.equal(r.phase, 'warten');
  r.auflegen(5, 0, 0);
  assert.equal(r.phase, 'zaehlen');
});

test('„Nochmal“ nimmt noch liegende Finger gleich wieder mit', () => {
  const { r, weiter } = bauen();
  r.auflegen(1, 0, 0); r.auflegen(2, 0, 0); r.auflegen(3, 0, 0);
  weiter(3000); weiter(3000);
  r.abheben(3);
  r.neu();
  assert.equal(r.phase, 'zaehlen');
  assert.equal(r.finger().length, 2);
});

test('Zufall: jeder Platz gewinnt etwa gleich oft', () => {
  const n = 7, laeufe = 70000, zaehler = new Array(n).fill(0);
  for (let i = 0; i < laeufe; i++) zaehler[Runde.zufallsZahl(n)]++;
  const soll = laeufe / n;
  zaehler.forEach(c => assert.ok(Math.abs(c - soll) < soll * 0.06, `Verteilung ${zaehler}`));
});

test('Mischen: alle 6 Reihenfolgen von 3 Spielern kommen etwa gleich oft', () => {
  const zaehler = {}, laeufe = 60000;
  for (let i = 0; i < laeufe; i++) {
    const k = Runde.mischen([1, 2, 3], Runde.zufallsZahl).join('');
    zaehler[k] = (zaehler[k] || 0) + 1;
  }
  assert.equal(Object.keys(zaehler).length, 6);
  Object.values(zaehler).forEach(c => assert.ok(Math.abs(c - laeufe / 6) < laeufe / 6 * 0.08, JSON.stringify(zaehler)));
});

test('Lichtkegel landet immer beim Gewinner und bleibt dort', () => {
  for (let n = 2; n <= 10; n++) {
    for (let g = 0; g < n; g++) {
      const ende = Runde.lichtIndex(3000, n, g, 3000);
      assert.equal(ende, g, `n=${n} gewinner=${g}`);
      for (let t = 0; t <= 3000; t += 50) {
        const i = Runde.lichtIndex(t, n, g, 3000);
        assert.ok(i >= 0 && i < n);
      }
      // nach der Landung (80 %) ändert sich nichts mehr
      assert.equal(Runde.lichtIndex(2400, n, g, 3000), g);
    }
  }
});

test('Sprünge werden immer langsamer', () => {
  const z = Runde.sprungZeiten(5, 3000);
  const abstand = z.map((t, i) => t - (i ? z[i - 1] : 0));
  for (let i = 1; i < abstand.length; i++) assert.ok(abstand[i] >= abstand[i - 1] - 1e-9);
  assert.ok(z[z.length - 1] <= 3000 * 0.8 + 1e-9);
});

test('Meldungen: Phasenwechsel kommen in der richtigen Reihenfolge', () => {
  const { r, weiter, ereignisse } = bauen();
  r.auflegen(1, 0, 0); r.auflegen(2, 0, 0);
  weiter(3000); weiter(3000);
  const phasen = ereignisse.filter(e => e[0] === 'phase').map(e => e[1].phase);
  assert.deepEqual(phasen, ['zaehlen', 'losen', 'ergebnis']);
});

test('Los-Effekt: nie derselbe zweimal hintereinander, jeder kommt vor, Grenzen halten', () => {
  const gesehen = new Set();
  let letzter = -1;
  for (let i = 0; i < 3000; i++) {
    const s = Runde.naechsterStil(letzter, 6);
    assert.ok(Number.isInteger(s) && s >= 0 && s < 6, 'Stil ' + s);
    assert.notEqual(s, letzter, 'zweimal derselbe Stil in Runde ' + i);
    gesehen.add(s); letzter = s;
  }
  assert.equal(gesehen.size, 6);
  // jeder andere Stil ist gleich wahrscheinlich (grobe Prüfung)
  const zaehler = new Array(6).fill(0);
  for (let i = 0; i < 6000; i++) zaehler[Runde.naechsterStil(2, 6)]++;
  assert.equal(zaehler[2], 0);
  for (const k of [0, 1, 3, 4, 5]) assert.ok(zaehler[k] > 900 && zaehler[k] < 1500, 'Stil ' + k + ': ' + zaehler[k]);
  // Randfälle
  assert.equal(Runde.naechsterStil(0, 1), 0);
  assert.ok(Runde.naechsterStil(99, 6) < 6);
});
