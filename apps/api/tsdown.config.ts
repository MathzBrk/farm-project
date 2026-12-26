import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/main.ts', 'src/access-cli.ts'],
  format: 'esm',
  platform: 'node',
  target: 'node26',
  outDir: 'dist',
  clean: true,
  fixedExtension: false,
  // Workspace packages ship TypeScript source, which Node will not strip inside node_modules.
  deps: { alwaysBundle: (id) => id.startsWith('@family-herd/') },
});
