import type { Config } from 'tailwindcss';
import formsPlugin from '@tailwindcss/forms';

export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: 'hsl(222 47% 8%)',
        surface: 'hsl(222 35% 12%)',
        'surface-hover': 'hsl(222 30% 16%)',
        border: 'hsl(222 20% 20%)',
        primary: {
          DEFAULT: 'hsl(142 71% 45%)',
          glow: 'hsl(142 71% 45% / 0.15)',
        },
        accent: 'hsl(45 93% 58%)',
        text: {
          primary: 'hsl(0 0% 95%)',
          secondary: 'hsl(222 15% 55%)',
        },
        danger: 'hsl(0 72% 51%)',
        warning: 'hsl(38 92% 50%)',
        success: 'hsl(142 71% 45%)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        urdu: ['"Noto Nastaliq Urdu"', 'serif'],
        arabic: ['"Noto Naskh Arabic"', 'serif'],
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.85)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.2s ease-out',
        'scale-in': 'scale-in 0.25s ease-out',
      },
    },
  },
  plugins: [formsPlugin],
} satisfies Config;
