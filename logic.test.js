import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanUsername, validDate, repositories, classify, readyToReport, message } from './logic.js'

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
  assert.equal(message([prs[3]]), 'Hi! My SWoC PR has an update:\n- [Approved] Fix 4 (Team/app): https://github.com/Team/app/pull/4')
})

test('plural message', () => {
  assert.equal(message([prs[3], prs[0]]), 'Hi! My SWoC PRs have an update:\n- [Approved] Fix 4 (Team/app): https://github.com/Team/app/pull/4\n- [Merged] Fix 1 (Team/app): https://github.com/Team/app/pull/1')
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
  assert.equal(message([pr]).split('\n').length, 2)
})

// Minimal browser controls keep the actual page handlers testable without a DOM dependency.
class Control {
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
  controls.ready.children[0].querySelector('button').click()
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
  controls.ready.querySelector('button').click()
  controls.sample.click()
  controls.ready.querySelector('button').click()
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
  controls.ready.querySelector('button').click()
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
  const { message: draft, ready, feedback, copy, sample } = controls
  await submit()
  const original = draft.value
  const edited = '  Hi organizers!\n\n' + original + '\nThanks!  '
  draft.value = edited
  draft.oninput()
  ready.querySelector('button').click()
  assert.equal(controls.readyCount.textContent, '0')
  assert.equal(draft.value, edited)
  assert.equal(draft.disabled, false)
  assert.equal(copy.disabled, false)
  assert.match(feedback.textContent, /edited message was kept/)
  feedback.querySelector('button').click()
  assert.equal(controls.readyCount.textContent, '1')
  assert.equal(draft.value, edited)
  assert.match(feedback.textContent, /edited message was kept/)
  await submit()
  assert.equal(draft.value, original)
  draft.value = edited
  draft.oninput()
  sample.click()
  assert.match(draft.value, /^Hi! My SWoC PRs have/)
  ready.querySelector('button').click()
  assert.match(draft.value, /^Hi! My SWoC PR has/)
})
