const $ = (sel) => document.querySelector(sel)
const $$ = (sel) => document.querySelectorAll(sel)

const STATUS_CONFIG = {
  synced:  { icon: '\u2713', cls: 'status-synced',  label: 'Synced' },
  external: { icon: '~', cls: 'status-external', label: 'External' },
  copy:    { icon: '\u25CF', cls: 'status-copy',     label: 'Copy' },
  missing: { icon: '\u25CB', cls: 'status-missing',   label: 'Missing' },
}

let defaultProject = ''
let activeTab = 'global'
let projectPath = ''
let skillsInfo = {}
let selected = new Set()
let skillFilter = ''
let hiddenAgents = new Set()
const hiddenAgentsPerTab = { global: new Set(), project: new Set() }
let loaded = false
let currentPage = 1
let pageSize = 10
let detectedProjects = []
let projectDropdownOpen = false
let agentDirMap = {}

const panelsData = { global: { skills: [], agents: [], matrix: {} }, project: { skills: [], agents: [], matrix: {} } }

async function fetchJSON(url, opts) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `HTTP ${res.status}`)
  }
  return res.json()
}

function visibleAgents(agents) {
  return agents.filter(a => !hiddenAgents.has(a))
}

function skillsWithStatus(data) {
  return data.skills.filter(skill =>
    data.agents.some(agent => {
      const s = data.matrix[skill]?.[agent]?.status
      return s && s !== 'missing'
    })
  )
}

function renderDirsPanel(agents) {
  const container = $('#dirs-list')
  const centralRepo = Object.entries(agentDirMap).find(([_k, v]) =>
    v.includes('.agents/skills')
  )

  container.innerHTML = agents.map(agent => {
    const dir = agentDirMap[agent] || `~/.${agent}/skills`
    const isCentral = centralRepo && centralRepo[0] === agent
    return `<div class="dir-row ${isCentral ? 'dir-central' : ''}">
      <span class="dir-agent">${agent}${isCentral ? ' <span class="dir-badge">Central Repo</span>' : ''}</span>
      <code class="dir-path">${dir.replace(osHome + '/', '~/')}</code>
    </div>`
  }).join('')
}

let osHome = ''

// --- Agent filter chips ---
function renderAgentChips(agents) {
  const container = $('#agent-chips')
  container.innerHTML = agents.map(a => {
    const isActive = !hiddenAgents.has(a)
    return `<button class="agent-chip ${isActive ? 'active' : ''}" data-agent="${a}">${a}</button>`
  }).join('')

  container.querySelectorAll('.agent-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const agent = chip.dataset.agent
      if (hiddenAgents.has(agent)) {
        hiddenAgents.delete(agent)
      } else {
        hiddenAgents.add(agent)
      }
      chip.classList.toggle('active')
      if (loaded) renderTable(activeTab)
    })
  })

  $('#btn-select-all-agents').onclick = () => {
    hiddenAgents.clear()
    container.querySelectorAll('.agent-chip').forEach(c => c.classList.add('active'))
    if (loaded) renderTable(activeTab)
  }

  $('#btn-deselect-all-agents').onclick = () => {
    agents.forEach(a => hiddenAgents.add(a))
    container.querySelectorAll('.agent-chip').forEach(c => c.classList.remove('active'))
    if (loaded) renderTable(activeTab)
  }
}

