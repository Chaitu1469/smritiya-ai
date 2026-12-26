/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        obsidian: '#080B12',
        abyss: '#0D1220',
        surface: '#121A29',
        surface2: '#182235',
        indigoAccent: '#8B7CFF',
        voiceCyan: '#46D9C6',
        mintGlow: '#A5F3E5',
        ink: '#F4F6FC',
        slateText: '#9AA7BA',
        mutedText: '#64748B',
        hairline: '#243047',
        danger: '#FF6B75',
        success: '#4DD4A5',
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Space Grotesk', 'Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        surface: '0 12px 36px -14px rgba(4, 7, 15, 0.72), 0 0 0 1px rgba(36, 48, 71, 0.65)',
        panel: '0 24px 64px -22px rgba(3, 6, 14, 0.85), 0 0 0 1px rgba(36, 48, 71, 0.8)',
        accent: '0 10px 28px -10px rgba(139, 124, 255, 0.35)',
        voice: '0 10px 28px -10px rgba(70, 217, 198, 0.3)',
      },
    },
  },
  plugins: [],
}
