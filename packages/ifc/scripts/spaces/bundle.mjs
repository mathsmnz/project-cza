import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
// Compile the same entry for the initial report and the offline page.
const require = createRequire(
  new URL('../../../../apps/sistema-cza/package.json', import.meta.url),
)
const { build } = await import(pathToFileURL(require.resolve('vite')).href)
const entry = fileURLToPath(new URL('diagnose.mjs', import.meta.url))
const bundle = await build({
  configFile: false,
  logLevel: 'warn',
  build: { lib: { entry, formats: ['es'] }, write: false },
})
const chunk = (Array.isArray(bundle) ? bundle[0] : bundle).output.find(
  (item) => item.type === 'chunk' && item.isEntry,
)
export const analysisUrl =
  'data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64')