// --- Load data ---
async function loadPanel(tab) {
  const loadingEl = $('#loading')
  const errorEl = $('#error')
  const emptyEl = $('#empty')
  const contentArea = $('#content-area')

  loadingEl.classList.remove('hidden')
  errorEl.classList.add('hidden')
  contentArea.classList.add('hidden')
  emptyEl.classList.add('hidden')

  try {
    const level = tab === 'project' ? 'project' : 'user'
    const params = new URLSearchParams({ level })
    if (tab === 'project' && projectPath) params.set('project', projectPath)

    const [data, info] = await Promise.all([
      fetchJSON(`/api/status?${params}`),
      fetchJSON(`/api/skills-info?${params}`),
    ])

    panelsData[tab] = data
    skillsInfo = info
    selected.clear()
    currentPage = 1
    loaded = true

    // In project tab, filter out skills missing from all agents
    if (tab === 'project') {
      const active = skillsWithStatus(data)
      data.skills = active
    }

    $('#skill-count').textContent = `${data.skills.length} skills`
    renderAgentChips(data.agents)

    if (!$('#dirs-panel').classList.contains('hidden')) {
      renderDirsPanel(data.agents)
    }

    if (data.agents.length === 0 && tab === 'project') {
      $('#empty-msg').textContent = 'No agents detected in this project'
      emptyEl.classList.remove('hidden')
    } else if (data.skills.length === 0) {
      $('#empty-msg').textContent = tab === 'global'
        ? 'No skills in central repository'
        : 'No skills found for this project'
      emptyEl.classList.remove('hidden')
    } else {
      renderTable(tab)
      contentArea.classList.remove('hidden')
    }
  } catch (err) {
    errorEl.textContent = err.message
    errorEl.classList.remove('hidden')
  } finally {
    loadingEl.classList.add('hidden')
  }
}

async function refreshData(tab) {
  const loadingEl = $('#loading')
  const errorEl = $('#error')

  loadingEl.classList.remove('hidden')
  try {
    const level = tab === 'project' ? 'project' : 'user'
    const params = new URLSearchParams({ level })
    if (tab === 'project' && projectPath) params.set('project', projectPath)

    const [data, info] = await Promise.all([
      fetchJSON(`/api/status?${params}`),
      fetchJSON(`/api/skills-info?${params}`),
    ])

    panelsData[tab] = data
    skillsInfo = info
    selected.clear()
    loaded = true

    if (tab === 'project') {
      const active = skillsWithStatus(data)
      data.skills = active
    }

    $('#skill-count').textContent = `${data.skills.length} skills`
    renderAgentChips(data.agents)

    if (!$('#dirs-panel').classList.contains('hidden')) {
      renderDirsPanel(data.agents)
    }

    renderTable(tab)
  } catch (err) {
    showToast(err.message, 'error')
  } finally {
    loadingEl.classList.add('hidden')
  }
}

// --- Render table ---
function renderTable(tab) {
  const data = panelsData[tab]
  const agents = visibleAgents(data.agents)
  const table = $('#matrix')
  const thead = table.querySelector('thead tr')
  const tbody = table.querySelector('tbody')

  thead.innerHTML = `
    <th class="skill-name-col">
      <label class="select-all">
        <input type="checkbox" id="select-all">
        <span>Skill</span>
      </label>
    </th>
    ${agents.map(a => `<th>${a}</th>`).join('')}
  `

  const filtered = skillFilter
    ? data.skills.filter(s => s.toLowerCase().includes(skillFilter.toLowerCase()))
    : data.skills

  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize))
  if (currentPage > totalPages) currentPage = totalPages

  const start = pageSize === 'all' ? 0 : (currentPage - 1) * pageSize
  const end = pageSize === 'all' ? filtered.length : start + pageSize
  const pageSkills = filtered.slice(start, end)

  tbody.innerHTML = pageSkills.map(skill => `
    <tr data-skill="${skill}">
      <td class="skill-name">
        <div class="skill-name-inner">
          <input type="checkbox" class="skill-checkbox" data-skill="${skill}"
            ${selected.has(skill) ? 'checked' : ''}>
          <div class="skill-name-info">
            <span class="skill-name-text" data-skill="${skill}">${skill}</span>
            ${skillsInfo[skill]?.description ? `<span class="skill-desc">${skillsInfo[skill].description}</span>` : ''}
          </div>
        </div>
      </td>
      ${agents.map(agent => {
        const statusInfo = data.matrix[skill]?.[agent] || { status: 'missing' }
        const cfg = STATUS_CONFIG[statusInfo.status] || STATUS_CONFIG.missing
        return `
          <td>
            <span class="status-icon ${cfg.cls}"
              data-skill="${skill}" data-agent="${agent}"
              data-status="${statusInfo.status}"
              title="${cfg.label}: ${skill} \u2192 ${agent}">
              ${cfg.icon}
            </span>
          </td>
        `
      }).join('')}
    </tr>
  `).join('')

  renderPagination(filtered.length, totalPages)
  bindEvents()
  updateButtons()
}

