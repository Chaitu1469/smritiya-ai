/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#F6F5F0',
        surface: '#FFFFFF',
        surface2: '#EEF0E8',
        forest: '#304A39',
        forestDeep: '#223629',
        olive: '#687B5A',
        sage: '#B7C3A9',
        coral: '#D78F77',
        coralDeep: '#B56B52',
        peach: '#F3DCD0',
        ink: '#28332B',
        secondaryInk: '#747B70',
        hairline: '#E4E5DC',
      },
      fontFamily: {
        sans: [
          'Manrope',
          'Inter',
          'Noto Sans Telugu',
          'Noto Sans Devanagari',
          'Noto Sans Tamil',
          'Noto Sans Kannada',
          'Noto Sans Malayalam',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        serif: ['"DM Serif Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        subtle: '0 2px 8px -2px rgba(40, 51, 43, 0.05)',
        editorial: '0 20px 50px -24px rgba(40, 51, 43, 0.16)',
        card: '0 10px 30px -18px rgba(40, 51, 43, 0.12)',
        popover: '0 18px 42px -14px rgba(40, 51, 43, 0.2), 0 0 0 1px #E4E5DC',
      },
    },
  },
  plugins: [],
}
