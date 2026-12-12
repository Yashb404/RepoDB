export function Avatar({ login, avatarUrl, size = 20 }: { login: string; avatarUrl: string | null; size?: number }) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={`@${login}`}
        width={size}
        height={size}
        className="shrink-0 rounded-full border border-border object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-border bg-surface-3 text-[10px] font-semibold text-fg-muted uppercase"
      style={{ width: size, height: size }}
    >
      {login.slice(0, 1)}
    </span>
  );
}
