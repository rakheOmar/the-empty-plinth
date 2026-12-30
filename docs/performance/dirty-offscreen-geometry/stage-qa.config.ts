import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
export default defineConfig({
  resolve:{alias:{'@':fileURLToPath(new URL('./src',import.meta.url))}},
  build:{outDir:'stage-qa-dist',rollupOptions:{input:'stage-qa.html'}},
  preview:{host:'127.0.0.1',strictPort:true}
});
