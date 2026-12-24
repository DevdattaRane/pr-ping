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
  if (!githubUrl(item?.html_url)) throw new Error('GitHub returned an invalid PR link. Try again later.')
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
