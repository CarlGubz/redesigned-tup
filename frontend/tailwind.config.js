/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // TUP maroon, tuned for WCAG AA contrast on white
        brand: {
          50: "#FBF2F3",
          100: "#F5E1E4",
          200: "#EBC2C8",
          300: "#D9909C",
          400: "#BF5466",
          500: "#A12A3F",
          600: "#8A1630",
          700: "#7A0019",
          800: "#5E0715",
          900: "#3F0510",
        },
        gold: { 300: "#F8D774", 400: "#F2C230", 500: "#E0A800" },
        ink: { DEFAULT: "#1C1917", soft: "#44403C", mute: "#78716C" },
        paper: "#FAF8F5",
      },
      fontFamily: {
        sans: ['"Public Sans"', "system-ui", "sans-serif"],
        display: ['"Source Serif 4"', "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgb(28 25 23 / 0.04), 0 4px 16px rgb(28 25 23 / 0.06)",
        lift: "0 8px 30px rgb(28 25 23 / 0.12)",
      },
      keyframes: {
        "fade-up": { from: { opacity: 0, transform: "translateY(8px)" }, to: { opacity: 1, transform: "none" } },
      },
      animation: { "fade-up": "fade-up .25s ease-out both" },
    },
  },
  plugins: [],
};
