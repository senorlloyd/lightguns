# Custom OpenFIRE firmware for the Trigger Happy guns

Built from the official **OpenFIRE v6.2** source for a **Raspberry Pi Pico** (`rpipico`).

| File | What it is |
|---|---|
| `OpenFIREfw.rpipico.flip180.IRtester.uf2` | **Use this one.** Camera rotated 180° (these guns have the camera mounted upside down) + IR tester stream. Works as a normal gun. |
| `OpenFIREfw.rpipico.flip180.uf2` | Camera flip only, no tester. |
| `openfire-6.2-flip180-irtester.patch` | The source changes, to re-apply on a newer OpenFIRE release. |

## Flashing
Reset to bootloader from the OpenFIRE App (or hold BOOTSEL while plugging in), then drag the `.uf2`
onto the **RPI-RP2** drive. Recalibrate afterwards.

## What the patch changes
- `OpenFIREcommon.cpp`, `GetPosition()`: with `CAMERA_ROTATED_180` defined, every seen IR point is
  mirrored (`x = 1023 - x`, `y = 767 - y`) before the square/diamond layout code sees it.
- IR tester: serial command `Z1` makes the gun stream `IR,seenMask,x0,y0,x1,y1,x2,y2,x3,y3,sensitivity`
  lines (~60/s); `Z0` stops it. `../ir-tester.html` sends these commands and draws the dots.
