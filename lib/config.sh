#!/usr/bin/env bash
# Skills Manager - Agent Configuration (bash 3.2 compatible)

CENTRAL_REPO="$HOME/.agents/skills"

ALL_AGENTS="claude cursor gemini codex trae trae-cn windsurf amp augment copilot aider opencode kiro qoder hermes workbuddy"

agent_user_dir() {
  case "$1" in
    claude)    echo "$HOME/.claude/skills" ;;
    cursor)    echo "$HOME/.cursor/skills" ;;
    gemini)    echo "$HOME/.gemini/skills" ;;
    codex)     echo "$HOME/.agents/skills" ;;
    trae)      echo "$HOME/.trae/skills" ;;
    trae-cn)   echo "$HOME/.trae-cn/skills" ;;
    windsurf)  echo "$HOME/.windsurf/skills" ;;
    amp)       echo "$HOME/.amp/skills" ;;
    augment)   echo "$HOME/.augment/skills" ;;
    copilot)   echo "$HOME/.copilot/skills" ;;
    aider)     echo "$HOME/.aider/skills" ;;
    opencode)  echo "$HOME/.opencode/skills" ;;
    kiro)      echo "$HOME/.kiro/skills" ;;
    qoder)     echo "$HOME/.qoder/skills" ;;
    hermes)    echo "$HOME/.hermes/skills" ;;
    workbuddy) echo "$HOME/.workbuddy/skills-marketplace/skills" ;;
    *)         echo "$HOME/.$1/skills" ;;
  esac
}

agent_project_dir() {
  case "$1" in
    claude)    echo ".claude/skills" ;;
    cursor)    echo ".cursor/skills" ;;
    gemini)    echo ".gemini/skills" ;;
    codex)     echo ".agents/skills" ;;
    trae)      echo ".trae/skills" ;;
    trae-cn)   echo ".trae-cn/skills" ;;
    windsurf)  echo ".windsurf/skills" ;;
    amp)       echo ".amp/skills" ;;
    augment)   echo ".augment/skills" ;;
    copilot)   echo ".copilot/skills" ;;
    aider)     echo ".aider/skills" ;;
    opencode)  echo ".opencode/skills" ;;
    kiro)      echo ".kiro/skills" ;;
    qoder)     echo ".qoder/skills" ;;
    hermes)    echo ".hermes/skills" ;;
    *)         echo ".claude/skills" ;;
  esac
}
