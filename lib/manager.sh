#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/config.sh"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

ensure_central_repo() {
  if [[ ! -d "$CENTRAL_REPO" ]]; then
    mkdir -p "$CENTRAL_REPO"
    echo -e "${GREEN}Created central repository: $CENTRAL_REPO${NC}"
  fi
}

resolve_agent_dir() {
  local agent="$1"
  local level="$2"
  local project_path="$3"

  if [[ "$level" == "user" ]]; then
    agent_user_dir "$agent"
  else
    echo "$project_path/$(agent_project_dir "$agent")"
  fi
}

detect_agents() {
  local level="${1:-user}"
  local project_path="${2:-.}"

  for agent in $ALL_AGENTS; do
    if [[ "$level" == "user" ]]; then
      local dir
      dir="$(agent_user_dir "$agent")"
      local parent_dir
      parent_dir="$(dirname "$dir")"
      [[ -d "$parent_dir" ]] && echo "$agent"
    else
      local pdir="$project_path/$(agent_project_dir "$agent")"
      local parent_dir
      parent_dir="$(dirname "$pdir")"
      [[ -d "$parent_dir" ]] && echo "$agent"
    fi
  done | sort
}

list_skills() {
  local agent="${1:-}"
  local level="${2:-user}"
  local project_path="${3:-.}"

  ensure_central_repo

  local target_dir="$CENTRAL_REPO"
  if [[ -n "$agent" ]]; then
    target_dir="$(resolve_agent_dir "$agent" "$level" "$project_path")"
  fi

  if [[ ! -d "$target_dir" ]]; then
    echo -e "${YELLOW}Directory not found: $target_dir${NC}"
    return 1
  fi

  local found=0
  for skill_dir in "$target_dir"/*/; do
    [[ -d "$skill_dir" ]] || continue
    local name
    name="$(basename "$skill_dir")"

    if [[ "$target_dir" != "$CENTRAL_REPO" ]]; then
      if [[ -L "$skill_dir" ]]; then
        local target
        target="$(readlink "$skill_dir")"
        echo -e "${CYAN}$name${NC} → $target"
      else
        echo "$name (local copy)"
      fi
    else
      echo "$name"
    fi
    found=$((found + 1))
  done

  [[ $found -eq 0 ]] && echo -e "${YELLOW}No skills found${NC}"
}

get_status() {
  local level="${1:-user}"
  local project_path="${2:-.}"

  ensure_central_repo

  local skills=""
  for skill_dir in "$CENTRAL_REPO"/*/; do
    [[ -d "$skill_dir" ]] || continue
    skills="$skills $(basename "$skill_dir")"
  done

  [[ -z "$skills" ]] && { echo "No skills in central repository"; return 0; }

  local detected_agents
  detected_agents="$(detect_agents "$level" "$project_path")"
  [[ -z "$detected_agents" ]] && { echo "No agents detected"; return 0; }

  printf "%-25s" "SKILL"
  for a in $detected_agents; do
    printf "%-15s" "$a"
  done
  echo
  printf '%.0s-' $(seq 1 80)
  echo

  for skill in $skills; do
    printf "%-25s" "$skill"
    for a in $detected_agents; do
      local agent_dir
      agent_dir="$(resolve_agent_dir "$a" "$level" "$project_path")"
      local link="$agent_dir/$skill"

      if [[ -L "$link" ]]; then
        local real
        real="$(cd "$(dirname "$link")" && cd "$(readlink "$link")" && pwd)"
        if [[ "$real" == "$CENTRAL_REPO/$skill" ]]; then
          printf "%-15s" "✓"
        else
          printf "%-15s" "~"
        fi
      elif [[ -d "$link" ]]; then
        printf "%-15s" "●"
      else
        printf "%-15s" "○"
      fi
    done
    echo
  done

  echo ""
  echo "✓ synced  ~ linked(external)  ● copy  ○ missing"
}

