#!/bin/bash
# ==============================================================================
# DeltaPing - Android Termux Start Script
# Starts Express backend (http://127.0.0.1:5000) & connects Cloudflare Tunnel
# ==============================================================================

set -e

cd "$(dirname "$0")"

# Load Termux tunnel configuration if available
if [ -f "./config.env" ]; then
    # shellcheck disable=SC1091
    source "./config.env"
fi

# Configuration Defaults
PUBLIC_DOMAIN="${PUBLIC_DOMAIN:-deltaping.smcreatives.in}"
HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-5000}"
PID_FILE="./deltaping-backend.pid"
LOG_FILE="./deltaping-backend.log"

# Enable Android wake lock in Termux to prevent CPU sleep
if command -v termux-wake-lock >/dev/null 2>&1; then
    termux-wake-lock
fi

# Verify Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "[!] Error: Node.js is not installed. Run ./install.sh first."
    exit 1
fi

# Verify backend dependencies (--no-bin-links avoids symlink EACCES on Android shared storage)
if [ ! -d "./backend/node_modules/express" ]; then
    echo "[*] Backend dependencies missing or incomplete. Installing..."
    npm --prefix ./backend install --omit=dev --no-bin-links
fi

# Verify backend .env exists
if [ ! -f "./backend/.env" ]; then
    echo "[!] Warning: ./backend/.env not found!"
    if [ -f "./backend/.env.example" ]; then
        cp ./backend/.env.example ./backend/.env
        echo "    Created ./backend/.env from template. Please fill your credentials."
    fi
fi

# Locate cloudflared binary
if command -v cloudflared >/dev/null 2>&1; then
    CF_BIN="cloudflared"
elif [ -f "$PREFIX/bin/cloudflared" ]; then
    CF_BIN="$PREFIX/bin/cloudflared"
elif [ -f "./cloudflared" ]; then
    CF_BIN="./cloudflared"
else
    echo "[!] Error: cloudflared binary not found!"
    echo "    Please run ./install.sh first to install cloudflared."
    exit 1
fi

# Clean up any previous DeltaPing backend instance via PID file
if [ -f "$PID_FILE" ]; then
    OLD_PID=$(cat "$PID_FILE" 2>/dev/null || true)
    if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
        echo "[*] Stopping previous DeltaPing backend (PID $OLD_PID)..."
        kill "$OLD_PID" 2>/dev/null || true
        sleep 1
    fi
    rm -f "$PID_FILE"
fi

# Check if cloudflared is ALREADY running (e.g., serving other Termux apps like MiniModel)
CF_STARTED_BY_SCRIPT=false
if pgrep -f "cloudflared tunnel" >/dev/null 2>&1; then
    echo "[+] cloudflared is already running on this device! Reusing existing tunnel connection."
else
    if [ -z "$CLOUDFLARE_TUNNEL_TOKEN" ] || [ "$CLOUDFLARE_TUNNEL_TOKEN" = "your_cloudflare_tunnel_token_here" ]; then
        echo "[!] Error: CLOUDFLARE_TUNNEL_TOKEN is not configured in ./config.env."
        echo "    Set CLOUDFLARE_TUNNEL_TOKEN inside ./config.env and run ./start.sh again."
        exit 1
    fi
    echo "[*] cloudflared is not running. This script will launch it."
    CF_STARTED_BY_SCRIPT=true
fi

# Graceful exit handler
cleanup() {
    echo ""
    echo "[*] Shutting down DeltaPing services..."
    if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
        kill "$SERVER_PID" 2>/dev/null || true
    fi
    rm -f "$PID_FILE"
    if [ "$CF_STARTED_BY_SCRIPT" = true ] && [ -n "$CF_PID" ] && kill -0 "$CF_PID" 2>/dev/null; then
        kill "$CF_PID" 2>/dev/null || true
    fi
    if command -v termux-wake-unlock >/dev/null 2>&1; then
        termux-wake-unlock 2>/dev/null || true
    fi
    echo "[+] Shutdown complete."
    exit 0
}

trap cleanup INT TERM EXIT

# Start DeltaPing Express backend in the background
echo "[*] Starting DeltaPing backend on http://${HOST}:${PORT}..."
(
    cd ./backend
    PORT="$PORT" node server.js
) > "$LOG_FILE" 2>&1 &
SERVER_PID=$!
echo "$SERVER_PID" > "$PID_FILE"

# Wait for backend health endpoint
echo "[*] Waiting for backend healthcheck..."
MAX_WAIT=30
ELAPSED=0
SERVER_READY=false

while [ $ELAPSED -lt $MAX_WAIT ]; do
    if curl -s "http://${HOST}:${PORT}/api/health" >/dev/null 2>&1; then
        SERVER_READY=true
        break
    fi
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        echo "[!] Error: DeltaPing backend failed to start! Check log output below:"
        echo "----------------- deltaping-backend.log -----------------"
        tail -n 30 "$LOG_FILE"
        echo "---------------------------------------------------------"
        exit 1
    fi
    sleep 1
    ELAPSED=$((ELAPSED + 1))
done

if [ "$SERVER_READY" = true ]; then
    echo "[+] DeltaPing backend is healthy and listening on http://${HOST}:${PORT}"
else
    echo "[!] Warning: Backend healthcheck timed out. Continuing..."
fi

echo ""
echo "============================================================"
echo "          DeltaPing Backend Service is Running!             "
echo "============================================================"
echo "  Local Endpoint:    http://${HOST}:${PORT}"
echo "  Public URL:        https://${PUBLIC_DOMAIN}"
echo "  Health Check:      https://${PUBLIC_DOMAIN}/api/health"
echo "  Google Callback:   https://${PUBLIC_DOMAIN}/auth/google/callback"
echo "============================================================"
echo "  Logs:              tail -f ${LOG_FILE}"
echo "  To Stop:           Press [Ctrl + C]"
echo "============================================================"
echo ""

# Manage Cloudflare Tunnel
if [ "$CF_STARTED_BY_SCRIPT" = true ]; then
    echo "[*] Connecting Cloudflare Tunnel to ${PUBLIC_DOMAIN}..."
    "$CF_BIN" tunnel run --token "$CLOUDFLARE_TUNNEL_TOKEN" &
    CF_PID=$!
    wait "$CF_PID"
else
    echo "[+] Reusing already running tunnel for ${PUBLIC_DOMAIN}."
    echo "[*] DeltaPing backend is active. Keeping process open. Press [Ctrl + C] to stop."
    wait "$SERVER_PID"
fi
