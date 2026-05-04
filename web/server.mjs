import express from 'express'
import fs from 'fs/promises'
import fsSync from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import os from 'os'
import { execSync } from 'child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const HOME = os.homedir()
const CENTRAL_REPO = path.join(HOME, '.agents', 'skills')
const app = express()
const PORT = process.env.PORT || 3457
const projectIdx = process.argv.indexOf('--project')
function resolveDefaultProject() {
  if (projectIdx !== -1) return process.argv[projectIdx + 1]
  const cwd = process.cwd()
  if (cwd === HOME || cwd === __dirname || cwd === CENTRAL_REPO) return ''
  return cwd
}
const DEFAULT_PROJECT = resolveDefaultProject()

app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))
const METADATA_FILE = path.join(CENTRAL_REPO, '.metadata.json')

let metadataCache = null
let metadataMtime = 0

async function loadMetadata() {
  try {
    const stat = await fs.stat(METADATA_FILE)
    if (stat.mtimeMs !== metadataMtime) {
      metadataMtime = stat.mtimeMs
      const raw = await fs.readFile(METADATA_FILE, 'utf-8')
      metadataCache = JSON.parse(raw)
    }
  } catch {
    metadataCache = {}
  }
  return metadataCache
}

const USER_LEVEL_AGENTS = {
  claude: path.join(HOME, '.claude', 'skills'),
  cursor: path.join(HOME, '.cursor', 'skills'),
  gemini: path.join(HOME, '.gemini', 'skills'),
  codex: CENTRAL_REPO,
  trae: path.join(HOME, '.trae', 'skills'),
  'trae-cn': path.join(HOME, '.trae-cn', 'skills'),
  windsurf: path.join(HOME, '.windsurf', 'skills'),
  amp: path.join(HOME, '.amp', 'skills'),
  augment: path.join(HOME, '.augment', 'skills'),
  copilot: path.join(HOME, '.copilot', 'skills'),
  aider: path.join(HOME, '.aider', 'skills'),
  opencode: path.join(HOME, '.opencode', 'skills'),
  qoder: path.join(HOME, '.qoder', 'skills'),
  hermes: path.join(HOME, '.hermes', 'skills'),
  kiro: path.join(HOME, '.kiro', 'skills'),
  workbuddy: path.join(HOME, '.workbuddy', 'skills-marketplace', 'skills'),
}

const PROJECT_LEVEL_AGENTS = {
  claude: '.claude/skills',
  cursor: '.cursor/skills',
  gemini: '.gemini/skills',
  codex: '.agents/skills',
  trae: '.trae/skills',
  'trae-cn': '.trae-cn/skills',
  kiro: '.kiro/skills',
  workbuddy: '.workbuddy/skills-marketplace/skills',
}

function resolveAgentDir(agent, level, projectPath) {
  if (level === 'user') {
    return USER_LEVEL_AGENTS[agent] || path.join(HOME, `.${agent}`, 'skills')
  }
  return path.join(projectPath, PROJECT_LEVEL_AGENTS[agent] || '.claude/skills')
}

async function detectAgents(level = 'user', projectPath = '') {
  const detected = []
  for (const [agent, userDir] of Object.entries(USER_LEVEL_AGENTS)) {
    if (level === 'project' && !(agent in PROJECT_LEVEL_AGENTS)) continue
    if (level === 'user') {
      const parentDir = path.dirname(userDir)
      try {
        await fs.access(parentDir)
        detected.push(agent)
      } catch {
        // Agent not installed
      }
    } else {
      detected.push(agent)
    }
  }
  return detected.sort()
}

async function listCentralSkills() {
  try {
    await fs.access(CENTRAL_REPO)
  } catch {
    await fs.mkdir(CENTRAL_REPO, { recursive: true })
    return []
  }
  const entries = await fs.readdir(CENTRAL_REPO, { withFileTypes: true })
  return entries
    .filter(e => e.isDirectory())
    .map(e => e.name)
    .sort()
}

