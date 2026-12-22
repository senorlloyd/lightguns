/* =====================================================================
   TRIGGER HAPPY ARCADE — shared light gun input (OpenFIRE guns in GAMEPAD mode)
   Loaded automatically by arcade-back.js in every game, and by the menu + gun-setup.html.

   What it does
   1. Finds the two OpenFIRE guns and always presents them in the same order:
        navigator.getGamepads()[0] = PLAYER 1 gun,  [1] = PLAYER 2 gun
      with the same button layout no matter what the gun or the OS reports:
        button 0 = TRIGGER   button 1 = A   button 2 = B   (other gun buttons start at 10)
        axes 0,1 = aim X,Y (-1..1, already corrected with gun-setup.html)
        axes 2,3 = the same aim again (so games that look at either stick both work)
        aim exactly at ±1 = pointed OFF the screen
      Games that already read gamepads keep working, just with clean data.
   2. Games that only understand a mouse get a fake mouse driven by the guns
      (trigger = left click, A = right click, B = middle click, like OpenFIRE's mouse mode).
      Turn-based / single-player games then work with either gun.
   3. Exposes window.LightGuns for new games:
        LightGuns.state[0|1] -> { connected, x, y (0..1 screen), offscreen, trigger, a, b }
        LightGuns.config / LightGuns.save(cfg) / LightGuns.raw() / LightGuns.onReady(fn)

   Set-up (once per computer): open gun-setup.html (from the menu: hold TRIGGER + A + B
   for 2 seconds, or press G). Settings are kept in this browser, and can also be saved
   as lightgun-config.js next to index.html as a backup.
   ===================================================================== */
