import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanUsername, validDate, repositories, classify, readyToReport, ownRepository, selectedPRs, organizerName, message } from './logic.js'

const item = (id, fields = {}) => ({
  html_url: 'https://github.com/Team/app/pull/' + id,
  title: 'Fix ' + id,
  created_at: '2026-10-20T13:00:00Z',
  repository_url: 'https://api.github.com/repos/Team/app',
  state: 'open',
  ...fields
})
const items = [
  item(1, { state: 'closed', pull_request: { merged_at: '2026-10-21' } }),
  item(2, { state: 'closed', draft: true }),
  item(3, { draft: true }), item(4), item(5), item(6)
]
const prs = classify(items, [4, 2, 3, 1].map(id => item(id)), [item(5), item(4)])

test('all six statuses follow priority even with overlapping reviews', () => {
  assert.deepEqual(prs.map(pr => pr.status),
    ['Merged', 'Closed', 'Draft', 'Approved', 'Changes requested', 'Waiting for review'])
  assert.equal(classify([item(2, { state: 'closed' })], [item(2)], [])[0].status, 'Closed')
})

test('username cleanup and length limits', () => {
  assert.equal(cleanUsername('  @Dev-42 '), 'Dev-42')
  assert.equal(cleanUsername('a'.repeat(39)).length, 39)
  for (const name of ['', '@', '@@name', 'a b', 'a_b', 'a'.repeat(40)]) {
    assert.throws(() => cleanUsername(name))
  }
})

test('calendar validation rejects invalid dates', () => {
  assert.ok(validDate('2024-02-29'))
  for (const date of ['', '2025-02-29', '2025-13-01', '12/01/2025']) assert.ok(!validDate(date))
})

test('repository filtering ignores case and accepts multiple names', () => {
  const other = item(7, { repository_url: 'https://api.github.com/repos/User/other' })
  const list = [items[0], other]
  assert.equal(classify(list, [], [], repositories(' ')).length, 2)
  assert.deepEqual(classify(list, [], [], repositories('abc/docs, TEAM/App')), [prs[0]])
  for (const bad of ['repo', 'a/', '/b', 'a/b/c', 'a/b,', 'a/b c', 'a/..']) {
    assert.throws(() => repositories(bad))
  }
})

test('only unreported merged and approved PRs are ready', () => {
  assert.deepEqual(readyToReport(prs, new Set()), [prs[0], prs[3]])
  assert.deepEqual(readyToReport(prs, new Set([prs[0].url])), [prs[3]])
})

test('singular message', () => {
  assert.equal(message([prs[3]]), 'Hi! My SWoC PR was approved:\nFix 4\nhttps://github.com/Team/app/pull/4')
})

test('plural message', () => {
  assert.equal(message([prs[3], prs[0]]), 'Hi! My SWoC PRs have an update:\n\nApproved (1)\n• Fix 4\n  https://github.com/Team/app/pull/4\n\nMerged (1)\n• Fix 1\n  https://github.com/Team/app/pull/1')
})

test('empty results produce no message', () => {
  assert.deepEqual(readyToReport([], new Set()), [])
  assert.equal(message([]), '')
})

test('rejects malformed owner names before filtering', () => {
  for (const repo of ['-team/docs', 'team-/docs', 'a--b/docs', 'K/docs']) {
    assert.throws(() => repositories(repo), /owner\/repo/)
  }
})

test('invalid review matches cannot silently change status', () => {
  assert.throws(() => classify(items, [{}], []), /GitHub/)
  assert.throws(() => classify(items, [], [{ html_url: null }]), /GitHub/)
})

test('unsafe links cannot enter the draft or report history', () => {
  for (const html_url of ['javascript:alert(1)', 'https://github.com/a/b/pull/1\n- extra', 'https://github.com.example.org/o/r/pull/1', undefined]) {
    assert.throws(() => classify([item(1, { html_url })], [], []), /GitHub/)
  }
})

