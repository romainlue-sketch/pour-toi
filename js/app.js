(function () {
  'use strict';

  /* ===== Réglages faciles à modifier ===== */
  var CONFIG = {
    // Photos facultatives : place tes fichiers dans assets/ avec des noms neutres,
    // puis écris par exemple 'assets/photo-1.jpg'. Vide = illustration dessinée.
    photoSport: 'assets/photo-1.jpg',
    photoFete: 'assets/photo-2.jpg',
    // Vidéos affichées aux révélations, avec leur son.
    videoSport: 'assets/clip-1.mp4',
    videoFete: 'assets/clip-2.mp4',
    photoPatin: 'assets/photo-3.jpg',
    videoPatin: 'assets/clip-3.mp4',
    // true : la 1re révélation annonce déjà la ville (l'énigme de la ville devient inutile).
    villeDansPremiereRevelation: false,
    // Rappel des affaires à prendre sur l'écran final.
    rappelSac: true
  };

  var KEY = 'dossier-secret-v4';
  var ORDER = ['dispo', 'yes', 'quiz', 'send', 'intro', 'letter', 'bag', 'place', 'reveal1', 'bridge', 'market', 'city', 'reveal2', 'extra', 'skate', 'reveal3', 'final'];
  var STAGE = { dispo: 0, nope: 0, yes: 0, quiz: 0, send: 0, intro: 0, letter: 1, bag: 2, place: 3, reveal1: 3, bridge: 4, market: 4, city: 4, reveal2: 4, extra: 4, skate: 4, reveal3: 4, final: 5 };
  var STAGE_NAMES = ['Le dossier', 'La lettre', 'Le sac mystère', 'Le lieu mystère', 'La dernière surprise', 'Nous deux'];
  var NIGHT = { dispo: 1, nope: 1, yes: 1, intro: 1, reveal1: 1, bridge: 1, reveal2: 1, extra: 1, reveal3: 1, final: 1 };
  var REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fresh() {
    return {
      screen: 'dispo', sound: true, letterSeen: false,
      qStep: 0, answers: {}, sent: false,
      bagStep: 0, bagTried: {}, bagHints: {}, bagDone: false,
      gymClues: 0, gymTried: [], gymFound: false, picked: [], nameHints: 0, nameDone: false,
      marketClues: 0, marketTried: [], marketDone: false,
      cityHints: 0, cityTried: [], cityDone: false,
      accepted: false, extra: '', skateStep: 0
    };
  }
  function load() {
    var s = fresh();
    try {
      var saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && (saved.screen === 'nope' || ORDER.indexOf(saved.screen) > -1)) for (var k in s) if (k in saved && typeof saved[k] === typeof s[k]) s[k] = saved[k];
    } catch (e) { /* stockage indisponible : on repart de zéro */ }
    return s;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  var state = load();
  var app = document.getElementById('app');
  var timers = [];
  var busy = false;
  function later(fn, ms) { timers.push(setTimeout(fn, REDUCED ? Math.min(ms, 300) : ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function $(sel, root) { return (root || app).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || app).querySelectorAll(sel)); }
  function on(node, fn) { node.addEventListener('click', fn); }

  /* ===== Sons synthétisés (originaux, aucun fichier) ===== */
  var ac;
  function tone(freq, at, dur, vol, type) {
    var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function sound(name) {
    if (!state.sound) return;
    try {
      var A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ac = ac || new A();
      if (ac.state === 'suspended') ac.resume();
      if (name === 'tap') tone(520, 0, 0.09, 0.05, 'triangle');
      if (name === 'good') [659, 831, 988].forEach(function (f, i) { tone(f, i * 0.09, 0.5, 0.08); });
      if (name === 'bad') { tone(233, 0, 0.18, 0.08, 'triangle'); tone(196, 0.13, 0.25, 0.07, 'triangle'); }
      if (name === 'open') [392, 523, 659, 784].forEach(function (f, i) { tone(f, i * 0.14, 0.8, 0.05); });
      if (name === 'reveal') [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, i * 0.11, 1.4, 0.07, i > 3 ? 'sine' : 'triangle'); });
    } catch (e) {}
  }

  /* ===== Confettis et cœurs ===== */
  var cv = document.getElementById('fx'), cx = cv.getContext('2d'), parts = [], raf = 0;
  function resize() { var d = window.devicePixelRatio || 1; cv.width = innerWidth * d; cv.height = innerHeight * d; cx && cx.setTransform(d, 0, 0, d, 0, 0); }
  window.addEventListener('resize', resize); resize();
  function burst(n, opts) {
    if (REDUCED || !cx) return;
    opts = opts || {};
    var colors = ['#EBD39C', '#C9A15B', '#E71970', '#F6C5D8', '#FFF8FB'];
    for (var i = 0; i < n; i++) {
      var fall = !!opts.fall;
      parts.push({
        x: fall ? Math.random() * innerWidth : innerWidth / 2,
        y: fall ? -Math.random() * innerHeight * 0.6 : innerHeight * 0.42,
        vx: fall ? (Math.random() - 0.5) * 0.6 : (Math.random() - 0.5) * 11,
        vy: fall ? 0.8 + Math.random() * 1.4 : -3 - Math.random() * 8,
        g: fall ? 0.004 : 0.2, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.2,
        s: 4 + Math.random() * 6, c: colors[i % colors.length],
        heart: i % (opts.hearts ? 3 : 9) === 0, life: fall ? 420 : 130
      });
    }
    if (!raf) raf = requestAnimationFrame(draw);
  }
  function draw() {
    cx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(function (p) { return p.life-- > 0 && p.y < innerHeight + 20; });
    parts.forEach(function (p) {
      p.vy += p.g; p.vx *= 0.985; if (p.vy > 3.2) p.vy = 3.2;
      p.x += p.vx; p.y += p.vy; p.r += p.vr;
      cx.save(); cx.translate(p.x, p.y); cx.globalAlpha = Math.min(1, p.life / 40); cx.fillStyle = p.c;
      if (p.heart) {
        var s = p.s / 6; cx.scale(s, s); cx.rotate(Math.sin(p.r) * 0.3);
        cx.beginPath(); cx.moveTo(0, 6); cx.bezierCurveTo(-11, -1, -6, -10, 0, -4); cx.bezierCurveTo(6, -10, 11, -1, 0, 6); cx.fill();
      } else { cx.rotate(p.r); cx.fillRect(-p.s / 2, -p.s / 5, p.s, p.s / 2.5 * Math.abs(Math.cos(p.r * 2)) + 1); }
      cx.restore();
    });
    raf = parts.length ? requestAnimationFrame(draw) : 0;
    if (!raf) cx.clearRect(0, 0, innerWidth, innerHeight);
  }
  function stopFx() { parts = []; cx && cx.clearRect(0, 0, innerWidth, innerHeight); }

  /* ===== Dessins ===== */
  function icon(d) { return '<svg viewBox="0 0 48 48" aria-hidden="true">' + d + '</svg>'; }
  var ICONS = {
    robe: icon('<path d="M18 6l2 8-3 6-8 22h30l-8-22-3-6 2-8M18 6c2 4 10 4 12 0M17 20h14"/>'),
    tenue: icon('<path d="M17 7l-11 6 4 9 5-2v21h18V20l5 2 4-9-11-6c-2 5-12 5-14 0z"/><path d="M20 22h8"/>'),
    jean: icon('<path d="M14 6h20l3 36h-9l-4-24-4 24h-9zM14 12h20"/>'),
    pyjama: icon('<path d="M31 8a16 16 0 1 0 10 26A18 18 0 0 1 31 8zM33 12h8l-8 9h8"/>'),
    talons: icon('<path d="M6 16c8 4 14 14 22 18h14v6H27c-6 0-9-8-13-8l-3 8H8z"/>'),
    baskets: icon('<path d="M5 33V20l8 2 6-6 10 11 12 4c3 1 3 4 3 8H5z"/><path d="M5 34h39M20 24l5-4M24 28l5-4"/>'),
    chaussons: icon('<path d="M6 34c0-9 8-16 18-16 12 0 19 9 19 16 0 4-3 5-8 5H12c-4 0-6-1-6-5z"/><path d="M8 29c8-5 16-1 17 7"/>'),
    bottes: icon('<path d="M14 6h15v23l11 4c3 1 3 4 3 9H14zM14 36h29M14 12h15"/>'),
    gourde: icon('<path d="M19 6h10v6H19zM18 12h12l3 6v21c0 2-1 3-3 3H18c-2 0-3-1-3-3V18z"/><path d="M15 24h18M15 33h18"/>'),
    parapluie: icon('<path d="M5 25C7 4 41 4 43 25c-6-5-13-5-19 0-6-5-13-5-19 0zM24 25v13c0 5-7 5-7 0"/>'),
    seche: icon('<path d="M8 12h22c8 0 8 16 0 16H8l-4-3V15zM22 28l3 14h8l-3-14M40 16h5M40 24h5"/>'),
    maillot: icon('<path d="M17 6v8c0 5-3 8-3 13l7 15h6l7-15c0-5-3-8-3-13V6M17 15c4 4 10 4 14 0"/>'),
    shaker: icon('<path d="M15 16h18l-3 26H18zM14 10h20v6H14zM27 10l2-5h4M17 26h14"/>'),
    flacon: icon('<path d="M20 6h8v6h-8zM18 12h12c3 2 4 5 4 9v18c0 2-1 3-3 3H17c-2 0-3-1-3-3V21c0-4 1-7 4-9zM19 24h10v10H19z"/>'),
    biscuits: icon('<path d="M10 10l4-4 4 4 6-4 6 4 4-4 4 4v32H10zM10 18h28"/><circle cx="19" cy="28" r="2"/><circle cx="29" cy="33" r="2"/>'),
    livre: icon('<path d="M24 12c-5-4-12-4-18-2v28c6-2 13-2 18 2 5-4 12-4 18-2V10c-6-2-13-2-18 2zM24 12v28"/>')
  };
  var SEAL = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 2c7 0 9 4 15 6s9 8 9 13 5 8 4 13-6 7-8 12-8 8-13 8-7 5-13 4-8-5-13-8-8-6-8-12-4-9-2-14 5-7 7-12 7-6 11-7 6-3 11-3z" fill="#8D0F48"/><circle cx="30" cy="30" r="19" fill="none" stroke="#EBD39C" stroke-width="1"/><path d="M30 41c-10-7-13-12-10-17s8-4 10 1c2-5 7-6 10-1s0 10-10 17z" fill="#EBD39C"/></svg>';

  function bulbs(y, n) {
    var out = '<path d="M0 ' + y + 'Q100 ' + (y + 28) + ' 200 ' + y + 'T400 ' + y + '" fill="none" stroke="#C9A15B" stroke-width="1"/>';
    for (var i = 1; i < n; i++) {
      var x = 400 * i / n, t = (x % 200) / 200, yy = y + (x < 200 ? 1 : -1) * 56 * t * (1 - t);
      out += '<circle class="tw" style="animation-delay:' + ((i % 5) * 0.4) + 's" cx="' + x + '" cy="' + (yy + 4) + '" r="3.4" fill="' + (i % 3 ? '#EBD39C' : '#F6C5D8') + '"/>';
    }
    return out;
  }
  function gymArt() {
    function bell(x, y, s) {
      return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" fill="' + (s > 1 ? '#E71970' : '#b8567f') + '"><rect x="-26" y="-4" width="52" height="8" rx="3" fill="#C9A15B"/><rect x="-38" y="-17" width="12" height="34" rx="4"/><rect x="26" y="-17" width="12" height="34" rx="4"/><rect x="-47" y="-12" width="9" height="24" rx="3"/><rect x="38" y="-12" width="9" height="24" rx="3"/></g>';
    }
    var wins = '';
    for (var i = 0; i < 4; i++) wins += '<path d="M' + (28 + i * 92) + ' 175V70a34 34 0 0 1 68 0v105z" fill="url(#gl)"/><path d="M' + (62 + i * 92) + ' 36v139M' + (28 + i * 92) + ' 105h68" stroke="#3a0a22" stroke-width="3"/>';
    var rack = '';
    for (var j = 0; j < 4; j++) rack += bell(60 + j * 94, 215, 0.8);
    return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6C5D8"/><stop offset="1" stop-color="#8D0F48"/></linearGradient></defs><rect width="400" height="300" fill="#2a0718"/>' + wins +
      '<path d="M0 232h400v68H0z" fill="#1c0410"/><path d="M62 232L20 300h60zM154 232l-14 68h50zM246 232l14 68h50zM338 232l42 68h20v-20z" fill="#E71970" opacity=".12"/><path d="M20 232h360" stroke="#C9A15B" stroke-width="3"/>' + rack +
      bell(200, 268, 1.7) + '</svg>';
  }
  function marketArt() {
    function hut(x, w) {
      var m = x + w / 2, s = '<path d="M' + x + ' 190h' + w + 'v70h-' + w + 'z" fill="#5a1b35"/><path d="M' + (x + 10) + ' 205h' + (w - 20) + 'v32h-' + (w - 20) + 'z" fill="#EBD39C"/><path d="M' + (x + 4) + ' 237h' + (w - 8) + 'v7h-' + (w - 8) + 'z" fill="#C9A15B"/>';
      s += '<path d="M' + (x - 8) + ' 192L' + m + ' 148l' + (w / 2 + 8) + ' 44z" fill="#8D0F48"/><path d="M' + (x - 8) + ' 192L' + m + ' 148l' + (w / 2 + 8) + ' 44-9-1L' + m + ' 158 ' + (x + 2) + ' 192z" fill="#FFF8FB"/>';
      return s;
    }
    var tree = '<g transform="translate(200 0)"><path d="M0 62l30 52h-14l34 52h-18l40 62H-72l40-62h-18l34-52h-14z" fill="#173d33"/><path d="M0 44l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="#EBD39C"/>';
    [[-8, 105], [14, 130], [-20, 150], [10, 170], [-32, 192], [34, 196], [2, 208], [-6, 140]].forEach(function (p, i) {
      tree += '<circle class="tw" style="animation-delay:' + (i * 0.3) + 's" cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="' + (i % 2 ? '#F6C5D8' : '#EBD39C') + '"/>';
    });
    tree += '</g>';
    var snow = '';
    for (var i = 0; i < 46; i++) snow += '<circle cx="' + ((i * 97) % 400) + '" cy="' + ((i * 53) % 180) + '" r="' + (1 + i % 3 * 0.5) + '" fill="#FFF8FB" opacity="' + (0.3 + (i % 4) * 0.15) + '"/>';
    return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="300" fill="#24103a"/><circle cx="200" cy="170" r="130" fill="#8D0F48" opacity=".4"/>' + snow + tree + hut(18, 92) + hut(290, 92) +
      '<path d="M0 258q100-14 200 0t200 0v42H0z" fill="#FFF8FB"/>' + bulbs(18, 18) + '</svg>';
  }
  function picture(art, src) { return art + (src ? '<img src="' + src + '" alt="" onerror="this.remove()">' : ''); }

  /* Vidéos des révélations. Un seul lecteur par fichier, réutilisé :
     l'iPhone n'autorise le son que sur un lecteur déjà « touché » par un geste. */
  var clips = {};
  function noop() {}
  function clip(src, poster) {
    var v = clips[src];
    if (!v) {
      v = clips[src] = document.createElement('video');
      v.loop = true; v.preload = 'auto'; v.poster = poster;
      v.setAttribute('playsinline', '');
      v.src = src;
    }
    return v;
  }
  function pauseClips() { for (var k in clips) clips[k].pause(); }
  document.addEventListener('click', function () {
    var gym = state.screen === 'place' || state.screen === 'bridge';
    var fete = state.screen === 'city' || state.screen === 'final';
    var patin = state.screen === 'skate';
    var src = gym ? CONFIG.videoSport : fete ? CONFIG.videoFete : patin ? CONFIG.videoPatin : '';
    if (!src || !state.sound) return;
    var v = clip(src, gym ? CONFIG.photoSport : patin ? CONFIG.photoPatin : CONFIG.photoFete);
    if (v.isConnected) return;
    v.muted = false;
    var p = v.play(); if (p && p.catch) p.catch(noop);
    v.pause();
  }, true);

  /* Révélation : la vidéo s'ouvre tout de suite en plein écran.
     L'écran illustré ne sert que si la vidéo manque ou ne se charge pas. */
  function reveal_(root, video, poster, art, scene) {
    function still() {
      root.classList.add('center');
      root.appendChild(el('<h1 class="dest">' + scene.title + '</h1>'));
      root.appendChild(el('<div class="photo"><div>' + picture(art, poster) + '</div></div>'));
      if (scene.text) root.appendChild(el('<p class="after">' + scene.text + '</p>'));
      button(root, scene.next, next);
    }
    if (video) immerse(video, poster, scene, still); else still();
  }
  function immerse(video, poster, scene, fallback) {
    var box = el('<div class="immerse ' + scene.cls + '" role="dialog" aria-modal="true" aria-label="' + scene.title + '"></div>');
    var v = clip(video, poster);
    var cap = el('<div class="cap"><h2>' + scene.title + '</h2>' + (scene.text ? '<p>' + scene.text + '</p>' : '') + '</div>');
    var bar = el('<div class="bar"></div>');
    var unmute = el('<button type="button" class="unmute"></button>');
    function label() { unmute.textContent = v.muted ? 'Activer le son' : 'Couper le son'; }
    on(unmute, function () {
      v.muted = !v.muted; state.sound = !v.muted; save(); chrome(); label();
      var p = v.play(); if (p && p.catch) p.catch(noop);
    });
    var cont = el('<button type="button" class="btn">' + scene.next + '</button>');
    on(cont, function () { sound('tap'); next(); });
    bar.appendChild(unmute); bar.appendChild(cont);
    box.appendChild(v); box.appendChild(cap); box.appendChild(bar);
    document.body.appendChild(box);
    document.body.classList.add('immersed');
    v.onerror = function () { closeImmersion(); fallback(); };
    v.controls = false;
    v.muted = !state.sound;
    if (v.readyState) v.currentTime = 0;
    label();
    if (REDUCED) v.controls = true;
    var p = v.play();
    if (p && p.catch) p.catch(function () {
      if (!v.isConnected) return;
      v.muted = true; label();
      var q = v.play(); if (q && q.catch) q.catch(function () { v.controls = true; });
    });
    cont.focus({ preventScroll: true });
  }
  function closeImmersion() {
    var box = document.querySelector('.immerse');
    if (box) box.remove();
    document.body.classList.remove('immersed');
  }

  /* ===== Navigation ===== */
  function chrome() {
    var s = STAGE[state.screen];
    document.body.classList.toggle('night', !!NIGHT[state.screen]);
    $('#fill', document).style.width = (s * 20) + '%';
    $$('#dots li', document).forEach(function (li, i) { li.className = i < s ? 'done' : i === s ? 'now' : ''; });
    $('#stage-name', document).textContent = STAGE_NAMES[s];
    $('#progress', document).setAttribute('aria-valuenow', s + 1);
    $('#progress', document).setAttribute('aria-valuetext', 'Étape ' + (s + 1) + ' sur 6, ' + STAGE_NAMES[s]);
    $('#btn-back', document).disabled = state.screen === 'dispo' || (state.screen === 'send' && state.sent) || state.accepted;
    $('#btn-sound', document).setAttribute('aria-pressed', String(state.sound));
  }
  function render() {
    if (state.sent && state.screen === 'quiz') state.screen = 'send';
    clearTimers(); busy = false; stopFx(); pauseClips(); closeImmersion(); chrome();
    app.innerHTML = '';
    var screen = el('<section class="screen"></section>');
    app.appendChild(screen);
    VIEWS[state.screen](screen);
    window.scrollTo(0, 0);
    var h = $('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  function go(id) {
    if (busy) return;
    busy = true; clearTimers();
    var cur = $('.screen');
    if (cur) cur.classList.add('out');
    later(function () { state.screen = id; save(); render(); }, 300);
  }
  function jump(id) { state.screen = id; save(); render(); }
  function next() { go(ORDER[ORDER.indexOf(state.screen) + 1]); }
  function button(root, label, fn, cls) {
    var b = el('<button type="button" class="btn ' + (cls || '') + '">' + label + '</button>');
    on(b, function () { sound('tap'); fn(b); });
    root.appendChild(b);
    return b;
  }
  function show(node, ms) { node.classList.add('later'); later(function () { node.classList.add('show'); }, ms); return node; }
  function say(text, warn) {
    var m = $('.msg');
    if (m) { m.textContent = text; m.classList.toggle('warn', !!warn); }
  }
  function reveal(node) {
    later(function () { node.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'nearest' }); }, 120);
  }
  function clueHtml(i, text) { return '<div class="clue"><b>Indice ' + (i + 1) + '</b>' + text + '</div>'; }

  /* Cartes de réponses communes */
  function choices(root, list, opts) {
    var grid = el('<div class="cards"></div>');
    list.forEach(function (c) {
      var face = (c.icon ? ICONS[c.icon] : '') + '<span>' + c.label + '</span>';
      var card = el('<button type="button" class="card" data-id="' + c.id + '"><span class="in"><span class="face">' + face + '</span><span class="face verso" aria-hidden="true">' + (c.icon ? ICONS[c.icon] : '') + '<span>Oui, c’est ça</span></span></span></button>');
      if (opts.tried.indexOf(c.id) > -1) { card.classList.add('bad'); card.disabled = true; }
      if (opts.solved && c.good) card.classList.add('good');
      if (opts.solved) card.disabled = true;
      on(card, function () {
        if (busy || card.disabled) return;
        if (c.good) {
          $$('.card', grid).forEach(function (x) { x.disabled = true; });
          card.classList.add('good'); if (!opts.quiet) { sound('good'); burst(36); }
          opts.onGood(c);
        } else {
          card.classList.add('bad'); card.disabled = true; sound('bad');
          opts.tried.push(c.id);
          opts.onBad(c);
          save();
        }
      });
      grid.appendChild(card);
    });
    root.appendChild(grid);
    return grid;
  }

  /* ===== Écrans ===== */
  var BAG = [
    { q: 'Je te suis quand ça bouge, mais je ne vais ni dans l’eau ni sur la neige. Une seule sortie avec moi, et je file à la machine.', win: 'Bien vu. Souple, confortable, validée.',
      hints: ['Le confort passe avant l’allure.', 'Après une heure d’effort avec moi, tu ne me remettras pas demain.', 'Pense legging et haut qui respire.'],
      a: [{ id: 'maillot', label: 'Un maillot de bain', icon: 'maillot', no: 'Tu rêves de piscine. Je le note pour une autre fois.' },
          { id: 'ski', label: 'Une combinaison de ski', icon: 'robe', no: 'Il fait frais, mais gardons notre calme.' },
          { id: 'jean', label: 'Un jean stretch', icon: 'jean', no: 'Il tiendrait la journée. Tes genoux, moins.' },
          { id: 'tenue', label: 'Une tenue de sport', icon: 'tenue', good: true }] },
    { q: 'Chacune a son côté. On les noue, elles amortissent tes sauts et elles redoutent la boue des sentiers.', win: 'Exact. Tes pieds te remercient d’avance.',
      hints: ['La hauteur ne te servira à rien.', 'Leur semelle est souple et épaisse.', 'Tu les choisirais pour attraper un bus sur le point de partir.'],
      a: [{ id: 'rando', label: 'Des chaussures de randonnée', icon: 'bottes', no: 'Tu vises le sommet. On reste près du niveau de la mer.' },
          { id: 'baskets', label: 'Des baskets', icon: 'baskets', good: true },
          { id: 'talons', label: 'Des talons compensés', icon: 'talons', no: 'Huit centimètres de gagnés, une cheville de perdue.' },
          { id: 'chaussons', label: 'Des chaussons', icon: 'chaussons', no: 'Ils ont signé pour rester au salon.' }] },
    { q: 'Je pars lourde et je reviens légère. On me porte à la bouche sans me croquer, et un évier suffit à me rendre ce que j’ai perdu.', win: 'Parfait. Hydratation validée.',
      hints: ['Je ne nourris pas et je ne lave rien.', 'Ni poudre, ni sucre, ni café.', 'On dévisse mon bouchon quand on a soif.'],
      a: [{ id: 'shaker', label: 'Un shaker de protéines', icon: 'shaker', no: 'Sans la poudre, il fait triste mine.' },
          { id: 'gourde', label: 'Une gourde', icon: 'gourde', good: true },
          { id: 'flacon', label: 'Un flacon de gel douche', icon: 'flacon', no: 'À la bouche ? Très mauvaise idée.' },
          { id: 'biscuits', label: 'Un paquet de biscuits', icon: 'biscuits', no: 'L’évier risque de les décevoir.' }] }
  ];

  var GYM_RIDDLE = 'Chez moi, on rame sans eau, on pédale sans paysage et on marche des kilomètres sans changer de pièce. On vient sans ordonnance et on choisit son programme.';
  var GYM_CLUES = [
    'Prévois de l’énergie en entrant et une douche en sortant.',
    'On y revient régulièrement, et les progrès se comptent en répétitions.',
    'Les haltères t’y attendent avec les objets de ton sac.'
  ];
  var GYM_CHOICES = [
    { id: 'aqua', label: 'Un centre aquatique', no: 'Tu peux laisser les brassards.' },
    { id: 'cycling', label: 'Un studio de cycling', no: 'Tu pédales bien, mais qui va ramer ?' },
    { id: 'kine', label: 'Un cabinet de kiné', no: 'Garde ta carte Vitale, tout va bien.' },
    { id: 'salle', label: 'Une salle de sport', good: true },
    { id: 'pilates', label: 'Un studio de pilates', no: 'Ton centre est solide. Cherche plus de kilomètres.' },
    { id: 'escalade', label: 'Une salle d’escalade', no: 'Belle prise, mauvais mur.' }
  ];
  var NAME = 'CORONAGYM';
  var LETTERS = NAME + 'ETIUM'; // les cinq dernières sont des pièges
  var SCRAMBLE = [4, 9, 12, 7, 0, 3, 10, 13, 8, 5, 1, 11, 6, 2];
  var NAME_RIDDLE = 'Mon premier se pose sur la tête des reines, à dire en espagnol. Mon second est le petit nom anglais de l’endroit que tu viens de trouver.';
  var NAME_HINTS = [
    'Commence par traduire l’objet royal.',
    'Le premier mot est aussi une bière mexicaine.',
    'C _ R _ N A, puis trois lettres qui commencent par G.'
  ];
  var MARKET_RIDDLE = 'Je pousse sur une place en quelques jours. Chez moi, les mains sont froides, les gobelets chauds, et l’on achète surtout pour les autres. Je tire ma révérence après le passage d’un visiteur qui évite les portes.';
  var MARKET_CLUES = [
    'Je n’existe qu’une saison par an.',
    'Mon visiteur voyage en traîneau, la nuit, avec un sac plein de cadeaux.',
    'On y boit chaud en décembre, entre des cabanes.'
  ];
  var MARKET_CHOICES = [
    { id: 'nocturne', label: 'Un marché nocturne', no: 'Joli, mais range tes sandales.' },
    { id: 'foire', label: 'Une fête foraine', no: 'La peluche gagnée au tir attendra.' },
    { id: 'salon', label: 'Un salon de créateurs', no: 'Bien au chaud ? Tes doigts aimeraient bien.' },
    { id: 'marche', label: 'Un marché de Noël', good: true },
    { id: 'grenier', label: 'Un vide-greniers', no: 'Offrir un grille-pain de 1987, c’est audacieux.' },
    { id: 'vins', label: 'Une foire aux vins', no: 'Le gobelet t’a emportée un peu loin.' }
  ];
  var CITY_CHOICES = [
    { id: 'toulouse', label: 'Toulouse', no: 'La ville rose ne dort que d’un œil. Ce n’est pas elle.' },
    { id: 'nantes', label: 'Nantes', no: 'Joli piège, elle a aussi son miroir d’eau. Mais ce n’est pas la Belle Endormie.' },
    { id: 'lyon', label: 'Lyon', no: 'Le lion dans le nom, bien tenté.' },
    { id: 'bordeaux', label: 'Bordeaux', good: true },
    { id: 'rochelle', label: 'La Rochelle', no: 'Belles tours, mauvaise réponse.' },
    { id: 'biarritz', label: 'Biarritz', no: 'Des vagues, oui. Un lion bleu, non.' }
  ];
  var CITY_HINTS = ['Les marins voyaient une lune dans la courbe de mon port.', 'Mon lion bleu monte la garde sur la rive droite.', 'La Garonne me traverse et les cannelés sont chez eux.'];

  var VIEWS = {};

  var QUESTIONS = [
    'Qu’est-ce que tu trouves le plus attirant chez Romain ?',
    'Quel est ton plus beau souvenir avec lui ?',
    'Quel est ton voyage de rêve avec lui ?',
    'À quel moment tu t’es dit qu’il te plaisait vraiment ?',
    'Qu’est-ce que tu aimerais que vous fassiez plus souvent tous les deux ?',
    'C’est quoi, pour toi, la soirée parfaite à deux ?',
    'Qu’est-ce que tu as envie de lui dire et que tu ne dis pas assez ?'
  ];

  VIEWS.dispo = function (root) {
    root.classList.add('center', 'bridge');
    root.appendChild(el('<h1>Es-tu disponible vendredi après-midi ?</h1>'));
    button(root, 'Oui', function () { go('yes'); });
    button(root, 'Non', function () { go('nope'); }, 'ghost');
  };

  VIEWS.nope = function (root) {
    root.classList.add('center', 'bridge');
    root.appendChild(el('<h1>Ok, tant pis.</h1>'));
  };

  VIEWS.yes = function (root) {
    root.classList.add('center', 'bridge');
    root.appendChild(el('<h1>Ok !</h1>'));
    root.appendChild(el('<p class="lead">Alors, pour avoir accès au programme que j’ai réservé, tu vas devoir répondre à quelques petites questions.</p>'));
    button(root, 'Je réponds', next);
  };

  VIEWS.quiz = function (root) {
    var i = Math.min(state.qStep, QUESTIONS.length - 1);
    root.appendChild(el('<h1>Toi et moi</h1>'));
    root.appendChild(el('<p class="steps">Question ' + (i + 1) + ' sur ' + QUESTIONS.length + '</p>'));
    root.appendChild(el('<label class="question" for="answer">' + QUESTIONS[i] + '</label>'));
    var area = el('<textarea class="answer" id="answer" rows="4" maxlength="400" placeholder="Écris ta réponse ici"></textarea>');
    area.value = state.answers[i] || '';
    area.addEventListener('input', function () { state.answers[i] = area.value; state.sent = false; save(); });
    root.appendChild(area);
    root.appendChild(el('<p class="msg warn" role="status"></p>'));
    button(root, i < QUESTIONS.length - 1 ? 'Question suivante' : 'J’ai fini', function () {
      if (busy) return;
      if (!area.value.trim()) { say('Écris-moi au moins un petit mot.', true); sound('bad'); area.focus(); return; }
      if (i < QUESTIONS.length - 1) { state.qStep = i + 1; save(); render(); } else next();
    });
  };

  function answersText() {
    return 'Mes réponses 💌\n\n' + QUESTIONS.map(function (q, i) {
      return (i + 1) + '. ' + q + '\n→ ' + (state.answers[i] || '').trim();
    }).join('\n\n');
  }
  /* Envoi obligatoire : « Continuer » n'apparaît qu'après le passage par l'envoi,
     et les réponses sont alors figées. */
  VIEWS.send = function (root) {
    root.classList.add('center');
    var title = el('<h1></h1>'), info = el('<p></p>');
    root.appendChild(title); root.appendChild(info);
    var send, cont;
    function paint() {
      title.textContent = state.sent ? 'Tes réponses sont parties' : 'Tes réponses sont prêtes';
      info.textContent = state.sent ? 'Elles ne sont plus modifiables.' : 'Envoie-les à Romain pour continuer. Après l’envoi, tu ne pourras plus les modifier.';
      send.textContent = state.sent ? 'Renvoyer mes réponses' : 'Envoyer mes réponses à Romain';
      send.classList.toggle('ghost', state.sent);
      cont.hidden = !state.sent;
      chrome();
    }
    function done() { state.sent = true; save(); if (send.isConnected) paint(); }
    function sms(text) {
      function left() {
        if (!document.hidden) return;
        document.removeEventListener('visibilitychange', left);
        done();
      }
      document.addEventListener('visibilitychange', left);
      window.location.href = 'sms:?&body=' + encodeURIComponent(text);
    }
    send = button(root, '', function () {
      var text = answersText();
      if (!navigator.share) return sms(text);
      navigator.share({ text: text }).then(done, function (e) { if (!e || e.name !== 'AbortError') sms(text); });
    });
    cont = button(root, 'Continuer', next);
    paint();
  };

  VIEWS.intro = function (root) {
    root.classList.add('center');
    root.appendChild(el('<h1 class="lead">Une mission très spéciale t’attend.</h1>'));
    var env = el('<button type="button" class="env" aria-label="Ouvrir l’enveloppe"><span class="back"></span><span class="paper">Pour toi</span><span class="front"></span><span class="fold"></span><span class="label"><b>CONFIDENTIEL</b>à l’attention de toi</span><span class="flap"></span><span class="seal">' + SEAL + '</span></button>');
    root.appendChild(env);
    root.appendChild(el('<p class="lead">Demain, un après-midi un peu particulier se prépare.</p>'));
    root.appendChild(el('<p class="lead">Mais avant de découvrir ce que je t’ai réservé, tu vas devoir résoudre quelques petites énigmes.</p>'));
    root.appendChild(el('<p class="lead">Alors, prête à jouer ?</p>'));
    function open() {
      if (busy) return;
      root.classList.add('opening'); env.classList.add('open'); sound('open');
      later(next, 1600);
    }
    on(env, open);
    button(root, 'Ouvrir mon dossier secret', open);
  };

  VIEWS.letter = function (root) {
    var text = [
      'Bon… Avant de commencer cette petite aventure, je voulais te dire quelque chose.',
      'Je sais que notre discussion d’hier n’était pas forcément agréable.',
      'Avec un peu de recul, je reconnais que tu avais raison sur certains points, et je suis désolé pour la façon dont les choses se sont passées.',
      'Je n’ai pas envie qu’on reste sur une mauvaise note.',
      'Tu comptes énormément pour moi, et j’ai envie qu’on profite de bons moments ensemble.',
      'Alors j’ai décidé de te préparer une petite surprise.',
      'Demain, je t’invite pour un après-midi à deux.',
      'Mais je ne vais pas te dévoiler le programme.',
      'Tu vas devoir le découvrir toute seule…',
      'Et crois-moi, tu vas devoir réfléchir un petit peu. ❤️'
    ];
    root.appendChild(el('<h1 class="center">D’abord, une lettre</h1>'));
    var letter = el('<article class="letter"></article>');
    var t = 0.6;
    text.forEach(function (line) {
      var p = document.createElement('p');
      line.split(' ').forEach(function (w) {
        var s = document.createElement('span');
        s.textContent = w.replace(/’/g, "'"); s.style.animationDelay = t.toFixed(2) + 's';
        p.appendChild(s); p.appendChild(document.createTextNode(' '));
        t += 0.09;
      });
      t += 0.35;
      letter.appendChild(p);
    });
    root.appendChild(letter);
    var skip = el('<button type="button" class="link">Afficher toute la lettre</button>');
    root.appendChild(skip);
    var btn = button(root, 'Bon, je veux découvrir ma surprise !', next);
    function all() { letter.classList.add('all'); skip.hidden = true; btn.classList.add('show'); state.letterSeen = true; save(); }
    if (state.letterSeen || REDUCED) all();
    else {
      btn.classList.add('later');
      later(all, t * 1000 + 300);
      on(skip, all); on(letter, all);
    }
  };

  VIEWS.bag = function (root) {
    root.appendChild(el('<h1>Épreuve n°1 : qu’est-ce que tu dois emporter ?</h1>'));
    if (state.bagDone) return bagSummary(root);
    root.appendChild(el('<p>Pour demain, tu vas devoir préparer quelques petites choses. Je vais te donner des indices. À toi de trouver ce qui est indispensable.</p>'));
    var i = state.bagStep, item = BAG[i];
    var tried = state.bagTried[i] || (state.bagTried[i] = []);
    root.appendChild(el('<p class="steps">Objet ' + (i + 1) + ' sur ' + BAG.length + '</p>'));
    root.appendChild(el('<p class="question">« ' + item.q + ' »</p>'));
    var box = el('<div class="screen"></div>');
    root.appendChild(box);
    var unlock = hintLadder(box, item.hints, function () { return state.bagHints[i] || 0; }, function (n) { state.bagHints[i] = n; });
    choices(root, item.a, {
      tried: tried,
      onGood: function () {
        say(item.win);
        if (state.bagStep < BAG.length - 1) state.bagStep++; else state.bagDone = true;
        save(); busy = true;
        later(function () { render(); }, 1500);
      },
      onBad: function (c) { unlock(); say(c.no, true); }
    });
    root.appendChild(el('<p class="msg warn" role="status"></p>'));
    root.appendChild(unlock.link);
  };
  /* Indices progressifs : léger, intermédiaire, révélateur. */
  function hintLadder(box, list, get, set) {
    var link = el('<button type="button" class="link">J’ai besoin d’un indice</button>');
    function unlock() {
      var n = get();
      if (n >= list.length) return;
      box.appendChild(el(clueHtml(n, list[n]))); set(n + 1); save();
      link.hidden = n + 1 >= list.length;
    }
    for (var h = 0; h < get(); h++) box.appendChild(el(clueHtml(h, list[h])));
    link.hidden = get() >= list.length;
    on(link, function () { if (busy) return; sound('tap'); unlock(); reveal(box.lastChild); });
    unlock.link = link;
    return unlock;
  }
  function bagSummary(root) {
    root.classList.add('center');
    root.appendChild(el('<ul class="found" aria-label="Objets trouvés"><li>' + ICONS.tenue + '</li><li style="animation-delay:.25s">' + ICONS.baskets + '</li><li style="animation-delay:.5s">' + ICONS.gourde + '</li></ul>'));
    root.appendChild(el('<p class="question">Hmm… Une tenue de sport, des baskets et une gourde…</p>'));
    root.appendChild(el('<p>Je crois que tu commences à comprendre le programme.</p>'));
    root.appendChild(el('<p><strong>Mais tu n’as encore rien vu.</strong></p>'));
    button(root, 'Passer à l’épreuve suivante', next);
  }

  VIEWS.place = function (root) {
    root.appendChild(el('<h1>Épreuve n°2 : trouve le lieu</h1>'));
    if (state.gymFound) return nameView(root);
    root.appendChild(el('<p>Demain, je t’emmène découvrir un endroit que j’ai particulièrement envie de te faire connaître. Quelques indices vont t’aider.</p>'));
    root.appendChild(el('<p class="question">« ' + GYM_RIDDLE + ' »</p>'));
    var box = el('<div class="screen"></div>');
    for (var i = 0; i < state.gymClues; i++) box.appendChild(el(clueHtml(i, GYM_CLUES[i])));
    root.appendChild(box);
    var more = el('<button type="button" class="link">Débloquer l’indice suivant</button>');
    function unlock() {
      if (state.gymClues >= 3) return;
      var n = el(clueHtml(state.gymClues, GYM_CLUES[state.gymClues]));
      box.appendChild(n); state.gymClues++; save();
      more.hidden = state.gymClues >= 3;
    }
    more.hidden = state.gymClues >= 3;
    on(more, function () { sound('tap'); unlock(); });
    root.appendChild(more);
    root.appendChild(el('<p class="question">À ton avis, c’est…</p>'));
    choices(root, GYM_CHOICES, {
      tried: state.gymTried,
      onGood: function () {
        state.gymFound = true; save(); say('Bonne déduction. Maintenant, il faut son nom.');
        busy = true; later(render, 1600);
      },
      onBad: function (c) {
        var had = state.gymClues;
        unlock();
        say(c.no + (state.gymClues > had ? ' Un nouvel indice vient d’apparaître plus haut.' : ' Relis bien les indices.'), true);
      }
    });
    root.appendChild(el('<p class="msg warn" role="status"></p>'));
  };

  function nameView(root) {
    root.appendChild(el('<p class="question">Maintenant, il faut trouver le nom de cet endroit.</p>'));
    root.appendChild(el('<p>Deux mots, et quelques lettres pièges. Touche les lettres dans le bon ordre ; touche une case pour retirer la sienne.</p>'));
    root.appendChild(el('<p class="question">« ' + NAME_RIDDLE + ' »</p>'));
    var slots = el('<div class="slots"><div class="word"></div><div class="word"></div></div>');
    var tiles = el('<div class="tiles"></div>');
    var picked = state.picked;
    for (var i = 0; i < NAME.length; i++) {
      (function (i) {
        var s = el('<button type="button" class="slot" aria-label="Case ' + (i + 1) + '"></button>');
        on(s, function () { if (busy || state.nameDone || picked[i] === undefined) return; picked.splice(i, 1); sound('tap'); update(); });
        slots.children[i < 6 ? 0 : 1].appendChild(s);
      })(i);
    }
    SCRAMBLE.forEach(function (idx) {
      var t = el('<button type="button" class="tile" data-i="' + idx + '">' + LETTERS[idx] + '</button>');
      on(t, function () {
        if (busy || state.nameDone || picked.length >= NAME.length) return;
        picked.push(idx); if (picked.length < NAME.length) sound('tap'); update(); check();
      });
      tiles.appendChild(t);
    });
    function word() { return picked.map(function (i) { return LETTERS[i]; }).join(''); }
    function update() {
      $$('.slot', slots).forEach(function (s, i) { s.textContent = picked[i] === undefined ? '' : LETTERS[picked[i]]; });
      $$('.tile', tiles).forEach(function (t) { t.disabled = picked.indexOf(+t.dataset.i) > -1; });
      slots.classList.remove('bad'); save();
    }
    function check() {
      if (picked.length < NAME.length) return;
      if (word() === NAME) return win();
      void slots.offsetWidth; slots.classList.add('bad'); sound('bad');
      if (state.nameHints < NAME_HINTS.length) addHint();
      say('Presque ! Ce n’est pas encore le bon ordre. Retire des lettres et réessaie.', true);
      save();
    }
    function win() { state.nameDone = true; jump('reveal1'); }
    root.appendChild(slots);
    root.appendChild(tiles);
    root.appendChild(el('<p class="msg warn" role="status"></p>'));
    var hints = el('<div class="screen"></div>');
    var help = el('<button type="button" class="link"></button>');
    function helpLabel() { help.textContent = state.nameHints < NAME_HINTS.length ? 'J’ai besoin d’un indice' : 'Place la lettre suivante pour moi'; }
    function addHint() {
      hints.appendChild(el(clueHtml(state.nameHints, NAME_HINTS[state.nameHints])));
      state.nameHints++; helpLabel();
    }
    for (var h = 0; h < state.nameHints; h++) hints.appendChild(el(clueHtml(h, NAME_HINTS[h])));
    helpLabel();
    on(help, function () {
      if (busy || state.nameDone) return;
      sound('tap');
      if (state.nameHints < NAME_HINTS.length) { addHint(); save(); reveal(hints.lastChild); return; }
      var k = 0;
      while (k < picked.length && LETTERS[picked[k]] === NAME[k]) k++;
      picked.length = k;
      for (var j = 0; j < LETTERS.length; j++) if (LETTERS[j] === NAME[k] && picked.indexOf(j) < 0) { picked.push(j); break; }
      update(); check();
    });
    root.appendChild(hints);
    root.appendChild(help);
    update();
    if (state.nameDone) { help.hidden = true; button(root, 'Revoir la surprise', function () { go('reveal1'); }); }
  }

  VIEWS.reveal1 = function (root) {
    reveal_(root, CONFIG.videoSport, CONFIG.photoSport, gymArt(), {
      cls: 'sport', next: 'Continuer',
      title: 'DEMAIN, ON VA AU CORONA GYM' + (CONFIG.villeDansPremiereRevelation ? ' À BORDEAUX' : '') + ' !',
      text: 'On va pouvoir découvrir cet endroit ensemble et faire notre petite séance de sport.' });
  };

  VIEWS.bridge = function (root) {
    root.classList.add('center', 'bridge');
    root.appendChild(el('<p>Mais attends…</p>'));
    root.appendChild(el('<p>Tu croyais vraiment que l’après-midi allait s’arrêter là ?</p>'));
    root.appendChild(el('<p>Il reste encore une dernière destination à découvrir.</p>'));
    show(button(root, 'Découvrir la dernière épreuve', next), 4200);
  };

  VIEWS.market = function (root) {
    root.appendChild(el('<h1>Épreuve n°3 : devine la fin de notre après-midi</h1>'));
    root.appendChild(el('<p class="question">« ' + MARKET_RIDDLE + ' »</p>'));
    var box = el('<div class="screen"></div>');
    for (var i = 0; i < state.marketClues; i++) box.appendChild(el(clueHtml(i, MARKET_CLUES[i])));
    root.appendChild(box);
    var more = el('<button type="button" class="link">Débloquer l’indice suivant</button>');
    function unlock() {
      if (state.marketClues >= 3) return;
      box.appendChild(el(clueHtml(state.marketClues, MARKET_CLUES[state.marketClues])));
      state.marketClues++; save();
      more.hidden = state.marketClues >= 3;
    }
    more.hidden = state.marketClues >= 3 || state.marketDone;
    on(more, function () { sound('tap'); unlock(); });
    root.appendChild(more);
    choices(root, MARKET_CHOICES, {
      tried: state.marketTried, solved: state.marketDone,
      onGood: function () {
        state.marketDone = true; save(); say('Oui ! Reste à trouver la ville.');
        busy = true; later(function () { busy = false; go('city'); }, 1600);
      },
      onBad: function (c) {
        var had = state.marketClues;
        unlock();
        say(c.no + (state.marketClues > had ? ' Un nouvel indice vient d’apparaître plus haut.' : ' Relis bien les indices.'), true);
      }
    });
    root.appendChild(el('<p class="msg warn" role="status"></p>'));
    if (state.marketDone) button(root, 'Continuer', next);
  };

  VIEWS.city = function (root) {
    root.appendChild(el('<h1>Une dernière petite énigme</h1>'));
    root.appendChild(el('<p class="question">« On me dit belle quand je dors. Je me regarde dans un miroir où l’on marche pieds nus, un fauve a pris chez moi la couleur du ciel, et mon fleuve me dessine en croissant. »</p>'));
    var box = el('<div class="screen"></div>');
    root.appendChild(box);
    var unlock = hintLadder(box, CITY_HINTS, function () { return state.cityHints; }, function (n) { state.cityHints = n; });
    choices(root, CITY_CHOICES, {
      tried: state.cityTried, solved: state.cityDone, quiet: true,
      onGood: function () {
        state.cityDone = true; jump('reveal2');
      },
      onBad: function (c) { unlock(); say(c.no, true); }
    });
    root.appendChild(el('<p class="msg warn" role="status"></p>'));
    if (state.cityDone) { unlock.link.hidden = true; button(root, 'Revoir la surprise', next); }
    else root.appendChild(unlock.link);
  };

  VIEWS.reveal2 = function (root) {
    reveal_(root, CONFIG.videoFete, CONFIG.photoFete, marketArt(), {
      cls: 'fete', next: 'Continuer',
      title: 'DIRECTION LE MARCHÉ DE NOËL DE BORDEAUX ! ❤️', text: '' });
  };

  VIEWS.extra = function (root) {
    root.classList.add('center', 'bridge');
    root.appendChild(el('<h1>Est-ce qu’une dernière activité te ferait plaisir ?</h1>'));
    root.appendChild(el('<p class="lead">Ce serait en soirée, à partir de 21 h.</p>'));
    button(root, 'Oui', function () { state.extra = 'yes'; state.skateStep = 0; go('skate'); });
    button(root, 'Non', function () { state.extra = 'no'; go('final'); }, 'ghost');
  };

  var SKATE = [
    { q: 'Là-bas, on avance sans marcher, et il arrive qu’on finisse sur les fesses. Où est-ce que je t’emmène ?',
      a: [{ id: 'bowling', label: 'Au bowling', no: 'Là-bas, ce sont les quilles qui tombent.' },
          { id: 'patinoire', label: 'À la patinoire', good: true },
          { id: 'piscine', label: 'À la piscine', no: 'Tu avancerais sans marcher, mais tes fesses seraient à l’abri.' },
          { id: 'karting', label: 'Au karting', no: 'Garde le volant pour une autre fois.' }] },
    { q: 'Et pour protéger tes petites mains là-bas, qu’est-ce que tu emportes ?',
      a: [{ id: 'eventail', label: 'Un éventail', no: 'Tu vas rafraîchir une patinoire ? Quel courage.' },
          { id: 'gants', label: 'Des gants', good: true },
          { id: 'soleil', label: 'Des lunettes de soleil', no: 'Très stylé. Tes doigts restent sceptiques.' },
          { id: 'tongs', label: 'Des tongs', no: 'Tes orteils demandent à être consultés.' }] }
  ];

  VIEWS.skate = function (root) {
    var i = Math.min(state.skateStep, SKATE.length - 1), item = SKATE[i];
    root.appendChild(el('<h1>Une activité en plus</h1>'));
    root.appendChild(el('<p class="steps">Question ' + (i + 1) + ' sur ' + SKATE.length + '</p>'));
    root.appendChild(el('<p class="question">« ' + item.q + ' »</p>'));
    choices(root, item.a, {
      tried: [], quiet: i === SKATE.length - 1,
      onGood: function () {
        if (i === SKATE.length - 1) return jump('reveal3');
        state.skateStep = i + 1; save(); busy = true; later(render, 1200);
      },
      onBad: function (c) { say(c.no, true); }
    });
    root.appendChild(el('<p class="msg warn" role="status"></p>'));
  };

  VIEWS.reveal3 = function (root) {
    reveal_(root, CONFIG.videoPatin, CONFIG.photoPatin, marketArt().replace(/id="/g, 'id="p'), {
      cls: 'patin', next: 'Voir notre programme',
      title: 'ET ON TERMINE À LA PATINOIRE DE BORDEAUX ! ❤️', text: '' });
  };

  VIEWS.final = function (root) {
    root.classList.add('center');
    var garland = '<svg class="bulbs" viewBox="0 0 400 40" aria-hidden="true">' + bulbs(4, 18) + '</svg>';
    if (state.accepted) {
      root.classList.add('bridge');
      root.appendChild(el('<div style="width:7rem">' + SEAL + '</div>'));
      root.appendChild(el('<h1>Mission accomplie !</h1>'));
      root.appendChild(el('<p class="word-final" style="animation-delay:.4s">Rendez-vous demain. Et surtout… garde la surprise jusqu’au bout !</p>'));
      button(root, 'Revoir notre programme', function () { state.accepted = false; save(); render(); }, 'ghost');
      sound('reveal'); later(function () { burst(110); burst(110, { fall: true, hearts: true }); }, 200);
      return;
    }
    root.appendChild(el(garland));
    var inv = el('<div class="invite"><div></div></div>'), inner = inv.firstChild;
    inner.appendChild(el('<div class="mono">' + SEAL + '</div>'));
    inner.appendChild(el('<h1>NOTRE PETIT APRÈS-MIDI</h1>'));
    inner.appendChild(el('<article class="plan"><div class="art">' + picture(gymArt().replace(/id="gl"/, 'id="gl2"').replace(/url\(#gl\)/g, 'url(#gl2)'), CONFIG.photoSport) + '</div><h2>CORONA GYM</h2><p>Une séance de sport ensemble pour commencer l’après-midi.</p></article>'));
    inner.appendChild(el('<article class="plan"><div class="art">' + picture(marketArt(), CONFIG.photoFete) + '</div><h2>MARCHÉ DE NOËL DE BORDEAUX</h2><p>Une promenade, des lumières, des gourmandises et un joli moment à deux.</p></article>'));
    var skate = state.extra === 'yes';
    if (skate) inner.appendChild(el('<article class="plan" style="animation-delay:1.9s"><div class="art">' + picture(marketArt(), CONFIG.photoPatin) + '</div><h2>PATINOIRE DE BORDEAUX</h2><p>En soirée, à partir de 21 h, une séance de glisse à deux.</p></article>'));
    root.appendChild(inv);
    root.appendChild(el('<div class="word-final"><p>Voilà le programme que je t’ai préparé.</p><p>Alors, prépare tes affaires, mets ta plus belle tenue et garde-moi un peu de ton énergie.</p><p>Demain, je m’occupe de tout.</p><p>Le plus important pour moi, ce n’est pas vraiment l’endroit où on va aller.</p><p>C’est de pouvoir profiter de cet après-midi avec toi.</p><p>Je t’aime. ❤️</p></div>'));
    if (CONFIG.rappelSac) root.appendChild(el('<p class="bag">Dans ton sac : tenue de sport, baskets, gourde, serviette, de quoi te doucher et une tenue chaude pour la soirée' + (skate ? ', des gants et des chaussettes hautes' : '') + '.</p>'));
    button(root, 'J’ACCEPTE CET APRÈS-MIDI AVEC TOI ❤️', function () { state.accepted = true; save(); render(); });
    later(function () { burst(90, { fall: true, hearts: true }); }, 900);
  };

  /* ===== Barre du haut ===== */
  var modal = document.getElementById('modal');
  on(document.getElementById('btn-back'), function () {
    if (state.screen === 'nope') { sound('tap'); return go('dispo'); }
    if (state.screen === 'quiz' && state.qStep > 0) { sound('tap'); state.qStep--; save(); return render(); }
    if (state.screen === 'final' && state.extra === 'no') { sound('tap'); return go('extra'); }
    var i = ORDER.indexOf(state.screen);
    if (i > 0) { sound('tap'); go(ORDER[i - 1]); }
  });
  on(document.getElementById('btn-sound'), function () { state.sound = !state.sound; save(); chrome();
    sound('good');
  });
  function closeModal() { modal.hidden = true; document.getElementById('btn-restart').focus(); }
  on(document.getElementById('btn-restart'), function () { modal.hidden = false; document.getElementById('modal-no').focus(); });
  on(document.getElementById('modal-no'), closeModal);
  on(document.getElementById('modal-yes'), function () {
    var keep = state.sound, sent = state.sent, answers = state.answers;
    state = fresh(); state.sound = keep;
    if (sent) { state.sent = true; state.answers = answers; } save(); modal.hidden = true; render();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  render();
})();
