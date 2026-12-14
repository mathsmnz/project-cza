// Vite loads .env.demo before configResolved, including explicit overrides.
export function demoFonts() {
  let demo = false
  return {
    name: 'cza-demo-system-fonts',
    configResolved(config: { env: Record<string, unknown> }) {
      demo = config.env.VITE_DEMO_MODE === 'true'
    },
    transformIndexHtml(html: string) {
      return demo
        ? html.replace(/<link\b[^>]*href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>/gi, '')
        : html
    },
  }
}
