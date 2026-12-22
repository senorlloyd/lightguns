#!/bin/bash
# TRIGGER HAPPY ARCADE - start script for the Pi 5
# Scans games/ for new folders, then opens the arcade full screen (kiosk mode).
# setup-pi.sh makes this run automatically when the Pi boots.
# To stop it from an SSH session:   pkill -f start-arcade.sh; pkill chromium
cd "$(dirname "$0")" || exit 1

# ---- updates -------------------------------------------------------------
# With Wi-Fi: new versions download in the background while you play and are
# switched on the next time the arcade starts. Without Wi-Fi nothing happens.
# It only ever fast-forwards: if you changed files on the Pi that clash with an
# update, it leaves everything alone. To turn updates off: touch no-updates
export GIT_TERMINAL_PROMPT=0
if [ -d .git ] && [ ! -e no-updates ] && command -v git >/dev/null; then
  BEFORE=$(git rev-parse HEAD 2>/dev/null)
  if UP=$(git rev-parse '@{u}' 2>/dev/null) && [ "$UP" != "$BEFORE" ] && git merge-base --is-ancestor HEAD "$UP" 2>/dev/null; then
    git checkout -q -- games/catalog.js 2>/dev/null   # rebuilt by the scan below
    if git merge -q --ff-only '@{u}' 2>/dev/null; then
      echo "Arcade updated to $(git log -1 --format='%h %s')"
      [ -z "$ARCADE_RESTARTED" ] && ARCADE_RESTARTED=1 exec bash "$PWD/start-arcade.sh" "$@"
    else
      echo "Update skipped: files changed on this Pi are in the way (git status shows them)."
    fi
  fi
  ( for try in 1 2 3; do sleep 20; timeout 600 git fetch -q 2>/dev/null && break; done ) &
fi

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
