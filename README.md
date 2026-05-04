# Multi-Agent Syncer

Sync skills across AI coding agent platforms from a central repository.

Use one set of skills across Claude Code, Cursor, Gemini CLI, Codex CLI, Windsurf, and 10+ other agents — via symlink. No duplication, no stale copies.

## How It Works

```
~/.agents/skills/           ← Central repository (source of truth)
  ├── tavily-search/        ← Each skill is a directory with a SKILL.md
  ├── hookify/
  └── multi-agent-syncer/   ← This tool

~/.claude/skills/           ← Claude Code reads from here
  ├── tavily-search → ~/.agents/skills/tavily-search    (symlink)
  └── hookify → ~/.agents/skills/hookify                (symlink)

~/.cursor/skills/           ← Cursor reads from here
  ├── tavily-search → ~/.agents/skills/tavily-search    (symlink)
  └── hookify → ~/.agents/skills/hookify                (symlink)
```

Syncing = creating/removing symlinks. The central repo is always the single source of truth.

## Supported Agents (16)

| Agent | User Directory | Project Directory |
|-------|---------------|-------------------|
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| Cursor | `~/.cursor/skills/` | `.cursor/skills/` |
| Gemini CLI | `~/.gemini/skills/` | `.gemini/skills/` |
| Codex CLI | `~/.agents/skills/` | `.agents/skills/` |
| Trae | `~/.trae/skills/` | `.trae/skills/` |
| Trae CN | `~/.trae-cn/skills/` | `.trae-cn/skills/` |
| Windsurf | `~/.windsurf/skills/` | `.windsurf/skills/` |
| Amp | `~/.amp/skills/` | `.amp/skills/` |
| Augment | `~/.augment/skills/` | `.augment/skills/` |
| Copilot | `~/.copilot/skills/` | `.copilot/skills/` |
| Aider | `~/.aider/skills/` | `.aider/skills/` |
| OpenCode | `~/.opencode/skills/` | `.opencode/skills/` |
| Kiro | `~/.kiro/skills/` | `.kiro/skills/` |
| Qoder | `~/.qoder/skills/` | `.qoder/skills/` |
| Hermes | `~/.hermes/skills/` | `.hermes/skills/` |
| WorkBuddy | `~/.workbuddy/skills-marketplace/skills/` | _(not supported)_ |

## Installation

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/yasinshaw/multi-agent-syncer/main/install.sh)
```

Or manually:

```bash
git clone https://github.com/yasinshaw/multi-agent-syncer ~/.agents/skills/multi-agent-syncer
ln -s ~/.agents/skills/multi-agent-syncer ~/.claude/skills/multi-agent-syncer
```

## CLI Usage

```bash
MANAGER="$HOME/.agents/skills/multi-agent-syncer/lib/manager.sh"

# List all skills
bash $MANAGER list

# Check sync status across all agents
bash $MANAGER status

# Sync specific skills to specific agents
bash $MANAGER sync --skills tavily-search,hookify --to claude,cursor,gemini

# Unsync
bash $MANAGER unsync --skills tavily-search --from cursor

# Detect which agents are installed
bash $MANAGER detect

# Project-level sync
bash $MANAGER sync --skills my-skill --to claude --level project --project /path/to/project
```

Status output: `✓` synced · `~` linked (external) · `●` copy · `○` missing

## Web Dashboard

A browser-based UI for visual skill management.

```bash
cd ~/.agents/skills/multi-agent-syncer/web
pnpm install
node server.mjs
```

Open `http://localhost:3457`.

Features:
- Sync matrix view (skills x agents)
- Click to toggle individual sync status
- Bulk sync/unsync with selection
- Search and filter skills
- Global and project-level views
- Project path auto-detection

## Use as a Claude Code Skill

After installation, invoke via `/multi-agent-syncer` in Claude Code:

- "sync tavily-search to cursor and gemini"
- "show sync status"
- "open dashboard"
- "check which agents are installed"

## License

[MIT](LICENSE)
