import { githubUrl, cleanUsername, validDate, repositories, classify, readyToReport, message } from './logic.js'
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

const history = new Set(load('reported', [], urls => Array.isArray(urls) && urls.every(githubUrl)))
const sampleHistory = new Set()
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
  const badge = element('span', pr.status, 'badge')
  badge.dataset.status = pr.status
  entry.append(badge, info)
  if (inHistory) {
    const date = element('time', new Date(pr.created + 'T00:00:00Z')
      .toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }))
    date.dateTime = pr.created
    entry.append(date)
  }
  const done = reported.has(pr.url)
  if (done || ['Approved', 'Merged'].includes(pr.status)) {
    const action = element('div', '', 'report')
    if (done) action.append(element('span', 'Reported'))
    const button = element('button', done ? 'Undo' : 'Mark as reported')
    button.setAttribute('aria-label', button.textContent + ' — ' + pr.title)
    button.onclick = () => {
      if (done) reported.delete(pr.url)
      else reported.add(pr.url)
      if (!sampling) save('reported', [...history])
      render()
      const feedback = byId('feedback')
      feedback.textContent = done ? 'Report undone.' : 'Marked as reported.'
      if (edited) feedback.textContent += ' Your edited message was kept.'
      const target = [...byId('all').children].find(child => child.dataset.url === pr.url)
      const toggle = target?.querySelector('button')
      if (!done && (!inHistory || edited)) {
        const undo = element('button', 'Undo')
        undo.onclick = () => toggle.click()
        feedback.append(undo)
        undo.focus({ preventScroll: true })
      } else {
        toggle?.focus({ preventScroll: true })
      }
    }
    action.append(button)
    entry.append(action)
  }
  entry.dataset.url = pr.url
  return entry
}

function render() {
  const reported = sampling ? sampleHistory : history
  const ready = readyToReport(prs, reported)
  byId('readyCount').textContent = ready.length
  byId('allCount').textContent = prs.length
  byId('ready').replaceChildren(...ready.map(pr => row(pr, false, reported)))
  byId('empty').hidden = ready.length > 0
  byId('emptyTitle').textContent = !checked ? 'Check your pull requests'
    : prs.length ? 'Nothing new to report' : 'No PRs found'
  byId('emptyHint').textContent = !checked ? 'Approved and merged PRs will appear here.'
    : prs.length ? 'No unreported approvals or merges right now.' : 'Try an earlier date or remove the repository filter.'
  if (!edited) {
    draft.value = message(ready)
    draft.disabled = copy.disabled = !ready.length
  }
  byId('feedback').textContent = ''
  const all = byId('all')
  all.replaceChildren(...prs.map(pr => row(pr, true, reported)))
  if (!prs.length) all.append(element('p', checked ? 'No PRs match these filters.' : 'Your pull request history will appear here.'))
}

function reset(isSample) {
  edited = false
  sampling = isSample
  checked = isSample
  prs = isSample ? sample : []
  error.textContent = ''
  notice.textContent = isSample ? 'Sample data · Changes here are temporary.' : ''
  render()
}

byId('sample').onclick = () => reset(true)
document.querySelector('form').onsubmit = async event => {
  event.preventDefault()
  if (check.disabled) return
  reset(false)
  let name, filters
  try {
    name = cleanUsername(username.value)
    if (!validDate(since.value)) throw new Error('Enter a valid Created since date.')
    filters = repositories(repos.value)
  } catch (issue) {
    error.textContent = issue.message
    return
  }
  username.value = name
  save('settings', { name, since: since.value, repos: repos.value })
  const base = `type:pr author:${name} created:>=${since.value}`
  check.disabled = byId('sample').disabled = true
  notice.textContent = 'Checking pull requests on GitHub…'
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 30000)
  try {
    const responses = await Promise.all(['', ' review:approved', ' review:changes_requested']
      .map(suffix => search(base + suffix, controller.signal)))
    const [all, approvals, changes] = responses
    prs = classify(all.items, approvals.items, changes.items, filters)
    checked = true
    const notes = [`Found ${prs.length} public ${prs.length === 1 ? 'PR' : 'PRs'} for @${name}.`]
    if (responses.some(r => r.total_count > 100)) notes.push('Only the newest 100 PRs were checked.')
    if (responses.some(r => r.incomplete_results)) notes.push('GitHub results may be incomplete.')
    notice.textContent = notes.join(' ')
    render()
  } catch (issue) {
    reset(false)
    error.textContent = issue.name === 'AbortError' ? 'GitHub took too long to respond. Try again later.'
      : issue instanceof TypeError || issue instanceof SyntaxError
      ? 'Could not load GitHub results. Check your connection and try again.' : issue.message
  } finally {
    clearTimeout(timeout)
    controller.abort()
    check.disabled = byId('sample').disabled = false
  }
}

draft.oninput = () => {
  edited = true
  copy.disabled = !draft.value.trim()
  byId('feedback').textContent = ''
}
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(draft.value)
    byId('feedback').textContent = 'Copied to clipboard.'
  } catch {
    draft.focus()
    draft.select()
    byId('feedback').textContent = 'Text selected. Use your device’s Copy command.'
  }
}
render()
