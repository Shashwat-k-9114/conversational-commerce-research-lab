/** Wordmark and mark. The mark is two offset rounded squares: a conversation, and a choice between two. */
export function Mark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className={className}>
      <rect x="2" y="5" width="16" height="16" rx="5" fill="var(--color-accent)" />
      <rect x="10" y="9" width="16" height="16" rx="5" fill="none" stroke="var(--color-ink)" strokeWidth="2" />
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark />
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-tight text-ink">Everyday Shopping Study</span>
        {!compact && <span className="block text-[12px] text-ink-3">Conversational Commerce Research Lab</span>}
      </span>
    </span>
  );
}

/** Identical in both experimental conditions. */
export function AssistantMark({ size = 28 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full bg-ink text-white" style={{ width: size, height: size }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 14 14"><path d="M2 4.5A2.5 2.5 0 0 1 4.5 2h5A2.5 2.5 0 0 1 12 4.5v3A2.5 2.5 0 0 1 9.5 10H6l-3 2.2V10.1A2.5 2.5 0 0 1 2 7.5z" fill="currentColor" /></svg>
    </span>
  );
}
