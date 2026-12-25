/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FAF6F0',
        cream: '#F3ECE1',
        sand: '#E7DDD0',
        espresso: '#261E19',
        umber: '#5F534A',
        terracotta: {
          DEFAULT: '#C45B3B',
          dark: '#A4462A',
          soft: '#F7E7E0',
        },
        forest: {
          DEFAULT: '#1F4D3A',
          dark: '#163A2B',
          soft: '#E4EFE9',
        },
        amberwarm: '#B97828',
      },
      fontFamily: {
        serif: ['"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 30px -12px rgba(38, 30, 25, 0.08)',
        soft: '0 2px 12px -4px rgba(38, 30, 25, 0.06)',
      },
    },
  },
  plugins: [],
}
