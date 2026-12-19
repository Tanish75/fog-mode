import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--color-paper)',
        card: 'var(--color-card)',
        zebra: 'var(--color-zebra)',
        ink: 'var(--color-ink)',
        muted: 'var(--color-muted)',
        rule: 'var(--color-rule)',
        railYellow: 'var(--color-railway-yellow)',
        railBlue: 'var(--color-railway-blue)',
        stampRed: 'var(--color-stamp-red)',
        safeGreen: 'var(--color-safe-green)',
      },
      fontFamily: {
        display: ['Barlow Condensed', 'Mukta', 'sans-serif'],
        sans: ['Hanken Grotesk', 'Mukta', 'system-ui', 'sans-serif'],
        chip: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config;
