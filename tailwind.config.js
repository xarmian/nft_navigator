/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{html,js,svelte,ts}'],

  darkMode: 'class',

  theme: {
    extend: {
      fontFamily: {
        sans: ['"Instrument Sans Variable"', 'system-ui', 'sans-serif']
      },
      colors: {
        ground: 'rgb(var(--ground) / <alpha-value>)',
        water: 'rgb(var(--water) / <alpha-value>)',
        ink: {
          DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
          2: 'rgb(var(--ink-2) / <alpha-value>)'
        },
        rule: 'rgb(var(--rule) / <alpha-value>)',
        magenta: {
          DEFAULT: 'rgb(var(--magenta) / <alpha-value>)',
          contrast: 'rgb(var(--magenta-contrast) / <alpha-value>)'
        },
        good: 'rgb(var(--good) / <alpha-value>)',
        bad: 'rgb(var(--bad) / <alpha-value>)'
      }
    }
  }
};
