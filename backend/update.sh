#!/bin/bash
# ==============================================================================
# DeltaPing Backend - GitHub Force Update Script
# Force pulls latest updates from GitHub while preserving configs, logs & modules
# ==============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "=========================================================="
echo "        DeltaPing Backend - GitHub Force Update           "
echo "=========================================================="

# Locate git repository root (either current dir or parent monorepo root)
if [ -d ".git" ]; then
    REPO_ROOT="$SCRIPT_DIR"
elif [ -d "../.git" ]; then
    REPO_ROOT="$(cd .. && pwd)"
else
    echo "[!] Error: No git repository found in '.' or '..'."
    echo "    Please clone your GitHub repository first:"
    echo "    git clone https://github.com/dhruv-itwala/DeltaPing.git"
    exit 1
fi

cd "$REPO_ROOT"

# Fetch all changes from remote
echo "[*] Fetching updates from origin..."
git fetch --all --prune

# Detect current branch reliably
CURRENT_BRANCH=$(git branch --show-current 2>/dev/null || true)
if [ -z "$CURRENT_BRANCH" ] || [ "$CURRENT_BRANCH" = "HEAD" ]; then
    CURRENT_BRANCH=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null | sed 's@^origin/@@' || true)
fi
if [ -z "$CURRENT_BRANCH" ]; then
    CURRENT_BRANCH="main"
fi

CURRENT_BRANCH=$(echo "$CURRENT_BRANCH" | tr -d '\r' | head -n 1 | awk '{print $1}')

echo "[*] Target branch: $CURRENT_BRANCH"
echo "[*] Syncing repository cleanly to origin/$CURRENT_BRANCH..."

git checkout -B "$CURRENT_BRANCH" "origin/$CURRENT_BRANCH" 2>/dev/null || git reset --hard "origin/$CURRENT_BRANCH"

# Clean untracked clutter while protecting all env configs, logs, pids, and node_modules
echo "[*] Protecting env configs, logs, and node_modules..."
git clean -fd \
    -e "*.env" \
    -e "*.log" \
    -e "*.pid" \
    -e "backend/node_modules/" \
    -e "frontend/node_modules/" \
    -e "admin/node_modules/" \
    -e "cloudflared" \
    -e "backend/cloudflared"

# Refresh backend dependencies inside backend/
cd "$SCRIPT_DIR"
if command -v npm >/dev/null 2>&1; then
    echo "[*] Updating backend npm dependencies..."
    npm install --omit=dev --no-bin-links
fi

chmod +x install.sh start.sh update.sh 2>/dev/null || true

echo ""
echo "=========================================================="
echo "  [+] Successfully updated to the latest GitHub version!  "
echo "=========================================================="
git -C "$REPO_ROOT" log -1 --format="  Latest Commit: %h - %s (%cr)"
echo "=========================================================="
echo "To restart the backend server, run:"
echo "    bash start.sh"
echo "=========================================================="
