import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist/ui' },
  pack: [
    { entry: ['src/server/cli.ts'], format: 'esm', platform: 'node', fixedExtension: false },
    ...['recorder', 'still'].map((name) => ({
      entry: [`src/${name}/${name}.ts`],
      format: 'iife' as const,
      platform: 'browser' as const,
      outputOptions: { entryFileNames: `${name}.js` },
      clean: false,
    })),
  ],
  test: { include: ['src/**/*.test.ts'] },
  fmt: { semi: false, singleQuote: true },
  lint: { options: { typeAware: true, typeCheck: true } },
})
