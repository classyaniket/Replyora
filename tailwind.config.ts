import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#0b1020",
          900: "#10172a",
          800: "#18233d",
          700: "#243252",
          600: "#34466f",
        },
        brand: {
          50: "#f2f3ff",
          100: "#e6e8ff",
          200: "#c9ceff",
          300: "#a3aaff",
          400: "#7c7cff",
          500: "#6a5cff",
          600: "#5a43f0",
          700: "#4a35cc",
          800: "#3c2da3",
          900: "#332a7f",
        },
        mint: {
          400: "#45d6a7",
          500: "#2abf90",
        },
        amber: {
          400: "#f6c36a",
          500: "#e8a93f",
        },
        rose: {
          400: "#f07a8d",
          500: "#e05d74",
        },
      },
      boxShadow: {
        soft: "0 1px 2px rgba(16,23,42,0.04), 0 8px 24px rgba(16,23,42,0.06)",
        lift: "0 8px 30px rgba(16,23,42,0.12)",
        glow: "0 0 0 1px rgba(106,92,255,0.18), 0 12px 32px rgba(106,92,255,0.18)",
      },
      borderRadius: {
        xl: "0.9rem",
        "2xl": "1.25rem",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.55" },
        },
      },
      animation: {
        "fade-up": "fade-up 220ms ease-out both",
        "pulse-soft": "pulse-soft 1.8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
