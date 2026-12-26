/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#211A17',
        walnut: '#34261F',
        deepforest: '#26352B',
        olive: {
          DEFAULT: '#7A8064',
          dark: '#575D45',
          soft: '#ECEEE4',
        },
        ivory: '#F7F0E5',
        linen: '#E9DDCC',
        paper: '#FCF8F0',
        brass: {
          DEFAULT: '#B99A62',
          dark: '#6E562E',
          soft: '#F4ECDD',
        },
        terracotta: {
          DEFAULT: '#A8664B',
          dark: '#8E4B33',
          soft: '#F4E5DE',
        },
        burgundy: {
          DEFAULT: '#784E4B',
          dark: '#5B3836',
          soft: '#F0E3E2',
        },
        ink: {
          DEFAULT: '#26211D',
          muted: '#594C40',
        },
        warmwhite: '#F9F4EA',
        secondarybrown: '#827263',
        warmborder: '#D5C2A6',
        inputborder: '#937E66',
        /* Semantic compatibility tokens */
        parchment: '#F7F0E5',
        antique: '#E9DDCC',
        espresso: '#34261F',
        copper: {
          DEFAULT: '#A8664B',
          dark: '#8E4B33',
          soft: '#F4E5DE',
        },
        gold: {
          DEFAULT: '#B99A62',
          dark: '#6E562E',
          soft: '#F4ECDD',
        },
        sepia: '#594C40',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        editorial: ['"Playfair Display"', '"Cormorant Garamond"', 'Georgia', 'serif'],
        body: ['"Lora"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        hand: ['"Caveat"', 'cursive'],
      },
      boxShadow: {
        exhibition:
          '0 28px 60px -24px rgba(33, 26, 23, 0.56), 0 8px 20px -6px rgba(33, 26, 23, 0.28)',
        memoir:
          '0 16px 36px -18px rgba(52, 38, 31, 0.2), 0 2px 8px -2px rgba(33, 26, 23, 0.08)',
        photo:
          '0 18px 34px -14px rgba(33, 26, 23, 0.44), 0 4px 10px -2px rgba(33, 26, 23, 0.16)',
        soft: '0 4px 14px -4px rgba(33, 26, 23, 0.12)',
        card: '0 10px 26px -14px rgba(33, 26, 23, 0.18)',
      },
    },
  },
  plugins: [],
}
