#!/bin/bash
# ==============================================================================
# DeltaPing Backend - Android Termux Start & Auto-Recovery Script
# Runs Express backend with crash auto-restart + Cloudflare Tunnel
# ==============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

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
SUPERVISOR_PID_FILE="./deltaping-supervisor.pid"
LOG_FILE="./deltaping-backend.log"

# Enable Android wake lock in Termux to prevent CPU sleep
if command -v termux-wake-lock >/dev/null 2>&1; then
    termux-wake-lock
fi

# Verify Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "[!] Error: Node.js is not installed. Run 'bash install.sh' first."
    exit 1
fi

# Verify backend dependencies (--no-bin-links prevents symlink EACCES on Android shared storage)
if [ ! -d "./node_modules/express" ]; then
    echo "[*] Backend dependencies missing or incomplete. Installing..."
    npm install --omit=dev --no-bin-links
fi

# Verify backend .env exists
if [ ! -f "./.env" ]; then
    echo "[!] Warning: backend/.env not found!"
    if [ -f "./.env.example" ]; then
        cp ./.env.example ./.env
        echo "    Created backend/.env from template. Please fill your credentials."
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
    echo "    Please run 'bash install.sh' first to install cloudflared."
    exit 1
fi

# Stop any previous supervisor / node instance cleanly
for pf in "$SUPERVISOR_PID_FILE" "$PID_FILE"; do
    if [ -f "$pf" ]; then
        OLD_PID=$(cat "$pf" 2>/dev/null || true)
        if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
            echo "[*] Stopping previous DeltaPing process (PID $OLD_PID)..."
            kill "$OLD_PID" 2>/dev/null || true
            sleep 1
        fi
        rm -f "$pf"
    fi
done

# Check if cloudflared is ALREADY running (e.g., serving MiniModel or other apps)
CF_STARTED_BY_SCRIPT=false
if pgrep -f "cloudflared tunnel" >/dev/null 2>&1; then
    echo "[+] cloudflared is already running on this device! Reusing existing tunnel connection."
else
    if [ -z "$CLOUDFLARE_TUNNEL_TOKEN" ] || [ "$CLOUDFLARE_TUNNEL_TOKEN" = "your_cloudflare_tunnel_token_here" ]; then
        echo "[!] Error: CLOUDFLARE_TUNNEL_TOKEN is not configured in backend/config.env."
        echo "    Set CLOUDFLARE_TUNNEL_TOKEN inside backend/config.env and run 'bash start.sh' again."
        exit 1
    fi
    echo "[*] cloudflared is not running. This script will launch it."
    CF_STARTED_BY_SCRIPT=true
fi

STOPPING=false

cleanup() {
    STOPPING=true
    echo ""
    echo "[*] Shutting down DeltaPing backend & supervisor..."
    if [ -f "$SUPERVISOR_PID_FILE" ]; then
        SUP_PID=$(cat "$SUPERVISOR_PID_FILE" 2>/dev/null || true)
        if [ -n "$SUP_PID" ] && kill -0 "$SUP_PID" 2>/dev/null; then
            kill "$SUP_PID" 2>/dev/null || true
        fi
        rm -f "$SUPERVISOR_PID_FILE"
    fi
    if [ -f "$PID_FILE" ]; then
        NODE_PID=$(cat "$PID_FILE" 2>/dev/null || true)
        if [ -n "$NODE_PID" ] && kill -0 "$NODE_PID" 2>/dev/null; then
            kill "$NODE_PID" 2>/dev/null || true
        fi
        rm -f "$PID_FILE"
    fi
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

# Auto-restart supervisor loop for Node.js backend
run_backend_supervisor() {
    local backoff=3
    while true; do
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] [Supervisor] Launching DeltaPing backend..." >> "$LOG_FILE"
        PORT="$PORT" node server.js >> "$LOG_FILE" 2>&1 &
        local child_pid=$!
        echo "$child_pid" > "$PID_FILE"

        local started_at
        started_at=$(date +%s)

        set +e
        wait "$child_pid"
        local exit_code=$?
        set -e

        local ran_seconds=$(( $(date +%s) - started_at ))
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] [Supervisor] Backend exited (code=$exit_code, uptime=${ran_seconds}s). Restarting in ${backoff}s..." >> "$LOG_FILE"

        # Reset backoff if server ran healthy for more than 60s
        if [ "$ran_seconds" -ge 60 ]; then
            backoff=3
        else
            backoff=$(( backoff < 30 ? backoff * 2 : 30 ))
        fi
        sleep "$backoff"
    done
}

echo "[*] Starting DeltaPing backend with auto-restart supervisor on http://${HOST}:${PORT}..."
run_backend_supervisor &
SUPERVISOR_PID=$!
echo "$SUPERVISOR_PID" > "$SUPERVISOR_PID_FILE"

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
    if ! kill -0 "$SUPERVISOR_PID" 2>/dev/null; then
        echo "[!] Error: Supervisor exited unexpectedly! Check log output below:"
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
echo "     DeltaPing Backend Service is Running (Auto-Restart)    "
echo "============================================================"
echo "  Local Endpoint:    http://${HOST}:${PORT}"
echo "  Public URL:        https://${PUBLIC_DOMAIN}"
echo "  Health Check:      https://${PUBLIC_DOMAIN}/api/health"
echo "  Google Callback:   https://${PUBLIC_DOMAIN}/auth/google/callback"
echo "============================================================"
echo "  Logs:              tail -f backend/${LOG_FILE#./}"
echo "  To Stop:           Press [Ctrl + C]"
echo "============================================================"
echo ""

# Manage Cloudflare Tunnel (with auto-reconnect if launched by this script)
if [ "$CF_STARTED_BY_SCRIPT" = true ]; then
    while [ "$STOPPING" = false ]; do
        echo "[*] Connecting Cloudflare Tunnel to ${PUBLIC_DOMAIN}..."
        set +e
        "$CF_BIN" tunnel run --token "$CLOUDFLARE_TUNNEL_TOKEN" &
        CF_PID=$!
        wait "$CF_PID"
        set -e
        echo "[!] cloudflared exited. Reconnecting in 5s..."
        sleep 5
    done
else
    echo "[+] Reusing already running tunnel for ${PUBLIC_DOMAIN}."
    echo "[*] DeltaPing backend is active with crash auto-recovery. Press [Ctrl + C] to stop."
    wait "$SUPERVISOR_PID"
fi
