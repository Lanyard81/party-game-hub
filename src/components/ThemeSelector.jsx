export const THEMES = [
  { id: "playful", name: "High-Energy & Playful", colors: ["#4F46E5", "#F59E0B", "#FFFFFF"] },
  { id: "sleek", name: "Modern, Clean & Sleek", colors: ["#0F172A", "#14B8A6", "#94A3B8"] },
  { id: "pop", name: "Vibrant Pop", colors: ["#581C87", "#EC4899", "#FACC15"] },
  { id: "smart", name: "Trustworthy & Smart", colors: ["#1E3A8A", "#34D399", "#F87171"] },
  { id: "sunset", name: "Warm Sunset Energy", colors: ["#9A3412", "#FBBF24", "#FED7AA"] },
  { id: "forest", name: "Earthy & Calm", colors: ["#14532D", "#A3E635", "#BBF7D0"] },
  { id: "ocean", name: "Cool Ocean Breeze", colors: ["#075985", "#22D3EE", "#BAE6FD"] },
  { id: "neon", name: "Retro Neon Night", colors: ["#18181B", "#D946EF", "#A1A1AA"] },
];

export default function ThemeSelector({ value, onChange }) {
  return (
    <div className="theme-swatch-row">
      {THEMES.map((t) => (
        <div
          key={t.id}
          className={`neu-card theme-swatch ${value === t.id ? "is-active" : ""}`}
          onClick={() => onChange(t.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && onChange(t.id)}
        >
          <div className="swatch-dots">
            {t.colors.map((c) => (
              <span key={c} className="swatch-dot" style={{ background: c }} />
            ))}
          </div>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t.name}</span>
        </div>
      ))}
    </div>
  );
}
