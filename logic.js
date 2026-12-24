export function cleanUsername(input) {
  const name = input.trim().replace(/^@/, '')
  if (!/^[a-zA-Z0-9-]{1,39}$/.test(name)) {
    throw new Error('Enter a GitHub username with 1–39 letters, numbers or hyphens.')
  }
  return name
}

export function validDate(input) {
  const date = new Date(input + 'T00:00:00Z')
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input) &&
    date.getUTCFullYear() > 0 && date.toISOString().startsWith(input)
}

export function repositories(input) {
  if (!input.trim()) return []
  return input.split(',').map(value => {
    const repo = value.trim()
    const [owner, name, extra] = repo.split('/')
    if (extra !== undefined || !name || !/^[a-zA-Z0-9-]{1,39}$/.test(owner) ||
        /^-|--|-$/.test(owner) || !/^[a-zA-Z0-9._-]{1,100}$/.test(name) || name === '.' || name === '..') {
      throw new Error('Use owner/repo for each repository, separated by commas.')
    }
    return repo.toLowerCase()
  })
}

export function status(pr, approved, changes) {
  if (pr.pull_request?.merged_at) return 'Merged'
  if (pr.state === 'closed') return 'Closed'
  if (pr.draft) return 'Draft'
  if (approved.has(pr.html_url)) return 'Approved'
  if (changes.has(pr.html_url)) return 'Changes requested'
  return 'Waiting for review'
}

export function githubUrl(url) {
  return typeof url === 'string' && url.startsWith('https://github.com/') && !/\s/.test(url)
}

function checkedUrl(item) {
  if (!pullRequestUrl(item?.html_url)) throw new Error('GitHub returned an invalid PR link. Try again later.')
  return item.html_url
}

export function classify(items, approvals, requests, repos = []) {
  const approved = new Set(approvals.map(checkedUrl))
  const changes = new Set(requests.map(checkedUrl))
  return items.map(pr => {
    const url = checkedUrl(pr)
    const created = typeof pr.created_at === 'string' && pr.created_at.slice(0, 10)
    const repo = /^https:\/\/api\.github\.com\/repos\/([^/\s]+\/[^/\s]+)$/.exec(pr.repository_url)?.[1]
    if (!repo || !validDate(created) || typeof pr.title !== 'string' ||
        !['open', 'closed'].includes(pr.state) ||
        (pr.draft !== undefined && typeof pr.draft !== 'boolean')) {
      throw new Error('GitHub returned invalid PR data. Try again later.')
    }
    return { url, title: pr.title, created, repo, status: status(pr, approved, changes) }
  }).filter(pr => !repos.length || repos.includes(pr.repo.toLowerCase()))
}

export function readyToReport(prs, reported) {
  return prs.filter(pr => ['Approved', 'Merged'].includes(pr.status) && !reported.has(pr.url))
}

export function ownRepository(pr, username) {
  return pr.repo.split('/')[0].toLowerCase() === username.toLowerCase()
}

export function selectedPRs(ready, unticked) {
  return ready.filter(pr => !unticked.has(pr.url))
}

export function organizerName(value) {
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').slice(0, 50)
}

export function message(prs, organizer = '') {
  const name = organizerName(organizer).trim()
  if (!prs.length) return ''
  const greeting = `Hi${name ? ' ' + name : ''}!`
  const title = pr => pr.title.replace(/[\r\n\u2028\u2029]+/g, ' ')
  if (prs.length === 1) {
    const [pr] = prs
    return `${greeting} My SWoC PR was ${pr.status.toLowerCase()}:\n${title(pr)}\n${pr.url}`
  }

  const sections = [`${greeting} My SWoC PRs have an update:`]
  for (const status of ['Approved', 'Merged']) {
    const group = prs.filter(pr => pr.status === status)
    if (!group.length) continue
    const entries = group.map(pr => `• ${title(pr)}\n  ${pr.url}`)
    sections.push(`${status} (${group.length})\n${entries.join('\n\n')}`)
  }
  return sections.join('\n\n')
}

const statuses = ['Approved', 'Merged', 'Changes requested', 'Waiting for review', 'Draft', 'Closed']

export function statusKey(username) {
  return 'statuses:' + username.toLowerCase()
}

export function validSnapshot(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([url, state]) => pullRequestUrl(url) && statuses.includes(state))
}

export function compareStatuses(prs, previous) {
  const snapshot = { ...previous }
  const results = prs.map(pr => {
    const old = previous?.[pr.url]
    snapshot[pr.url] = pr.status
    if (!previous || old === pr.status) return pr
    return { ...pr, change: old ? 'Changed from ' + old : 'New' }
  })
  return { results, snapshot }
}

export function statusCounts(prs) {
  const counts = new Map([['All', prs.length]])
  for (const status of statuses) {
    const count = prs.filter(pr => pr.status === status).length
    if (count) counts.set(status, count)
  }
  return counts
}

export function filterByStatus(prs, status) {
  return status === 'All' ? prs : prs.filter(pr => pr.status === status)
}

export function openAge(pr, today) {
  if (!['Waiting for review', 'Changes requested'].includes(pr.status)) return ''
  const days = Math.max(0, (Date.parse(today) - Date.parse(pr.created)) / 86400000)
  return `Open for ${days} ${days === 1 ? 'day' : 'days'}`
}

export function pullRequestUrl(url) {
  if (typeof url !== 'string') return false
  const match = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9_.-]{1,100})\/pull\/[1-9][0-9]*$/.exec(url)
  return !!match && !/^-|--|-$/.test(match[1]) && !['.', '..'].includes(match[2])
}

export function checkBackupSize(size) {
  if (size > 1_000_000) throw new Error('Choose a history file of 1 MB or less.')
}

export function importHistory(text, current, sampleUrls = new Set()) {
  checkBackupSize(new TextEncoder().encode(text).length)
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON. Choose a PR Ping history file.')
  }
  if (data?.version !== 1) throw new Error('Unsupported history version. Use version 1.')
  if (!Array.isArray(data.reported) || Object.keys(data).length !== 2) {
    throw new Error('Invalid history format. Expected version and reported links only.')
  }
  if (!data.reported.every(url => pullRequestUrl(url) && !sampleUrls.has(url.toLowerCase()))) {
    throw new Error('History must contain only GitHub pull request links, without sample data.')
  }
  const merged = new Set([...current, ...data.reported])
  return { merged, added: merged.size - current.size }
}
