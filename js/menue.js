// Menü im Aufbau aller Apps: App-Karte, Allgemein, Einstellungen, Daten und Info, Weitere Apps, Fuß.
// Hilfe, Was ist neu, Quellen und Über die App sind Unterseiten im selben Fenster; die Zurück-Geste des Geräts
// geht eine Seite zurück (jede Seite ist ein Schritt im Browser-Verlauf).
window.Menue = (function () {
  const G = window.Geruest, E = store.einstellungen, t = (k, v) => i18n.t(k, v);
  const el = document.getElementById('menue');
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const svg = (pfad, g) => '<svg viewBox="0 0 24 24" width="' + (g || 22) + '" height="' + (g || 22) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + pfad + '</svg>';
  const ZU = '<path d="M6 6l12 12M18 6L6 18"/>', ZURUECK = '<path d="M15 5l-7 7 7 7"/>';

  let ansicht = null;          // null = zu, sonst 'start', 'hilfe', 'neu', 'quellen', 'ueber'
  let beiZu = null, beiAenderung = null;

  // ---- Bausteine (Aussehen: css/geruest.css) ----
  const abschnitt = titel => '<h3 class="g-ab">' + esc(titel) + '</h3>';
  const karte = inhalt => '<div class="g-karte">' + inhalt + '</div>';
  const zeile = (tun, bild, titel, unter) =>
    '<button type="button" class="g-zeile" data-tun="' + tun + '">' + G.symbol(bild) + '<span class="m"><b>' + esc(titel) + '</b>' + (unter ? '<small>' + esc(unter) + '</small>' : '') + '</span><span class="g-pfeil">' + G.symbol('pfeil', 18) + '</span></button>';
  const wahl = (titel, bild, knoepfe, unter) =>
    '<div class="g-breit"><div class="g-kopf">' + (bild ? G.symbol(bild) : '') + '<span class="m"><b>' + esc(titel) + '</b>' + (unter ? '<small>' + esc(unter) + '</small>' : '') + '</span></div><div class="g-wahl" role="group" aria-label="' + esc(titel) + '">' + knoepfe + '</div></div>';
  const knopf = (attr, wert, text, an) => '<button type="button" data-' + attr + '="' + esc(wert) + '"' + (an ? ' class="an"' : '') + ' aria-pressed="' + !!an + '">' + esc(text) + '</button>';
  const schalter = (key, titel, unter) =>
    '<label class="g-zeile"><span class="m"><b>' + esc(titel) + '</b><small>' + esc(unter) + '</small></span><input type="checkbox" class="schalter" role="switch" data-key="' + key + '"' + (E[key] ? ' checked' : '') + '></label>';
  const absatz = text => '<p>' + esc(text) + '</p>';
  const text = (titel, inhalt) => abschnitt(t(titel)) + karte('<div class="g-text">' + inhalt + '</div>');
  const fremd = (adresse, wort) => '<a href="' + adresse + '" target="_blank" rel="noopener noreferrer">' + esc(wort) + '</a>';

  // Hintergrund: Kacheln mit Vorschau (ohne, drei mitgelieferte, eigenes Bild) und darunter Auswahl/Entfernen des eigenen Bildes
  let hgFehler = false;
  function hintergrundBlock() {
    const kachel = (name, stil, inhalt) => '<button type="button" class="hg-kachel' + (E.hintergrund === name ? ' an' : '') + '" data-hg="' + name + '" aria-pressed="' + (E.hintergrund === name) + '">'
      + '<span class="hg-bild"' + (stil ? ' style="' + stil + '"' : '') + (name === 'eigen' ? ' id="hgEigenBild"' : '') + '>' + (inhalt || '') + '</span><small>' + esc(t('hg_' + name)) + '</small></button>';
    const bild = n => 'background-image:url(img/hg/' + n + '.jpg)';
    const plus = svg('<path d="M12 5v14M5 12h14"/>', 22);
    return '<div class="g-breit"><div class="g-kopf"><span class="m"><b>' + esc(t('hintergrund')) + '</b><small>' + esc(t('hintergrundUnter')) + '</small></span></div>'
      + '<div class="hg-gitter">' + kachel('ohne', '', '') + kachel('tisch', bild('tisch')) + kachel('karte', bild('karte')) + kachel('landschaft', bild('landschaft'))
      + ['pastell', 'aquarell', 'wiese', 'nacht', 'holzschnitt'].map(n => kachel(n, bild(n))).join('')
      + kachel('eigen', '', E.hgEigen ? '' : plus) + '</div>'
      + (hgFehler ? '<p class="hg-fehler" role="alert">' + esc(t('hgFehler')) + '</p>' : '') + '</div>'
      + zeile('hgWaehlen', 'laden', t('hgWaehlen'), t('hgWaehlenUnter'))
      + (E.hgEigen ? zeile('hgEntfernen', 'besen', t('hgEntfernen')) : '');
  }

  // Lautstärke von Musik und Ping: Schieber von 10 bis 150 Prozent (100 = Grundeinstellung)
  function lautstaerkeBlock() {
    return '<div class="g-breit"><div class="g-kopf"><span class="m"><b>' + esc(t('lautstaerke')) + '</b><small>' + esc(t('lautstaerkeUnter')) + '</small></span>'
      + '<span class="g-wert" id="lautWert">' + E.lautstaerke + ' %</span></div>'
      + '<input type="range" class="regler" min="10" max="150" step="10" value="' + E.lautstaerke + '" data-regler="lautstaerke" aria-label="' + esc(t('lautstaerke')) + '"></div>';
  }

  // ---- Ansichten ----
  function start() {
    const sprachen = i18n.sprachen().map(s => knopf('sprache', s, window.SPRACHEN[s]._name, i18n.aktuelle() === s)).join('');
    const dunkel = ['standard', 'hell', 'dunkel'].map(w => knopf('darstellung', w, t('darstellung_' + w), G.darstellung() === w)).join('');
    const zeiten = [2, 3, 5].map(n => knopf('countdown', n, t('sekunden', { n }), E.countdown === n)).join('');
    const weitere = G.weitere(i18n.aktuelle()).map(a => '<div class="g-fam">' +
      (a.id === 'alle' ? '<span class="g-mono">' + G.symbol('stern') + '</span>' : '<img src="img/apps/' + a.id + '.png" alt="" loading="lazy">') +
      '<span class="m"><b>' + esc(a.name) + '</b><small>' + esc(a.text) + '</small><span class="g-links">' +
      a.links.map(l => '<a href="' + l[1] + '" target="_blank" rel="noopener">' + esc(l[0]) + '</a>').join('') + '</span></span></div>').join('');
    return {
      titel: t('menue'),
      html: karte('<div class="g-appkarte"><img src="img/icon-192.png" alt=""><span><b>' + esc(MARKE.name) + '</b><small>' + esc(t('appSpruch')) + '</small></span></div>')
        + abschnitt(t('allgemein')) + karte(zeile('hilfe', 'hilfe', t('hilfe'), t('hilfeUnter')) + wahl(t('sprache'), 'sprache', sprachen) + wahl(t('darstellung'), 'darstellung', dunkel))
        + abschnitt(t('einstellungen')) + karte(
          wahl(t('countdown'), '', zeiten, t('countdownUnter'))
          + hintergrundBlock()
          + schalter('hgWechsel', t('hgWechsel'), t('hgWechselUnter'))
          + schalter('ton', t('ton'), t('tonUnter'))
          + lautstaerkeBlock()
          + (navigator.vibrate ? schalter('vibration', t('vibration'), t('vibrationUnter')) : '')
          + (navigator.wakeLock ? schalter('wach', t('wach'), t('wachUnter')) : '')
          + schalter('startbild', t('startbild'), t('startbildUnter')))
        + abschnitt(t('datenInfo')) + karte(zeile('neu', 'stern', t('neu')) + zeile('quellen', 'quelle', t('quellen')) + zeile('ueber', 'info', t('ueber')))
        + abschnitt(t('weitereApps')) + karte(weitere)
        + '<p class="g-fuss">' + esc(t('version', { v: MARKE.version })) + '<br>' + esc(t('fuss')) + '</p>'
    };
  }
  function hilfe() {
    const mp = navigator.maxTouchPoints;
    return {
      titel: t('hilfe'),
      html: text('hilfeT1', absatz(t('hilfeA1'))) + text('hilfeT2', absatz(t('hilfeA2'))) + text('hilfeT3', absatz(t('hilfeA3')))
        + text('hilfeT4', absatz(t('hilfeA4')))
        + text('hilfeT5', absatz(t('hilfeA5')) + '<p><b>' + esc(mp ? t('hilfeMax', { n: mp }) : t('hilfeMaxUnbekannt')) + '</b></p>')
        + text('hilfeT7', absatz(t('hilfeA7')))
        + text('hilfeT6', absatz(t('hilfeA6')))
    };
  }
  function neu() {
    const liste = t('neu_' + MARKE.version.replace(/\./g, '_'));
    return { titel: t('neu'), html: abschnitt(t('neuT', { v: MARKE.version })) + karte('<ul class="g-text">' + (Array.isArray(liste) ? liste : []).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>') };
  }
  function quellen() {
    return {
      titel: t('quellen'),
      html: text('quellenT1', absatz(t('quellenA1')))
        + text('quellenT2', '<p>' + esc(t('quellenA2')) + ' ' + fremd('https://lucide.dev/', 'Lucide') + ' (ISC), ' + fremd('https://feathericons.com/', 'Feather') + ' (MIT). ' + esc(t('quellenA2b')) + ' ' + fremd('THIRD-PARTY-NOTICES.txt', t('quellenTexte')) + '</p>' + absatz(t('quellenA2c')))
        + text('quellenT3', absatz(t('quellenA3')))
        + text('quellenT4', '<p>' + esc(t('quellenA4')) + ' ' + fremd('https://github.com/dieterstolpmann/cavepick', 'github.com/dieterstolpmann/cavepick') + '</p>')
        + text('quellenT5', absatz(t('quellenA5')))
    };
  }
  function ueber() {
    return {
      titel: t('ueber'),
      html: karte('<div class="g-appkarte"><img src="img/icon-192.png" alt=""><span><b>' + esc(MARKE.name) + '</b><small>' + esc(t('version', { v: MARKE.version })) + '</small></span></div><div class="g-text">' + absatz(t('ueberA1'))
        + '<p><b>' + esc(t('ueberBedeutung')) + ':</b> <span id="ueberBedeutung"></span></p></div>')
        + text('ueberT2', absatz(t('ueberA2')) + '<p>' + esc(t('ueberLizenz')) + ' · ' + fremd('https://github.com/dieterstolpmann/cavepick', 'GitHub') + '</p>')
    };
  }
  const ANSICHTEN = { start, hilfe, neu, quellen, ueber };

  function zeichne() {
    if (!ansicht) return;
    const a = ANSICHTEN[ansicht]();
    const oben = ansicht === 'start';
    const scroll = el.scrollTop;
    el.innerHTML = '<div class="menue-box"><header class="menue-kopf"><button type="button" class="g-rund" data-tun="' + (oben ? 'schliessen' : 'zurueck') + '" aria-label="' + esc(t(oben ? 'schliessen' : 'zurueck')) + '">' + svg(oben ? ZU : ZURUECK) + '</button><h2>' + esc(a.titel) + '</h2></header><div class="menue-inhalt">' + a.html + '</div></div>';
    const bed = el.querySelector('#ueberBedeutung');
    if (bed) i18n.bedeutungInto(bed);
    if (ansicht === 'start' && E.hgEigen) {
      Hintergrund.eigenUrl().then(u => {
        const k = el.querySelector('#hgEigenBild');
        if (k && u) k.style.backgroundImage = 'url("' + u + '")';
      });
    }
    el.scrollTop = scroll;
  }

  function zeige(name) { ansicht = name; el.hidden = false; zeichne(); el.scrollTop = 0; }
  function oeffnen() {
    if (ansicht) return;
    history.pushState({ sk: 'menue' }, '');
    zeige('start');
  }
  // „Was ist neu“ direkt öffnen (nach einem Update); zurück führt ins Menü, noch einmal zurück ins Spiel
  function neuOeffnen() {
    if (ansicht) return;
    history.pushState({ sk: 'menue' }, '');
    history.pushState({ sk: 'menue-neu' }, '');
    zeige('neu');
  }
  function schliessenOhneVerlauf() {
    ansicht = null; el.hidden = true; el.innerHTML = '';
    if (beiZu) beiZu();
  }
  function wechsle(name) { history.pushState({ sk: 'menue-' + name }, ''); zeige(name); }
  const zurueckGehen = () => history.back();

  // Zurück-Geste: Schritt im Verlauf nachvollziehen
  addEventListener('popstate', e => {
    const sk = (e.state && e.state.sk) || '';
    if (sk === 'menue') zeige('start');
    else if (sk.startsWith('menue-')) zeige(sk.slice(6));
    else if (ansicht) schliessenOhneVerlauf();
  });

  el.addEventListener('click', e => {
    const b = e.target.closest('[data-tun],[data-sprache],[data-darstellung],[data-countdown],[data-hg]');
    if (!b) return;
    const d = b.dataset;
    if (d.tun === 'schliessen' || d.tun === 'zurueck') return zurueckGehen();
    if (d.tun === 'hgWaehlen') { document.getElementById('hgDatei').click(); return; }
    if (d.tun === 'hgEntfernen') { Hintergrund.entfernen().then(zeichne); return; }
    if (d.hg) {
      hgFehler = false;
      if (d.hg === 'eigen' && !E.hgEigen) { document.getElementById('hgDatei').click(); return; }
      Hintergrund.waehlen(d.hg).then(zeichne);
      return;
    }
    if (d.tun) return wechsle(d.tun);
    if (d.sprache) { i18n.setze(d.sprache); return; }
    if (d.darstellung) { G.setzeDarstellung(d.darstellung === 'standard' ? '' : d.darstellung); zeichne(); return; }
    if (d.countdown) { E.countdown = Number(d.countdown); store.sichern(); if (beiAenderung) beiAenderung('countdown'); zeichne(); }
  });
  el.addEventListener('change', e => {
    const s = e.target.closest('input[data-key]');
    if (!s) return;
    E[s.dataset.key] = s.checked;
    store.sichern();
    if (beiAenderung) beiAenderung(s.dataset.key);
  });
  // Schieber: beim Ziehen nur die Zahl zeigen, beim Loslassen merken und kurz vorhören
  el.addEventListener('input', e => {
    const r = e.target.closest('input[data-regler]');
    if (!r) return;
    E[r.dataset.regler] = Number(r.value);
    const w = el.querySelector('#lautWert');
    if (w) w.textContent = r.value + ' %';
  });
  el.addEventListener('change', e => {
    const r = e.target.closest('input[data-regler]');
    if (!r) return;
    E[r.dataset.regler] = Number(r.value);
    store.sichern();
    if (beiAenderung) beiAenderung(r.dataset.regler);
  });
  document.addEventListener('cavepick:sprache', zeichne);
  document.getElementById('hgDatei').addEventListener('change', async e => {
    const datei = e.target.files[0];
    e.target.value = '';
    if (!datei) return;
    hgFehler = !(await Hintergrund.eigenes(datei));
    zeichne();
  });

  return {
    oeffnen,
    neuOeffnen,
    offen: () => !!ansicht,
    beiZu: f => { beiZu = f; },
    beiAenderung: f => { beiAenderung = f; }
  };
})();
