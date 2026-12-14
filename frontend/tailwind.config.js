/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--bg-canvas) / <alpha-value>)",
        surface: "rgb(var(--bg-surface) / <alpha-value>)",
        raised: "rgb(var(--bg-raised) / <alpha-value>)",
        input: "rgb(var(--bg-input) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        "line-strong": "rgb(var(--line-strong) / <alpha-value>)",
        fg: "rgb(var(--fg) / <alpha-value>)",
        "fg-muted": "rgb(var(--fg-muted) / <alpha-value>)",
        "fg-placeholder": "rgb(var(--fg-placeholder) / <alpha-value>)",
        "primary-from": "rgb(var(--primary-from) / <alpha-value>)",
        "primary-to": "rgb(var(--primary-to) / <alpha-value>)",
        link: "rgb(var(--link) / <alpha-value>)",
        ai: "rgb(var(--ai) / <alpha-value>)",
        "success-solid": "rgb(var(--success-solid) / <alpha-value>)",
        "success-fg": "rgb(var(--success-fg) / <alpha-value>)",
        "warning-fg": "rgb(var(--warning-fg) / <alpha-value>)",
        "warning-line": "rgb(var(--warning-line) / <alpha-value>)",
        "danger-solid": "rgb(var(--danger-solid) / <alpha-value>)",
        "danger-fg": "rgb(var(--danger-fg) / <alpha-value>)",
        "info-fg": "rgb(var(--info-fg) / <alpha-value>)",
        gold: "rgb(var(--gold) / <alpha-value>)",
        streak: "rgb(var(--streak) / <alpha-value>)",
        focus: "rgb(var(--focus) / <alpha-value>)",
      },
      borderRadius: {
        card: "16px",
        control: "12px",
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};
