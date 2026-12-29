/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ground: '#F5F4EF',
        surface: '#FFFFFF',
        surface2: '#ECEFE8',
        stone: '#E3E5DC',
        olive: '#3E5945',
        forest: '#3E5945',
        sage: '#A7B69D',
        ink: '#29342D',
        secondaryInk: '#72796F',
        mutedInk: '#72796F',
        hairline: '#E3E5DC',
        terracotta: '#C98C68',
        peach: '#F2DDD2',
        brass: '#C98C68',
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"DM Serif Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        subtle: '0 1px 3px rgba(41, 52, 45, 0.05)',
        archive: '0 10px 28px -16px rgba(41, 52, 45, 0.14)',
        popover: '0 16px 36px -14px rgba(41, 52, 45, 0.18), 0 0 0 1px #E3E5DC',
      },
    },
  },
  plugins: [],
}
