/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        base: '#EDF2F9',          // main background + card surface (neumorphism needs them equal)
        surface: '#F4F7FC',
        sky: { 100: '#DCE9FB', 200: '#C5DBF8', 300: '#A9C8F3' }, // primary / secondary light blue
        accent: { DEFAULT: '#2F63D9', dark: '#254FB0' },          // accent blue (white text = 5.9:1)
        ink: '#1F2937',           // primary text
        muted: '#5B6678',         // secondary text (5.0:1 on base)
        line: '#D9E2EF',
        ok: '#15803D',
        warn: '#B45309',
        bad: '#B91C1C',
      },
      borderRadius: { card: '16px', ctl: '12px' },
      boxShadow: {
        raised: '7px 7px 16px #D1DAE8, -7px -7px 16px #FFFFFF',
        soft: '4px 4px 10px #D6DEEB, -4px -4px 10px #FFFFFF',
        inset: 'inset 3px 3px 7px #D1DAE8, inset -3px -3px 7px #FFFFFF',
        pressed: 'inset 2px 2px 5px #C5D0E2, inset -2px -2px 5px #FFFFFF',
      },
    },
  },
  plugins: [],
};
