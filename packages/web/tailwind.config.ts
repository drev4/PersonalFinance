import type { Config } from 'tailwindcss';

const accent = {
  50: 'var(--color-accent-soft)',
  100: 'var(--color-accent-soft)',
  200: 'var(--color-accent-soft)',
  300: 'var(--color-accent)',
  400: 'var(--color-accent)',
  500: 'var(--color-accent)',
  600: 'var(--color-accent)',
  700: 'var(--color-accent)',
  800: 'var(--color-accent)',
  900: 'var(--color-accent)',
};
const warn = {
  50: 'var(--color-warn-soft)',
  100: 'var(--color-warn-soft)',
  200: 'var(--color-warn-soft)',
  300: 'var(--color-warn)',
  400: 'var(--color-warn)',
  500: 'var(--color-warn)',
  600: 'var(--color-warn)',
  700: 'var(--color-warn)',
  800: 'var(--color-warn)',
  900: 'var(--color-warn)',
};
const danger = {
  50: 'var(--color-danger-soft)',
  100: 'var(--color-danger-soft)',
  200: 'var(--color-danger-soft)',
  300: 'var(--color-danger)',
  400: 'var(--color-danger)',
  500: 'var(--color-danger)',
  600: 'var(--color-danger)',
  700: 'var(--color-danger)',
  800: 'var(--color-danger)',
  900: 'var(--color-danger)',
};

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Geist', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)'],
      },
      colors: {
        ground: 'var(--color-ground)',
        surface: 'var(--color-surface)',
        sunken: 'var(--color-sunken)',
        line: 'var(--color-line)',
        'field-line': 'var(--color-field-line)',
        ink: 'var(--color-ink)',
        'ink-2': 'var(--color-ink-2)',
        accent: 'var(--color-accent)',
        'on-accent': 'var(--color-on-accent)',
        'accent-soft': 'var(--color-accent-soft)',
        warn: 'var(--color-warn)',
        'warn-soft': 'var(--color-warn-soft)',
        danger: 'var(--color-danger)',
        'danger-soft': 'var(--color-danger-soft)',

        // Screens not redesigned yet use Tailwind's palette. Pointing it at the
        // tokens gives them the new theme, light and dark. New code uses the names above.
        gray: {
          50: 'var(--color-ground)',
          100: 'var(--color-sunken)',
          200: 'var(--color-line)',
          300: 'var(--color-field-line)',
          400: 'var(--color-ink-2)',
          500: 'var(--color-ink-2)',
          600: 'var(--color-ink-2)',
          700: 'var(--color-ink)',
          800: 'var(--color-ink)',
          900: 'var(--color-ink)',
          950: 'var(--color-ink)',
        },
        primary: accent,
        green: accent,
        emerald: accent,
        blue: accent,
        red: danger,
        rose: danger,
        yellow: warn,
        amber: warn,
        orange: warn,
      },
      ringOffsetColor: { DEFAULT: 'var(--color-surface)' },
      borderRadius: {
        pill: '999px',
        card: 'var(--r-card)',
        md: 'var(--radius-sm)',
        lg: 'var(--radius-sm)',
        xl: 'var(--radius-md)',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'fade-in': 'fade-in 320ms cubic-bezier(.2,.8,.2,1) both',
      },
    },
  },
  plugins: [
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('tailwindcss-animate'),
  ],
};

export default config;
