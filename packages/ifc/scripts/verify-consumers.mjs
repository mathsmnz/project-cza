import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

// Inspect actual production module graphs, not package-name/string-size guesses.
const root = fileURLToPath(new URL('../../../', import.meta.url))
for (const app of ['sistema-cza', 'editor-cza']) {
  const appRoot = resolve(root, 'apps', app)
  const require = createRequire(resolve(appRoot, 'package.json'))
  const viteRoot = dirname(require.resolve('vite/package.json'))
  const { build } = await import(
    pathToFileURL(resolve(viteRoot, 'dist/node/index.js')).href
  )
  let report
  await build({
    root: appRoot,
    configFile: resolve(appRoot, 'vite.config.ts'),
    logLevel: 'warn',
    plugins: [
      {
        name: 'verify-shared-ifc-consumers',
        generateBundle(_options, bundle) {
          const modules = [
            ...new Set(
              Object.values(bundle)
                .filter((output) => output.type === 'chunk')
                .flatMap((chunk) =>
                  Object.entries(chunk.modules)
                    .filter(([, info]) => info.renderedLength > 0)
                    .map(([id]) => id.replaceAll('\\', '/')),
                ),
            ),
          ]
          const features = [
            ...new Set(
              modules
                .map((id) => id.match(/\/packages\/ifc\/src\/([^/]+)\//)?.[1])
                .filter(Boolean),
            ),
          ].sort()
          const three = modules.filter((id) =>
            /\/three\/build\/three\.(module|cjs)(\.js)?$/.test(id),
          )
          assert(
            features.includes('core'),
            `${app} must consume shared IFC core`,
          )
          assert(
            features.includes('spaces'),
            `${app} must consume shared IFC spaces`,
          )
          for (const capability of ['presentation', 'dimensions']) {
            assert(features.includes(capability), `${app} is missing IFC ${capability}`)
          }
          assert(
            !modules.some((id) => /\/apps\/[^/]+\/src\/editor\//.test(id)),
            `${app} still bundles a local engine`,
          )
          for (const capability of ['area', 'visibility']) {
            assert.equal(
              features.includes(capability),
              app === 'editor-cza',
              `${app}: unexpected ${capability} boundary`,
            )
          }
          assert.equal(three.length, 1, `${app} must bundle one Three runtime`)
          report = {
            app,
            features,
            threeRuntimes: three.length,
            localEngineModules: 0,
          }
        },
      },
    ],
  })
  console.log(JSON.stringify(report))
}