// --- Pagination ---
function renderPagination(total, totalPages) {
  const paginationEl = $('#pagination')

  if (total <= 10 && pageSize === 10) {
    paginationEl.classList.add('hidden')
    return
  }

  paginationEl.classList.remove('hidden')

  const start = pageSize === 'all' ? 1 : (currentPage - 1) * pageSize + 1
  const end = pageSize === 'all' ? total : Math.min(currentPage * pageSize, total)
  $('#page-info').textContent = `${start}-${end} of ${total}`

  $('#btn-page-prev').disabled = currentPage <= 1
  $('#btn-page-next').disabled = currentPage >= totalPages

  const numsEl = $('#page-numbers')
  const pages = getPageNumbers(currentPage, totalPages)
  numsEl.innerHTML = pages.map(p => {
    if (p === '...') return '<span class="page-num dots">...</span>'
    return `<button class="page-num ${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`
  }).join('')

  numsEl.querySelectorAll('.page-num:not(.dots)').forEach(btn => {
    btn.addEventListener('click', () => {
      currentPage = parseInt(btn.dataset.page)
      renderTable(activeTab)
    })
  })
}

function getPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const pages = []
  pages.push(1)

  if (current > 3) pages.push('...')

  const rangeStart = Math.max(2, current - 1)
  const rangeEnd = Math.min(total - 1, current + 1)
  for (let i = rangeStart; i <= rangeEnd; i++) pages.push(i)

  if (current < total - 2) pages.push('...')

  pages.push(total)
  return pages
}

function bindEvents() {
  const selectAll = $('#select-all')
  if (selectAll) {
    selectAll.addEventListener('change', (e) => {
      const checked = e.target.checked
      $$('.skill-checkbox').forEach(cb => {
        cb.checked = checked
        const skill = cb.dataset.skill
        if (checked) selected.add(skill)
        else selected.delete(skill)
      })
      updateButtons()
    })
  }

  $$('.skill-checkbox').forEach(cb => {
    cb.addEventListener('change', (e) => {
      const skill = e.target.dataset.skill
      if (e.target.checked) selected.add(skill)
      else selected.delete(skill)
      updateButtons()
    })
  })

  $$('.status-icon').forEach(el => {
    el.addEventListener('click', () => handleStatusClick(el))
  })
}

function updateButtons() {
  const has = selected.size > 0
  $('#btn-sync-selected').disabled = !has
  $('#btn-remove-selected').disabled = !has
}

// --- Click handler: sync or remove ---
async function handleStatusClick(el) {
  const { skill, agent, status } = el.dataset

  if (status === 'missing') {
    await doSync([skill], [agent])
  } else {
    await doRemove([skill], [agent])
  }
}

// --- Sync ---
async function doSync(skills, agents) {
  try {
    const body = { skills, agents, level: activeTab === 'project' ? 'project' : 'user' }
    if (activeTab === 'project' && projectPath) body.project = projectPath

    const res = await fetchJSON('/api/sync', {
      method: 'POST',
      body: JSON.stringify(body),
    })

    const synced = res.results.filter(r => r.ok && r.action === 'synced').length
    const skipped = res.results.filter(r => r.ok && r.action === 'skipped').length
    const failed = res.results.filter(r => !r.ok).length

    if (synced > 0) showToast(`Synced ${synced}`, 'success')
    if (skipped > 0) showToast(`Skipped ${skipped}`)
    if (failed > 0) showToast(`Failed ${failed}`, 'error')

    await refreshData(activeTab)
  } catch (err) {
    showToast(err.message, 'error')
  }
}

