/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#eefbf3',
          100: '#d6f5e3',
          200: '#b0eacb',
          300: '#7dd8ad',
          400: '#48be8a',
          500: '#25a26e',
          600: '#188358',
          700: '#146849',
          800: '#12533b',
          900: '#104532',
        },
        surface: {
          900: '#0b0f14',
          800: '#111720',
          700: '#1a2232',
          600: '#243045',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 20px rgba(37,162,110,0.25)',
        'glow-red': '0 0 20px rgba(239,68,68,0.25)',
      },
    },
  },
  plugins: [],
}
