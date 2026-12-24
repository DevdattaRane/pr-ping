import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('./theme.js', import.meta.url), 'utf8')

function loadTheme({ dark = false, saved, blocked = false } = {}) {
  const events = {}
  const addEventListener = (name, handler) => { events[name] = handler }
  const device = { matches: dark, addEventListener }
  const root = { dataset: {} }
  const button = {
    addEventListener,
    setAttribute(name, value) { this[name] = value }
  }
  const store = new Map([['pr-ping:theme', saved]])
  runInNewContext(script, {
    window: { matchMedia: () => device },
    document: { documentElement: root, addEventListener, getElementById: () => button },
    localStorage: {
      getItem(key) {
        if (blocked) throw new Error('blocked')
        return store.get(key)
      },
      setItem(key, value) {
        if (blocked) throw new Error('blocked')
        store.set(key, value)
      }
    }
  })
  const initial = root.dataset.theme
  events.DOMContentLoaded()
  return {
    initial, button, store, click: events.click,
    theme: () => root.dataset.theme,
    changeDevice(matches) {
      device.matches = matches
      events.change()
    }
  }
}

test('theme follows device before first paint and until manual selection', () => {
  const page = loadTheme({ dark: true })
  assert.equal(page.initial, 'dark')
  assert.equal(page.button['aria-label'], 'Switch to light theme')
  page.changeDevice(false)
  assert.equal(page.theme(), 'light')
  assert.equal(page.store.get('pr-ping:theme'), undefined)
  page.click()
  assert.equal(page.store.get('pr-ping:theme'), 'dark')
  page.changeDevice(true)
  page.changeDevice(false)
  assert.equal(page.theme(), 'dark')
  page.click()
  assert.equal(page.store.get('pr-ping:theme'), 'light')
  assert.equal(page.button['aria-label'], 'Switch to dark theme')
})

test('saved light and dark choices override the device on load', () => {
  for (const saved of ['light', 'dark']) {
    const page = loadTheme({ saved, dark: saved === 'light' })
    assert.equal(page.initial, saved)
    page.changeDevice(false)
    page.changeDevice(true)
    assert.equal(page.theme(), saved)
  }
})

test('invalid saved themes keep following the device', () => {
  for (const saved of ['auto', 'Dark', '"light"', '']) {
    const page = loadTheme({ saved })
    assert.equal(page.initial, 'light')
    page.changeDevice(true)
    assert.equal(page.theme(), 'dark')
  }
})

test('blocked storage still allows a session theme override', () => {
  const page = loadTheme({ blocked: true })
  assert.equal(page.initial, 'light')
  page.click()
  page.changeDevice(true)
  page.changeDevice(false)
  assert.equal(page.theme(), 'dark')
  page.click()
  assert.equal(page.theme(), 'light')
})
