// Browser-Test mit unsichtbarem Chrome (ohne Zusatzpakete, nur Node.js): spielt Finger per Chrome-Fernsteuerung ein,
// prüft den Ablauf und macht Bildschirmfotos.
// Aufruf:  node tests/browser.mjs <Adresse, z. B. http://127.0.0.1:8093/> <Ordner für Fotos> [Chrome-Programm]
// Voraussetzung: Die App wird unter der Adresse bereits von einem kleinen Webserver ausgeliefert.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [adresse, fotos, chromePfad = 'C:/Program Files/Google/Chrome/Application/chrome.exe'] = process.argv.slice(2);
mkdirSync(fotos, { recursive: true });
const warte = ms => new Promise(r => setTimeout(r, ms));
const ergebnisse = [];
const pruefe = (name, ok, extra = '') => { ergebnisse.push(ok); console.log((ok ? 'OK    ' : 'FEHLER') + ' ' + name + (extra ? '  [' + extra + ']' : '')); };

const profil = mkdtempSync(join(tmpdir(), 'cavepick-chrome-'));
const port = 9333;
const chrome = spawn(chromePfad, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profil, '--no-first-run',
  '--autoplay-policy=no-user-gesture-required', '--window-size=412,860', 'about:blank'], { stdio: 'ignore' });

async function verbinden() {
  for (let i = 0; i < 50; i++) {
    try {
      const liste = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const seite = liste.find(x => x.type === 'page');
      if (seite) return seite.webSocketDebuggerUrl;
    } catch (e) { /* Chrome startet noch */ }
    await warte(200);
  }
  throw new Error('Chrome nicht erreichbar');
}

const url = await verbinden();
const ws = new WebSocket(url);
await new Promise(r => { ws.onopen = r; });
let nummer = 0;
const offen = new Map();
const konsole = [];
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && offen.has(m.id)) { const { ok, nein } = offen.get(m.id); offen.delete(m.id); m.error ? nein(new Error(m.error.message)) : ok(m.result); return; }
  if (m.method === 'Runtime.exceptionThrown') konsole.push('Ausnahme: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(m.params.type)) konsole.push('console.' + m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' '));
};
const senden = (methode, params = {}) => new Promise((ok, nein) => { const i = ++nummer; offen.set(i, { ok, nein }); ws.send(JSON.stringify({ id: i, method: methode, params })); });
const auswerten = async ausdruck => { const r = await senden('Runtime.evaluate', { expression: ausdruck, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'Fehler in ' + ausdruck); return r.result.value; };
const foto = async name => { const r = await senden('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(fotos, name + '.png'), Buffer.from(r.data, 'base64')); };
const finger = (punkte) => punkte.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 22, radiusY: 22, force: 1 }));
const beruehre = async (art, punkte) => senden('Input.dispatchTouchEvent', { type: art, touchPoints: art === 'touchEnd' || art === 'touchCancel' ? [] : finger(punkte) });
// Finger als Zeiger-Ereignisse direkt an das Spielfeld (pointerType 'touch'), unabhängig von der CDP-Berührungssteuerung.
// jsAuf legt nur neue Finger an (Nummer = Platz in der Liste), jsAb hebt alle ab.
const jsAuf = punkte => auswerten(`(() => { const f = document.getElementById('feld'); window.__p = window.__p || new Set();
  ${JSON.stringify(punkte)}.forEach(([x, y], i) => { const id = i + 1; if (window.__p.has(id)) return; window.__p.add(id);
    f.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, pointerType: 'touch', isPrimary: i === 0, clientX: x, clientY: y, bubbles: true, cancelable: true })); }); })()`);