sync_skills() {
  local level="user"
  local project_path="."
  local skill_list=""
  local agent_list=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --skills)  skill_list="$2"; shift 2 ;;
      --to)      agent_list="$2"; shift 2 ;;
      --level)   level="$2"; shift 2 ;;
      --project) project_path="$2"; shift 2 ;;
      *) shift ;;
    esac
  done

  [[ -z "$skill_list" ]] && { echo -e "${RED}Error: specify --skills <s1,s2>${NC}"; return 1; }
  [[ -z "$agent_list" ]] && { echo -e "${RED}Error: specify --to <a1,a2>${NC}"; return 1; }

  ensure_central_repo
  local synced=0 skipped=0 failed=0

  IFS=',' read -ra skills <<< "$skill_list"
  IFS=',' read -ra agents <<< "$agent_list"

  for skill in "${skills[@]}"; do
    local src="$CENTRAL_REPO/$skill"
    if [[ ! -d "$src" ]]; then
      echo -e "${RED}Not found: $skill${NC}"
      failed=$((failed + 1))
      continue
    fi

    for agent in "${agents[@]}"; do
      local agent_dir
      agent_dir="$(resolve_agent_dir "$agent" "$level" "$project_path")"
      mkdir -p "$agent_dir"
      local link="$agent_dir/$skill"

      if [[ -L "$link" ]]; then
        echo -e "${YELLOW}Skip (exists): $skill → $agent${NC}"
        skipped=$((skipped + 1))
        continue
      fi
      if [[ -e "$link" ]]; then
        echo -e "${RED}Conflict (not symlink): $skill in $agent${NC}"
        failed=$((failed + 1))
        continue
      fi

      if ln -s "$src" "$link" 2>/dev/null; then
        echo -e "${GREEN}Synced: $skill → $agent${NC}"
        synced=$((synced + 1))
      else
        echo -e "${RED}Failed: $skill → $agent${NC}"
        failed=$((failed + 1))
      fi
    done
  done

  echo ""
  echo "Done: $synced synced, $skipped skipped, $failed failed"
}

unsync_skills() {
  local level="user"
  local project_path="."
  local skill_list=""
  local agent_list=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --skills)  skill_list="$2"; shift 2 ;;
      --from)    agent_list="$2"; shift 2 ;;
      --level)   level="$2"; shift 2 ;;
      --project) project_path="$2"; shift 2 ;;
      *) shift ;;
    esac
  done

  [[ -z "$skill_list" ]] && { echo -e "${RED}Error: specify --skills <s1,s2>${NC}"; return 1; }
  [[ -z "$agent_list" ]] && { echo -e "${RED}Error: specify --from <a1,a2>${NC}"; return 1; }

  IFS=',' read -ra skills <<< "$skill_list"
  IFS=',' read -ra agents <<< "$agent_list"

  for skill in "${skills[@]}"; do
    for agent in "${agents[@]}"; do
      local agent_dir
      agent_dir="$(resolve_agent_dir "$agent" "$level" "$project_path")"
      local link="$agent_dir/$skill"

      if [[ -L "$link" ]]; then
        rm "$link"
        echo -e "${GREEN}Unsynced: $skill ← $agent${NC}"
      elif [[ -e "$link" ]]; then
        echo -e "${RED}Not a symlink, skip: $skill in $agent${NC}"
      else
        echo -e "${YELLOW}Not synced: $skill in $agent${NC}"
      fi
    done
  done
}

case "${1:-help}" in
  list)   list_skills "${2:-}" "${3:-user}" "${4:-.}" ;;
  status) get_status "${2:-user}" "${3:-.}" ;;
  sync)   sync_skills "${@:2}" ;;
  unsync) unsync_skills "${@:2}" ;;
  detect) detect_agents "${2:-user}" "${3:-.}" ;;
  help|--help|-h)
    echo -e "${CYAN}Skills Manager${NC} — Sync skills across AI coding agents"
    echo ""
    echo "Central repo: $CENTRAL_REPO"
    echo ""
    echo "Commands:"
    echo "  list   [--agent <name>] [--level user|project] [--project <path>]"
    echo "  status [--level user|project] [--project <path>]"
    echo "  sync   --skills <s1,s2> --to <a1,a2> [--level user|project] [--project <path>]"
    echo "  unsync --skills <s1,s2> --from <a1,a2> [--level user|project] [--project <path>]"
    echo "  detect [--level user|project] [--project <path>]"
    ;;
  *)
    echo -e "${RED}Unknown command: $1${NC}"
    exit 1
    ;;
esac
