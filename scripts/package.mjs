// Make a self-contained site alongside the editable project.
// Only retire old versioned assets written by Vite.
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
const root = 'dist/site'
if (!existsSync(root + '/index.html') || !existsSync('dist/MetroSim-NYC.html')) {
  throw Error('Run npm run package to build both editions')
}
cpSync(root, 'site', { recursive: true })
for (const key of readdirSync('site/assets')) {
  if (!/-[\w-]{8}\.(js|css|woff2?)$/.test(key)) continue
  if (!existsSync(root + '/assets/' + key)) unlinkSync('site/assets/' + key)
}
mkdirSync('downloads', { recursive: true })
copyFileSync('dist/MetroSim-NYC.html', 'downloads/MetroSim-NYC.html')
