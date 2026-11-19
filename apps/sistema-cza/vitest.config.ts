import { fileURLToPath } from 'node:url'
import { mergeConfig, defineConfig, configDefaults } from 'vitest/config'
import viteConfig from './vite.config'

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      alias: {
        '@vue/test-utils': fileURLToPath(
          new URL(
            './node_modules/@vue/test-utils/dist/vue-test-utils.esm-bundler.mjs',
            import.meta.url,
          ),
        ),
      },
    },
    test: {
      environment: 'jsdom',
      server: { deps: { inline: [/vue/, /pinia/] } },
      exclude: [...configDefaults.exclude, 'e2e/**'],
      root: fileURLToPath(new URL('./', import.meta.url)),
    },
  }),
)