test('malformed PR data fails the entire list', () => {
  for (const fields of [{ title: null }, { created_at: 'invalid' }, { repository_url: 'bad' },
    { state: 'unknown' }, { draft: 'false' }]) {
    assert.throws(() => classify([item(1), item(2, fields)], [], []), /GitHub/)
  }
})

test('a title cannot add another report line', () => {
  const [pr] = classify([item(1, { title: 'Fix\r\n- [Merged] fake' })], [item(1)], [])
  assert.equal(message([pr]), 'Hi! My SWoC PR was approved:\nFix - [Merged] fake\n' + pr.url)
})

// Minimal browser controls keep the actual page handlers testable without a DOM dependency.
class Control {
  disabled = false
  children = []
  dataset = {}
  value = ''
  set textContent(text) { this.text = String(text); this.children = [] }
  get textContent() { return this.text }
  append(...nodes) { this.children.push(...nodes) }
  replaceChildren(...nodes) { this.children = nodes }
  setAttribute() {}
  focus() {}
  select() { this.selected = true }
  click() { return this.onclick() }
  querySelector(tag) {
    for (const node of this.children) {
      const match = node.tag === tag ? node : node.querySelector(tag)
      if (match) return match
    }
  }
}

async function page(t, fetch) {
  const controls = {}
  const control = id => controls[id] ??= new Control()
  const saved = new Map()
  const mocks = {
    document: {
      getElementById: control, querySelector: control,
      createElement: tag => Object.assign(new Control(), { tag })
    },
    localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    navigator: {}, fetch
  }
  for (const [key, value] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
    Object.defineProperty(globalThis, key, { value, configurable: true })
  }
  await import('./app.js?test=' + encodeURIComponent(t.name))
  controls.username.value = ' @Dev-42 '
  controls.since.value = '2026-10-01'
  return { controls, saved, submit: () => controls.form.onsubmit({ preventDefault() {} }) }
}

test('one failure clears results even when another search stalls', { timeout: 1500 }, async t => {
  const { controls, submit } = await page(t, url => url.includes('approved')
    ? Promise.resolve({ status: 422 }) : new Promise(() => {}))
  controls.sample.click()
  await submit()
  assert.equal(controls.error.textContent, "GitHub can't find that username.")
  assert.equal(controls.check.disabled, false)
  assert.equal(controls.message.value, '')
  assert.equal(controls.allCount.textContent, '0')
  assert.equal(controls.readyCount.textContent, '0')
})

test('sample changes and copying never enter saved reports', async t => {
  const calls = []
  const { controls, saved, submit } = await page(t, async url => {
    calls.push(new URL(url).searchParams)
    return { ok: true, json: async () => ({ items: [item(9, { title: '<img onerror=bad>' })] }) }
  })
  controls.sample.click()
  assert.equal(controls.allCount.textContent, '6')
  controls.mark.click()
  assert.equal(saved.size, 0)
  assert.equal(calls.length, 0)
  controls.repos.value = 'TEAM/App'
  const pending = submit()
  assert.equal(controls.check.disabled, true)
  assert.deepEqual(calls.map(q => q.get('q')), ['', ' review:approved', ' review:changes_requested']
    .map(suffix => 'type:pr author:Dev-42 created:>=2026-10-01' + suffix))
  await pending
  assert.equal(controls.ready.querySelector('a').textContent, '<img onerror=bad>')
  await controls.copy.click()
  assert.ok(controls.message.selected)
  assert.equal(saved.has('pr-ping:reported'), false)
  controls.mark.click()
  controls.sampleAgain.click()
  controls.mark.click()
  assert.deepEqual(JSON.parse(saved.get('pr-ping:reported')), [item(9).html_url])
  await submit()
  assert.equal(controls.readyCount.textContent, '0')
  controls.all.querySelector('button').click()
  assert.deepEqual(JSON.parse(saved.get('pr-ping:reported')), [])
})

