/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: '#F2E8D8',
        paper: '#FBF6EC',
        antique: '#E9D9C1',
        walnut: '#38271F',
        espresso: '#49352A',
        burgundy: {
          DEFAULT: '#754C4A',
          dark: '#5B3938',
          soft: '#EFE2DF',
        },
        copper: {
          DEFAULT: '#A56B4F',
          dark: '#87533A',
          soft: '#F1E4DB',
        },
        olive: {
          DEFAULT: '#74765A',
          dark: '#5A5C44',
          soft: '#EAEBE2',
        },
        gold: {
          DEFAULT: '#B49A68',
          dark: '#8E7546',
          soft: '#F2EBDD',
        },
        ink: '#29241F',
        sepia: '#5C4A3C',
        warmborder: '#D2C0A4',
        /* Compatibility aliases */
        ivory: '#F2E8D8',
        cream: '#E9D9C1',
        sand: '#D2C0A4',
        umber: '#5C4A3C',
        terracotta: {
          DEFAULT: '#A56B4F',
          dark: '#754C4A',
          soft: '#EFE2DF',
        },
        forest: {
          DEFAULT: '#74765A',
          dark: '#5A5C44',
          soft: '#EAEBE2',
        },
        amberwarm: '#B49A68',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        body: ['"Lora"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        hand: ['"Caveat"', 'cursive'],
      },
      boxShadow: {
        exhibition: '0 22px 48px -20px rgba(41, 36, 31, 0.42), 0 4px 12px -2px rgba(41, 36, 31, 0.18)',
        memoir: '0 12px 32px -14px rgba(56, 39, 31, 0.18), 0 2px 8px -2px rgba(56, 39, 31, 0.08)',
        photo: '0 14px 28px -10px rgba(41, 36, 31, 0.34), 0 2px 6px rgba(41, 36, 31, 0.14)',
        soft: '0 4px 14px -4px rgba(56, 39, 31, 0.12)',
        card: '0 10px 26px -12px rgba(56, 39, 31, 0.16)',
      },
    },
  },
  plugins: [],
}
