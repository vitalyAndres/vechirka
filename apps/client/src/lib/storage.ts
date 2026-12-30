/** Постійний ідентифікатор пристрою гравця: дозволяє повернутися в гру після перезавантаження. */
export function getPlayerId(): string {
  let id = localStorage.getItem("vk.playerId");
  if (!id) {
    id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem("vk.playerId", id);
  }
  return id;
}

export interface PlayerSession {
  code: string;
  name: string;
  avatar?: number;
}

export const playerSession = {
  get(): PlayerSession | null {
    try {
      return JSON.parse(localStorage.getItem("vk.session") ?? "null");
    } catch {
      return null;
    }
  },
  set(s: PlayerSession) {
    localStorage.setItem("vk.session", JSON.stringify(s));
  },
  clear() {
    localStorage.removeItem("vk.session");
  },
};

export const lastName = {
  get: () => localStorage.getItem("vk.name") ?? "",
  set: (n: string) => localStorage.setItem("vk.name", n),
};

/** Як вимовляти це ім'я — щоб не налаштовувати щоразу */
export const lastSay = {
  get(): { name: string; say: string } | null {
    try {
      return JSON.parse(localStorage.getItem("vk.say") ?? "null");
    } catch {
      return null;
    }
  },
  set: (s: { name: string; say: string }) => localStorage.setItem("vk.say", JSON.stringify(s)),
};

export interface HostSession {
  code: string;
  hostKey: string;
}

export const hostSession = {
  get(): HostSession | null {
    try {
      return JSON.parse(sessionStorage.getItem("vk.host") ?? "null");
    } catch {
      return null;
    }
  },
  set(s: HostSession) {
    sessionStorage.setItem("vk.host", JSON.stringify(s));
  },
  clear() {
    sessionStorage.removeItem("vk.host");
  },
};
