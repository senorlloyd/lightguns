/* =====================================================================
   TRIGGER HAPPY ARCADE - one small adapter per game, used by arcade-core.js

   start(n, guns)  begin with n players the way the menu asked (guns = real light guns are set up)
   party()         start a party round straight into the action (2 players)
   status()        { title, playing, over, scores:[p1, p2] } for high scores and party rounds
   bridge          move/down/up/alt for games that were written for one mouse + a keyboard
   ready()         optional: true once the game has finished loading

   These read each game's own variables, so a game that renames them only needs its entry
   here updated. A game with no entry still works; it just has no shared high scores.
   ===================================================================== */
window.ARCADE_GAMES = (function () {
  'use strict';
  function pad(i) { return { type: 'pad', index: i, trig: 0, stick: 'auto', pick: 0, mov: [0, 0], la: [], edge: false, invY: false }; }
  // games with "slot.src" players (SplatterStrike, Puck Shot, Rough Ride, Great Train Heist)
  function seat(list, n) { for (var i = 0; i < n; i++) if (!list[i].src) list[i].src = pad(i); }
  function two(list, on) { return [list[0], list[1]].map(function (p) { return on(p) ? p.score : null; }); }
  function joined(p) { return p && p.joined; }
  function seated(p) { return p && p.src; }
  // games with players[i].x/.y/.seen and trigger(i)
  function pointer(scale, extra) {
    var b = { move: function (i, x, y) { var p = players[i], k = scale(); p.x = x / k; p.y = y / k; p.seen = true; }, down: function (i) { audioInit(); trigger(i); } };
    for (var k in (extra || {})) b[k] = extra[k];
    return b;
  }
  function joinBoth(n) { for (var i = 0; i < n; i++) { players[i].joined = true; players[i].seen = true; } }
  var one = function () { return 1; };

  return {
    'galagun': {
      start: function (n, guns) { if (n === 2 && guns) { G.fsTried = true; newGame(0); join(1); } },
      party: function () { G.fsTried = true; newGame(0); join(1); },
      status: function () { return { title: G.mode === 'title', playing: G.mode === 'play' && !G.paused, over: G.mode === 'gameover', scores: two(P, joined) }; }
    },
    'twin-comet': {
      start: function (n, guns) { if (!guns) return; for (var i = 0; i < n; i++) join(getSrc('gp' + i, 'GUN ' + (i + 1))); if (n === 2) startGame(); },
      party: function () { for (var i = 0; i < 2; i++) join(getSrc('gp' + i, 'GUN ' + (i + 1))); startGame(); beginPlay(); },
      status: function () { return { title: state === 'title', playing: state === 'play' && !paused, over: state === 'over' || state === 'clear', scores: [1, 2].map(function (s) { var p = players.find(function (q) { return q.slot === s; }); return p ? p.score : null; }) }; }
    },
    'orbit-guard': {
      start: function (n, guns) { if (!guns) return; for (var i = 0; i < n; i++) { S('gp' + i); join('gp' + i); } if (n === 2) startGame(); },
      party: function () { for (var i = 0; i < 2; i++) { S('gp' + i); join('gp' + i); } startGame(); },
      status: function () { return { title: phase === 'title', playing: phase !== 'title' && phase !== 'over' && !paused, over: phase === 'over', scores: two(players, function (p) { return p.active; }) }; }
    },
    'pixel-frenzy': {
      bridge: (function () { var b = pointer(function () { return S; }); b.down = function (i) { audioInit(); players[i].held = true; players[i].autoT = 0.12; trigger(i); }; b.up = function (i) { players[i].held = false; }; return b; })(),
      start: function (n) { if (n === 2) { joinBoth(2); players[0].joined = false; titleTargets[1].dead = true; } },   // P1 still picks the sector and starts
      party: function () { joinBoth(2); startGame(); while (stage && stage.k === 'story') nextStage(); },
      status: function () { return { title: state === 'title', playing: state !== 'title' && state !== 'over' && state !== 'win', over: state === 'over' || state === 'win', scores: two(players, joined) }; }
    },
    'neon-command': {
      bridge: pointer(one),
      start: function (n) { if (n === 2) { joinBoth(2); startGame(); } },
      party: function () { joinBoth(2); startGame(); },
      status: function () { return { title: state === 'title', playing: state === 'wave' || state === 'tally', over: state === 'over', scores: two(players, joined) }; }
    },
    'shatter-range': {
      bridge: pointer(one, { alt: function (i) { reload(i); } }),
      start: function (n) { joinBoth(n); },           // the room is still picked by shooting it
      party: function () { joinBoth(2); startGame(Math.floor(Math.random() * 5)); advance(); left = 60; ARCADE_GAMES['shatter-range'].quick = true; },
      status: function () { return { title: state === 'title', playing: state === 'play' || (!ARCADE_GAMES['shatter-range'].quick && state !== 'title' && state !== 'over'), over: state === 'over' || (ARCADE_GAMES['shatter-range'].quick && state === 'tally'), scores: two(players, joined) }; }
    },
    'lights-out': {
      bridge: pointer(one, { alt: function (i) { reload(i); } }),   // A or B sets the lantern down (one player)
      start: function (n) { joinBoth(n); startGame(n); },
      status: function () { return { title: state === 'title', playing: state === 'play' || state === 'scare', over: state === 'over' || state === 'won', scores: [null, null] }; }
    },
    'rivet': {
      bridge: pointer(one, { alt: function (i) { reload(i); } }),
      start: function (n) { joinBoth(n); },           // the level is picked by shooting it
      status: function () { return { title: state === 'title', playing: state === 'plan' || state === 'run' || state === 'fail' || state === 'win', over: false, scores: [null, null] }; }
    },
    'bank-job': {
      bridge: pointer(one, { alt: function (i) { reload(i); } }),
      start: function (n) { joinBoth(n); },           // the first job is picked by shooting it
      party: function () { joinBoth(2); startGame(Math.floor(Math.random() * 4)); },
      status: function () { return { title: state === 'title', playing: state !== 'title' && state !== 'over', over: state === 'over', scores: two(players, joined) }; }
    },
    'stomp-city': {
      bridge: pointer(one, { alt: function (i) { reload(i); } }),
      start: function (n) { joinBoth(n); },           // the first monster is picked by shooting it
      party: function () { joinBoth(2); startGame(Math.floor(Math.random() * 4)); },
      status: function () { return { title: state === 'title', playing: state !== 'title' && state !== 'over', over: state === 'over', scores: two(players, joined) }; }
    },
    'slow-shot': {
      bridge: pointer(one, { alt: function (i) { reload(i); } }),
      start: function (n) { joinBoth(n); },           // the movie is still picked by shooting its poster
      party: function () { joinBoth(2); startGame(Math.floor(Math.random() * 4)); startFreeze(0); },
      status: function () { return { title: state === 'title', playing: state !== 'title' && state !== 'over' && state !== 'win', over: state === 'over' || state === 'win', scores: two(players, joined) }; }
    },
    'pinata-panic': {
      start: function (n) { startMode(n === 2 ? 'versus' : 'solo'); },
      status: function () { return { title: state === 'title', playing: state !== 'title' && state !== 'soloOver', over: state === 'soloOver', scores: [mode === 'solo' ? score : null, null] }; }
    },
    'pop-shot': {
      start: function (n, guns) { if (guns) { settings.p1 = 'pad0'; settings.p2 = 'pad1'; } if (n === 1) { newGame('1p'); setState('select'); } },  // 2 players still choose co-op or versus
      party: function () { settings.p1 = 'pad0'; settings.p2 = 'pad1'; newGame('vs'); startEntry(0); },
      status: function () { return { title: state === 'title' || state === 'select' || state === 'settings', playing: state === 'play' && !paused, over: state === 'over' || state === 'victory', scores: two(P, function (p) { return p.active; }) }; }
    },
    'trick-shot': {
      start: function (n) { if (n === 2) startShow(2); },            // 1 player keeps the menu (full show or single acts)
      status: function () { return { title: state === 'menu', playing: state === 'play', over: state === 'final', scores: show ? [show.totals[0], show.players === 2 ? show.totals[1] : null] : [null, null] }; }
    },
    'carnival-games': { start: function (n) { G.np = n; goHub(); } },
    'splatterstrike': {
      start: function (n, guns) { if (guns) { seat(P, 2); goMusic(); } },
      party: function () { seat(P, 2); startCountdown(); }
    },
    'puck-shot': {
      start: function (n, guns) { if (!guns) return; seat(P, n); if (n === 1) P[1].src = { type: 'cpu' }; }     // arena and goals are still picked on the title
    },
    'bubble-battle': {
      start: function (n, guns) { if (!guns) return; for (var i = 0; i < 2; i++) Object.assign(players[i], { input: 'gamepad', padIndex: i, trigBtn: 0 }); startVersus(); },
      party: function () { for (var i = 0; i < 2; i++) Object.assign(players[i], { input: 'gamepad', padIndex: i, trigBtn: 0 }); startVersus(); },
      status: function () { return { title: state === 'title', playing: state === 'play', over: false, scores: [scores[0], scores[1]] }; }
    },
    'rough-ride': {
      start: function (n, guns) { if (guns) seat(PL, n); },            // stage is still picked on the title
      party: function () { seat(PL, 2); startGame(0); },
      status: function () { return { title: state === 'title', playing: state === 'play', over: state === 'gameover' || state === 'ending', scores: two(PL, seated) }; }
    },
    'great-train-heist': {
      start: function (n, guns) { if (guns) seat(PL, n); },
      party: function () { seat(PL, 2); startGame(0); },
      status: function () { return { title: state === 'title', playing: state === 'play', over: state === 'gameover' || state === 'ending', scores: two(PL, seated) }; }
    },
    'bean-blastin-benny': { status: function () { return { title: state === 'title', playing: state === 'play', over: state === 'over', scores: [score, null] }; } },
    'hold-the-gate': {
      ready: function () { return !!window.__game; },
      status: function () { var g = window.__game.S; return { title: g.mode === 'title', playing: g.mode === 'play' || g.mode === 'wave', over: g.mode === 'over' || g.mode === 'gameover', scores: [g.score, null] }; }
    },
    'glass-factory': {
      bridge: pointer(one),
      start: function (n) { joinBoth(n); },           // the shift starts when the glass pane is shot
      party: function () { joinBoth(2); startGame(); shift = 1; onShift(); },
      status: function () { return { title: state === 'title', playing: state === 'play', over: state === 'over', scores: two(players, joined) }; }
    },
    'goose-hunt': { status: function () { return { title: game.state === 'title', playing: game.state === 'wave', over: game.state === 'gameover', scores: [game.score, null] }; } },
    'hog-run': {
      ready: function () { return !!window.__HOG && window.__HOG.state !== 'loading'; },
      status: function () { var g = window.__HOG; return { title: g.state === 'title', playing: g.state === 'play', over: g.state === 'results' && !g.won, scores: [g.score, null] }; }
    }
  };
})();

/* Party mode: which games, how long each round lasts, and the one-line rule shown before it.
   SplatterStrike and Puck Shot fill in their scores below because they count paint and goals. */
window.ARCADE_GAMES['splatterstrike'].status = function () {
  return { title: state === 'title', playing: state === 'play', over: state === 'results', scores: null, partyScores: [counts[1], counts[2]] };
};
window.ARCADE_GAMES['puck-shot'].party = function () { P[0].src = P[0].src || { type: 'pad', index: 0, trig: 0, stick: 'auto', pick: 0, mov: [0, 0], la: [], edge: false, invY: false }; P[1].src = P[1].src || { type: 'pad', index: 1, trig: 0, stick: 'auto', pick: 0, mov: [0, 0], la: [], edge: false, invY: false }; startMatch(); };
window.ARCADE_GAMES['puck-shot'].status = function () {
  return { title: state === 'title', playing: state === 'play' || state === 'goal', over: state === 'over', scores: null, partyScores: [score[0], score[1]] };
};
window.ARCADE_GAMES['bubble-battle'].status = function () {      // versus only: no solo high score table
  return { title: state === 'title', playing: state === 'play', over: state === 'roundEnd' && matchOver, scores: null, partyScores: [scores[0], scores[1]] };
};
