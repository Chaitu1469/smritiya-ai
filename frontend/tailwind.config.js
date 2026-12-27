/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#F3F0E9',
        surface: '#FAF9F5',
        surface2: '#EAE6DC',
        stone: '#DDDCD4',
        olive: '#414B3B',
        forest: '#35483A',
        sage: '#A4AD96',
        ink: '#292D28',
        secondaryInk: '#77786E',
        mutedInk: '#99988D',
        hairline: '#D9D5CA',
        terracotta: '#A66D53',
        brass: '#A38B62',
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"DM Serif Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        subtle: '0 1px 2px rgba(41, 45, 40, 0.04)',
        archive: '0 8px 24px -14px rgba(41, 45, 40, 0.12)',
        popover: '0 16px 36px -14px rgba(41, 45, 40, 0.18), 0 0 0 1px #D9D5CA',
      },
    },
  },
  plugins: [],
}
