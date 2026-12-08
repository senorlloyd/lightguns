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

## Adding a game
Drop a folder with an `index.html` into `games/`, add
`<script src="../../arcade-back.js"></script>` before `</body>`, and run `tools/scan-games.py`
(`start-arcade.sh` and `scan-games.bat` run it for you). Optional `game.json` / `thumb.jpg` set the menu card.

## IR camera tester
`ir-tester.html` (online: https://senorlloyd.github.io/lightguns/ir-tester.html) shows what a gun's
camera sees: each emitter, how often it's seen, and whether it's near the edge of the view.
Needs the IR tester firmware from `firmware/` and Chrome or Edge. Close the OpenFIRE App first,
click **Connect gun**, and pick the gun's COM port.