const jsAb = () => auswerten(`(() => { const f = document.getElementById('feld'); (window.__p || new Set()).forEach(id => f.dispatchEvent(new PointerEvent('pointerup', { pointerId: id, pointerType: 'touch', bubbles: true }))); window.__p = new Set(); })()`);
const zustand = () => auswerten('({ phase: CAVEpick.runde.phase, n: CAVEpick.runde.anzahl, platz: CAVEpick.runde.gewinnerPlatz, finger: CAVEpick.runde.finger().map(f => ({ rang: f.rang, farbe: f.farbe })) })');
const klicke = id => auswerten(`document.getElementById('${id}').click()`);
// Nach Berührungen mit mehreren Fingern und einem Seitenwechsel verliert die Chrome-Fernsteuerung auf der neu geladenen Seite jede
// CDP-Berührung (im Test gefunden, kein Fehler der App). Ab dort schicken die Prüfungen die Finger deshalb als Zeiger-Ereignisse (jsAuf/jsAb).
const gehe = adr => senden('Page.navigate', { url: adr });
const pfad = (breit, hoch, mobil = true) => senden('Emulation.setDeviceMetricsOverride', { width: breit, height: hoch, deviceScaleFactor: 2, mobile: mobil });

try {
  await senden('Page.enable'); await senden('Runtime.enable'); await senden('Network.enable');
  await pfad(412, 860);
  await senden('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 10 });

  // 1. Startbild
  await gehe(adresse + '?splash=an&sw=aus');
  await warte(1200); await foto('01-startbild');
  const splashDa = await auswerten("!!document.getElementById('splash')");
  pruefe('Startbild wird gezeigt', splashDa);
  await warte(2000);
  pruefe('Startbild verschwindet nach etwa 2 Sekunden', !(await auswerten("!!document.getElementById('splash')")));
  await foto('02-warten');
  pruefe('Wasserzeichen und Hinweis im Wartezustand', await auswerten("!document.getElementById('wasserzeichen').hidden && document.getElementById('hinweis').textContent.length > 0"));

  // 2. Startbild bleibt, solange ein Finger drückt
  await gehe(adresse + '?splash=an&sw=aus');
  await warte(500);
  await beruehre('touchStart', [[200, 400]]);
  await warte(2600);
  pruefe('Startbild bleibt stehen, solange ein Finger drückt', await auswerten("!!document.getElementById('splash')"));
  await beruehre('touchEnd');
  await warte(900);
  pruefe('Startbild geht nach dem Loslassen weg', !(await auswerten("!!document.getElementById('splash')")));
  pruefe('Finger vom Startbild zählt nicht als Spieler', (await zustand()).n === 0);

  // 3. Eine Runde mit 6 Fingern, Finger bleiben liegen
  const sechs = [[90, 300], [220, 250], [330, 380], [120, 520], [260, 560], [200, 700]];
  await beruehre('touchStart', sechs);
  await warte(400);
  let z = await zustand();
  pruefe('6 Finger erkannt, Countdown läuft', z.n === 6 && z.phase === 'zaehlen', JSON.stringify({ n: z.n, phase: z.phase }));
  pruefe('alle Finger haben verschiedene Farben', new Set(z.finger.map(f => f.farbe)).size === 6);
  await warte(1100); await foto('03-countdown');
  pruefe('Knöpfe sind gesperrt, solange Finger liegen', await auswerten("document.getElementById('unten').classList.contains('gesperrt')"));
  await warte(1800);
  z = await zustand();
  pruefe('Los läuft nach dem Countdown', z.phase === 'losen', z.phase);
  await warte(1500); await foto('04-losen');
  await warte(2200);
  z = await zustand();
  pruefe('Ergebnis steht', z.phase === 'ergebnis', z.phase);
  pruefe('Ränge 1 bis 6, genau ein Gewinner', JSON.stringify(z.finger.map(f => f.rang).sort()) === '[1,2,3,4,5,6]' && z.finger[z.platz].rang === 1);
  await warte(900); await foto('05-ergebnis-reihenfolge');

  // 4. Finger weg, Modus umschalten (auch nach dem Los), Nochmal
  await beruehre('touchEnd');
  await warte(300);
  pruefe('Ergebnis bleibt stehen, wenn die Finger weg sind', (await zustand()).phase === 'ergebnis');
  await klicke('modusErster'); await warte(500); await foto('06-ergebnis-nur-erster');
  pruefe('Modus „Nur Erster“ gewählt und gemerkt', await auswerten("CAVEpick.einstellungen.modus === 'erster' && JSON.parse(localStorage.getItem('cavepick.einstellungen')).modus === 'erster'"));
  await klicke('modusReihenfolge');
  pruefe('Nochmal-Knopf sichtbar', await auswerten("!document.getElementById('nochmal').hidden"));
  await klicke('nochmal'); await warte(300);
  z = await zustand();
  pruefe('Nochmal führt zurück auf Anfang', z.phase === 'warten' && z.n === 0, z.phase);

  // 3b. Alle sechs Los-Effekte nacheinander erzwingen: jeder läuft bis zum Ergebnis, Foto mitten im Los
  const stilNamen = ['kegel', 'blitz', 'sonar', 'feuer', 'sterne', 'disco'];
  const fehlerVorher = konsole.length;
  for (let k = 0; k < 6; k++) {
    await auswerten(`CAVEpick.pruefhilfe.stilFest = ${k}`);
    await beruehre('touchStart', sechs.slice(0, 4));
    await warte(3300);                                   // Countdown (3 s) vorbei
    await warte(1700); await foto('30-stil-' + (k + 1) + '-' + stilNamen[k]);
    const gewaehlt = await auswerten('CAVEpick.stil()');
    pruefe('Effekt ' + (k + 1) + ' (' + stilNamen[k] + ') ist beim Los aktiv', gewaehlt === k, 'stil=' + gewaehlt);
    await warte(1700);
    pruefe('Effekt ' + (k + 1) + ' (' + stilNamen[k] + ') endet im Ergebnis', (await zustand()).phase === 'ergebnis');
    await beruehre('touchEnd'); await klicke('nochmal'); await warte(250);
  }
  await auswerten('CAVEpick.pruefhilfe.stilFest = null');
  pruefe('keine Fehler in der Konsole während der sechs Effekte', konsole.length === fehlerVorher, konsole.slice(fehlerVorher).join(' | '));

  // 3c. Hintergrund bei jeder Runde wechseln (Einstellung im Menü, standardmäßig aus)
  pruefe('Hintergrund wechselt nicht von allein (Einstellung aus)', await auswerten("CAVEpick.einstellungen.hgWechsel === false && Hintergrund.aktuell() === CAVEpick.einstellungen.hintergrund"));
  await klicke('menueKnopf'); await warte(300);
  pruefe('Schalter „Hintergrund wechseln“ steht im Menü', await auswerten("!!document.querySelector('input[data-key=hgWechsel]')"));
  await auswerten("document.querySelector('input[data-key=hgWechsel]').click()"); await warte(200);
  pruefe('Schalter „Hintergrund wechseln“ wird gemerkt', await auswerten("CAVEpick.einstellungen.hgWechsel === true && JSON.parse(localStorage.getItem('cavepick.einstellungen')).hgWechsel === true"));
  await auswerten("document.querySelector('[data-tun=schliessen]').click()"); await warte(400);
  const hgVor = await auswerten('Hintergrund.aktuell()');
  const folge = [hgVor];
  for (let r = 0; r < 3; r++) {
    await beruehre('touchStart', sechs.slice(0, 2));
    await warte(800);                                         // Countdown läuft: Hintergrund ist gewechselt
    folge.push(await auswerten('Hintergrund.aktuell()'));
    await warte(6800);
    await beruehre('touchEnd'); await klicke('nochmal'); await warte(300);
  }
  pruefe('Hintergrund wechselt in jeder Runde auf ein anderes Bild', folge.every((x, i) => i === 0 || x !== folge[i - 1]), folge.join(' > '));
  pruefe('gewählter Hintergrund bleibt dabei gespeichert', await auswerten("CAVEpick.einstellungen.hintergrund === 'tisch'"));
  await klicke('menueKnopf'); await warte(300);
  await auswerten("document.querySelector('input[data-key=hgWechsel]').click()"); await warte(700);
  pruefe('Ausschalten bringt das gewählte Bild zurück', await auswerten("Hintergrund.aktuell() === 'tisch' && !CAVEpick.einstellungen.hgWechsel"), await auswerten("JSON.stringify({ aktuell: Hintergrund.aktuell(), gewaehlt: CAVEpick.einstellungen.hintergrund, wechsel: CAVEpick.einstellungen.hgWechsel, css: getComputedStyle(document.getElementById('hg')).backgroundImage.slice(-30) })"));
  await auswerten("document.querySelector('[data-tun=schliessen]').click()"); await warte(400);

  // 5. Neue Runde durch erneutes Auflegen nach dem Ergebnis (ohne Knopf)
  await beruehre('touchStart', sechs.slice(0, 3));
  await warte(3400); await warte(3200);
  pruefe('zweite Runde mit 3 Fingern läuft bis zum Ergebnis', (await zustand()).phase === 'ergebnis');
  await beruehre('touchEnd'); await warte(1100);
  await beruehre('touchStart', sechs.slice(0, 2));
  await warte(400);
  z = await zustand();
  pruefe('Neu aufgelegte Finger starten nach dem Ergebnis eine neue Runde', z.phase === 'zaehlen' && z.n === 2, JSON.stringify({ phase: z.phase, n: z.n }));
  await beruehre('touchEnd'); await warte(200);

  // 6. Countdown bricht ab, wenn Finger weggehen oder die App unsichtbar wird
  await beruehre('touchStart', sechs.slice(0, 3)); await warte(800);
  await beruehre('touchStart', sechs.slice(0, 2)); await warte(200);   // einer weg
  await beruehre('touchEnd'); await warte(200);
  pruefe('ohne Finger zurück auf „warten“', (await zustand()).phase === 'warten');

  // 7. 10 Finger gleichzeitig, ein 11. wird abgelehnt
  const zehn = []; for (let i = 0; i < 10; i++) zehn.push([40 + (i % 2) * 300 + (i % 3) * 20, 80 + i * 70]);
  await beruehre('touchStart', zehn); await warte(500);
  z = await zustand();
  pruefe('10 Finger gleichzeitig erkannt', z.n === 10, 'n=' + z.n);
  pruefe('10 Finger haben 10 verschiedene Farben', new Set(z.finger.map(f => f.farbe)).size === 10);
  await beruehre('touchStart', [...zehn, [200, 800]]); await warte(300);
  z = await zustand();
  pruefe('11. Finger wird abgelehnt, Meldung erscheint', z.n === 10 && await auswerten("!document.getElementById('meldung').hidden"));
  await foto('07-zehn-finger');
  await warte(3300); await warte(3300); await foto('08-zehn-ergebnis');
  pruefe('Runde mit 10 Fingern läuft bis zum Ergebnis', (await zustand()).phase === 'ergebnis');
  await beruehre('touchEnd');
  await klicke('nochmal');

  // 8. Menü, Sprache, Darstellung
  await klicke('menueKnopf'); await warte(400); await foto('09-menue-oben');
  pruefe('Menü öffnet sich mit App-Karte', await auswerten("!document.getElementById('menue').hidden && !!document.querySelector('.g-appkarte')"));
  await auswerten("document.getElementById('menue').scrollTop = 600"); await warte(200); await foto('10-menue-unten');
  const weitere = await auswerten("[...document.querySelectorAll('.g-fam b')].map(b => b.textContent).join(',')");
  pruefe('Weitere Apps: nur noch „Alle Apps“ (englisch/deutsch je nach Sprache)', weitere === 'Alle Apps', weitere);
  const weitereLink = await auswerten("[...document.querySelectorAll('.g-fam a')].map(a => a.getAttribute('href')).join(',')");
  pruefe('„Alle Apps“ führt auf die Übersichtsseite', weitereLink === 'https://dieterstolpmann.github.io/', weitereLink);
  await auswerten("document.querySelector('[data-tun=hilfe]').click()"); await warte(300); await foto('11-hilfe');
  pruefe('Hilfe zeigt die Fingergrenze des Geräts', await auswerten("document.querySelector('.menue-inhalt').textContent.includes('10 gleichzeitige')"));
  await auswerten("history.back()"); await warte(300);
  pruefe('Zurück-Geste führt vom Hilfetext ins Menü', await auswerten("!!document.querySelector('.g-appkarte')"));
  await auswerten("document.querySelector('[data-tun=quellen]').click()"); await warte(300); await foto('12-quellen');
  await auswerten("history.back()"); await warte(200);
  await auswerten("document.querySelector('[data-tun=ueber]').click()"); await warte(300); await foto('13-ueber');
  pruefe('Über-Seite zeigt die Bedeutung mit fetten Buchstaben', await auswerten("document.querySelectorAll('#ueberBedeutung b').length === 4"));
  await auswerten("history.back()"); await warte(200);
  await auswerten("document.querySelector('[data-tun=neu]').click()"); await warte(300);
  await auswerten("history.back()"); await warte(200);
  await auswerten("document.querySelector('[data-sprache=en]').click()"); await warte(300);
  pruefe('Sprache lässt sich auf Englisch stellen', await auswerten("document.documentElement.lang === 'en' && document.querySelector('.menue-kopf h2').textContent === 'Menu'"));
  await auswerten("document.querySelector('[data-darstellung=dunkel]').click()"); await warte(300); await foto('14-menue-dunkel-englisch');
  pruefe('Dunkel schaltet das Thema um', await auswerten("document.documentElement.dataset.thema === 'dunkel'"));
  await auswerten("document.querySelector('[data-tun=schliessen]').click()"); await warte(300);
  pruefe('Menü schließt', await auswerten("document.getElementById('menue').hidden"));

  // 8b. Hintergrund: Vorgabe, Auswahl, eigenes Bild (auch nach Neustart), Entfernen
  pruefe('Vorgabe-Hintergrund ist der Holztisch', await auswerten("CAVEpick.einstellungen.hintergrund === 'tisch' && getComputedStyle(document.getElementById('hg')).backgroundImage.includes('tisch.jpg')"), await auswerten("JSON.stringify({ aktuell: Hintergrund.aktuell(), gewaehlt: CAVEpick.einstellungen.hintergrund, css: getComputedStyle(document.getElementById('hg')).backgroundImage.slice(-30) })"));
  await foto('20-hintergrund-tisch-dunkel');
  await klicke('menueKnopf'); await warte(300);
  await auswerten("document.querySelector('[data-hg=landschaft]').click()"); await warte(500);
  pruefe('Hintergrund „Landschaft“ wählbar und gemerkt', await auswerten("getComputedStyle(document.getElementById('hg')).backgroundImage.includes('landschaft.jpg') && JSON.parse(localStorage.getItem('cavepick.einstellungen')).hintergrund === 'landschaft'"));
  await auswerten("document.querySelector('[data-tun=schliessen]').click()"); await warte(300);
  await auswerten("document.querySelector('[data-darstellung]')"); // Menü zu, nur Absicherung
  await foto('21-hintergrund-landschaft');
  await klicke('menueKnopf'); await warte(300);
  await auswerten("document.querySelector('[data-hg=karte]').click()"); await warte(300);
  await auswerten("document.querySelector('.hg-gitter').scrollIntoView({ block: 'center' })"); await warte(300); await foto('22-menue-hintergrund-auswahl');
  await auswerten("document.querySelector('[data-hg=ohne]').click()"); await warte(300);
  pruefe('Hintergrund „Ohne“ entfernt das Bild', await auswerten("getComputedStyle(document.getElementById('hg')).backgroundImage === 'none' && !document.documentElement.classList.contains('mit-hg')"));
  // alle mitgelieferten Hintergründe: Kachel da, Bild lädt, Auswahl wirkt
  const hgNamen = ['tisch', 'karte', 'landschaft', 'pastell', 'aquarell', 'wiese', 'nacht', 'holzschnitt'];
  pruefe('Menü zeigt Kacheln für alle 8 Hintergründe', await auswerten(`${JSON.stringify(hgNamen)}.every(n => !!document.querySelector('[data-hg=' + n + ']'))`));
  const hgOk = [];
  for (const n of hgNamen) {
    await auswerten(`document.querySelector('[data-hg=${n}]').click()`); await warte(250);
    hgOk.push(await auswerten(`getComputedStyle(document.getElementById('hg')).backgroundImage.includes('${n}.jpg') && Hintergrund.aktuell() === '${n}' && fetch('img/hg/${n}.jpg').then(r => r.ok && r.headers.get('content-type').includes('jpeg'))`) ? n : '!' + n);
  }
  pruefe('alle 8 Hintergründe lassen sich wählen und laden', hgOk.every(x => !x.startsWith('!')), hgOk.join(','));
  pruefe('Nacht-Hintergrund meldet sich dem Spielfeld (data-bild)', await auswerten("document.querySelector('[data-hg=nacht]').click(), true") && await (async () => { await warte(250); return auswerten("document.documentElement.dataset.bild === 'nacht'"); })());
  await auswerten("document.querySelector('[data-tun=schliessen]').click()"); await warte(300);
  await beruehre('touchStart', sechs.slice(0, 4)); await warte(1500); await foto('23-nacht-countdown');
  await beruehre('touchEnd'); await warte(300);
  await klicke('menueKnopf'); await warte(300);
  await auswerten("document.querySelector('[data-hg=ohne]').click()"); await warte(300);
  const eigen = await auswerten(`(async () => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1600; const x = c.getContext('2d');
    x.fillStyle = '#2a6f4f'; x.fillRect(0, 0, 2400, 1600); x.fillStyle = '#f4b31e'; x.fillRect(200, 200, 600, 600);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); const ok = await Hintergrund.eigenes(new File([blob], 'test.png', { type: 'image/png' }));
    const u = await Hintergrund.eigenUrl(); const gespeichert = u ? await (await fetch(u)).blob() : null;
    const b = gespeichert ? await createImageBitmap(gespeichert) : null;
    return { ok, hg: CAVEpick.einstellungen.hintergrund, eigen: CAVEpick.einstellungen.hgEigen, breite: b && b.width, hoehe: b && b.height }; })()`);
  pruefe('Eigenes Bild wird übernommen und auf 1600 px verkleinert', eigen.ok && eigen.hg === 'eigen' && eigen.eigen && eigen.breite === 1600, JSON.stringify(eigen));
  await auswerten("document.querySelector('[data-hg=eigen]').scrollIntoView({ block: 'center' })"); await warte(500); await foto('23-menue-eigenes-bild');
  await auswerten("document.querySelector('[data-tun=schliessen]').click()"); await warte(300);
  await foto('24-hintergrund-eigen');
  await gehe(adresse + '?splash=aus&sw=aus');
  await warte(1200);
  pruefe('Eigenes Bild bleibt nach dem Neustart erhalten', await auswerten("getComputedStyle(document.getElementById('hg')).backgroundImage.startsWith('url(\"blob:')"));
  await auswerten("Hintergrund.entfernen()");
  pruefe('Eigenes Bild entfernen: zurück zum Holztisch', await auswerten("CAVEpick.einstellungen.hintergrund === 'tisch' && CAVEpick.einstellungen.hgEigen === false && getComputedStyle(document.getElementById('hg')).backgroundImage.includes('tisch.jpg')"));
  await auswerten("document.documentElement.lang"); // Sprache und Darstellung bleiben für die weiteren Fotos
  await jsAuf( sechs.slice(0, 5)); await warte(1200); await foto('15-dunkel-countdown');
  await warte(2500); await warte(1800); await foto('16-dunkel-losen');
  await warte(2800); await foto('17-dunkel-ergebnis');
  await jsAb();

  // 8b. Nach einem Update zeigt die App einmal „Was ist neu“ (im Test mit ?neu=an erzwungen)
  await auswerten("history.replaceState(null, '', location.pathname)");
  await gehe(adresse + '?splash=aus&neu=an&sw=aus');
  await warte(1800);
  pruefe('„Was ist neu“ öffnet sich nach einem Update von selbst', await auswerten("!document.getElementById('menue').hidden && document.querySelectorAll('#menue .g-text li').length >= 4"));
  pruefe('„Was ist neu“ ist für diese Version gemerkt', await auswerten("CAVEpick.einstellungen.neuGesehen === MARKE.version"));
  await foto('31-was-ist-neu');
  await auswerten("history.back()"); await warte(250); await auswerten("history.back()"); await warte(300);
  await gehe(adresse + '?splash=aus&neu=aus&sw=aus');
  await warte(800);

  // 9. Ton: läuft ohne Fehler
  const ton = await auswerten("(async () => { Ton.freischalten(); await new Promise(r => setTimeout(r, 300)); const b = Ton.bereit(); Ton.musikStart(1500, Runde.sprungZeiten(4, 1500)); await new Promise(r => setTimeout(r, 1700)); Ton.ping(); Ton.tick(); Ton.lautstaerke(60); Ton.ping(); Ton.lautstaerke(100); Ton.musikStopp(); return b; })()");
  pruefe('Ton-Kontext läuft und Musik/Ping werfen keine Fehler', ton === true, 'bereit=' + ton);

  // 9b. Neu in 0.3.0: Einladung, Rand, Zucken, Ansage, Lautstärke, Update-Hinweis
  await gehe(adresse + '?splash=aus&neu=aus&sw=aus'); await warte(900);
  await auswerten('CAVEpick.einstellungen.gespielt = 0');
  await warte(2300);
  const einl = await auswerten('CAVEpick.pruefhilfe.einladung()');
  pruefe('Einladung blendet sich auf dem leeren Feld ein', einl > 0.9, 'einladung=' + einl);
  await foto('40-einladung');
  await jsAuf( [[200, 400]]); await warte(300);
  pruefe('Einladung verschwindet mit dem ersten Finger', (await auswerten('CAVEpick.pruefhilfe.einladung()')) === 0);
  await jsAb(); await warte(200);

  await jsAuf( [[6, 400]]); await warte(300);
  pruefe('Finger ganz am Rand wird nicht angelegt, Hinweis erscheint', (await zustand()).n === 0 && await auswerten("!document.getElementById('meldung').hidden"));
  await jsAb(); await warte(200);
  await jsAuf( [[60, 400]]); await warte(300);
  pruefe('Finger knapp innerhalb des Randstreifens wird angelegt', (await zustand()).n === 1);
  await jsAb(); await warte(300);

  await jsAuf( sechs.slice(0, 4)); await warte(300);
  pruefe('gleichzeitig aufgelegte Finger lösen „Countdown beginnt neu“ nicht aus', await auswerten("document.getElementById('hinweis').textContent !== i18n.t('hinweisNeu')"));
  await jsAb(); await warte(300);
  await jsAuf( sechs.slice(0, 3)); await warte(1200);
  await jsAuf( sechs.slice(0, 4)); await warte(250);
  pruefe('Fingerzahl ändert sich im laufenden Countdown: Hinweis „beginnt neu“', await auswerten("document.getElementById('hinweis').textContent === i18n.t('hinweisNeu')"));
  await foto('41-zucken');
  await warte(3300 + 3300);
  pruefe('Runde läuft nach dem Neustart des Countdowns bis zum Ergebnis', (await zustand()).phase === 'ergebnis');
  const ansage = await auswerten("document.getElementById('ansage').textContent");
  pruefe('Ergebnis wird für Screenreader angesagt (Farbe der Kugel)', await auswerten("i18n.t('farbNamen').some(n => document.getElementById('ansage').textContent.includes(n))"), ansage);
  await foto('42-ergebnis-abgedunkelt');
  await klicke('modusErster'); await warte(200);
  pruefe('Ansage folgt dem Modus „Nur Erster“ (eine Farbe, keine Liste)', !(await auswerten("document.getElementById('ansage').textContent")).includes(','));
  await klicke('modusReihenfolge');
  await jsAb(); await klicke('nochmal'); await warte(300);
  pruefe('Ansage ist nach „Nochmal“ wieder leer', (await auswerten("document.getElementById('ansage').textContent")) === '');

  await klicke('menueKnopf'); await warte(300);
  pruefe('Menü zeigt den Lautstärke-Schieber', await auswerten("!!document.querySelector('[data-regler=lautstaerke]')"));
  await auswerten("(() => { const r = document.querySelector('[data-regler=lautstaerke]'); r.value = 50; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); })()"); await warte(200);
  pruefe('Lautstärke wird angezeigt und gemerkt', await auswerten("document.getElementById('lautWert').textContent === '50 %' && CAVEpick.einstellungen.lautstaerke === 50 && JSON.parse(localStorage.getItem('cavepick.einstellungen')).lautstaerke === 50"));
  await auswerten("document.querySelector('[data-regler=lautstaerke]').scrollIntoView({ block: 'center' })"); await warte(200); await foto('43-menue-lautstaerke');
  await auswerten("(() => { const r = document.querySelector('[data-regler=lautstaerke]'); r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await auswerten("document.querySelector('[data-tun=schliessen]').click()"); await warte(400);

  await auswerten('CAVEpick.pruefhilfe.neueVersion()'); await warte(300);
  pruefe('„Neue Version bereit“ erscheint auf dem leeren Feld', await auswerten("!document.getElementById('updateHinweis').hidden && document.getElementById('updateHinweis').textContent.length > 5"));
  await foto('44-update-hinweis');
  await jsAuf( [[200, 400]]); await warte(300);
  pruefe('„Neue Version bereit“ verschwindet, sobald ein Finger liegt', await auswerten("document.getElementById('updateHinweis').hidden"));
  await jsAb(); await warte(200);

  // 10. Querformat
  await pfad(860, 412);
  await warte(400);
  await jsAuf( [[150, 150], [400, 250], [700, 120], [300, 330]]); await warte(1000); await foto('18-querformat');
  await jsAb();
  await pfad(412, 860);

  // 11. Offline: Service Worker anmelden, dann ohne Netz neu laden
  await gehe(adresse + '?splash=aus');
  await warte(2500);
  const sw = await auswerten("Promise.race([navigator.serviceWorker.ready.then(r => !!r.active), new Promise(r => setTimeout(() => r('Zeit abgelaufen'), 8000))])");
  pruefe('Service Worker ist aktiv', sw === true);
  await warte(800);
  await senden('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await gehe(adresse + '?splash=aus');
  await warte(2000);
  pruefe('Ohne Netz startet die App', await auswerten("document.title === 'CAVEpick' && !!window.CAVEpick && !!document.getElementById('feld')"));
  await foto('19-offline');
  await senden('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  pruefe('keine Fehler in der Konsole', konsole.length === 0, konsole.join(' | '));
} catch (fehler) {
  console.log('ABBRUCH: ' + fehler.message);
  ergebnisse.push(false);
} finally {
  try { ws.close(); } catch (e) { /* schon zu */ }
  chrome.kill();
  const gut = ergebnisse.filter(Boolean).length;
  console.log(`\n${gut} von ${ergebnisse.length} Prüfungen bestanden.`);
  setTimeout(() => process.exit(gut === ergebnisse.length ? 0 : 1), 500);
}
