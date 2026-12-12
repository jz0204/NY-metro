import { notices } from './notices.mjs'
import { build } from 'vite'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'

// Bundle all application code into one module and include the local basemap,
// GTFS data, image library, fonts, and styles for use without a local server.
const result = await build({
  configFile: false,
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: 100000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const files = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output)
const js = files.filter((f) => f.type === 'chunk')
if (js.length !== 1) throw Error('Expected one JS bundle')
const css = files
  .filter((f) => f.fileName.endsWith('.css'))
  .map((f) => f.source)
  .join('\n')
const assets = {}
function add(path, mime) {
  assets[path] = 'data:' + mime + ';base64,' + readFileSync('public' + path).toString('base64')
}
add('/mark.svg', 'image/svg+xml')
for (const name of ['city', 'outer', 'network', 'railway', 'corridors', 'survey', 'commuters'])
  add('/' + name + '.gz', 'application/octet-stream')
add('/announcements.bin', 'application/octet-stream')
add('/transit.wav', 'audio/wav')
for (const file of readdirSync('public/img')) add('/img/' + file, 'image/webp')
const shell = readFileSync('index.html', 'utf8')
  .replace(/<link rel="preload".*>/, '')
  .replace('/mark.svg', assets['/mark.svg'])
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(/<script type="module".*<\/script>/, () =>
    [
      '<script type="text/plain" id="acknowledgements">' + notices.join('\n\n') + '</script>',
      '<script type="module">globalThis.metroAssets=' +
        JSON.stringify(assets) +
        ';\n' +
        js[0].code.replace(/<\/script/gi, '<\\/script') +
        '\n</script>',
    ].join('\n'),
  )
mkdirSync('dist', { recursive: true })
writeFileSync('dist/MetroSim-NYC.html', shell)
console.log('Created dist/MetroSim-NYC.html')
