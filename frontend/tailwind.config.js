/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["'Syne'", "sans-serif"],
        body:    ["'DM Sans'", "sans-serif"],
        mono:    ["'JetBrains Mono'", "monospace"],
      },
      colors: {
        navy:  { 950: "#05080f", 900: "#0a0f1e", 800: "#0f1729", 700: "#162035", 600: "#1e2d4a" },
        cyan:  { 400: "#22d3ee", 500: "#06b6d4", 300: "#67e8f9" },
        emerald:{ 400: "#34d399", 500: "#10b981" },
        rose:  { 400: "#fb7185", 500: "#f43f5e" },
        amber: { 400: "#fbbf24" },
      },
      backgroundImage: {
        'grid-pattern': "linear-gradient(rgba(34,211,238,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.03) 1px, transparent 1px)",
      },
      backgroundSize: {
        'grid': '40px 40px',
      },
      boxShadow: {
        'glow-cyan':    '0 0 20px rgba(34,211,238,0.15)',
        'glow-emerald': '0 0 20px rgba(52,211,153,0.15)',
        'glow-rose':    '0 0 20px rgba(251,113,133,0.15)',
        'card':         '0 4px 24px rgba(0,0,0,0.4)',
      },
      animation: {
        'pulse-slow':  'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
        'fade-in':     'fadeIn 0.4s ease forwards',
        'slide-up':    'slideUp 0.4s ease forwards',
      },
      keyframes: {
        fadeIn:  { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: { from: { opacity: 0, transform: 'translateY(16px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      }
    },
  },
  plugins: [],
}
