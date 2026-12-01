/** Tailwind CSS 3.4, run through PostCSS. Colours are the contrast-checked tokens; status colours keep one meaning each. */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#0D0F10", 2: "#1F2326", soft: "#AEB5BA" },
        muted: "#5E666B",
        soft: "#F7F8F9",
        line: "#E4E7EA",
        lime: "#CEF888",
        link: "#245EFE",
        water: "#4D7CFE",
        track: "#EDF0F3",
        ok: { DEFAULT: "#127F41", tint: "#E8F7EE" },
        bad: { DEFAULT: "#DC0000", tint: "#FFEDED" },
        warn: { DEFAULT: "#A95A0B", tint: "#FFF4E5" },
        check: { DEFAULT: "#5E666B", tint: "#EEF0F2" },
        demo: { DEFAULT: "#4F26D9", tint: "#EFEBFD" },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      borderWidth: { 1.5: "1.5px" },
      boxShadow: { press: "0 3px 0 #0D0F10", "press-sm": "0 2px 0 #0D0F10", card: "0 1px 2px rgb(13 15 16 / 6%)" },
      letterSpacing: { display: "-0.04em", tightish: "-0.02em" },
      transitionTimingFunction: { out: "cubic-bezier(0.2, 0, 0, 1)" },
    },
  },
  plugins: [],
};
