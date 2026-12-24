import {
  githubUrl, cleanUsername, validDate, repositories, classify, readyToReport,
  ownRepository, selectedPRs, organizerName, message, statusKey, validSnapshot,
  compareStatuses, statusCounts, filterByStatus, openAge, pullRequestUrl,
  checkBackupSize, importHistory
} from './logic.js'
import { sample } from './sample-data.js'

const byId = id => document.getElementById(id)
const username = byId('username')
const since = byId('since')
const repos = byId('repos')
const draft = byId('message')
const check = byId('check')
const copy = byId('copy')
const notice = byId('notice')
const error = byId('error')
const organizer = byId('organizer')
const selectAll = byId('selectAll')
const mark = byId('mark')
const feedback = byId('feedback')
const messageStatus = byId('messageStatus')
const resetMessage = byId('resetMessage')
const exportButton = byId('exportHistory')
const importButton = byId('importHistory')
const historyFile = byId('historyFile')
const backupStatus = byId('backupStatus')
const statusFilters = byId('statusFilters')

function storageWarning() {
  byId('storage').textContent = 'Browser storage is unavailable or damaged. Changes may only last until you reload.'
}

function load(key, fallback, valid) {
  try {
    const raw = localStorage.getItem('pr-ping:' + key)
    if (raw === null) return fallback
    const value = JSON.parse(raw)
    if (valid(value)) return value
  } catch {}
  storageWarning()
  return fallback
}

function save(key, value) {
  try {
    localStorage.setItem('pr-ping:' + key, JSON.stringify(value))
  } catch {
    storageWarning()
  }
}

const start = new Date()
start.setDate(start.getDate() - 90)
const defaultDate = [start.getFullYear(), start.getMonth() + 1, start.getDate()]
  .map(n => String(n).padStart(2, '0')).join('-')
const settings = load('settings', {}, value =>
  typeof value?.name === 'string' && typeof value.repos === 'string' &&
  typeof value.since === 'string' && validDate(value.since))
username.value = settings.name ?? ''
repos.value = settings.repos ?? ''
since.value = settings.since ?? defaultDate

const sampleUrls = new Set(sample.map(pr => pr.url.toLowerCase()))
const savedReports = load('reported', [], Array.isArray)
let history = new Set(savedReports.filter(url => pullRequestUrl(url) && !sampleUrls.has(url.toLowerCase())))
const snapshots = new Map()
let activeStatus = 'All'
const sampleHistory = new Set()
const unticked = new Set()
let checkedUsername = ''
let savedName = organizerName(load('organizer', '', value => typeof value === 'string'))
let ready = []
let batch = []
let prs = []
let sampling = false
let checked = false
let edited = false

