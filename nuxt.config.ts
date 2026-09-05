// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  modules: [
    '@nuxt/eslint',
    '@nuxt/hints',
    '@nuxt/image',
    '@nuxt/test-utils',
    '@nuxtjs/color-mode',
    '@nuxtjs/tailwindcss',
    '@nuxtjs/storybook',
    'shadcn-nuxt'
  ],

  runtimeConfig: {
    public: {
      /** URL base del backend principal. Vacío = mismo origen. */
      apiURL: ''
    }
  }
})
