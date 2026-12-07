/** Generated product illustrations (no external or copyrighted imagery). */
const TONES: Record<string, [string, string]> = {
  sand: ["#e9dcc4", "#b49a6c"], clay: ["#ecd2c4", "#a8674a"], moss: ["#dbe4cf", "#5f7a45"], ink: ["#d9dde3", "#2b3440"],
  plum: ["#e4d6e3", "#6e4766"], sea: ["#d2e4e6", "#2f6f78"], rose: ["#f0d9dc", "#a24f5f"], slate: ["#dcdfe4", "#4d5a6b"],
  rust: ["#efd6c8", "#9c4a2a"], olive: ["#e2e2cc", "#6b6a34"],
};

export function ProductArt({ kind, tone, variant, className = "" }: { kind: "headphones" | "speaker"; tone: string; variant: number; className?: string }) {
  const [bg, fg] = TONES[tone] ?? TONES.slate!;
  return (
    <svg viewBox="0 0 160 120" className={className} style={{ background: bg }} aria-hidden="true">
      <rect width="160" height="120" rx="12" fill={bg} />
      {kind === "headphones" ? (
        <g fill="none" stroke={fg} strokeLinecap="round">
          <path d={variant === 2 ? "M48 70 C48 30, 112 30, 112 70" : "M46 72 C46 26, 114 26, 114 72"} strokeWidth="7" />
          <rect x={variant === 3 ? 36 : 34} y="62" width="22" height="34" rx="9" fill={fg} stroke="none" />
          <rect x={variant === 3 ? 102 : 104} y="62" width="22" height="34" rx="9" fill={fg} stroke="none" />
          {variant === 1 && <circle cx="45" cy="79" r="5" fill={bg} stroke="none" />}
        </g>
      ) : (
        <g>
          {variant === 2 ? <rect x="44" y="24" width="72" height="76" rx="14" fill={fg} />
            : variant === 3 ? <rect x="34" y="42" width="92" height="50" rx="25" fill={fg} />
            : <rect x="52" y="22" width="56" height="80" rx="28" fill={fg} />}
          <circle cx="80" cy={variant === 3 ? 67 : 62} r={variant === 3 ? 14 : 16} fill={bg} opacity="0.9" />
          <circle cx="80" cy={variant === 3 ? 67 : 62} r="6" fill={fg} />
        </g>
      )}
    </svg>
  );
}
