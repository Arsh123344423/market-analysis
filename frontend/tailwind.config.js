/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        bg: '#0a0a0b',
        panel: '#121214',
        card: '#161619',
        raised: '#1e1e22',
        ink: '#ececef',
        ink2: '#a1a1aa',
        ink3: '#71717a',
        accent: '#2ea89c',
        neg: '#e5534b',
        pos: '#3fb97e',
        warn: '#d99b38',
      },
    },
  },
  plugins: [],
};