test('each search can fail independently without leaving stale results or retrying', async t => {
  let calls = 0
  let failed
  let code
  const { controls, submit } = await page(t, async url => {
    const { origin, pathname, searchParams } = new URL(url)
    assert.equal(origin + pathname, 'https://api.github.com/search/issues')
    assert.deepEqual(['sort', 'order', 'per_page'].map(k => searchParams.get(k)), ['created', 'desc', '100'])
    if (calls++ !== failed) return { ok: true, json: async () => ({ items: [item(1)] }) }
    if (!code) throw new TypeError('offline')
    return { status: code, headers: new Headers({ 'x-ratelimit-reset': '1900000000' }) }
  })
  for (const [index, status] of [[0, 403], [1, 429], [2, 500], [2, 0]]) {
    calls = 0
    failed = index
    code = status
    controls.sample.click()
    await submit()
    assert.equal(calls, 3)
    assert.equal(controls.allCount.textContent, '0')
    assert.equal(controls.message.value, '')
    assert.equal(controls.check.disabled, false)
    if (status === 403 || status === 429) {
      assert.match(controls.error.textContent, /rate limit/)
      assert.ok(controls.error.textContent.includes(new Date(1900000000000).toLocaleTimeString()))
    } else assert.match(controls.error.textContent, status ? /HTTP 500/ : /connection/)
  }
})

test('bad storage and failed writes leave reporting usable in memory', async t => {
  const { controls, saved, submit } = await page(t, async () => ({
    ok: true, json: async () => ({ items: [item(1)], total_count: 101, incomplete_results: true })
  }))
  saved.set('pr-ping:reported', '{')
  localStorage.setItem = () => { throw new Error('blocked') }
  await import('./app.js?corrupt')
  assert.match(controls.storage.textContent, /storage/)
  controls.username.value = 'dev'
  await submit()
  assert.match(controls.notice.textContent, /newest 100.*incomplete/)
  controls.mark.click()
  await submit()
  assert.equal(controls.emptyTitle.textContent, 'Nothing new to report')
  controls.all.querySelector('button').click()
  assert.equal(controls.readyCount.textContent, '1')
  controls.repos.value = 'other/docs'
  await submit()
  assert.equal(controls.emptyTitle.textContent, 'No PRs found')
})

test('edited text survives reporting the last PR and Undo until a fresh check or sample', async t => {
  const { controls, submit } = await page(t, async () => ({
    ok: true, json: async () => ({ items: [item(1)] })
  }))
  const { message: draft, feedback, copy, sampleAgain, warning } = controls
  await submit()
  const original = draft.value
  const edited = '  Hi organizers!\n\n' + original + '\nThanks!  '
  draft.value = edited
  draft.oninput()
  controls.mark.click()
  assert.equal(controls.readyCount.textContent, '0')
  assert.equal(draft.value, edited)
  assert.equal(draft.disabled, false)
  assert.equal(copy.disabled, false)
  assert.equal(warning.textContent, 'Your edits were kept, so this may not match the selected PRs.')
  feedback.querySelector('button').click()
  assert.equal(controls.readyCount.textContent, '1')
  assert.equal(draft.value, edited)
  assert.equal(warning.textContent, 'Your edits were kept, so this may not match the selected PRs.')
  await submit()
  assert.equal(draft.value, original)
  draft.value = edited
  draft.oninput()
  sampleAgain.click()
  assert.match(draft.value, /^Hi! My SWoC PRs have/)
  untick(controls.ready.children[1])
  controls.mark.click()
  controls.selectAll.checked = true
  controls.selectAll.onchange()
  assert.match(draft.value, /^Hi! My SWoC PR was merged:/)
})

test('selection keeps search order and generates only ticked PRs, including none', () => {
  const ready = readyToReport(prs, new Set())
  const unticked = new Set()
  assert.deepEqual(selectedPRs(ready, unticked), [prs[0], prs[3]])
  unticked.add(prs[0].url)
  assert.equal(message(selectedPRs(ready, unticked)), message([prs[3]]))
  unticked.add(prs[3].url)
  assert.equal(message(selectedPRs(ready, unticked), 'Priya'), '')
})

