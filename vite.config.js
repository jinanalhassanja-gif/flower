import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Builds one self-contained page (code, phrases and fonts inlined) into docs/,
// so it opens with a double-click and GitHub Pages can serve it from /docs.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { outDir: 'docs', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 3000 },
})
