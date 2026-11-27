// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: [
    ['@nuxtjs/tailwindcss', { cssPath: '~/assets/styles/main.css' }],
    // Dark mode removed — always light, ignoring OS preference and any
    // previously stored toggle value (storageKey: false disables persistence).
    ['@nuxtjs/color-mode', {
      classSuffix: '',
      preference: 'light',
      fallback: 'light',
      storageKey: false,
    }],
    '@pinia/nuxt',
  ],

    devServer: {
    host: "0.0.0.0",
    port: 3000,
  },

  // NOTE: the Nuxt dev server above listens on 3000, and the NestJS backend's
  // own default port is also 3000 — run the backend on a different port
  // (e.g. PORT=3001) or override NUXT_PUBLIC_API_BASE to match.
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'http://localhost:3001',
    },
  },

  vite: {
    server: {
      allowedHosts: [
        "https://elude-dice-flatbed.ngrok-free.dev"
      ],
    },
  },

  app: {
    head: {
      title: 'Misel Dashboard',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
      // Only the iFactis Move X mark, not the full lockup: the wordtext
      // under it is unreadable at 32px and just muddies the tab.
      //
      // /favicon.ico is listed too, and kept as a real file, because
      // browsers request it by path on their own — bookmarks and some
      // crawlers never read these tags.
      link: [
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '512x512', href: '/favicon.png' },
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      ],
    },
  },
})

