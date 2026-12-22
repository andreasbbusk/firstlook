import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist/ui' },
  pack: [
    { entry: ['src/server/cli.ts'], format: 'esm', platform: 'node', fixedExtension: false },
    {
      entry: ['src/recorder/recorder.ts'],
      format: 'iife',
      platform: 'browser',
      outputOptions: { entryFileNames: 'recorder.js' },
      clean: false,
    },
  ],
  test: { include: ['src/**/*.test.ts'] },
  fmt: { semi: false, singleQuote: true },
  lint: { options: { typeAware: true, typeCheck: true } },
})
