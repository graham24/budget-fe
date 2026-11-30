// Plugins
import Components from 'unplugin-vue-components/vite'
import Vue from '@vitejs/plugin-vue'
import Vuetify, { transformAssetUrls } from 'vite-plugin-vuetify'
import ViteFonts from 'unplugin-fonts/vite'
import VueRouter from 'unplugin-vue-router/vite'

// Utilities
import { defineConfig, type Plugin } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// Cache headers for `vite preview`. Everything under /assets/ has a content
// hash in its filename, so it can be cached forever; a new build writes new
// names. Everything else (index.html, manifest, icons) must revalidate, or
// the phone would keep booting an index.html that points at deleted assets.
// No service worker is possible here: the app is served over plain HTTP on a
// LAN IP, which isn't a secure context, so the HTTP cache is all there is.
const previewCacheHeaders: Plugin = {
  name: 'preview-cache-headers',
  configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => {
      // /api is proxied to Flask, which owns its own headers
      if (req.url?.startsWith('/api')) return next()
      const immutable = req.url?.startsWith('/assets/')
      res.setHeader(
        'Cache-Control',
        immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      )
      next()
    })
  },
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    previewCacheHeaders,
    VueRouter(),
    Vue({
      template: { transformAssetUrls },
    }),
    // https://github.com/vuetifyjs/vuetify-loader/tree/master/packages/vite-plugin#readme
    Vuetify({
      autoImport: true,
      styles: {
        configFile: 'src/styles/settings.scss',
      },
    }),
    Components(),
    ViteFonts({
      google: {
        families: [ {
          name: 'Roboto',
          styles: 'wght@100;300;400;500;700;900',
        }],
      },
    }),
  ],
  define: { 'process.env': {} },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
    extensions: [
      '.js',
      '.json',
      '.jsx',
      '.mjs',
      '.ts',
      '.tsx',
      '.vue',
    ],
  },
  server: {
    port: 5173,
    // Proxy API calls to the local Flask backend so the page and the API
    // share one origin — works from any device on the LAN without CORS or
    // a hardcoded localhost API URL (VITE_API_BASE_URL=/api).
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  // `npm run serve`: the production build the phone's home-screen PWA uses.
  // The dev server can't be used for that: its HMR client calls
  // location.reload() whenever its websocket reconnects, and iOS drops the
  // socket every time the PWA goes to the background, so every reopen was a
  // full page reload. Same /api proxy as the dev server, so it stays one origin.
  preview: {
    host: true,
    port: Number(process.env.PREVIEW_PORT ?? 4173),
    strictPort: true,
    // Served publicly via the Cloudflare Tunnel (behind Cloudflare Access).
    allowedHosts: ['debriefmoney.com'],
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  css: {
    preprocessorOptions: {
      sass: {
        api: 'modern-compiler',
      },
    },
  },
})
