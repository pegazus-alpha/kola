/** Tailwind CSS : palette Flag Technology (jaune, or, noir) pour Kola. */
module.exports = {
  content: ['./src/web/index.html', './src/web/app.js'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        flag: { yellow: '#FCEB32', gold: '#FECA02', deep: '#8A6A00', ink: '#0E0E0C' },
        ink: { DEFAULT: '#141412', 2: '#5F5C55', 3: '#8C887F' },
        line: { DEFAULT: '#E9E7E2', dark: '#2A2926' },
        night: { 0: '#0C0C0B', 1: '#141413', 2: '#1C1C1A', 3: '#252522' },
      },
      fontFamily: { sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'], mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'] },
      boxShadow: { soft: '0 1px 2px rgb(0 0 0 / .05)', pop: '0 12px 32px -12px rgb(0 0 0 / .25)' },
    },
  },
};
