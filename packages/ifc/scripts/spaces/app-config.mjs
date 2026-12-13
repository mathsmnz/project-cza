import { fileURLToPath, pathToFileURL } from 'node:url'

// Real screens and controls, with only project data, file transport and WASM location local to this test.
export async function appConfig(require) {
  const { default: vue } = await import(
    pathToFileURL(require.resolve('@vitejs/plugin-vue')).href
  )
  const app = (name) =>
    fileURLToPath(
      new URL('../../../../apps/' + name + '/src/', import.meta.url),
    ).replaceAll('\\', '/')
  const fixtures = {
    '@/api/axios':
      'export const fetchProtectedFileUrl=async()=>"/base.ifc"; export async function uploadProjectFile(file){if(file.type!=="image/png") throw Error("Arquivo inesperado")}',
    '@/stores/data.js':
      'export const useDataStore=()=>({getSelectionId:"base"})',
    '@/stores/projects.ts': 'export const useProjectsStore=()=>({})',
    pinia:
      'import {ref} from "vue"; export const storeToRefs=()=>({currentProject:ref({id:"demo",baseArea:42})})',
  }
  return {
    resolve: {
      dedupe: ['vue'],
      alias: {
        '@cza/ui/styles.css': require.resolve('@cza/ui/styles.css'),
        '@cza/ui': require.resolve('@cza/ui'),
      },
    },
    plugins: [
      vue(),
      {
        name: 'ifc-screen-fixtures',
        enforce: 'pre',
        resolveId(id) {
          const key = id.replace('@/api/axios.ts', '@/api/axios')
          if (Object.hasOwn(fixtures, key)) return '\0' + key
          if (id.startsWith('@/'))
            return (
              app(
                id.includes('useConfigurationIfc')
                  ? 'editor-cza'
                  : 'sistema-cza',
              ) +
              id.slice(2) +
              (id.includes('/composables/') ? '.ts' : '')
            )
        },
        load(id) {
          if (id[0] === '\0') return fixtures[id.slice(1)]
        },
        transform(code, id) {
          if (id.endsWith('/ifc/src/core/index.ts'))
            return (
              'import localWasm from "web-ifc/web-ifc.wasm?url";\n' +
              code
                .replace(
                  'await loader.setup()',
                  'loader.settings.autoSetWasm=false; loader.settings.customLocateFileHandler=()=>localWasm; await loader.setup()',
                )
                .replace(
                  'register(viewer, ctx)',
                  'register(viewer, ctx); window.testScene=ctx',
                )
            )
        },
      },
    ],
  }
}
