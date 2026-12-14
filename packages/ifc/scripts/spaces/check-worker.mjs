import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(
  new URL('../../../../apps/sistema-cza/package.json', import.meta.url),
)
const { build } = await import(pathToFileURL(require.resolve('vite')).href)
const root = fileURLToPath(new URL('.', import.meta.url))
const viewer = process.argv.includes('--viewer')
const app = process.argv.includes('--app')
const page = app ? 'app.html' : viewer ? 'viewer.html' : 'check-worker.html'
const interactive = process.argv.includes('--interactive')
const bundle = await build({
  configFile: false,
  ...(app ? await (await import('./app-config.mjs')).appConfig(require) : {}),
  root,
  logLevel: 'warn',
  build: {
    write: false,
    rollupOptions: { input: root + page },
  },
})
const files = new Map(
  bundle.output.map((f) => [
    '/' + f.fileName,
    f.type === 'chunk' ? f.code : f.source,
  ]),
)
const read = (name) =>
  readFileSync(
    new URL(
      '../../../api/src/demo/assets/farroupilha/' + name + '.ifc',
      import.meta.url,
    ),
  )
files.set(
  '/first.ifc',
  read('7d0e869a646a7d6d83b8fc390ef62c394ebe01763e84982740b7f095bebd57c8'),
)
const sample = process.argv.find((arg) => arg.startsWith('--ifc='))?.slice(6)
files.set('/base.ifc', sample ? readFileSync(sample) : read('base'))
const batch = process.argv.includes('--batch')
const names = batch
  ? readdirSync(
      new URL('../../../api/src/demo/assets/farroupilha/', import.meta.url),
    )
      .filter((f) => /^[0-9a-f]{64}\.ifc$/.test(f))
      .sort()
  : []
files.set('/models.json', JSON.stringify(names))
const types = {
  css: 'text/css',
  html: 'text/html',
  js: 'text/javascript',
  wasm: 'application/wasm',
}
let waiting
const server = createServer((req, res) => {
  if (req.url === '/wait') {
    waiting = res
    return
  }
  if (batch && req.method === 'POST' && req.url === '/sample') {
    let result = ''
    req.on('data', (chunk) => {
      if (result.length < 2000) result += chunk
    })
    req.on('end', () => {
      console.log('SAMPLE ' + JSON.stringify(result))
      res.end()
    })
    return
  }
  if (req.method === 'POST' && req.url === '/result') {
    let result = ''
    req.on('data', (chunk) => {
      if (result.length < 2000) result += chunk
    })
    req.on('end', () => {
      console.log(result)
      process.exitCode = result.startsWith('OK ') ? 0 : 1
      res.end()
      waiting?.end()
      clearTimeout(timeout)
      server.close()
    })
    return
  }
  const pathname = req.url.split('?')[0]
  const file = names.includes(pathname.slice(1))
    ? read(pathname.slice(1, -4))
    : files.get(pathname)
  if (!file) {
    res.writeHead(404).end()
    return
  }
  res.setHeader(
    'Content-Type',
    types[pathname.split('.').pop()] ?? 'application/octet-stream',
  )
  res.end(file)
})
server.listen(0, '127.0.0.1', () =>
  console.log(
    'http://127.0.0.1:' +
      server.address().port +
      '/' +
      page +
      (viewer && !interactive ? '?verify' : ''),
  ),
)
const timeout = setTimeout(
  () => {
    process.exitCode = 1
    waiting?.end()
    server.close()
  },
  interactive ? 1800000 : 180000,
)