// --- Remove (uninstall) ---
async function doRemove(skills, agents) {
  try {
    const body = { skills, agents, level: activeTab === 'project' ? 'project' : 'user' }
    if (activeTab === 'project' && projectPath) body.project = projectPath

    const res = await fetchJSON('/api/sync', {
      method: 'DELETE',
      body: JSON.stringify(body),
    })

    const ok = res.results.filter(r => r.ok).length
    const fail = res.results.filter(r => !r.ok).length

    if (ok > 0) showToast(`Removed ${ok}`, 'success')
    if (fail > 0) showToast(`Failed ${fail}`, 'error')

    await refreshData(activeTab)
  } catch (err) {
    showToast(err.message, 'error')
  }
}

function showToast(msg, type = '') {
  const container = $('#toast-container')
  const toast = document.createElement('div')
  toast.className = `toast ${type}`
  toast.textContent = msg
  container.appendChild(toast)
  setTimeout(() => toast.remove(), 3000)
}

// --- Tab switching ---
async function switchTab(tab) {
  hiddenAgentsPerTab[activeTab] = new Set(hiddenAgents)
  activeTab = tab
  hiddenAgents = hiddenAgentsPerTab[tab] || new Set()
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab))
  $('#project-bar').classList.toggle('hidden', tab !== 'project')
  skillFilter = ''
  $('#search').value = ''
  if (tab === 'project') {
    await fetchDetectedProjects()
    if (!projectPath) {
      $('#empty-msg').textContent = 'Select a project to view skills'
      $('#empty').classList.remove('hidden')
      $('#content-area').classList.add('hidden')
      $('#loading').classList.add('hidden')
      $('#error').classList.add('hidden')
      openProjectDropdown()
      return
    }
  }
  loadPanel(tab)
}

// --- Project quick-select dropdown ---
async function fetchDetectedProjects() {
  try {
    const res = await fetchJSON('/api/projects')
    detectedProjects = res.projects || []
  } catch {
    detectedProjects = []
  }
}