test('optional organizer greeting handles whitespace, line breaks and length', () => {
  assert.equal(message(prs, '  '), message(prs))
  assert.match(message([prs[0], prs[3]], ' Priya '), /^Hi Priya! My SWoC PRs have an update:\n/)
  assert.match(message([prs[0]], 'Priya\r\nR\u2028S\u2029T'), /^Hi Priya R S T! My SWoC PR was merged:\n/)
  assert.equal(organizerName('A'.repeat(51)), 'A'.repeat(50))
})

function untick(row) {
  const box = row.querySelector('input')
  assert.equal(box.checked, true)
  box.checked = false
  box.onchange()
}

function type(control, value) {
  control.value = value
  control.oninput()
}

test('edited text survives selection and name changes until Reset uses both', async t => {
  const { controls: c } = await page(t)
  c.sample.click()
  const original = c.message.value
  const edit = '  Personal note\n' + original + '\n '
  type(c.message, edit)
  untick(c.ready.children[0])
  assert.equal(c.message.value, edit)
  assert.equal(c.mismatch.hidden, false)
  assert.equal(c.selectAll.indeterminate, true)
  type(c.organizer, 'Priya')
  assert.equal(c.message.value, edit)
  assert.equal(c.mark.textContent, 'Mark 1 as reported')
  c.resetMessage.click()
  assert.equal(c.message.value, 'Hi Priya! My SWoC PR was merged:\nFix keyboard navigation in the sidebar\nhttps://github.com/snowpack-club/web/pull/118')
  assert.equal(c.mismatch.hidden, true)
  c.selectAll.checked = false
  c.selectAll.onchange()
  assert.equal(c.message.value, '')
  assert.equal(c.copy.disabled, true)
  assert.equal(c.mark.disabled, true)
  assert.equal(c.readyCount.textContent, '2')
  assert.equal(c.all.querySelector('button'), undefined)
  c.selectAll.checked = true
  c.selectAll.onchange()
  assert.equal(c.message.value, original.replace('Hi!', 'Hi Priya!'))
})

const threePRs = async () => ({ ok: true, json: async () => ({ items: [item(7), item(8), item(9)] }) })

test('mark only selected PRs and undo the batch without ticking the skipped PR', async t => {
  const { controls: c, submit, saved } = await page(t, threePRs)
  await submit()
  untick(c.ready.children[1])
  assert.equal(c.mark.textContent, 'Mark 2 as reported')
  const original = c.message.value
  c.mark.click()
  assert.deepEqual(JSON.parse(saved.get('pr-ping:reported')), [item(7).html_url, item(9).html_url])
  assert.equal(c.readyCount.textContent, '1')
  assert.equal(c.mark.disabled, true)
  assert.equal(c.message.value, '')
  assert.equal(c.ready.querySelector('input').checked, false)
  c.feedback.querySelector('button').click()
  assert.equal(c.readyCount.textContent, '3')
  assert.equal(c.message.value, original)
  assert.deepEqual(JSON.parse(saved.get('pr-ping:reported')), [])
})

test('bulk Undo stays available with the composer hidden and supports individual restores', async t => {
  const { controls: c } = await page(t)
  assert.equal(c.results.hidden, true)
  assert.equal(c.welcome.hidden, false)
  c.sample.click()
  assert.equal(c.welcome.hidden, true)
  assert.equal(c.sampleAgain.hidden, false)
  c.mark.click()
  assert.equal(c.composer.hidden, true)
  assert.equal(c.history.hidden, false)
  assert.equal(c.emptyTitle.textContent, 'Nothing new to report')
  c.feedback.querySelector('button').click()
  assert.equal(c.readyCount.textContent, '2')
  c.mark.click()
  c.all.querySelector('button').click()
  assert.equal(c.readyCount.textContent, '1')
  c.feedback.querySelector('button').click()
  assert.equal(c.readyCount.textContent, '2')
  assert.equal(c.feedback.querySelector('button'), undefined)
})

