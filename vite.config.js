import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { templateCompilerOptions } from '@tresjs/core';

const nowIso = new Date().toISOString();

export default defineConfig({
  plugins: [
    vue({
      ...templateCompilerOptions,
    }),
  ],
  optimizeDeps: {
    exclude: ['geotiff'],
    include: ['laz-perf/lib/worker'],
  },
  css: {
    devSourcemap: false,
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      maxParallelFileOps: 8,
      output: {
        manualChunks: {
          three: ['three'],
          leaflet: ['leaflet'],
          geotiff: ['geotiff'],
          proj4: ['proj4'],
        },
      },
    },
  },
  define: {
    'process.env': {},
    __BUILD_HASH__: JSON.stringify('circuit-studio'),
    __BUILD_TIME__: JSON.stringify(nowIso),
    __BUILD_MAIN_HASH__: JSON.stringify('circuit-studio'),
    __BUILD_MAIN_TIME__: JSON.stringify(nowIso),
    __BUILD_DEV_HASH__: JSON.stringify('circuit-studio'),
    __BUILD_DEV_TIME__: JSON.stringify(nowIso),
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});