function openProjectDropdown() {
  const dropdown = $('#project-dropdown')
  const filter = $('#project-path-input').value.trim().toLowerCase()

  if (detectedProjects.length === 0) {
    dropdown.innerHTML = '<div class="project-dropdown-empty">No projects detected</div>'
  } else {
    let filtered = detectedProjects
    if (filter) {
      filtered = filtered.filter(p => p.path.toLowerCase().includes(filter))
    }

    const allAgents = [...new Set(detectedProjects.flatMap(p => p.agents || []))].sort()

    if (filtered.length === 0) {
      dropdown.innerHTML = '<div class="project-dropdown-empty">No match</div>'
    } else {
      const headerHtml = `<div class="project-dropdown-header">
        <span class="project-col-path">Project</span>
        ${allAgents.map(a => `<span class="project-col-agent">${a}</span>`).join('')}
      </div>`

      const rowsHtml = filtered.map(p => {
        const name = p.path.replace(/^\/Users\/[^/]+\//, '~/')
        const isActive = projectPath === p.path
        const agentCells = allAgents.map(a => {
          const has = (p.agents || []).includes(a)
          return `<span class="project-col-agent">${has ? STATUS_CONFIG.synced.icon : ''}</span>`
        }).join('')
        return `<div class="project-dropdown-item${isActive ? ' active' : ''}" data-path="${p.path}">
          <span class="project-col-path">${name}</span>
          ${agentCells}
        </div>`
      }).join('')

      dropdown.innerHTML = headerHtml + rowsHtml

      dropdown.querySelectorAll('.project-dropdown-item').forEach(item => {
        item.addEventListener('click', () => {
          const p = item.dataset.path
          $('#project-path-input').value = p
          closeProjectDropdown()
          loadProjectFromInput()
        })
      })
    }
  }

  dropdown.classList.remove('hidden')
  projectDropdownOpen = true
}

function closeProjectDropdown() {
  $('#project-dropdown').classList.add('hidden')
  projectDropdownOpen = false
}

function toggleProjectDropdown() {
  if (projectDropdownOpen) {
    closeProjectDropdown()
  } else {
    openProjectDropdown()
  }
}

// --- Project loading ---
async function loadProjectFromInput() {
  const val = $('#project-path-input').value.trim()
  if (!val) {
    showToast('Please enter a project path', 'error')
    return
  }

  try {
    const res = await fetchJSON(`/api/validate-project?path=${encodeURIComponent(val)}`)
    if (!res.valid) {
      showToast(res.reason, 'error')
      return
    }

    projectPath = val
    await loadPanel('project')
  } catch (err) {
    showToast(err.message, 'error')
  }
}

// --- Init ---
async function init() {
  try {
    const config = await fetchJSON('/api/config')
    defaultProject = config.defaultProject || ''
    agentDirMap = config.userLevelAgents || {}
    osHome = config.homeDir || ''
  } catch {
    // ignore
  }

  projectPath = defaultProject
  $('#project-path-input').value = defaultProject

  // Tabs
  $$('.tab').forEach(t => {
    t.addEventListener('click', () => switchTab(t.dataset.tab))
  })

  // Search
  $('#search').addEventListener('input', (e) => {
    skillFilter = e.target.value
    currentPage = 1
    if (loaded) renderTable(activeTab)
  })

  // Buttons
  $('#btn-sync-selected').addEventListener('click', () => {
    if (selected.size === 0) return
    const data = panelsData[activeTab]
    doSync([...selected], visibleAgents(data.agents))
  })

  $('#btn-remove-selected').addEventListener('click', () => {
    if (selected.size === 0) return
    const data = panelsData[activeTab]
    doRemove([...selected], visibleAgents(data.agents))
  })


  // Project path
  $('#btn-load-project').addEventListener('click', loadProjectFromInput)
  $('#project-path-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadProjectFromInput()
  })

  // Browse project (native directory picker via server)
  $('#btn-browse-project').addEventListener('click', async () => {
    try {
      const res = await fetchJSON('/api/pick-directory', { method: 'POST' })
      if (res.path) {
        $('#project-path-input').value = res.path
        closeProjectDropdown()
        await loadProjectFromInput()
      }
    } catch (err) {
      showToast(err.message, 'error')
    }
  })

  // Project dropdown
  $('#btn-toggle-dropdown').addEventListener('click', (e) => {
    e.stopPropagation()
    toggleProjectDropdown()
  })

  $('#project-path-input').addEventListener('focus', () => {
    if (!projectPath) openProjectDropdown()
  })
  $('#project-path-input').addEventListener('input', () => {
    if (!projectDropdownOpen) openProjectDropdown()
    else openProjectDropdown()
  })

  document.addEventListener('click', (e) => {
    if (projectDropdownOpen && !e.target.closest('.project-combobox')) {
      closeProjectDropdown()
    }
  })

  // Refresh
  $('#btn-refresh').addEventListener('click', () => loadPanel(activeTab))

  // Dirs panel toggle
  $('#btn-show-dirs').addEventListener('click', () => {
    const panel = $('#dirs-panel')
    const isHidden = panel.classList.toggle('hidden')
    if (!isHidden && loaded) {
      renderDirsPanel(panelsData[activeTab].agents)
    }
  })

  // Pagination
  $('#btn-page-prev').addEventListener('click', () => {
    if (currentPage > 1) { currentPage--; renderTable(activeTab) }
  })

  $('#btn-page-next').addEventListener('click', () => {
    currentPage++
    renderTable(activeTab)
  })

  $('#page-size').addEventListener('change', (e) => {
    const val = e.target.value
    pageSize = val === 'all' ? 'all' : parseInt(val)
    currentPage = 1
    if (loaded) renderTable(activeTab)
  })

  // Load initial tab
  await loadPanel('global')
}

document.addEventListener('DOMContentLoaded', init)
