/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg:      { DEFAULT: "#06060B", card: "#0C0C14", el: "#131320", hover: "#1A1A2E" },
        accent:  { DEFAULT: "#E6007A", light: "#FF2D95", dim: "#E6007A33" },
        dot:     { DEFAULT: "#E6007A", pink: "#FF2D95", purple: "#6D28D9", cyan: "#06B6D4" },
        border:  { DEFAULT: "#1A1A2E", light: "#2D2D4A" },
        success: "#00E68A",
        danger:  "#FF3B5C",
        warning: "#FFB800",
        muted:   "#4A4A6A",
        soft:    "#8B8BB0",
      },
      fontFamily: {
        sans: ["Outfit", "system-ui", "sans-serif"],
        mono: ["Space Mono", "monospace"],
        display: ["Clash Display", "Outfit", "sans-serif"],
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "dot-mesh": "radial-gradient(circle at 20% 20%, #E6007A08 0%, transparent 50%), radial-gradient(circle at 80% 80%, #6D28D908 0%, transparent 50%)",
        "hero-glow": "radial-gradient(ellipse 60% 50% at 50% -10%, #E6007A15 0%, transparent 70%)",
      },
      animation: {
        "fade-up": "fadeUp 0.7s cubic-bezier(0.16,1,0.3,1) both",
        "fade-in": "fadeIn 0.5s ease both",
        "slide-up": "slideUp 0.8s cubic-bezier(0.16,1,0.3,1) both",
        "glow-pulse": "glowPulse 3s ease-in-out infinite",
        "float": "float 6s ease-in-out infinite",
        "spin-slow": "spin 8s linear infinite",
        "shimmer": "shimmer 2s linear infinite",
        "orbit": "orbit 20s linear infinite",
      },
      keyframes: {
        fadeUp:     { "0%": { opacity: 0, transform: "translateY(30px)" }, "100%": { opacity: 1, transform: "translateY(0)" } },
        fadeIn:     { "0%": { opacity: 0 }, "100%": { opacity: 1 } },
        slideUp:    { "0%": { opacity: 0, transform: "translateY(60px) scale(0.95)" }, "100%": { opacity: 1, transform: "translateY(0) scale(1)" } },
        glowPulse:  { "0%,100%": { boxShadow: "0 0 30px #E6007A20" }, "50%": { boxShadow: "0 0 60px #E6007A40, 0 0 120px #E6007A10" } },
        float:      { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-12px)" } },
        shimmer:    { "0%": { backgroundPosition: "-200% 0" }, "100%": { backgroundPosition: "200% 0" } },
        orbit:      { "0%": { transform: "rotate(0deg) translateX(120px) rotate(0deg)" }, "100%": { transform: "rotate(360deg) translateX(120px) rotate(-360deg)" } },
      },
    },
  },
  plugins: [],
};
