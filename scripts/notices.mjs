import { readFileSync, readdirSync } from 'node:fs'

export const notices = [
  'three',
  'react',
  'react-dom',
  'lucide-react',
  'pbf',
  '@fontsource-variable/inter',
  '@fontsource/ibm-plex-mono',
].map((name) => {
  const dir = 'node_modules/' + name
  const file = readdirSync(dir).find((f) => /^license(\.|$)/i.test(f))
  return name + '\n' + readFileSync(dir + '/' + file, 'utf8')
})
notices.push(readFileSync('public/map-data.md', 'utf8'))
notices.push(
  'The station announcements use synthetic speech rendered with Kokoro-82M (Apache-2.0) and blended voices. No MTA audio recordings are included. Model information at https://huggingface.co/hexgrad/Kokoro-82M',
)
