import { AVATARS } from "@vechirka/shared";

interface Props {
  avatar: number;
  size?: number;
  dimmed?: boolean;
  vip?: boolean;
  offline?: boolean;
  /** Легке погойдування (idle-анімація) */
  bob?: boolean;
  /** Затримка анімації, щоб аватарки гойдалися не синхронно */
  seed?: number;
}

export function Avatar({ avatar, size = 56, dimmed, vip, offline, bob, seed = avatar }: Props) {
  const a = AVATARS[avatar] ?? AVATARS[0];
  return (
    <div
      className={`relative inline-block shrink-0 ${bob && !offline ? "animate-bob" : ""}`}
      style={{ width: size, height: size, animationDelay: `${-(seed * 0.37) % 2.4}s` }}
    >
      <div
        className={`flex h-full w-full items-center justify-center rounded-full transition ${
          dimmed || offline ? "opacity-40 grayscale" : ""
        }`}
        style={{
          background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${a.color} 60%, white), ${a.color} 60%)`,
          border: `${Math.max(2, size / 22)}px solid var(--color-ink)`,
          boxShadow: `0 ${Math.max(2, size / 16)}px 0 var(--color-ink), inset 0 -${size / 12}px 0 rgb(0 0 0 / 0.18)`,
          fontSize: size * 0.52,
        }}
      >
        <span className="leading-none drop-shadow-[0_2px_0_rgb(0_0_0/0.15)]">{a.emoji}</span>
      </div>
      {vip && (
        <span className="absolute -top-[22%] -right-[8%] rotate-[18deg] drop-shadow" style={{ fontSize: size * 0.42 }} title="VIP">
          👑
        </span>
      )}
      {offline && (
        <span className="absolute -right-1 -bottom-1" style={{ fontSize: size * 0.35 }} title="Немає зв'язку">
          📵
        </span>
      )}
    </div>
  );
}
