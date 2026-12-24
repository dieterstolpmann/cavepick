# CAVEpick

**Cleveres Auslosen Vom Ersten** – eine Web-App, die per Fingertipp auslost, wer anfängt und in welcher Reihenfolge gespielt wird.

https://dieterstolpmann.github.io/cavepick/

- Alle legen gleichzeitig einen Finger auf den Bildschirm (bis zu 10). Ab zwei Fingern läuft ein Countdown, jede Änderung der Fingerzahl startet ihn von vorn.
- Das Los: Ein Lichtkegel springt von Kugel zu Kugel und bleibt beim Gewinner stehen. Die goldene Kugel fängt an, bei „Reihenfolge“ bekommt jede Kugel ihre Ziffer.
- Unten umschalten zwischen „Nur Erster“ und „Reihenfolge“, auch noch nach dem Los.
- Leise Musik beim Losen (im Gerät erzeugt, keine Musikdateien) und ein Ping beim Ergebnis; Vibration auf Android; Bildschirm bleibt an.
- Deutsch und Englisch, Hell und Dunkel, installierbar, funktioniert offline. Keine Anmeldung, keine Werbung, nichts verlässt das Gerät.

Wie viele Finger gleichzeitig erkannt werden, bestimmt die Touch-Hardware des Geräts, nicht die App (iPhones meist bis 5, viele Android-Geräte und iPads bis 10).
Oben links zählt die App live mit, wie viele Finger sie sieht.

Entwicklungsversion (0.1.1).

## Entwickeln

Kein Bauschritt, reines HTML/CSS/JavaScript. Zum Ausprobieren `Starten.bat` (braucht Python) oder irgendeinen kleinen Webserver im Ordner starten.

- `js/runde.js` – Ablauf und Zufall (Phasen warten, zählen, losen, Ergebnis), ohne Bildschirm
- `js/beruehrung.js` – Finger verfolgen (Pointer Events)
- `js/zeichnen.js` – Zeichnen auf dem Spielfeld
- `js/audio.js` – Musik und Klänge (Web Audio)
- `js/menue.js`, `lang/` – Menü, Texte
- `js/geruest.js`, `css/geruest.css` – gemeinsames Gerüst der Apps (Kopie)

Tests der Ablauf-Logik: `node --test tests/runde.test.js`

## English

**CAVEpick** draws who goes first and in which order you play, using multi-touch: everyone puts a finger on the screen (up to 10), a countdown runs, a spotlight picks the winner. Switch between “First only” and “Order” at the bottom. Soft music while drawing, a ping for the result, German and English, light and dark, installable and offline-capable. No account, no ads, all data stays on your device. How many fingers are detected depends on the touch hardware of your device, not on the app. Development version (0.1.0).

## Lizenz / License

MIT
