import { AVATARS } from "@vechirka/shared";

interface Props {
  avatar: number;
  size?: number;
  dimmed?: boolean;
  vip?: boolean;
  offline?: boolean;
}

export function Avatar({ avatar, size = 56, dimmed, vip, offline }: Props) {
  const a = AVATARS[avatar] ?? AVATARS[0];
  return (
    <div className="relative inline-block" style={{ width: size, height: size }}>
      <div
        className={`flex h-full w-full items-center justify-center rounded-full shadow-[inset_0_-4px_0_rgb(0_0_0/0.2)] transition ${
          dimmed || offline ? "opacity-40 grayscale" : ""
        }`}
        style={{ background: a.color, fontSize: size * 0.55 }}
      >
        <span className="leading-none">{a.emoji}</span>
      </div>
      {vip && (
        <span className="absolute -top-2 -right-1 rotate-12" style={{ fontSize: size * 0.4 }} title="VIP">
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
