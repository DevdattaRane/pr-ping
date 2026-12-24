const examples = [
  ['winter-labs/docs', 42, 'Add a quickstart guide for contributors', 'Approved'],
  ['snowpack-club/web', 118, 'Fix keyboard navigation in the sidebar', 'Merged'],
  ['winter-labs/docs', 39, 'Update the installation examples', 'Changes requested'],
  ['snowpack-club/web', 102, 'Add loading states to search results', 'Waiting for review'],
  ['winter-labs/tools', 23, 'Improve error messages for invalid dates', 'Draft'],
  ['winter-labs/tools', 17, 'Remove unused configuration options', 'Closed']
]

export const sample = examples.map(([repo, number, title, status], index) => ({
  repo, title, status,
  url: `https://github.com/${repo}/pull/${number}`,
  created: `2026-12-${22 - index * 2}`
}))
