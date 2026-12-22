/* =====================================================================
   TRIGGER HAPPY ARCADE - shared core (loaded first, in the <head> of every game and the menu)

   1. MASTER VOLUME   one volume for the menu and every game, whatever sound code a game uses
   2. PLAYER COUNT    ?players=1|2 from the menu is handed to the game through arcade-games.js
   3. TWO-GUN BRIDGE  games written for "mouse + keyboard" get both guns as real players
   4. HIGH SCORES     top 10 per game, three initials entered by shooting letters
   5. PARTY MODE      five short 2-player rounds from different games with one running score
   6. FPS READOUT     F3 or the menu's Settings screen; remembers each game's frame rate

   Everything is kept in this browser (localStorage), so it works with no internet.
   ===================================================================== */
(function () {
  'use strict';
  if (window.ARCADE) return;
  var K = { vol: 'triggerHappy.volume', fps: 'triggerHappy.showFps', rates: 'triggerHappy.fpsLog', scores: 'triggerHappy.scores.v1', party: 'triggerHappy.party', light: 'triggerHappy.light', last: 'triggerHappy.lastInitials' };
  function get(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var q = new URLSearchParams(location.search);
  var folder = (decodeURIComponent(location.pathname).match(/\/games\/([^\/]+)\//) || [])[1] || null;

  /* ------------------------------ 1. master volume ------------------------------ */
  var volume = clamp(+get(K.vol, 0.8), 0, 1), masters = [], media = [];
  (function patchAudio() {
    var AN = window.AudioNode; if (!AN) return;
    var connect = AN.prototype.connect, disconnect = AN.prototype.disconnect;
    function masterFor(ctx) {
      if (ctx.__arcadeMaster) return ctx.__arcadeMaster;
      var g = ctx.createGain(); g.gain.value = volume; connect.call(g, ctx.destination);
      ctx.__arcadeMaster = g; masters.push(g); return g;
    }
    function live(ctx) { return !(window.OfflineAudioContext && ctx instanceof OfflineAudioContext); }
    AN.prototype.connect = function (dest) {
      if (dest instanceof AN && dest === this.context.destination && live(this.context)) {
        var a = Array.prototype.slice.call(arguments); a[0] = masterFor(this.context);
        connect.apply(this, a); return dest;
      }
      return connect.apply(this, arguments);
    };
    AN.prototype.disconnect = function (dest) {
      if (dest instanceof AN && dest === this.context.destination && this.context.__arcadeMaster) {
        var a = Array.prototype.slice.call(arguments); a[0] = this.context.__arcadeMaster; return disconnect.apply(this, a);
      }
      return disconnect.apply(this, arguments);
    };
    // <audio>/<video> elements: keep the volume the game asked for, play it scaled
    var MP = HTMLMediaElement.prototype, vd = Object.getOwnPropertyDescriptor(MP, 'volume'), play = MP.play;
    function apply(el) { vd.set.call(el, clamp((el.__want == null ? 1 : el.__want) * (el.__routed ? 1 : volume), 0, 1)); }
    function track(el) { if (!el.__tracked) { el.__tracked = true; media.push(window.WeakRef ? new WeakRef(el) : { deref: function () { return el; } }); } }
    Object.defineProperty(MP, 'volume', { configurable: true, enumerable: true,
      get: function () { return this.__want == null ? 1 : this.__want; },
      set: function (v) { if (!(v >= 0 && v <= 1)) { vd.set.call(this, v); return; } this.__want = v; track(this); apply(this); } });
    MP.play = function () { track(this); apply(this); return play.apply(this, arguments); };
    [window.AudioContext, window.webkitAudioContext].forEach(function (AC) {
      if (!AC || !AC.prototype.createMediaElementSource || AC.prototype.__arcade) return;
      AC.prototype.__arcade = true; var orig = AC.prototype.createMediaElementSource;
      AC.prototype.createMediaElementSource = function (el) { el.__routed = true; apply(el); return orig.call(this, el); };
    });
    setVolume.media = function () { media = media.filter(function (r) { var el = r.deref(); if (el) apply(el); return !!el; }); };
  })();
  function setVolume(v) {
    volume = clamp(Math.round(v * 20) / 20, 0, 1); put(K.vol, volume);
    masters.forEach(function (g) { try { g.gain.setTargetAtTime(volume, g.context.currentTime, 0.03); } catch (e) { g.gain.value = volume; } });
    if (setVolume.media) setVolume.media();
  }

  /* ------------------------------ high score store ------------------------------ */
  var MAX = 10;
  function table(f) { var t = get(K.scores, {})[f]; return Array.isArray(t) ? t : []; }
  function qualifies(f, s) { var t = table(f); return s > 0 && (t.length < MAX || s > t[t.length - 1].s); }
  function addScore(f, name, s, id) {
    var all = get(K.scores, {}), t = Array.isArray(all[f]) ? all[f] : [];
    if (id) t = t.filter(function (r) { return r.id !== id; });
    var row = { n: name, s: s, id: id || Date.now() + '-' + Math.random().toString(36).slice(2, 7) };
    t.push(row); t.sort(function (a, b) { return b.s - a.s; }); all[f] = t.slice(0, MAX); put(K.scores, all); return row.id;
  }

  var A = window.ARCADE = {
    folder: folder, players: clamp(parseInt(q.get('players'), 10) || 0, 0, 2), captured: false,
    get volume() { return volume; }, setVolume: setVolume,
    scores: { table: table, qualifies: qualifies, add: addScore, all: function () { return get(K.scores, {}); }, clear: function () { put(K.scores, null); } },
    rates: function () { return get(K.rates, {}); },
    get showFps() { return !!get(K.fps, false); }, set showFps(v) { put(K.fps, !!v); if (fpsBox) fpsBox.style.display = v ? 'block' : 'none'; },
    get light() { return !!get(K.light, false); }, set light(v) { put(K.light, !!v); },
    party: null, KEYS: K
  };

  /* ------------------------------ 6. frame rate ------------------------------ */
  var fpsBox = null, frames = 0, fpsT = 0, fps = 0, fpsSum = 0, fpsN = 0, fpsLow = 999, bootT = performance.now();
  function fpsTick(now) {
    frames++; if (!fpsT) fpsT = now;
    if (now - fpsT < 1000) return;
    fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now;
    if (folder && document.visibilityState === 'visible' && now - bootT > 4000) { fpsSum += fps; fpsN++; if (fps < fpsLow) fpsLow = fps; }
    if (!fpsBox && document.body) {
      fpsBox = document.createElement('div');
      fpsBox.style.cssText = 'position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:2147483646;pointer-events:none;font:bold 2.6vh monospace;padding:.3vh 1.2vh;background:rgba(0,0,0,.7);border-radius:0 0 1vh 1vh;display:' + (A.showFps ? 'block' : 'none');
      document.body.appendChild(fpsBox);
    }
    if (fpsBox) { fpsBox.textContent = Math.round(fps) + ' FPS'; fpsBox.style.color = fps > 52 ? '#7CFF9B' : fps > 34 ? '#ffe14d' : '#ff4d5e'; }
  }
  addEventListener('pagehide', function () {
    if (!folder || fpsN < 8) return;
    var r = get(K.rates, {}); r[folder] = { avg: Math.round(fpsSum / fpsN), low: Math.round(fpsLow) }; put(K.rates, r);
  });
  addEventListener('keydown', function (e) { if (e.key === 'F3') { e.preventDefault(); A.showFps = !A.showFps; } }, true);

  if (!folder) { requestAnimationFrame(function l(t) { fpsTick(t); requestAnimationFrame(l); }); return; }   // the menu stops here

  /* ------------------------------ guns, as the overlays see them ------------------------------ */
  var held = [false, false], realMouse = { x: innerWidth / 2, y: innerHeight / 2, down: false, clicked: false };
  function guns() { var LG = window.LightGuns; return LG ? LG.state : []; }
  function gunsConfigured() {
    var LG = window.LightGuns; if (!LG) return 0;
    var c = LG.config && LG.config.guns ? LG.config.guns.filter(Boolean).length : 0;
    return Math.max(c, (LG.state[0].connected ? 1 : 0) + (LG.state[1].connected ? 1 : 0));
  }
  // while an overlay is up, nothing reaches the game underneath
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'contextmenu', 'touchstart', 'touchend', 'keydown', 'keyup'].forEach(function (t) {
    addEventListener(t, function (e) {
      if (e.isTrusted && t === 'mousedown' && e.button === 0) { realMouse.x = e.clientX; realMouse.y = e.clientY; realMouse.clicked = true; }
      if (!A.captured) return;
      if (t === 'keydown' && screen && screen.key) screen.key(e);
      if (e.key === 'Escape' || e.key === 'Home') return;       // arcade-back.js still works
      e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
    }, true);
  });
  addEventListener('mousemove', function (e) { if (e.isTrusted) { realMouse.x = e.clientX; realMouse.y = e.clientY; realMouse.moved = performance.now(); } }, true);

  function shots() {            // trigger pulls since the last frame: [{gun, x, y}] in CSS pixels
    var out = [], g = guns();
    for (var i = 0; i < 2; i++) {
      var s = g[i]; if (!s) continue; var t = s.connected && s.trigger;
      if (t && !held[i]) out.push({ gun: i, x: s.x * innerWidth, y: s.y * innerHeight, off: s.offscreen });
      held[i] = t;
    }
    if (realMouse.clicked) { realMouse.clicked = false; out.push({ gun: -1, x: realMouse.x, y: realMouse.y, off: false }); }
    return out;
  }
  function anyHeld() { var g = guns(); return !!((g[0] && g[0].trigger) || (g[1] && g[1].trigger)); }

  /* ------------------------------ overlay canvas ------------------------------ */
  var cv = null, c = null, screen = null, COL = ['#ff2e63', '#2ec5ff'], VW = 1280, VH = 720, sc = 1, ox = 0, oy = 0, actx = null;
  var FONT = '"Arial Black","DejaVu Sans",Arial,sans-serif', MONO = '"DejaVu Sans Mono","Courier New",monospace';
  function ensureCanvas() {
    if (!cv) {
      cv = document.createElement('canvas');
      // !important throughout: many games style every <canvas> on the page
      cv.style.cssText = 'all:initial;position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;transform:none!important;margin:0!important;border:0!important;opacity:1!important;filter:none!important;background:none!important;cursor:none;z-index:2147483640!important;pointer-events:none!important;display:block';
      c = cv.getContext('2d'); (document.body || document.documentElement).appendChild(cv);
    }
    if (cv.width !== innerWidth || cv.height !== innerHeight) { cv.width = innerWidth; cv.height = innerHeight; }
    sc = Math.min(cv.width / VW, cv.height / VH); ox = (cv.width - VW * sc) / 2; oy = (cv.height - VH * sc) / 2;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.setTransform(sc, 0, 0, sc, ox, oy);
  }
  function txt(s, x, y, size, col, align, font) {
    c.font = (font === MONO ? 'bold ' : '900 ') + size + 'px ' + (font || FONT); c.textAlign = align || 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = Math.max(4, size * 0.16); c.strokeStyle = 'rgba(0,0,0,.75)'; c.strokeText(s, x, y); c.fillStyle = col || '#fff'; c.fillText(s, x, y);
  }
  function shade(a) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = 'rgba(4,2,14,' + a + ')'; c.fillRect(0, 0, cv.width, cv.height); c.restore(); }
  function box(x, y, w, h, fill, stroke, lw) { c.fillStyle = fill; c.fillRect(x, y, w, h); if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.strokeRect(x, y, w, h); } }
  function local(p) { return { x: (p.x - ox) / sc, y: (p.y - oy) / sc }; }
  function crosshairs() {
    var g = guns(), list = [];
    for (var i = 0; i < 2; i++) if (g[i] && g[i].connected) list.push([local({ x: g[i].x * innerWidth, y: g[i].y * innerHeight }), COL[i]]);
    if (!list.length || performance.now() - (realMouse.moved || -9999) < 3000) list.push([local(realMouse), '#ffffff']);
    list.forEach(function (l) { c.strokeStyle = l[1]; c.lineWidth = 3; c.beginPath(); c.arc(l[0].x, l[0].y, 16, 0, 7); c.moveTo(l[0].x - 26, l[0].y); c.lineTo(l[0].x + 26, l[0].y); c.moveTo(l[0].x, l[0].y - 26); c.lineTo(l[0].x, l[0].y + 26); c.stroke(); });
    return list;
  }
  function beep(f, d, type) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime; o.type = type || 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0005, t + (d || 0.12)); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + (d || 0.12) + 0.02);
    } catch (e) { }
  }
  function openScreen(s) { screen = s; A.captured = true; realMouse.clicked = false; var g = guns(); held = [!!(g[0] && g[0].trigger), !!(g[1] && g[1].trigger)]; }
  function closeScreen() { screen = null; releaseWait = true; }
  var releaseWait = false;      // don't let the shot that closed an overlay hit the game too

  /* ------------------------------ 4. initials entry ------------------------------ */
  var LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ-.';
  function initialsScreen(slot, score, done) {
    var last = get(K.last, ['AAA', 'AAA']), name = '', left = 30, t = 0, rank = table(folder).filter(function (r) { return r.s >= score; }).length + 1;
    var keys = []; for (var i = 0; i < LET.length; i++) keys.push({ k: LET[i], x: 190 + (i % 7) * 130, y: 290 + Math.floor(i / 7) * 84, w: 118, h: 72 });
    keys.push({ k: 'DEL', x: 190, y: 626, w: 248, h: 66 }, { k: 'SAME: ' + last[slot], same: 1, x: 450, y: 626, w: 378, h: 66 }, { k: 'END', x: 840, y: 626, w: 248, h: 66 });
    function type(k) {
      if (k.same) { name = last[slot]; finish(); return; }
      if (k.k === 'DEL') { name = name.slice(0, -1); beep(240); return; }
      if (k.k === 'END') { if (name) finish(); else beep(140, 0.2, 'sawtooth'); return; }
      if (name.length < 3) { name += k.k; beep(660 + name.length * 110); } else beep(140, 0.2, 'sawtooth');
    }
    function finish() { name = (name + '   ').slice(0, 3).trim() || 'AAA'; last[slot] = name; put(K.last, last); [523, 659, 784].forEach(function (f, i) { setTimeout(function () { beep(f, 0.16); }, i * 90); }); done(name); }
    return {
      name: 'initials', get value() { return name; }, keys: keys,
      key: function (e) { if (/^[a-z.\-]$/i.test(e.key)) type({ k: e.key.toUpperCase() }); else if (e.key === 'Backspace') type({ k: 'DEL' }); else if (e.key === 'Enter') type({ k: 'END' }); },
      frame: function (dt, sh) {
        t += dt; left -= dt; if (left <= 0) { if (!name) name = last[slot]; finish(); return; }
        for (var i = 0; i < sh.length; i++) { var p = local(sh[i]); for (var j = 0; j < keys.length; j++) { var k = keys[j]; if (p.x >= k.x && p.x <= k.x + k.w && p.y >= k.y && p.y <= k.y + k.h) { type(k); if (screen !== this) return; break; } } }
        shade(0.86); txt('NEW HIGH SCORE!', 640, 54, 54, '#ffe14d');
        txt('PLAYER ' + (slot + 1) + '   #' + rank + '   ' + score.toLocaleString(), 640, 112, 32, COL[slot], 'center', MONO);
        for (var n = 0; n < 3; n++) { box(490 + n * 104, 148, 92, 104, 'rgba(255,255,255,.08)', n === name.length && Math.floor(t * 4) % 2 ? '#ffe14d' : COL[slot], 4); if (name[n]) txt(name[n], 536 + n * 104, 204, 70, '#fff'); }
        txt(String(Math.ceil(left)), 1170, 60, 44, left < 6 ? '#ff4d5e' : '#8a93a6', 'center', MONO);
        var cur = crosshairs().map(function (l) { return l[0]; });
        keys.forEach(function (k) {
          var on = cur.some(function (p) { return p.x >= k.x && p.x <= k.x + k.w && p.y >= k.y && p.y <= k.y + k.h; });
          box(k.x, k.y, k.w, k.h, on ? COL[slot] : 'rgba(30,28,60,.95)', on ? '#fff' : 'rgba(255,255,255,.25)', 3); txt(k.k, k.x + k.w / 2, k.y + k.h / 2 + 2, k.k.length > 1 ? 28 : 42, '#fff');
        });
        crosshairs();
      }
    };
  }
  function tableScreen(ids, done) {
    var t = 0, rows = table(folder);
    return { name: 'table', frame: function (dt, sh) {
      t += dt; if ((t > 0.8 && sh.length) || t > 9) { done(); return; }
      shade(0.86); txt('HIGH SCORES', 640, 62, 56, '#ffe14d');
      rows.forEach(function (r, i) { var y = 140 + i * 50, me = ids.indexOf(r.id) >= 0, col = me ? (Math.floor(t * 4) % 2 ? '#fff' : '#ffe14d') : i ? '#cfd6e6' : '#7CFF9B'; txt((i + 1) + '.', 340, y, 34, col, 'right', MONO); txt(r.n, 380, y, 34, col, 'left', MONO); txt(r.s.toLocaleString(), 940, y, 34, col, 'right', MONO); });
      txt('SHOOT TO CONTINUE', 640, 680, 26, '#8a93a6', 'center', MONO); crosshairs();
    } };
  }

  /* ------------------------------ game adapter ------------------------------ */
  var ad = null, sent = false, overT = 0, runIds = {}, runScores = {}, started = false, lastSafe = null;
  function safe(fn) { try { return fn(); } catch (e) { if (!safe.told) { safe.told = 1; console.warn('ARCADE adapter:', folder, e); } return null; } }
  function handleOver(st, dt) {
    // a new run starts on the title screen, or when a score drops back below the last one saved
    if (st.title || (!st.over && (st.scores || []).some(function (v, i) { return runScores[i] && (v || 0) < runScores[i]; }))) { runIds = {}; runScores = {}; }
    if (!st.over) { overT = 0; sent = false; return; }
    if (sent) return; overT += dt; if (overT < 2) return; sent = true;
    var todo = [], ids = [];
    (st.scores || []).forEach(function (s, i) {
      s = Math.round(s || 0); if (s <= 0) return;
      if (runIds[i] && s <= runScores[i]) return;              // same run, nothing new after a continue
      if (qualifies(folder, s)) todo.push([i, s]);
    });
    if (!todo.length) return;
    (function next() {
      if (!todo.length) { openScreen(tableScreen(ids, closeScreen)); return; }
      var e = todo.shift(); openScreen(initialsScreen(e[0], e[1], function (n) { runIds[e[0]] = addScore(folder, n, e[1], runIds[e[0]]); runScores[e[0]] = e[1]; ids.push(runIds[e[0]]); next(); }));
    })();
  }

  /* ------------------------------ 3. two guns for mouse-only games ------------------------------ */
  var bridgePrev = [{}, {}];
  function bridge() {
    var b = ad && ad.bridge; if (!b) return;
    var g = guns(); if (!g.length) return;
    if (!window.LIGHTGUN_NO_MOUSE) window.LIGHTGUN_NO_MOUSE = true;
    for (var i = 0; i < 2; i++) {
      var s = g[i], p = bridgePrev[i]; if (!s.connected) { bridgePrev[i] = {}; continue; }
      var t = s.trigger && !A.captured, alt = (s.a || s.b) && !A.captured;
      safe(function () {
        b.move(i, clamp(s.x, 0, 1) * innerWidth, clamp(s.y, 0, 1) * innerHeight);
        if (t && !p.t) { if (s.offscreen && b.alt) b.alt(i); else b.down(i); }
        if (!t && p.t && b.up) b.up(i);
        if (alt && !p.alt && b.alt && !(s.a && s.b)) b.alt(i);
      });
      bridgePrev[i] = { t: t, alt: alt };
    }
  }

  /* ------------------------------ 5. party rounds ------------------------------ */
  var party = q.get('party') ? get(K.party, null) : null;
  if (!party || !party.rounds || !party.rounds[party.i] || party.rounds[party.i].folder !== folder) party = null;
  A.party = party; if (party) A.players = 2;
  var P = { phase: 'intro', left: 0, t: 0 };
  function gameUrl(r) { return '../' + encodeURIComponent(r.folder) + '/index.html?players=2&party=1' + (A.light ? '&low=1' : ''); }
  function partyIntro() {
    var r = party.rounds[party.i], ready = [false, false], t = 0, go = 0;
    return { name: 'party-intro', frame: function (dt, sh) {
      t += dt; sh.forEach(function (s) { if (s.gun >= 0) { if (!ready[s.gun]) beep(500 + s.gun * 200); ready[s.gun] = true; } else { ready[ready[0] ? 1 : 0] = true; beep(500); } });
      if ((ready[0] && ready[1]) || t > 25) { go += dt; if (go > 0.7) { closeScreen(); beginRound(); return; } }
      shade(0.93); txt('ROUND ' + (party.i + 1) + ' OF ' + party.rounds.length, 640, 90, 40, '#ffe14d'); txt(r.title.toUpperCase(), 640, 190, 84, '#fff');
      txt(r.how, 640, 275, 28, '#cfd6e6', 'center', MONO); txt(r.secs + ' SECONDS', 640, 325, 26, '#7CFF9B', 'center', MONO);
      [0, 1].forEach(function (i) { var x = i ? 700 : 100; box(x, 400, 480, 170, ready[i] ? COL[i] : 'rgba(30,28,60,.95)', COL[i], 5); txt('PLAYER ' + (i + 1), x + 240, 448, 38, '#fff'); txt(ready[i] ? 'READY!' : 'PULL TRIGGER', x + 240, 505, 34, ready[i] ? '#fff' : COL[i]); txt(party.totals[i].toLocaleString() + ' PTS', x + 240, 548, 22, '#fff', 'center', MONO); });
      crosshairs();
    } };
  }
  function beginRound() {
    P.phase = 'play'; P.left = party.rounds[party.i].secs; P.wall = 0; P.overT = 0; P.scores = [0, 0];
    safe(function () { (ad.party || ad.start)(2, true); });
  }
  function endRound() {
    P.phase = 'done'; var s = P.scores.map(function (v) { return Math.max(0, Math.round(v || 0)); }), hi = Math.max(s[0], s[1]);
    // winner gets 1000, the other player gets a share by how close it was
    var pts = s.map(function (v) { return hi ? Math.round(1000 * v / hi / 10) * 10 : 0; });
    party.totals = [party.totals[0] + pts[0], party.totals[1] + pts[1]]; party.results.push({ folder: folder, s: s, pts: pts });
    party.i++; put(K.party, party);
    var lastOne = party.i >= party.rounds.length, t = 0;
    beep(880, 0.3); openScreen({ name: lastOne ? 'party-final' : 'party-result', frame: function (dt, sh) {
      t += dt;
      if ((t > 2 && sh.length) || t > (lastOne ? 40 : 14)) { if (lastOne) { put(K.party, null); location.href = '../../index.html'; } else location.href = gameUrl(party.rounds[party.i]); screen = { name: 'leaving', frame: function () { shade(1); } }; return; }
      shade(0.92); var tot = party.totals, w = lastOne ? (tot[0] === tot[1] ? -1 : tot[0] > tot[1] ? 0 : 1) : (s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1);
      txt(lastOne ? (w < 0 ? "IT'S A TIE!" : 'PLAYER ' + (w + 1) + ' WINS THE PARTY!') : (w < 0 ? 'TIE ROUND' : 'PLAYER ' + (w + 1) + ' TAKES IT!'), 640, 100, 62, w < 0 ? '#fff' : COL[w]);
      [0, 1].forEach(function (i) { var x = i ? 700 : 100; box(x, 190, 480, 270, 'rgba(30,28,60,.95)', COL[i], w === i ? 8 : 3); txt('PLAYER ' + (i + 1), x + 240, 230, 34, COL[i]); txt(s[i].toLocaleString(), x + 240, 292, 44, '#fff', 'center', MONO); txt('+' + pts[i], x + 240, 348, 34, '#7CFF9B', 'center', MONO); txt('TOTAL ' + tot[i].toLocaleString(), x + 240, 414, 38, '#ffe14d', 'center', MONO); });
      party.results.forEach(function (r, i) { var x = 640 + (i - (party.results.length - 1) / 2) * 230; txt(party.rounds[i].title.toUpperCase(), x, 520, 18, '#cfd6e6', 'center', MONO); txt(String(r.pts[0]), x - 48, 556, 24, COL[0], 'center', MONO); txt(String(r.pts[1]), x + 48, 556, 24, COL[1], 'center', MONO); });
      if (t > 2) txt(lastOne ? 'SHOOT TO RETURN TO THE MENU' : 'SHOOT FOR THE NEXT GAME', 640, 660, 28, '#fff', 'center', MONO); crosshairs();
    } });
  }
  function partyFrame(st, dt) {
    if (P.phase !== 'play') return; P.wall += dt;
    if (st) { if (st.playing) P.left -= dt; var ps = st.partyScores || st.scores; if (ps) for (var i = 0; i < 2; i++) if (ps[i] != null) P.scores[i] = ps[i]; if (st.over) P.overT += dt; }
    if (P.left <= 0 || P.overT > 1.5 || P.wall > party.rounds[party.i].secs + 60) { endRound(); return; }
    ensureCanvas(); var s = Math.ceil(P.left); box(585, 0, 110, 58, 'rgba(0,0,0,.75)', s <= 10 ? '#ff4d5e' : '#ffe14d', 3); txt(String(s), 640, 31, 40, s <= 10 ? '#ff4d5e' : '#fff', 'center', MONO);
    if (s <= 5 && s !== P.beep && s > 0) { P.beep = s; beep(700); } P.drew = true;
  }

  /* ------------------------------ main loop ------------------------------ */
  var lastT = 0, readyAt = 0;
  function loop(now) {
    requestAnimationFrame(loop); fpsTick(now);
    var dt = Math.min(0.1, (now - (lastT || now)) / 1000); lastT = now;
    if (!ad && window.ARCADE_GAMES) { ad = window.ARCADE_GAMES[folder] || {}; A.adapter = ad; }
    if (!ad || document.readyState !== 'complete' || !window.LightGuns) return;
    if (!readyAt) readyAt = now;
    bridge();
    if (!started && now - readyAt > 350 && (!ad.ready || safe(ad.ready))) {
      started = true;
      if (party) openScreen(partyIntro());
      else if (A.players && ad.start) safe(function () { ad.start(A.players, gunsConfigured() > 0); });
    }
    var sh = shots();
    if (screen) { ensureCanvas(); cv.style.display = 'block'; screen.frame(dt, sh); if (!screen) { ensureCanvas(); cv.style.display = 'none'; } return; }
    if (releaseWait && !anyHeld()) { releaseWait = false; A.captured = false; }
    if (!started || !ad.status) return;
    var st = safe(ad.status);
    if (party) { partyFrame(st, dt); if (cv && P.drew) cv.style.display = 'block'; }
    else if (st) handleOver(st, dt);
  }
  requestAnimationFrame(loop);
  A._test = { showTable: function () { openScreen(tableScreen([], closeScreen)); }, get screen() { return screen; }, P: P, status: function () { return ad && ad.status ? safe(ad.status) : null; } };
})();
