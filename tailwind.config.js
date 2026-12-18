/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        "primary": "#C8102E",
        "primary-light": "#FDF2F4",
        "primary-dark": "#9E0B22",
        "background-light": "#F8F9FA",
        "background-dark": "#230f10",
        "surface-light": "#ffffff",
        "surface-dark": "#2d1b1c",
        "border-light": "#e2e8f0",
        "border-dark": "#3f2e2f",
        "text-light": "#1e293b",
        "text-dark": "#e2e8f0",
        "subtext-light": "#64748b",
        "subtext-dark": "#94a3b8",
      },
      fontFamily: {
        "display": ["Inter", "sans-serif"],
        "sans": ["Inter", "sans-serif"]
      },
      borderRadius: {
        "DEFAULT": "0.5rem",
        "lg": "1rem",
        "xl": "1.5rem",
        "full": "9999px"
      },
    },
  },
  plugins: [],
}