async function getSkillStatus(skillName, agent, level, projectPath) {
  if (level === 'user' && agent === 'codex') {
    return { status: 'synced' }
  }

  const agentDir = resolveAgentDir(agent, level, projectPath)
  const linkPath = path.join(agentDir, skillName)

  try {
    const stat = fsSync.lstatSync(linkPath)
    if (stat.isSymbolicLink()) {
      const target = fsSync.readlinkSync(linkPath)
      const resolvedTarget = path.resolve(path.dirname(linkPath), target)
      const isCentral = resolvedTarget === path.join(CENTRAL_REPO, skillName)
      const isProjectLocal = level === 'project' && projectPath
        && resolvedTarget === path.join(projectPath, '.agents', 'skills', skillName)
      return { status: (isCentral || isProjectLocal) ? 'synced' : 'external', target }
    }
    if (stat.isDirectory()) {
      return { status: 'copy' }
    }
    return { status: 'missing' }
  } catch {
    return { status: 'missing' }
  }
}

function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/)
  if (!match) return {}
  const fm = {}
  const lines = match[1].split('\n')
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    const idx = line.indexOf(':')
    if (idx === -1) { i++; continue }
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    // Handle multi-line scalars: > (folded) or | (literal)
    if (val === '>' || val === '|' || val === '') {
      const isLiteral = val === '|'
      const blockLines = []
      i++
      while (i < lines.length && (lines[i].match(/^\s/) && lines[i].trim() !== '')) {
        blockLines.push(lines[i].trim())
        i++
      }
      fm[key] = isLiteral ? blockLines.join('\n') : blockLines.join(' ')
      continue
    }
    // Handle quoted strings that might contain colons
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      fm[key] = val.slice(1, -1)
    } else {
      fm[key] = val
    }
    i++
  }
  return fm
}

async function getSkillInfo(skillName) {
  const skillDir = path.join(CENTRAL_REPO, skillName)
  const override = (await loadMetadata())[skillName]
  const info = { name: skillName, description: '', version: '' }

  if (override?.description) info.description = override.description
  if (override?.version) info.version = override.version

  if (!info.description || !info.version) {
    for (const file of ['SKILL.md', 'skill.md', 'README.md']) {
      try {
        const content = await fs.readFile(path.join(skillDir, file), 'utf-8')
        const fm = parseFrontmatter(content)
        if (!info.description) info.description = fm.description || ''
        if (!info.version) info.version = fm.version || ''
        if (info.description && info.version) break
      } catch {
        // file not found
      }
    }
  }
  return info
}

// GET /api/config
app.get('/api/config', (_req, res) => {
  res.json({
    centralRepo: CENTRAL_REPO,
    defaultProject: DEFAULT_PROJECT,
    homeDir: HOME,
    userLevelAgents: Object.fromEntries(
      Object.entries(USER_LEVEL_AGENTS).map(([k, v]) => [k, v])
    ),
    projectLevelAgents: PROJECT_LEVEL_AGENTS,
  })
})

