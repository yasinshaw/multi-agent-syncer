#!/usr/bin/env bash
set -e

REPO="https://github.com/yasinshaw/multi-agent-syncer.git"
CENTRAL="$HOME/.agents/skills"
TARGET="$CENTRAL/multi-agent-syncer"

mkdir -p "$CENTRAL"

if [[ -d "$TARGET" ]]; then
  echo "Updating existing installation..."
  cd "$TARGET"
  git pull --ff-only
else
  echo "Installing multi-agent-syncer..."
  git clone "$REPO" "$TARGET"
fi

# Offer to symlink to Claude Code
CLAUDE_LINK="$HOME/.claude/skills/multi-agent-syncer"
if [[ ! -e "$CLAUDE_LINK" ]]; then
  ln -s "$TARGET" "$CLAUDE_LINK"
  echo "Linked to Claude Code: $CLAUDE_LINK"
fi

echo ""
echo "Done! Use /multi-agent-syncer in Claude Code or run the CLI:"
echo "  bash $TARGET/lib/manager.sh status"
echo ""
echo "For the web dashboard:"
echo "  cd $TARGET/web && pnpm install && node server.mjs"
