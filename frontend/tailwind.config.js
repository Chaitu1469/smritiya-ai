/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        parchment: '#F3E8D5',
        aged: '#EADCC5',
        paper: '#FFF8EB',
        card: '#F8EFDF',
        ink: '#49372B',
        sepia: '#806B57',
        walnut: '#60432F',
        gold: {
          DEFAULT: '#B18A50',
          dark: '#8F6D3B',
          soft: '#F2E7D2',
        },
        olive: {
          DEFAULT: '#747A54',
          dark: '#5B6040',
          soft: '#ECEEE3',
        },
        terracotta: {
          DEFAULT: '#A65D43',
          dark: '#8A4A33',
          soft: '#EFE0D6',
        },
        warmborder: '#D6C2A5',
        /* Semantic aliases preserved for utility harmony */
        ivory: '#F3E8D5',
        cream: '#EADCC5',
        sand: '#D6C2A5',
        espresso: '#49372B',
        umber: '#806B57',
        forest: {
          DEFAULT: '#747A54',
          dark: '#5B6040',
          soft: '#ECEEE3',
        },
        amberwarm: '#B18A50',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        body: ['"Lora"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        hand: ['"Caveat"', 'cursive'],
      },
      boxShadow: {
        card: '0 10px 28px -12px rgba(73, 55, 43, 0.16), 0 2px 6px -1px rgba(96, 67, 47, 0.08)',
        soft: '0 4px 14px -4px rgba(73, 55, 43, 0.12)',
        album: '0 16px 36px -16px rgba(73, 55, 43, 0.22), inset 0 0 0 1px rgba(214, 194, 165, 0.7)',
        photo: '0 8px 20px -6px rgba(73, 55, 43, 0.25)',
      },
    },
  },
  plugins: [],
}
