/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Auction-floor palette: warm charcoal room, brass paddle accent,
        // a "going-going-gone" red for urgency, muted ledger-green for wins.
        floor: {
          DEFAULT: '#1C1B19',
          surface: '#242220',
          raised: '#2D2A26',
          border: '#3A3630',
        },
        ledger: '#F2EEE4',
        brass: {
          DEFAULT: '#C9A227',
          bright: '#E0BC4A',
          dim: '#8A7220',
        },
        gavel: {
          DEFAULT: '#B23A2E',
          bright: '#D14A3C',
        },
        won: '#5C8768',
      },
      fontFamily: {
        display: ['"Fraunces"', 'serif'],
        body: ['"Inter"', 'sans-serif'],
        ledger: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
