#!/bin/bash
# ==============================================================================
# DeltaPing - GitHub Force Update Script
# Force pulls latest updates from GitHub while preserving configs, logs & modules
# ==============================================================================

set -e

cd "$(dirname "$0")"

echo "=========================================================="
echo "          DeltaPing - GitHub Force Update                 "
echo "=========================================================="

# 1. Verify git repository status
if [ ! -d ".git" ]; then
    echo "[!] Error: Current directory is not a git repository."
    echo "    Please clone your GitHub repository first:"
    echo "    git clone <your-github-repo-url>"
    exit 1
fi

# 2. Fetch all changes from remote
echo "[*] Fetching all updates from remote origin..."
git fetch --all --prune

# 3. Detect current branch reliably
CURRENT_BRANCH=$(git branch --show-current 2>/dev/null || true)
if [ -z "$CURRENT_BRANCH" ] || [ "$CURRENT_BRANCH" = "HEAD" ]; then
    CURRENT_BRANCH=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null | sed 's@^origin/@@' || true)
fi
if [ -z "$CURRENT_BRANCH" ]; then
    CURRENT_BRANCH="main"
fi

CURRENT_BRANCH=$(echo "$CURRENT_BRANCH" | tr -d '\r' | head -n 1 | awk '{print $1}')

echo "[*] Target branch: $CURRENT_BRANCH"
echo "[*] Discarding local differences and syncing to origin/$CURRENT_BRANCH..."

# 4. Force reset local branch to match remote
git checkout -B "$CURRENT_BRANCH" "origin/$CURRENT_BRANCH" 2>/dev/null || git reset --hard "origin/$CURRENT_BRANCH"

# 5. Clean untracked files safely (excluding env configs, logs, pids, node_modules, cloudflared)
echo "[*] Cleaning untracked clutter while protecting configs and dependencies..."
git clean -fd \
    -e "*.env" \
    -e "*.log" \
    -e "*.pid" \
    -e "backend/node_modules/" \
    -e "frontend/node_modules/" \
    -e "admin/node_modules/" \
    -e "cloudflared"

# 6. Refresh backend npm packages (--no-bin-links avoids symlink EACCES on Android shared storage)
if [ -d "./backend" ] && command -v npm >/dev/null 2>&1; then
    echo "[*] Updating backend npm dependencies..."
    npm --prefix ./backend install --omit=dev --no-bin-links
fi

# 7. Ensure shell scripts retain executable permissions
chmod +x install.sh start.sh update.sh 2>/dev/null || true

echo ""
echo "=========================================================="
echo "  [+] Successfully updated to the latest GitHub version!  "
echo "=========================================================="
git log -1 --format="  Latest Commit: %h - %s (%cr)"
echo "=========================================================="
echo "To restart the server with new changes, run:"
echo "    ./start.sh"
echo "=========================================================="
