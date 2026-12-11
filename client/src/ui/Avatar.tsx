export function Avatar({ login, avatarUrl, size = 20 }: { login: string; avatarUrl: string | null; size?: number }) {
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={`@${login}`}
        width={size}
        height={size}
        className="rounded-full border border-rule object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center justify-center rounded-full border border-rule bg-ink-850 text-[10px] font-semibold text-chalk-dim uppercase"
      style={{ width: size, height: size }}
    >
      {login.slice(0, 1)}
    </span>
  );
}
