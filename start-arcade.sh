#!/bin/bash
# TRIGGER HAPPY ARCADE - start script for the Pi 5
# Scans games/ for new folders, then opens the arcade full screen (kiosk mode).
# setup-pi.sh makes this run automatically when the Pi boots.
# To stop it from an SSH session:   pkill -f start-arcade.sh; pkill chromium
cd "$(dirname "$0")" || exit 1
python3 tools/scan-games.py
BROWSER=$(command -v chromium || command -v chromium-browser)
# Its own browser profile, so gun settings (gun-setup.html) and high scores stay put.
PROFILE="$HOME/.config/trigger-happy-chromium"
sleep 3   # let the desktop finish starting
while true; do
  "$BROWSER" --kiosk --user-data-dir="$PROFILE" \
    --autoplay-policy=no-user-gesture-required --noerrdialogs --disable-infobars \
    --disable-session-crashed-bubble --password-store=basic --no-first-run \
    --allow-file-access-from-files --disable-features=Translate --overscroll-history-navigation=0 \
    --check-for-update-interval=31536000 \
    "file://$PWD/index.html"
  sleep 2   # if the browser ever closes or crashes, bring the arcade back
done