test('sample edits and reports never change saved names or history, even across runs', async t => {
  const { controls: c, submit, saved } = await page(t, threePRs)
  c.sample.click()
  type(c.organizer, 'Trial')
  c.mark.click()
  assert.equal(saved.size, 0)
  await submit()
  assert.equal(c.organizer.value, '')
  type(c.organizer, 'Priya')
  assert.equal(JSON.parse(saved.get('pr-ping:organizer')), 'Priya')
  const before = [...saved]
  c.sampleAgain.click()
  assert.equal(c.organizer.value, 'Priya')
  type(c.organizer, 'Other')
  c.mark.click()
  c.sampleAgain.click()
  assert.equal(c.mark.textContent, 'Mark 2 as reported')
  assert.equal(c.organizer.value, 'Priya')
  assert.deepEqual([...saved], before)
  await submit()
  assert.match(c.message.value, /^Hi Priya!/)
})

test('invalid filters open before searching and summary reflects the inputs', async t => {
  let calls = 0
  const { controls: c, submit } = await page(t, () => { calls++ })
  type(c.repos, 'Team/app')
  assert.match(c.filterSummary.textContent, /1 Oct 2026, Team\/app/)
  type(c.repos, 'bad')
  await submit()
  assert.equal(c.filters.open, true)
  assert.match(c.error.textContent, /owner\/repo/)
  c.filters.open = false
  type(c.since, '')
  await submit()
  assert.equal(c.filters.open, true)
  assert.match(c.error.textContent, /valid Created since/)
  assert.equal(calls, 0)
})

test('one merged PR has a title and link without a group or bullet', () => {
  assert.equal(message([prs[0]], 'Priya'), 'Hi Priya! My SWoC PR was merged:\nFix 1\nhttps://github.com/Team/app/pull/1')
})

test('approved comes first, group order is stable and empty groups are omitted', () => {
  const another = { ...prs[0], title: 'Fix 2', url: item(2).html_url }
  const merged = 'Merged (2)\n• Fix 1\n  ' + prs[0].url + '\n\n• Fix 2\n  ' + another.url
  const intro = 'Hi Priya! My SWoC PRs have an update:\n\n'
  assert.equal(message([prs[0], another], 'Priya'), intro + merged)
  assert.equal(message([prs[0], prs[3], another], 'Priya'),
    intro + 'Approved (1)\n• Fix 4\n  ' + prs[3].url + '\n\n' + merged)
})

test('own repositories start unticked and remain selectable after a username field edit', async t => {
  const own = item(1, { repository_url: 'https://api.github.com/repos/dEV-42/app', html_url: 'https://github.com/dEV-42/app/pull/1' })
  const { controls: c, submit } = await page(t, async () => ({
    ok: true, json: async () => ({ items: [own, item(4)] })
  }))
  assert.equal(ownRepository({ repo: 'Dev-420/app' }, 'Dev-42'), false)
  await submit()
  assert.equal(c.readyCount.textContent, '2')
  const box = c.ready.querySelector('input')
  assert.equal(box.checked, false)
  assert.equal(c.selectAll.indeterminate, true)
  assert.equal(c.message.value, message([prs[3]]))
  c.username.value = 'Team'
  box.checked = true
  box.onchange()
  assert.match(c.message.value, /Approved \(2\)/)
  assert.ok(c.message.value.includes(own.html_url))
  c.mark.click()
  c.feedback.querySelector('button').click()
  assert.equal(c.ready.querySelector('input').checked, true)
  await submit()
  assert.equal(c.ready.querySelector('input').checked, true)
  assert.equal(c.ready.children[1].querySelector('input').checked, false)
})