(function () {
  if (window.LightGuns) return;
  var STORE_KEY = 'triggerHappy.lightguns.v1';
  var SAT = 0.985;               // raw axis beyond this = gun is pointed off the screen
  var nav = navigator;
  var rawGet = nav.getGamepads ? nav.getGamepads.bind(nav) : function () { return []; };

  /* ---------------- config ---------------- */
  function loadConfig() {
    try { var s = localStorage.getItem(STORE_KEY); if (s) return JSON.parse(s); } catch (e) { }
    if (window.LIGHTGUN_CONFIG && window.LIGHTGUN_CONFIG.guns) return window.LIGHTGUN_CONFIG;
    return null;
  }
  var config = loadConfig();

  /* default mapping before gun-setup.html has been run */
  function defaultGun() { return { trig: 0, a: 1, b: 2, pair: 'auto', tl: null, br: null, off: null }; }

  /* ---------------- per-slot state ---------------- */
  function blank() { return { connected: false, id: '', rawIndex: -1, x: 0.5, y: 0.5, offscreen: false, trigger: false, a: false, b: false, extra: [], ax: 0, ay: 0, pairAct: [0, 0], last: [] }; }
  var state = [blank(), blank()];
  var virt = [null, null];       // fake Gamepad objects handed to games
  var readyFns = [];

  function isGunLike(p) { return p && p.connected !== false && p.mapping !== 'standard'; }

  /* match configured guns to the pads that are plugged in right now */
  function assign(pads) {
    var used = {}, out = [null, null];
    var guns = config && config.guns ? config.guns : [];
    for (var s = 0; s < 2; s++) {
      var g = guns[s]; if (!g) continue;
      var best = null;
      for (var i = 0; i < pads.length; i++) {
        var p = pads[i]; if (!p || used[p.index] || p.id !== g.id) continue;
        if (!best || p.index === g.rawIndex) best = p;
      }
      if (best) { used[best.index] = 1; out[s] = { pad: best, gun: g }; }
    }
    if (!config || !config.guns || !config.guns.length) {   // not set up yet: first two gun-like pads, in order
      var k = 0;
      for (var j = 0; j < pads.length && k < 2; j++) {
        var q = pads[j]; if (!isGunLike(q) || used[q.index]) continue;
        used[q.index] = 1; out[k++] = { pad: q, gun: defaultGun() };
      }
    }
    return { slots: out, used: used };
  }

  function btn(p, i) { var b = p.buttons[i]; return !!(b && (b.pressed || b.value > 0.5)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function aimOf(p, g, st) {
    var a = p.axes, pair = 0;
    if (g.pair === 0 || g.pair === 1) pair = g.pair;
    else if (a.length >= 4) {      // auto: follow whichever stick is actually moving
      for (var q = 0; q < 2; q++) {
        var dx = Math.abs((a[q * 2] || 0) - (st.last[q * 2] == null ? a[q * 2] : st.last[q * 2]));
        var dy = Math.abs((a[q * 2 + 1] || 0) - (st.last[q * 2 + 1] == null ? a[q * 2 + 1] : st.last[q * 2 + 1]));
        st.pairAct[q] = st.pairAct[q] * 0.97 + dx + dy;
      }
      st.last = [a[0], a[1], a[2], a[3]];
      pair = st.pairAct[1] > st.pairAct[0] * 1.5 + 0.02 ? 1 : 0;
    }
    var rx = a[pair * 2] || 0, ry = a[pair * 2 + 1] || 0;
    var off = Math.abs(rx) > SAT || Math.abs(ry) > SAT;
    var x, y;
    if (g.tl && g.br && Math.abs(g.br[0] - g.tl[0]) > 0.05 && Math.abs(g.br[1] - g.tl[1]) > 0.05) {
      // gun-setup.html: top-left target sits at 10%, bottom-right target at 90% of the screen
      x = 0.1 + (rx - g.tl[0]) / (g.br[0] - g.tl[0]) * 0.8;
      y = 0.1 + (ry - g.tl[1]) / (g.br[1] - g.tl[1]) * 0.8;
      if (g.off && !off) {       // the gun's own "no IR" position, if it isn't on the screen
        var ox = 0.1 + (g.off[0] - g.tl[0]) / (g.br[0] - g.tl[0]) * 0.8, oy = 0.1 + (g.off[1] - g.tl[1]) / (g.br[1] - g.tl[1]) * 0.8;
        var outside = ox < -0.02 || ox > 1.02 || oy < -0.02 || oy > 1.02;
        if (outside && Math.abs(rx - g.off[0]) < 0.004 && Math.abs(ry - g.off[1]) < 0.004) off = true;
      }
      if (x < -0.03 || x > 1.03 || y < -0.03 || y > 1.03) off = true;
    } else { x = (rx + 1) / 2; y = (ry + 1) / 2; }
    return { x: x, y: y, off: off };
  }

  function makeVirtual(slot, p, st) {
    var vx, vy;
    if (st.offscreen) {           // push the aim to the nearest screen edge (exactly ±1)
      var cx = st.x * 2 - 1, cy = st.y * 2 - 1, m = Math.max(Math.abs(cx), Math.abs(cy));
      if (m < 0.05) { vx = 1; vy = cy; } else { vx = clamp(cx / m, -1, 1); vy = clamp(cy / m, -1, 1); }
    } else { vx = clamp(st.x * 2 - 1, -0.98, 0.98); vy = clamp(st.y * 2 - 1, -0.98, 0.98); }
    var bs = [];
    function B(on) { return { pressed: !!on, touched: !!on, value: on ? 1 : 0 }; }
    var busy = window.ARCADE && window.ARCADE.captured;   // an arcade overlay (initials, party) is using the guns
    bs[0] = B(st.trigger && !busy); bs[1] = B(st.a && !busy); bs[2] = B(st.b && !busy);
    for (var i = 3; i < 10; i++) bs[i] = B(false);
    for (var e = 0; e < st.extra.length; e++) bs[10 + e] = B(st.extra[e]);
    return {
      id: 'LightGun P' + (slot + 1) + ' (' + p.id + ')', index: slot, connected: true, mapping: '',
      timestamp: p.timestamp, axes: [vx, vy, vx, vy], buttons: bs, lightgun: true, player: slot + 1,
      vibrationActuator: p.vibrationActuator || null
    };
  }

  var lastFrame = -1, passthrough = [];
  function update() {
    var now = performance.now();
    if (now === lastFrame) return; lastFrame = now;
    var pads = []; try { pads = Array.prototype.slice.call(rawGet() || []); } catch (e) { }
    var r = assign(pads);
    for (var s = 0; s < 2; s++) {
      var st = state[s], m = r.slots[s];
      if (!m) { if (st.connected) { state[s] = blank(); } virt[s] = null; continue; }
      var p = m.pad, g = m.gun, aim = aimOf(p, g, st);
      st.connected = true; st.id = p.id; st.rawIndex = p.index;
      st.offscreen = aim.off;
      if (!aim.off) { st.x = clamp(aim.x, 0, 1); st.y = clamp(aim.y, 0, 1); }
      else { st.x = clamp(aim.x, -0.5, 1.5); st.y = clamp(aim.y, -0.5, 1.5); }
      st.trigger = btn(p, g.trig); st.a = btn(p, g.a); st.b = btn(p, g.b);
      st.extra = [];
      for (var i = 0; i < p.buttons.length; i++) if (i !== g.trig && i !== g.a && i !== g.b) st.extra.push(btn(p, i));
      virt[s] = makeVirtual(s, p, st);
    }
    // other controllers (a real gamepad, etc.) are passed through after the two guns
    passthrough = [];
    for (var j = 0; j < pads.length; j++) { var q = pads[j]; if (q && !r.used[q.index]) passthrough.push(q); }
  }

  /* ---------------- hand the clean pads to games ---------------- */
  var gameReadsPads = false;
  function virtualList() {
    update();
    var out = [virt[0], virt[1]];
    var configured = config && config.guns && config.guns.length;
    if (!configured && !virt[0] && !virt[1]) return Array.prototype.slice.call(rawGet() || []); // nothing to fix up
    for (var i = 0; i < passthrough.length; i++) out.push(passthrough[i]);
    return out;
  }
  try {
    nav.getGamepads = function () { gameReadsPads = true; return virtualList(); };
  } catch (e) { }

  /* ---------------- fake mouse for mouse-only games ---------------- */
  var mouse = { on: false, x: -1, y: -1, buttons: 0, owner: -1 };
  var prevBtns = [{ t: false, a: false, b: false }, { t: false, a: false, b: false }];
  var BITS = { t: 1, a: 2, b: 4 }, BUTTON = { t: 0, a: 2, b: 1 };
  function fire(type, x, y, button, buttons, isPointer) {
    var target = document.elementFromPoint(x, y) || document.body || document.documentElement;
    var init = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, pageX: x, pageY: y, button: button, buttons: buttons };
    var ev;
    if (isPointer && window.PointerEvent) {
      init.pointerId = 1; init.pointerType = 'mouse'; init.isPrimary = true; init.width = 1; init.height = 1; init.pressure = buttons ? 0.5 : 0;
      ev = new PointerEvent(type, init);
    } else ev = new MouseEvent(type, init);
    try { target.dispatchEvent(ev); } catch (e) { }
  }
  function mouseEmulation() {
    if (gameReadsPads || window.LIGHTGUN_NO_MOUSE) return;
    var w = innerWidth, h = innerHeight;
    for (var s = 0; s < 2; s++) {
      var st = state[s]; if (!st.connected) continue;
      var x = Math.round(clamp(st.x, 0, 1) * (w - 1)), y = Math.round(clamp(st.y, 0, 1) * (h - 1));
      var moved = Math.abs(x - mouse.x) + Math.abs(y - mouse.y) > 0.5;
      var cur = { t: st.trigger, a: st.a, b: st.b }, pv = prevBtns[s];
      var pressedAny = (cur.t && !pv.t) || (cur.a && !pv.a) || (cur.b && !pv.b);
      // whichever gun moved most recently / pressed something owns the mouse
      if (mouse.owner !== s && !(pressedAny || (moved && st._lastX != null && Math.abs(x - st._lastX) + Math.abs(y - st._lastY) > 3))) { st._lastX = x; st._lastY = y; prevBtns[s] = cur; continue; }
      if (mouse.owner !== s && mouse.buttons) { prevBtns[s] = cur; continue; } // other gun is mid-click
      mouse.owner = s; st._lastX = x; st._lastY = y;
      if (moved) { mouse.x = x; mouse.y = y; fire('pointermove', x, y, -1, mouse.buttons, true); fire('mousemove', x, y, 0, mouse.buttons, false); }
      ['t', 'a', 'b'].forEach(function (k) {
        if (cur[k] === pv[k]) return;
        var before = mouse.buttons;
        if (cur[k]) mouse.buttons |= BITS[k]; else mouse.buttons &= ~BITS[k];
        if (cur[k]) {
          fire(before ? 'pointermove' : 'pointerdown', x, y, BUTTON[k], mouse.buttons, true);
          fire('mousedown', x, y, BUTTON[k], mouse.buttons, false);
        } else {
          fire(mouse.buttons ? 'pointermove' : 'pointerup', x, y, BUTTON[k], mouse.buttons, true);
          fire('mouseup', x, y, BUTTON[k], mouse.buttons, false);
          if (k === 't') fire('click', x, y, 0, mouse.buttons, false);
          if (k === 'a') fire('contextmenu', x, y, 2, mouse.buttons, false);
          if (k === 'b') fire('auxclick', x, y, 1, mouse.buttons, false);
        }
      });
      prevBtns[s] = cur;
    }
  }

  /* ---------------- menu shortcut: hold TRIGGER + A + B for 2 s -> gun setup ---------------- */
  var comboT = [0, 0];
  function menuShortcut(dt) {
    if (!window.ARCADE_MENU) return;
    for (var s = 0; s < 2; s++) {
      var st = state[s];
      if (st.connected && st.trigger && st.a && st.b) { comboT[s] += dt; if (comboT[s] > 2) { comboT[s] = -99; openSetup(); } }
      else if (comboT[s] > 0) comboT[s] = 0;
    }
  }
  function baseUrl() { var s = document.querySelector('script[src*="lightgun-input.js"]'); return s ? s.src.replace(/lightgun-input\.js.*$/, '') : ''; }
  function openSetup() { location.href = baseUrl() + 'gun-setup.html?from=menu'; }
  addEventListener('keydown', function (e) { if (window.ARCADE_MENU && (e.key === 'g' || e.key === 'G') && !e.repeat) openSetup(); }, true);

  var lastT = performance.now(), started = performance.now();
  function loop() {
    var t = performance.now(), dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    update();
    // give the game a moment to show whether it reads gamepads itself before faking a mouse
    if (t - started > 800) mouseEmulation();
    menuShortcut(dt);
    if (readyFns.length && (state[0].connected || state[1].connected)) { var f = readyFns; readyFns = []; f.forEach(function (fn) { try { fn(); } catch (e) { } }); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.LightGuns = {
    state: state,
    get config() { return config; },
    save: function (cfg) { config = cfg; try { if (cfg) localStorage.setItem(STORE_KEY, JSON.stringify(cfg)); else localStorage.removeItem(STORE_KEY); } catch (e) { } },
    raw: function () { try { return Array.prototype.slice.call(rawGet() || []); } catch (e) { return []; } },
    pads: function () { return virtualList(); },
    readsPads: function () { return gameReadsPads; },
    onReady: function (fn) { readyFns.push(fn); },
    setupUrl: function () { return baseUrl() + 'gun-setup.html'; },
    STORE_KEY: STORE_KEY
  };
})();
