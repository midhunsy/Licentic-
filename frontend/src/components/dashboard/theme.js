/**
 * Shared dashboard palette (see kit.jsx). The brand entries are CSS variables that follow the
 * theme colour chosen in Customize; to make a lighter tint of one, use
 * `color-mix(in srgb, ${T.blue} 12%, transparent)` (hex alpha suffixes don't work on variables).
 */
// Same keys the older screens use, mapped onto the newer screens' palette (Tailwind gray / sky)
export const T = {
  navy: "var(--brand-700)", // the theme colour (Customize), darker: primary buttons, icon tiles
  navyLight: "var(--brand-600)",
  blue: "var(--brand-600)",
  blueDark: "var(--brand-700)",
  cyan: "var(--brand-400)",
  cyanSoft: "var(--brand-200)",
  skyBg: "var(--brand-50)",
  white: "#FFFFFF",
  offWhite: "#F9FAFB",
  textDark: "#111827",
  textMid: "#4B5563",
  textLight: "#9CA3AF",
  border: "#E5E7EB",
  green: "#059669",
  greenSoft: "#D1FAE5",
  red: "#DC2626",
  redSoft: "#FEE2E2",
  amber: "#D97706",
  amberSoft: "#FEF3C7",
  purple: "#7C3AED",
  purpleSoft: "#EDE9FE",
  indigo: "#4F46E5",
  indigoSoft: "#E0E7FF",
  orange: "#EA580C",
  orangeSoft: "#FFEDD5",
  bgGradient: "#F9FAFB",
  shadow: "0 1px 2px 0 rgba(16,24,40,0.05)",
  shadowLg: "0 1px 3px 0 rgba(16,24,40,0.08), 0 1px 2px -1px rgba(16,24,40,0.06)",
  shadowHover: "0 4px 12px -2px rgba(16,24,40,0.10)",
};
