import { ALB_CONTACT_MS, ALB_STEAL_SECONDS, type AlbPlan } from "@vechirka/shared";
import type { GameContext } from "./types.ts";

/**
 * Спільні пакості Западліста для ігор з телефонами. Гра лише каже, кого можна зачепити й де,
 * а сам ефект (зникнення варіанта, «кря» замість слова) робить телефон-жертва.
 */

type Ctx = Pick<GameContext<never, never>, "players" | "random" | "now">;
type Timer = { endsAt: number } | null;

/** Чи вистачить часу фази на пакість (дотик + ще трохи, щоб гравець устиг виправити) */
export function albHasTime(ctx: Ctx, timer: Timer, after = 4000): boolean {
  return !!timer && timer.endsAt - ctx.now() >= ALB_CONTACT_MS + after;
}

export function albPick<T>(ctx: Ctx, arr: readonly T[]): T | null {
  return arr.length ? arr[Math.floor(ctx.random() * arr.length)] : null;
}

/** Випадковий гравець на зв'язку, що підходить під умову */
export function albVictim(ctx: Ctx, ok: (id: string) => boolean) {
  return albPick(
    ctx,
    ctx.players().filter((p) => p.connected && ok(p.id)),
  );
}

/** Підміняє останнє слово у відповіді, яку гравець ще пише (поле з data-alb="text") */
export function albWordSteal(ctx: Ctx, timer: Timer, writing: (id: string) => boolean): AlbPlan | null {
  if (!albHasTime(ctx, timer, 6000)) return null;
  const v = albVictim(ctx, writing);
  if (!v) return null;
  return {
    kind: "grab",
    phone: v.id,
    el: "text",
    fx: "word",
    loot: "📝",
    say: `Западліст висмикує слово прямо з телефона! ${v.name}, перевір свою відповідь.`,
  };
}

/** Дописує нуль до числа, яке гравець вводить (поле з data-alb="text") */
export function albDigit(ctx: Ctx, timer: Timer, typing: (id: string) => boolean): AlbPlan | null {
  if (!albHasTime(ctx, timer, 6000)) return null;
  const v = albVictim(ctx, typing);
  if (!v) return null;
  return {
    kind: "peck",
    phone: v.id,
    el: "text",
    fx: "digit",
    pecks: 2,
    say: `${v.name}, Западліст дзьобає ваш телефон — і в числі з'являється зайвий нуль. Уважно!`,
  };
}

/**
 * Ховає варіант для голосування (кнопка з data-alb="opt-<i>") на кілька секунд.
 * options — тексти варіантів у тому порядку, як їх бачить телефон; allowed — чи можна красти i-й.
 */
export function albOptionSteal(
  ctx: Ctx,
  timer: Timer,
  voting: (id: string) => boolean,
  options: (id: string) => string[],
  allowed: (id: string, i: number) => boolean = () => true,
): AlbPlan | null {
  if (!albHasTime(ctx, timer, ALB_STEAL_SECONDS * 1000 + 2000)) return null;
  const v = albVictim(ctx, (id) => voting(id) && options(id).some((_, i) => allowed(id, i)));
  if (!v) return null;
  const opts = options(v.id);
  const i = albPick(
    ctx,
    opts.map((_, k) => k).filter((k) => allowed(v.id, k)),
  )!;
  return {
    kind: "grab",
    phone: v.id,
    el: `opt-${i}`,
    fx: "hide",
    loot: opts[i],
    say: `Западліст цупить варіант з телефона! ${v.name}, доведеться трохи почекати.`,
  };
}
