#!/bin/bash
# TRIGGER HAPPY ARCADE - one-time Raspberry Pi 5 setup (run over SSH, no keyboard needed)
#
# 1. Flash Raspberry Pi OS (64-bit, WITH desktop) using Raspberry Pi Imager. In Imager's
#    settings: set hostname "arcade", username/password, your Wi-Fi, and turn on SSH.
# 2. Plug the Pi into the TV, boot it, then from Command Prompt on your PC:
#       ssh <username>@arcade.local
# 3. On the Pi, run:
#       git clone https://github.com/senorlloyd/lightguns ~/lightguns && bash ~/lightguns/setup-pi.sh
# 4. It reboots into the arcade. Plug in the guns, hold TRIGGER + A + B for 2 seconds on the
#    menu to open GUN SETUP, and follow the screen (once per Pi).
#
# Update the games later (while the Pi has internet):   cd ~/lightguns && git pull
# Everything runs from files on the Pi, so no internet is needed to play.
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
echo "== Installing Chromium (if needed)"
sudo apt-get update
command -v chromium >/dev/null || command -v chromium-browser >/dev/null || \
  sudo apt-get install -y chromium || sudo apt-get install -y chromium-browser
command -v git >/dev/null || sudo apt-get install -y git

echo "== Boot to desktop with auto login, no screen blanking"
sudo raspi-config nonint do_boot_behaviour B4
sudo raspi-config nonint do_blanking 1 || true

echo "== Start the arcade automatically"
chmod +x "$DIR/start-arcade.sh"
mkdir -p "$HOME/.config/autostart"
cat > "$HOME/.config/autostart/trigger-happy.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Trigger Happy Arcade
Exec=$DIR/start-arcade.sh
X-GNOME-Autostart-enabled=true
DESK

echo "== Done. Rebooting into the arcade in 5 seconds (Ctrl+C to cancel)"
sleep 5
sudo reboot