async function search(query, signal) {
  const params = new URLSearchParams({ q: query, sort: 'created', order: 'desc', per_page: '100' })
  const response = await fetch('https://api.github.com/search/issues?' + params, {
    signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer'
  })
  if (response.status === 422) throw new Error("GitHub can't find that username.")
  if ([403, 429].includes(response.status)) {
    const reset = response.headers.get('x-ratelimit-reset')
    const time = new Date(Number(reset) * 1000)
    const retry = reset && Number.isFinite(time.getTime())
      ? 'Try again at ' + time.toLocaleTimeString() + ' local time.'
      : 'Try again later.'
    throw new Error('GitHub’s search rate limit was reached. ' + retry)
  }
  if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}. Try again later.`)
  const result = await response.json()
  if (!Array.isArray(result?.items)) throw new Error('Unexpected response from GitHub. Try again later.')
  return result
}

function element(tag, text, className) {
  const node = document.createElement(tag)
  node.textContent = text
  if (className) node.className = className
  return node
}

function row(pr, inHistory, reported) {
  const entry = element('div', '', 'row')
  const info = element('div', '', 'info')
  const link = element(githubUrl(pr.url) ? 'a' : 'strong', pr.title)
  if (githubUrl(pr.url)) {
    link.href = pr.url
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
  }
  info.append(link, element('div', pr.repo, 'repo'))
  if (pr.change) info.append(element('div', pr.change, 'change'))
  const badge = element('span', pr.status, 'badge')
  badge.dataset.status = pr.status
  if (!inHistory) {
    if (ownRepository(pr, checkedUsername)) info.append(element('div', 'Your repository', 'repo'))
    const label = element('label', '', 'pick')
    const tick = document.createElement('input')
    tick.type = 'checkbox'
    tick.checked = !unticked.has(pr.url)
    tick.setAttribute('aria-label', 'Include ' + pr.title + ' (' + pr.repo + ')')
    tick.onchange = () => {
      if (tick.checked) unticked.delete(pr.url)
      else unticked.add(pr.url)
      updateMessage()
    }
    label.append(tick)
    entry.append(label, badge, info)
    return entry
  }

  const date = element('time', new Date(pr.created + 'T00:00:00Z')
    .toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }))
  date.dateTime = pr.created
  const age = openAge(pr, new Date().toISOString().slice(0, 10))
  if (age) info.append(element('div', age, 'repo'))
  entry.append(badge, info, date)
  if (reported.has(pr.url)) {
    const action = element('div', '', 'report')
    const undo = element('button', 'Undo')
    undo.setAttribute('aria-label', 'Undo reporting ' + pr.title)
    undo.onclick = () => restore([pr.url])
    action.append(element('span', 'Reported'), undo)
    entry.append(action)
  }
  return entry
}

function resizeDraft(fromStart = false) {
  if (!draft.clientWidth) return
  const scrollTop = draft.scrollTop
  draft.style.height = 'auto'
  draft.style.height = draft.scrollHeight + 'px'
  draft.scrollTop = fromStart ? 0 : scrollTop
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => resizeDraft())
  const phone = window.matchMedia('(max-width: 760px)')
  const actions = byId('actions')
  function orderActions() {
    const focused = document.activeElement
    actions.prepend(phone.matches ? copy : mark)
    if (focused === copy || focused === mark) focused.focus({ preventScroll: true })
  }
  orderActions()
  phone.addEventListener('change', orderActions)
}

let copiedTimer
function clearCopyFeedback() {
  clearTimeout(copiedTimer)
  copy.dataset.copied = 'false'
  byId('copyLabel').textContent = 'Copy message'
  messageStatus.dataset.success = 'false'
  messageStatus.textContent = ''
}

function updateMessage() {
  const selected = selectedPRs(ready, unticked)
  const count = selected.length
  selectAll.checked = count > 0 && count === ready.length
  selectAll.indeterminate = count > 0 && count < ready.length
  mark.textContent = 'Mark ' + count + ' as reported'
  mark.disabled = !count
  if (!edited) {
    draft.value = message(selected, organizer.value)
    draft.setSelectionRange?.(0, 0)
    clearCopyFeedback()
  }
  resizeDraft(!edited)
  copy.disabled = !draft.value.trim()
  byId('mismatch').hidden = !edited
  byId('warning').textContent = edited ? 'Your edits were kept, so this may not match the selected PRs.' : ''
  byId('selectedCount').textContent = count + ' selected'
}

function renderHistory() {
  const reported = sampling ? sampleHistory : history
  const visible = filterByStatus(prs, activeStatus)
  byId('all').replaceChildren(...visible.map(pr => row(pr, true, reported)))
  for (const button of statusFilters.children) {
    button.setAttribute('aria-pressed', String(button.dataset.statusFilter === activeStatus))
  }
}

function buildStatusFilters() {
  const buttons = []
  for (const [status, count] of statusCounts(prs)) {
    const button = element('button', status + ' ' + count)
    button.dataset.statusFilter = status
    button.setAttribute('aria-controls', 'all')
    button.onclick = () => {
      activeStatus = status
      renderHistory()
    }
    buttons.push(button)
  }
  statusFilters.replaceChildren(...buttons)
}

function render() {
  const reported = sampling ? sampleHistory : history
  ready = readyToReport(prs, reported)
  byId('welcome').hidden = checked || check.disabled
  byId('sampleAgain').hidden = !checked
  byId('results').hidden = !checked
  byId('history').hidden = !prs.length
  byId('readyBox').hidden = !ready.length
  byId('composer').hidden = !ready.length && !edited
  byId('readyCount').textContent = ready.length
  byId('allCount').textContent = prs.length
  byId('ready').replaceChildren(...ready.map(pr => row(pr, false, reported)))
  byId('empty').hidden = ready.length > 0
  byId('emptyTitle').textContent = prs.length ? 'Nothing new to report' : 'No PRs found'
  byId('emptyHint').textContent = prs.length ? 'No unreported approvals or merges right now.' : 'Try an earlier date or remove the repository filter.'
  renderHistory()
  updateMessage()
}

function updateReports(urls, reporting) {
  const reported = sampling ? sampleHistory : history
  for (const url of urls) {
    if (reporting) reported.add(url)
    else reported.delete(url)
    unticked.delete(url)
  }
  if (!sampling) save('reported', [...history])
  render()
  feedback.textContent = reporting ? 'Marked ' + urls.length + ' as reported.' : 'Restored ' + urls.length + '.'
  if (batch.length) {
    const undo = element('button', reporting ? 'Undo' : 'Undo remaining reports (' + batch.length + ')')
    undo.setAttribute('aria-label', 'Undo reporting ' + batch.length + (batch.length === 1 ? ' PR' : ' PRs'))
    undo.onclick = () => restore(batch)
    feedback.append(undo)
    if (reporting) undo.focus()
  }
  if (!reporting) focusResults()
}

function restore(urls) {
  batch = batch.filter(url => !urls.includes(url))
  updateReports(urls, false)
}

function focusResults() {
  const target = ready.length ? selectAll : byId('emptyTitle')
  target.focus()
}

mark.onclick = () => {
  batch = selectedPRs(ready, unticked).map(pr => pr.url)
  if (batch.length) updateReports(batch, true)
}

selectAll.onchange = () => {
  unticked.clear()
  if (!selectAll.checked) {
    for (const pr of ready) unticked.add(pr.url)
  }
  render()
}

organizer.oninput = () => {
  organizer.value = organizerName(organizer.value)
  if (!sampling) {
    savedName = organizer.value
    save('organizer', savedName)
  }
  updateMessage()
}

resetMessage.onclick = () => {
  edited = false
  render()
  if (ready.length) draft.focus()
  else focusResults()
}

function reset(isSample) {
  edited = false
  sampling = isSample
  checked = isSample
  prs = isSample ? sample : []
  activeStatus = 'All'
  buildStatusFilters()
  exportButton.disabled = importButton.disabled = isSample
  backupStatus.textContent = ''
  unticked.clear()
  checkedUsername = ''
  sampleHistory.clear()
  batch = []
  organizer.value = savedName
  feedback.textContent = ''
  error.textContent = ''
  notice.textContent = isSample ? 'Sample data · Changes here are temporary.' : ''
  render()
}

function showSample() {
  reset(true)
  focusResults()
}

function summarizeFilters() {
  const date = validDate(since.value)
    ? new Date(since.value + 'T00:00:00Z').toLocaleDateString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
      })
    : 'invalid date'
  byId('filterSummary').textContent = ': since ' + date + ', ' + (repos.value.trim() || 'all repositories')
}

since.oninput = repos.oninput = summarizeFilters
summarizeFilters()
byId('sample').onclick = byId('sampleAgain').onclick = showSample
document.querySelector('form').onsubmit = async event => {
  event.preventDefault()
  if (check.disabled) return
  let name, filters
  let field = username
  try {
    name = cleanUsername(username.value)
    field = since
    if (!validDate(since.value)) throw new Error('Enter a valid Created since date.')
    field = repos
    filters = repositories(repos.value)
  } catch (issue) {
    if (field !== username) byId('filters').open = true
    error.textContent = issue.message
    field.focus()
    return
  }
  username.value = name
  save('settings', { name, since: since.value, repos: repos.value })
  const base = `type:pr author:${name} created:>=${since.value}`
  check.disabled = true
  reset(false)
  summarizeFilters()
  notice.textContent = 'Checking pull requests on GitHub…'
  notice.focus()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  try {
    const responses = await Promise.all(['', ' review:approved', ' review:changes_requested']
      .map(suffix => search(base + suffix, controller.signal)))
    const [all, approvals, changes] = responses
    const matches = classify(all.items, approvals.items, changes.items, filters)
    const key = statusKey(name)
    const previous = snapshots.get(key) ?? load(key, null, validSnapshot)
    const { results, snapshot } = compareStatuses(matches, previous)
    prs = results
    buildStatusFilters()
    checkedUsername = name
    for (const pr of prs) {
      if (ownRepository(pr, name)) unticked.add(pr.url)
    }
    checked = true
    const notes = [`Found ${prs.length} public ${prs.length === 1 ? 'PR' : 'PRs'} for @${name}.`]
    if (responses.some(r => r.total_count > 100)) notes.push('Only the newest 100 PRs were checked.')
    if (responses.some(r => r.incomplete_results)) notes.push('GitHub results may be incomplete.')
    notice.textContent = notes.join(' ')
    render()
    snapshots.set(key, snapshot)
    save(key, snapshot)
  } catch (issue) {
    reset(false)
    error.textContent = issue.name === 'AbortError' ? 'GitHub took too long to respond. Try again later.'
      : issue instanceof TypeError || issue instanceof SyntaxError
      ? 'Could not load GitHub results. Check your connection and try again.' : issue.message
  } finally {
    clearTimeout(timeout)
    controller.abort()
    check.disabled = false
    byId('welcome').hidden = checked
    if (document.activeElement === notice) {
      if (checked) focusResults()
      else check.focus()
    }
  }
}

exportButton.onclick = () => {
  if (sampling) return
  const reported = [...history].filter(url => !sampleUrls.has(url.toLowerCase()))
  const data = JSON.stringify({ version: 1, reported })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  link.download = 'pr-ping-history.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

importButton.onclick = () => {
  if (!sampling) historyFile.click()
}

historyFile.onchange = async () => {
  const file = historyFile.files[0]
  historyFile.value = ''
  if (!file || sampling) return
  try {
    checkBackupSize(file.size)
    const text = await file.text()
    if (sampling) return
    const { merged, added } = importHistory(text, history, sampleUrls)
    if (added) {
      const affectsReady = ready.some(pr => merged.has(pr.url))
      history = merged
      save('reported', [...history])
      if (affectsReady) render()
      else renderHistory()
    }
    backupStatus.textContent = `Added ${added} reported ${added === 1 ? 'link' : 'links'}.`
  } catch (issue) {
    backupStatus.textContent = issue.message || 'Could not read this history file.'
  }
}

draft.oninput = () => {
  edited = true
  copy.disabled = !draft.value.trim()
  clearCopyFeedback()
  resizeDraft()
}
copy.onclick = async () => {
  const text = draft.value
  clearCopyFeedback()
  try {
    await navigator.clipboard.writeText(text)
    if (draft.value !== text) return
    copy.dataset.copied = 'true'
    byId('copyLabel').textContent = 'Copied'
    messageStatus.dataset.success = 'true'
    messageStatus.textContent = 'Copied to clipboard.'
    copiedTimer = setTimeout(clearCopyFeedback, 2000)
  } catch {
    if (draft.value !== text) return
    draft.focus()
    draft.select()
    messageStatus.textContent = 'Text selected. Use your device’s Copy command.'
  }
}
reset(false)
