#!/bin/bash
# ==============================================================================
# DeltaPing - Android Termux Installation Script
# Installs: git, curl, nodejs, cloudflared, and backend npm dependencies
# ==============================================================================


set -e

cd "$(dirname "$0")"

echo "=========================================================="
echo "      DeltaPing - Android Termux Installation Script      "
echo "=========================================================="

# 1. Environment Detection & Wake-lock
IS_TERMUX=false
if [ -d "/data/data/com.termux" ] || [ -n "$TERMUX_VERSION" ]; then
    IS_TERMUX=true
    echo "[+] Running inside Android Termux environment."
    if command -v termux-wake-lock >/dev/null 2>&1; then
        termux-wake-lock
        echo "[+] Termux wake-lock activated."
    fi
else
    echo "[!] Non-Termux Linux environment detected."
fi

# 2. Update & Install Core Packages (Node.js, Git, Curl)
echo ""
echo "[*] Step 1: Installing system dependencies (git, curl, nodejs)..."
if $IS_TERMUX; then
    pkg update -y && pkg upgrade -y
    pkg install -y git curl wget tar
    if ! command -v node >/dev/null 2>&1; then
        pkg install -y nodejs-lts || pkg install -y nodejs
    fi
else
    if command -v apt-get >/dev/null 2>&1; then
        sudo apt-get update -y
        sudo apt-get install -y git curl wget tar
        if ! command -v node >/dev/null 2>&1; then
            sudo apt-get install -y nodejs npm
        fi
    fi
fi

echo "[+] Node.js version: $(node -v 2>/dev/null || echo 'not found')"
echo "[+] npm version:     $(npm -v 2>/dev/null || echo 'not found')"

# 3. Install Cloudflared
echo ""
echo "[*] Step 2: Installing Cloudflared..."
if command -v cloudflared >/dev/null 2>&1; then
    echo "[+] cloudflared is already installed: $(cloudflared --version 2>&1 | head -n 1)"
else
    INSTALLED_CF=false

    if $IS_TERMUX; then
        echo "[*] Attempting to install cloudflared via pkg..."
        if pkg install -y cloudflared; then
            INSTALLED_CF=true
        else
            echo "[!] Trying through Termux User Repository (tur-repo)..."
            pkg install -y tur-repo 2>/dev/null || true
            if pkg install -y cloudflared; then
                INSTALLED_CF=true
            fi
        fi
    fi

    if [ "$INSTALLED_CF" = false ]; then
        echo "[*] Attempting install via community installer script..."
        if curl -fsSL https://raw.githubusercontent.com/Luzefiru/cloudflared-termux-install-script/refs/heads/main/install-cloudflared.sh -o /tmp/install-cf.sh 2>/dev/null; then
            chmod +x /tmp/install-cf.sh
            bash /tmp/install-cf.sh 2>/dev/null || true
            rm -f /tmp/install-cf.sh
        fi
    fi

    if ! command -v cloudflared >/dev/null 2>&1; then
        echo "[*] Downloading official cloudflared binary..."
        ARCH=$(dpkg --print-architecture 2>/dev/null || uname -m)
        case "$ARCH" in
            aarch64|arm64) CF_ARCH="arm64" ;;
            armv7l|armhf|arm) CF_ARCH="arm" ;;
            x86_64|amd64) CF_ARCH="amd64" ;;
            *) CF_ARCH="arm64" ;;
        esac

        TARGET_BIN="$PREFIX/bin/cloudflared"
        if [ ! -d "$PREFIX/bin" ]; then
            TARGET_BIN="./cloudflared"
        fi

        curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${CF_ARCH}" -o "$TARGET_BIN"
        chmod +x "$TARGET_BIN"

        if command -v termux-elf-cleaner >/dev/null 2>&1; then
            termux-elf-cleaner "$TARGET_BIN" 2>/dev/null || true
        fi
    fi

    if command -v cloudflared >/dev/null 2>&1 || [ -f "./cloudflared" ]; then
        echo "[+] cloudflared installed successfully."
    else
        echo "[!] Warning: cloudflared installation encountered an issue."
    fi
fi

# 4. Install Backend Dependencies (--no-bin-links prevents symlink EACCES on /storage/emulated/0)
echo ""
echo "[*] Step 3: Installing DeltaPing backend dependencies..."
npm --prefix ./backend install --omit=dev --no-bin-links

# 5. Setup Configuration Templates if missing
echo ""
echo "[*] Step 4: Checking configuration files..."
if [ ! -f "./config.env" ] && [ -f "./config.env.example" ]; then
    cp ./config.env.example ./config.env
    echo "[!] Created ./config.env from template. Add your CLOUDFLARE_TUNNEL_TOKEN inside ./config.env."
fi

if [ ! -f "./backend/.env" ] && [ -f "./backend/.env.example" ]; then
    cp ./backend/.env.example ./backend/.env
    echo "[!] Created ./backend/.env from template. Configure MONGO_URI, Google OAuth, Admin credentials, and RESEND_API_KEY."
fi

# 6. Ensure executable permissions
chmod +x install.sh start.sh update.sh 2>/dev/null || true

echo ""
echo "=========================================================="
echo "          Installation Completed Successfully!           "
echo "=========================================================="
echo " Next steps:"
echo "   1. Verify ./config.env (Cloudflare Tunnel token & domain)"
echo "   2. Verify ./backend/.env (MongoDB, Google OAuth, Resend, Admin)"
echo "   3. Start server & tunnel with:"
echo "        ./start.sh"
echo "=========================================================="
