#!/data/data/com.termux/files/usr/bin/sh
# ==============================================================================
# DeltaPing - Termux:Boot Auto-Start Script
# Copy to ~/.termux/boot/start-deltaping.sh so DeltaPing starts on phone reboot.
# Update BACKEND_DIR below if you cloned DeltaPing to a different path.
# ==============================================================================

termux-wake-lock

BACKEND_DIR="/storage/emulated/0/Dev/deltaping/backend"
if [ ! -d "$BACKEND_DIR" ] && [ -d "$HOME/deltaping/backend" ]; then
    BACKEND_DIR="$HOME/deltaping/backend"
fi

if [ -d "$BACKEND_DIR" ]; then
    cd "$BACKEND_DIR" || exit 1
    # Wait briefly after boot for Wi-Fi / mobile data to initialize
    sleep 12
    nohup bash start.sh > "$BACKEND_DIR/deltaping-boot.log" 2>&1 &
fi
