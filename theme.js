(() => {
  const key = 'pr-ping:theme'
  const device = window.matchMedia('(prefers-color-scheme: dark)')
  const root = document.documentElement
  let choice
  let button

  try {
    const saved = localStorage.getItem(key)
    if (saved === 'light' || saved === 'dark') choice = saved
  } catch {}

  function apply() {
    const theme = choice ?? (device.matches ? 'dark' : 'light')
    root.dataset.theme = theme
    if (button) {
      const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
      button.setAttribute('aria-label', label)
      button.title = label
    }
  }

  apply()
  device.addEventListener('change', apply)
  document.addEventListener('DOMContentLoaded', () => {
    button = document.getElementById('theme')
    apply()
    button.addEventListener('click', () => {
      choice = root.dataset.theme === 'dark' ? 'light' : 'dark'
      apply()
      try {
        localStorage.setItem(key, choice)
      } catch {}
    })
  })
})()
