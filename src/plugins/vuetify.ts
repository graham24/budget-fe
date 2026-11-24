import "vuetify/styles";
import { createVuetify } from "vuetify";
import type { ThemeDefinition } from "vuetify";
import { aliases, mdi } from "vuetify/iconsets/mdi";
import "@mdi/font/css/materialdesignicons.css";


// Forest palette: a deep green canvas, one mint accent, muted sage
// neutrals. Light mode is the same family on a pale sage canvas.
const light: ThemeDefinition = {
  dark: false,
  colors: {
    background: "#e9f0eb",
    surface: "#ffffff",
    "surface-variant": "#e1e9e3",
    primary: "#1f8a55",
    "primary-darken-1": "#176b42",
    "on-primary": "#ffffff",
    secondary: "#56685d",
    success: "#1f8a55",
    error: "#cc4b44",
    info: "#2f7fb8",
    warning: "#b37a1c",
    "on-background": "#0f1a14",
    "on-surface": "#0f1a14",
    outline: "#d4ded7",
  },
};

const dark: ThemeDefinition = {
  dark: true,
  colors: {
    background: "#09100c",
    surface: "#14201a",
    "surface-variant": "#1a2820",
    primary: "#6ee7a0",
    "primary-darken-1": "#4cc982",
    "on-primary": "#062414",
    secondary: "#9fb3a6",
    success: "#6ee7a0",
    error: "#f2726f",
    info: "#7cb8f0",
    warning: "#e9b45a",
    "on-background": "#e4eee8",
    "on-surface": "#e4eee8",
    outline: "#22322a",
  },
};

export default createVuetify({
  theme: {
    // follows the system until the user picks one (App.vue stores it)
    defaultTheme: (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches)
      ? 'light' : 'dark',
    themes: { light, dark }
  },
  defaults: {
    VBtn: { rounded: 'lg' },
    VCard: { rounded: 'xl' },
    VChip: { rounded: 'lg' },
  },
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: { mdi }
  },
})
