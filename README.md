# Multi-Agent Syncer

![MIT License](https://img.shields.io/badge/license-MIT-blue) ![Version](https://img.shields.io/badge/version-1.0.0-green) ![Agents](https://img.shields.io/badge/agents-16+-purple)

跨 AI 编程 Agent 平台同步 Skills，从中央仓库一键管理。

一套 Skills 同时服务于 Claude Code、Cursor、Gemini CLI、Codex CLI、Windsurf 等 16+ 个 Agent —— 通过符号链接实现零重复、零副本。

<p align="center">
  <img src="assets/dashboard.png" alt="Multi-Agent Syncer Web Dashboard" width="720">
</p>

## 工作原理

```
~/.agents/skills/           ← 中央仓库（唯一数据源）
  ├── tavily-search/        ← 每个 Skill 是一个含 SKILL.md 的目录
  ├── hookify/
  └── multi-agent-syncer/   ← 本工具

~/.claude/skills/           ← Claude Code 读取此目录
  ├── tavily-search → ~/.agents/skills/tavily-search    (符号链接)
  └── hookify → ~/.agents/skills/hookify                (符号链接)

~/.cursor/skills/           ← Cursor 读取此目录
  ├── tavily-search → ~/.agents/skills/tavily-search    (符号链接)
  └── hookify → ~/.agents/skills/hookify                (符号链接)
```

同步 = 创建/删除符号链接。中央仓库始终是唯一数据源。

## 支持的 Agent（16 个）

| Agent | 用户级目录 | 项目级目录 |
|-------|-----------|-----------|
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
| WorkBuddy | `~/.workbuddy/skills-marketplace/skills/` | _(不支持)_ |

## 安装

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/yasinshaw/multi-agent-syncer/main/install.sh)
```

或手动安装：

```bash
git clone https://github.com/yasinshaw/multi-agent-syncer ~/.agents/skills/multi-agent-syncer
ln -s ~/.agents/skills/multi-agent-syncer ~/.claude/skills/multi-agent-syncer
```

## CLI 使用

```bash
MANAGER="$HOME/.agents/skills/multi-agent-syncer/lib/manager.sh"

# 列出所有 Skills
bash $MANAGER list

# 查看所有 Agent 的同步状态
bash $MANAGER status

# 同步指定 Skills 到指定 Agent
bash $MANAGER sync --skills tavily-search,hookify --to claude,cursor,gemini

# 取消同步
bash $MANAGER unsync --skills tavily-search --from cursor

# 检测已安装的 Agent
bash $MANAGER detect

# 项目级同步
bash $MANAGER sync --skills my-skill --to claude --level project --project /path/to/project
```

状态标识：`✓` 已同步 · `~` 外部链接 · `●` 本地副本 · `○` 未安装

## Web Dashboard

浏览器可视化管理界面。

```bash
# 首次使用需安装依赖
cd ~/.agents/skills/multi-agent-syncer/web && pnpm install

# 启动（自动使用当前项目目录）
node ~/.agents/skills/multi-agent-syncer/web/server.mjs --project "$PWD"
```

打开 `http://localhost:3457`，按 `Ctrl+C` 停止。

功能：
- 同步矩阵视图（Skills × Agents）
- 点击切换单个同步状态
- 批量同步/取消同步
- 搜索和筛选 Skills
- 用户级和项目级视图切换
- 自动检测项目路径，支持手动选择

## 作为 Claude Code Skill 使用

安装后在 Claude Code 中通过 `/multi-agent-syncer` 调用：

- "sync tavily-search to cursor and gemini"
- "show sync status"
- "open dashboard"
- "check which agents are installed"

## License

[MIT](LICENSE)
