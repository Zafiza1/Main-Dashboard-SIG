/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Space Grotesk", "Inter", "sans-serif"],
      },
      colors: {
        sig: {
          bg: "#04070F",
          panel: "rgba(10, 18, 34, 0.55)",
          line: "rgba(94, 148, 255, 0.14)",
        },
      },
    },
  },
  plugins: [],
};