// GET /api/skills-info?level=user&project=/path
app.get('/api/skills-info', async (req, res) => {
  try {
    const { level = 'user', project = '' } = req.query
    const skills = await listCentralSkills()

    if (level === 'project' && project) {
      const skillSet = new Set(skills)
      const agents = await detectAgents(level, project)
      for (const agent of agents) {
        const agentDir = resolveAgentDir(agent, level, project)
        try {
          const entries = await fs.readdir(agentDir, { withFileTypes: true })
          for (const entry of entries) {
            if (entry.isDirectory() && !skillSet.has(entry.name)) {
              skills.push(entry.name)
              skillSet.add(entry.name)
            }
          }
        } catch { /* agent dir doesn't exist */ }
      }
      skills.sort()
    }

    const info = {}
    for (const skill of skills) {
      info[skill] = await getSkillInfo(skill)
      if (!info[skill].description && level === 'project' && project) {
        for (const agent of await detectAgents(level, project)) {
          const agentDir = resolveAgentDir(agent, level, project)
          const skillFile = path.join(agentDir, skill, 'SKILL.md')
          try {
            const content = await fs.readFile(skillFile, 'utf-8')
            const fm = parseFrontmatter(content)
            if (fm.description) {
              info[skill].description = fm.description
              break
            }
          } catch { /* file not found */ }
        }
      }
    }
    res.json(info)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/status?level=user&project=/path
app.get('/api/status', async (req, res) => {
  try {
    const { level = 'user', project = '' } = req.query
    const skills = await listCentralSkills()
    const agents = await detectAgents(level, project)

    // In project mode, also scan project-local skills not in central repo
    if (level === 'project' && project) {
      const skillSet = new Set(skills)
      for (const agent of agents) {
        const agentDir = resolveAgentDir(agent, level, project)
        try {
          const entries = await fs.readdir(agentDir, { withFileTypes: true })
          for (const entry of entries) {
            if (entry.isDirectory() && !skillSet.has(entry.name)) {
              skills.push(entry.name)
              skillSet.add(entry.name)
            }
          }
        } catch {
          // agent dir doesn't exist
        }
      }
      skills.sort()
    }

    const matrix = {}
    for (const skill of skills) {
      matrix[skill] = {}
      for (const agent of agents) {
        matrix[skill][agent] = await getSkillStatus(skill, agent, level, project)
      }
    }

    res.json({ skills, agents, matrix })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/sync
app.post('/api/sync', async (req, res) => {
  try {
    const { skills, agents, level = 'user', project = '' } = req.body

    if (!skills?.length || !agents?.length) {
      return res.status(400).json({ error: 'skills and agents are required' })
    }

    const results = []

    for (const skill of skills) {
      let src = path.join(CENTRAL_REPO, skill)
      let srcExists = false
      try {
        await fs.access(src)
        srcExists = true
      } catch {
        // Not in central repo
      }

      if (!srcExists && level === 'project' && project) {
        const allAgents = await detectAgents(level, project)
        for (const agent of allAgents) {
          const agentDir = resolveAgentDir(agent, level, project)
          const candidate = path.join(agentDir, skill)
          try {
            const stat = fsSync.lstatSync(candidate)
            if (stat.isDirectory() || (stat.isSymbolicLink() && fsSync.statSync(candidate).isDirectory())) {
              src = fsSync.realpathSync(candidate)
              srcExists = true
              break
            }
          } catch { /* not found */ }
        }
      }

      if (!srcExists) {
        results.push({ skill, agent: '*', ok: false, error: 'not in central repo' })
        continue
      }

      for (const agent of agents) {
        const agentDir = resolveAgentDir(agent, level, project)
        const linkPath = path.join(agentDir, skill)

        try {
          await fs.mkdir(agentDir, { recursive: true })

          try {
            const stat = fsSync.lstatSync(linkPath)
            if (stat.isSymbolicLink()) {
              results.push({ skill, agent, ok: true, action: 'skipped', reason: 'already synced' })
              continue
            }
            if (stat.isDirectory() || stat.isFile()) {
              results.push({ skill, agent, ok: false, error: 'conflict: exists but not symlink' })
              continue
            }
          } catch {
            // Path doesn't exist, proceed
          }

          await fs.symlink(src, linkPath)
          results.push({ skill, agent, ok: true, action: 'synced' })
        } catch (err) {
          results.push({ skill, agent, ok: false, error: err.message })
        }
      }
    }

    res.json({ results })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/sync
app.delete('/api/sync', async (req, res) => {
  try {
    const { skills, agents, level = 'user', project = '' } = req.body

    if (!skills?.length || !agents?.length) {
      return res.status(400).json({ error: 'skills and agents are required' })
    }

    const results = []

    for (const skill of skills) {
      for (const agent of agents) {
        const linkPath = path.join(resolveAgentDir(agent, level, project), skill)

        try {
          await fs.rm(linkPath, { recursive: true, force: true })
          results.push({ skill, agent, ok: true, action: 'removed' })
        } catch (err) {
          results.push({ skill, agent, ok: false, error: err.message })
        }
      }
    }

    res.json({ results })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/projects - scan home directory for projects with agent config dirs
app.get('/api/projects', async (_req, res) => {
  try {
    const AGENT_DIR_MAP = {
      '.claude': 'claude', '.cursor': 'cursor', '.gemini': 'gemini',
      '.agents': 'codex', '.trae': 'trae', '.trae-cn': 'trae-cn',
      '.windsurf': 'windsurf', '.amp': 'amp', '.copilot': 'copilot',
    }
    const skipDirs = new Set(['Library', 'Applications', 'Desktop', 'Documents', 'Downloads',
      'Pictures', 'Music', 'Movies', 'Public', '.Trash', '.local', '.cache',
      'node_modules', '.git', '.next', '.nuxt', 'venv', '.venv', '__pycache__',
      'site-packages', '.claude', '.cursor', '.gemini', '.vscode', '.idea'])
    const projects = new Map()
    const MAX_DEPTH = 3

    function detectProjectAgents(fullPath) {
      const found = []
      for (const [dir, agent] of Object.entries(AGENT_DIR_MAP)) {
        try {
          const stat = fsSync.lstatSync(path.join(fullPath, dir))
          if (stat.isDirectory()) found.push(agent)
        } catch { /* not found */ }
      }
      return found
    }

    async function scanDir(dir, depth) {
      if (depth > MAX_DEPTH) return
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true })
        for (const entry of entries) {
          if (!entry.isDirectory()) continue
          if (entry.name.startsWith('.') || skipDirs.has(entry.name)) continue
          const fullPath = path.join(dir, entry.name)
          const agents = detectProjectAgents(fullPath)
          if (agents.length > 0) {
            projects.set(fullPath, agents)
          } else {
            await scanDir(fullPath, depth + 1)
          }
        }
      } catch { /* permission denied etc */ }
    }

    const homeEntries = await fs.readdir(HOME, { withFileTypes: true })
    for (const entry of homeEntries) {
      if (!entry.isDirectory()) continue
      if (entry.name.startsWith('.') || skipDirs.has(entry.name)) continue
      const dir = path.join(HOME, entry.name)
      const agents = detectProjectAgents(dir)
      if (agents.length > 0) {
        projects.set(dir, agents)
      } else {
        await scanDir(dir, 1)
      }
    }

    const sorted = [...projects.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    res.json({
      projects: sorted.map(([p, a]) => ({ path: p, agents: a })),
      homeDir: HOME,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/validate-project?path=/some/path
app.get('/api/validate-project', async (req, res) => {
  try {
    const { path: projectPath = '' } = req.query
    if (!projectPath) {
      return res.json({ valid: false, reason: 'no path provided' })
    }

    try {
      const stat = fsSync.statSync(projectPath)
      if (!stat.isDirectory()) {
        return res.json({ valid: false, reason: 'not a directory' })
      }
    } catch {
      return res.json({ valid: false, reason: 'directory not found' })
    }

    const patterns = ['.claude/skills', '.cursor/skills', '.gemini/skills', '.agents/skills']
    const found = []
    for (const p of patterns) {
      try {
        await fs.access(path.join(projectPath, p))
        found.push(p)
      } catch {
        // not found
      }
    }

    res.json({ valid: true, path: projectPath, skillDirs: found })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/pick-directory - open native folder picker via osascript (macOS)
app.post('/api/pick-directory', (_req, res) => {
  try {
    if (process.platform !== 'darwin') {
      return res.status(400).json({ error: 'Directory picker only supported on macOS' })
    }
    const result = execSync(
      `osascript -e 'POSIX path of (choose folder with prompt "Select project directory")'`,
      { encoding: 'utf-8', timeout: 120000 }
    ).trim()
    res.json({ path: result })
  } catch (err) {
    if (err.status === 1 && !err.stdout) {
      res.json({ path: '' }) // User cancelled
    } else {
      res.status(500).json({ error: err.message })
    }
  }
})

app.listen(PORT, () => {
  console.log(`Multi-Agent Syncer running at http://localhost:${PORT}`)
  console.log(`Default project: ${DEFAULT_PROJECT}`)
})
