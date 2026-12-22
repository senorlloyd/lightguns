# TRIGGER HAPPY ARCADE

Light gun games for OpenFIRE guns, run full screen in Chromium on a Raspberry Pi 5.
Open `index.html` to start the menu (works on a PC too, straight from the files, no internet).

## Light guns
Put both guns in **gamepad mode** (OpenFIRE App) so each gun is its own player.

- `lightgun-input.js` fixes up the guns for every game: Player 1 / Player 2 order,
  trigger / A / B, aim and off-screen. Games that only know a mouse get a fake mouse from the guns.
- **Gun setup:** on the menu hold **TRIGGER + A + B for 2 seconds** (or press G), or open
  `gun-setup.html`. Do it once on each computer (PC and Pi). It ends on a test screen showing
  both crosshairs.
- **Back to the menu from any game:** hold A + B and pull the trigger pointed off the screen.
- Chromium only sees a gun after one of its buttons is pressed on each page, so the first
  trigger pull in a game may just "wake" the gun.

## Raspberry Pi
See the steps at the top of `setup-pi.sh`. In short, flash Pi OS (desktop) with SSH + Wi-Fi set in
Raspberry Pi Imager, plug the Pi into the TV, SSH in from the PC, then:

    git clone https://github.com/senorlloyd/lightguns ~/lightguns && bash ~/lightguns/setup-pi.sh

It updates itself: with Wi-Fi, new versions download in the background and switch on the next time
the arcade starts. Without Wi-Fi it just runs what it has. To turn that off: `touch no-updates`.

## Playing
- **1 or 2 players:** shoot the 1P / 2P panels on the menu. The count is passed to the game.
- **Party mode:** needs both guns. Five short rounds from random games, one running score.
- **High scores:** top 10 per game. Shoot the letters to enter initials (keyboard works too).
- **Settings:** master volume, frame-rate counter (F3 in any game), frame rate measured per game,
  lighter graphics, gun setup, IR tester, erase scores.

Scores and settings live in the arcade's browser profile on that machine.

## How the shared parts fit together
- `arcade-core.js` volume, FPS, initials, party rounds. Loaded first in every game's `<head>`.
- `arcade-games.js` one small entry per game: how to start 1P/2P and where its score is.
- `arcade-back.js` exit controls; also loads the gun input files.
- `PARTY` list in `index.html`: which games can come up, round length and the one-line rule.

## Adding a game
Drop a folder with an `index.html` into `games/`, add
`<script src="../../arcade-back.js"></script>` before `</body>`, and run `tools/scan-games.py`
(`start-arcade.sh` and `scan-games.bat` run it for you). Optional `game.json` / `thumb.jpg` set the menu card.

A dropped-in game gets volume, FPS and the exit controls by itself if it loads `../../arcade-back.js`.
For high scores or a 2-player start, add an entry to `arcade-games.js`.

## IR camera tester
`ir-tester.html` (online: https://senorlloyd.github.io/lightguns/ir-tester.html) shows what a gun's
camera sees: each emitter, how often it's seen, and whether it's near the edge of the view.
Needs the IR tester firmware from `firmware/` and Chrome or Edge. Close the OpenFIRE App first,
click **Connect gun**, and pick the gun's COM port.

**TV view** (button, or press T) fills the screen with numbers you can read from the couch.

