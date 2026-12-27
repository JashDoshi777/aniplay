import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { availability } from './server/availability.mjs'

const api = (): Plugin => ({
  name: 'availability',
  configureServer: (s) => void s.middlewares.use('/api/available', availability),
  configurePreviewServer: (s) => void s.middlewares.use('/api/available', availability),
})

/** Lists the built files inside sw.js, so they can be stored for offline use. */
const offline = (): Plugin => {
  let files: string[] = []
  let out = ''
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (c) => void (out = resolve(c.root, c.build.outDir)),
    writeBundle: (_, bundle) => void (files = Object.keys(bundle).filter((f) => f.startsWith('assets/')).map((f) => '/' + f)),
    closeBundle() {
      const path = resolve(out, 'sw.js')
      writeFileSync(path, readFileSync(path, 'utf8').replace('const BUILD = []', `const BUILD = ${JSON.stringify(files)}`))
    },
  }
}

export default defineConfig({ plugins: [react(), api(), offline()] })
