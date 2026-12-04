import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * The demo build only (`--mode ios-demo`): ship /demo-route.json, the file
 * that steers it (src/demo/driver.ts). Emitted here rather than kept in
 * public/, so neither the website nor the real app ever carries it.
 * n = 0 means nothing has been asked yet: the app stays where it opened.
 */
function demoRouteFile(): Plugin {
  return {
    name: 'focus-guild-demo-route',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'demo-route.json',
        source: JSON.stringify({ n: 0, path: '/', line: 'night' }),
      })
    },
  }
}

/**
 * Where node_modules really lives. In a git worktree it can be a link into
 * another checkout; the dev server then refuses to serve files from it (the
 * bundled font files, for one: every page fell back to system fonts). Allowing
 * the real folder, and this project, fixes that and changes nothing when
 * node_modules is an ordinary folder.
 */
function servable(): string[] {
  const here = fileURLToPath(new URL('.', import.meta.url))
  try {
    return [here, realpathSync(new URL('./node_modules', import.meta.url))]
  } catch {
    return [here]
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'ios-demo' ? [demoRouteFile()] : [])],
  server: {
    host: '127.0.0.1',
    fs: { allow: servable() },
  },
}))
