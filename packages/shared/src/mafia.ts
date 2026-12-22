/**
 * «Мафія»: ведучий — сам застосунок. Телефон роздає ролі, веде ніч і лічить голоси,
 * а на ТВ живе вулиця Ліхтарна: у кожного гравця свій будинок.
 */

export type MafiaMode = "main" | "classic" | "wild";

export type MafiaPhase =
  | "intro"
  | "roles"
  | "dusk"
  | "night"
  | "dawn"
  | "paper"
  | "talk"
  | "vote"
  | "count"
  | "plea"
  | "revote"
  | "exile"
  | "truth"
  | "final";

export type MafiaRole = "don" | "goon" | "editor" | "cop" | "doctor" | "barman" | "watch" | "jester" | "citizen";
/** Блазень грає сам за себе, але мафії не рахується */
export type MafiaTeam = "mafia" | "town" | "self";

export interface MafiaRoleInfo {
  title: string;
  team: MafiaTeam;
  /** Що роль робить — одним рядком для ТВ і картки */
  text: string;
  /** Мета на картці */
  goal: string;
}

const TOWN_GOAL = "Знайти мафію й вигнати її з міста";
const MAFIA_GOAL = "Дожити до ранку, коли вас буде не менше, ніж решти";

export const MAFIA_ROLES: Record<MafiaRole, MafiaRoleInfo> = {
  don: { title: "Дон", team: "mafia", text: "Щоночі обирає жертву. Останнє слово в мафії — за тобою", goal: MAFIA_GOAL },
  goon: { title: "Мафія", team: "mafia", text: "Разом із Доном обирає жертву. Не стане Дона — справу ведеш ти", goal: MAFIA_GOAL },
  editor: { title: "Редактор", team: "mafia", text: "Грає за мафію. Раз за гру може надрукувати у «Віснику» брехню", goal: MAFIA_GOAL },
  cop: { title: "Комісар", team: "town", text: "Щоночі перевіряє одну людину: мафія чи ні", goal: TOWN_GOAL },
  doctor: { title: "Лікар", team: "town", text: "Щоночі рятує один дім. Той самий двічі поспіль не можна", goal: TOWN_GOAL },
  barman: { title: "Бармен", team: "town", text: "Щоночі пригощає когось так, що та людина спить до ранку", goal: TOWN_GOAL },
  watch: { title: "Сторож", team: "town", text: "Щоночі стереже один дім і бачить, хто до нього приходить", goal: TOWN_GOAL },
  jester: { title: "Блазень", team: "self", text: "Мрія проста: щоб тебе вигнали голосуванням", goal: "Зробити так, щоб місто проголосувало проти тебе" },
  citizen: { title: "Містянин", team: "town", text: "Ночами спить, удень думає. У кишені є одна корисна дрібничка", goal: TOWN_GOAL },
};

export const MAFIA_ROLE_ORDER: MafiaRole[] = ["don", "goon", "editor", "cop", "doctor", "barman", "watch", "jester", "citizen"];

/** Дрібнички містян: кожна спрацьовує раз за гру */
export type MafiaPocket = "lock" | "lamp" | "bell";
export const MAFIA_POCKETS: Record<MafiaPocket, { title: string; text: string }> = {
  lock: { title: "Засув", text: "На одну ніч зачиняє твій дім: мафія не увійде" },
  lamp: { title: "Ліхтарик", text: "Раз уночі можна підгледіти, чи виходить хтось із дому" },
  bell: { title: "Дзвоник", text: "Раз на голосуванні твій голос рахують за два" },
};

/** Чому підозра: репліка над будинком на ТВ */
export const MAFIA_WHY = [
  { id: "quiet", text: "Мовчить підозріло" },
  { id: "loud", text: "Забагато балакає" },
  { id: "eyes", text: "Очі бігають" },
  { id: "laugh", text: "Сміх не до місця" },
  { id: "votes", text: "Дивно голосує" },
  { id: "proof", text: "Маю докази" },
] as const;
export type MafiaWhy = (typeof MAFIA_WHY)[number]["id"];

/** Події «Божевільного міста»: щодня інша умова */
export type MafiaEvent = "silence" | "masks" | "open" | "curfew" | "rain" | "extra";
export const MAFIA_EVENTS: Record<MafiaEvent, { title: string; text: string }> = {
  silence: { title: "День мовчання", text: "Вголос ні слова. Лише телефони, жести й погляди" },
  masks: { title: "Маскарад", text: "Голоси порахують, але хто як голосує — таємниця" },
  open: { title: "Відкрите голосування", text: "Кожен голос видно одразу, щойно його віддано" },
  curfew: { title: "Комендантська година", text: "На розмови вдвічі менше часу" },
  rain: { title: "Злива", text: "Дощ змиває сліди: доказів у газеті сьогодні нема" },
  extra: { title: "Подвійний наклад", text: "У «Віснику» одразу два докази" },
};

/** Доказ у ранковій газеті */
export type MafiaClueKind = "among" | "boots" | "diff" | "same" | "safe" | "walkers";
export interface MafiaClue {
  kind: MafiaClueKind;
  ids: string[];
  n?: number;
}

export function mafiaClueText(c: MafiaClue, name: (id: string) => string): { title: string; text: string } {
  const names = c.ids.map(name);
  const all = names.length > 1 ? `${names.slice(0, -1).join(", ")} і ${names[names.length - 1]}` : names[0] ?? "";
  switch (c.kind) {
    case "among":
      return { title: "Хтось із трьох — мафія", text: all };
    case "boots":
      return { title: "Мокрі черевики під дверима", text: `Уночі з дому виходить: ${all}` };
    case "diff":
      return { title: "По різні боки закону", text: all };
    case "same":
      return { title: "По один бік закону", text: all };
    case "safe":
      return { title: "Хтось із двох точно не мафія", text: all };
    case "walkers":
      return { title: "Сліди на бруківці", text: c.n === 0 ? "Цієї ночі з дому не виходить ніхто" : `Цієї ночі з дому виходять: ${c.n}` };
  }
}

/** Чи грають двоє по один бік (Блазень — не мафія) */
export const isMafia = (r: MafiaRole | undefined) => !!r && MAFIA_ROLES[r].team === "mafia";

/** Нотатка в телефоні: що стало відомо вночі */
export type MafiaNote =
  | { night: number; kind: "check"; target: string; mafia: boolean }
  | { night: number; kind: "watch"; target: string; visitors: string[] }
  | { night: number; kind: "lamp"; target: string; out: boolean }
  | { night: number; kind: "scout"; target: string; active: boolean }
  | { night: number; kind: "heal"; target: string; saved: boolean }
  | { night: number; kind: "pour"; target: string; stopped: boolean }
  | { night: number; kind: "lock"; saved: boolean }
  | { night: number; kind: "drunk" }
  | { night: number; kind: "fake"; target: string };

export type MafiaTaskKind = "kill" | "scout" | "check" | "heal" | "pour" | "watch" | "guess" | "lamp";

export const MAFIA_TASKS: Record<MafiaTaskKind, { title: string; text: string }> = {
  kill: { title: "Чия це остання ніч?", text: "Оберіть жертву. Якщо думки різні, вирішує Дон" },
  scout: { title: "Кого винюхати?", text: "Перша ніч без жертв. Дізнайся, чи має людина нічну роботу" },
  check: { title: "Кого перевірити?", text: "Уранці скажу, чи це мафія" },
  heal: { title: "Чий дім рятуєш?", text: "Якщо мафія прийде саме туди, людина виживе" },
  pour: { title: "Кого пригостити?", text: "Ця людина нічого не зробить до ранку" },
  watch: { title: "Чий дім стерегти?", text: "Уранці скажу, хто туди приходить" },
  guess: { title: "Хто тобі сниться?", text: "Чуття підкаже, хто мафія. За влучний сон наприкінці бали" },
  lamp: { title: "Куди посвітити?", text: "Уранці скажу, чи виходить ця людина з дому" },
};

/** Рядок хроніки: що насправді діялось */
export interface MafiaLog {
  night: number;
  kind: "kill" | "saved" | "locked" | "check" | "pour" | "fake" | "exile" | "quiet";
  by: string | null;
  target: string | null;
  /** check: чи мафія; pour: чи зірвано вбивство; exile: чи вигнано мафію */
  ok?: boolean;
}

export type MafiaWinner = "town" | "mafia";

export interface MafiaVote {
  by: string;
  /** null — «Нікого» */
  target: string | null;
  weight: number;
}

export interface MafiaPublic {
  phase: MafiaPhase;
  mode: MafiaMode;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  /** Котра ніч (і день після неї) */
  day: number;
  /** Порядок будинків на вулиці */
  order: string[];
  alive: string[];
  gone: Record<string, { how: "killed" | "exiled" | "left"; day: number; role: MafiaRole }>;
  /** Склад ролей у цій партії */
  setup: MafiaRole[];
  /** «Заплющені очі»: чия зараз черга */
  turn: "mafia" | "cop" | "doctor" | null;
  /** Скільки мешканців уже впорались уночі (без імен) */
  asleep: number;
  /** Хто відповів у фазах roles/talk/vote/revote */
  done: string[];
  event: MafiaEvent | null;
  morning: {
    victim: string | null;
    /** Мафія приходила, але всі живі */
    saved: boolean;
    clues: MafiaClue[];
    /** У чию шибку стукає привид */
    knock: string | null;
    /** Записка жертви */
    note: string | null;
  } | null;
  points: { by: string; target: string; why: MafiaWhy }[];
  claims: Record<string, MafiaRole>;
  accused: string[];
  tally: { votes: MafiaVote[]; hidden: boolean; exiled: string | null; tie: boolean; again: boolean } | null;
  truth: {
    winner: MafiaWinner;
    jester: string | null;
    roles: Record<string, MafiaRole>;
    log: MafiaLog[];
    /** Ранки з вигаданим доказом */
    fakes: number[];
    points: Record<string, number>;
  } | null;
  awards: { id: string; playerId: string; emoji: string; title: string; text: string }[];
}

export interface MafiaPrivate {
  role: MafiaRole;
  /** Свої (бачить лише мафія) */
  mates: { id: string; role: MafiaRole; pick: string | null }[];
  seen: boolean;
  /** Нічна справа; null — спи */
  task: { kind: MafiaTaskKind; targets: string[]; pick: string | null } | null;
  pocket: { id: MafiaPocket; used: boolean; armed: boolean } | null;
  /** Редактор: брехня ще в запасі */
  smear: { left: boolean; target: string | null; targets: string[] } | null;
  notes: MafiaNote[];
  /** Остання записка: на кого вказати */
  dying: { targets: string[]; pick: string | null } | null;
  vote: string | null | undefined;
  voted: boolean;
  ghost: { roles: Record<string, MafiaRole> | null; targets: string[]; haunt: string | null } | null;
}

export type MafiaAction =
  | { type: "seen" }
  | { type: "pick"; target: string }
  | { type: "arm"; on: boolean }
  | { type: "smear"; target: string | null }
  | { type: "note"; target: string }
  | { type: "point"; target: string | null; why?: MafiaWhy }
  | { type: "claim"; role: MafiaRole | null }
  | { type: "ready" }
  | { type: "vote"; target: string | null }
  | { type: "haunt"; target: string }
  | { type: "peek" };

export const MAFIA_POINTS = {
  town: 500,
  mafia: 650,
  jester: 700,
  /** За кожну пережиту ніч */
  night: 30,
  /** Голос проти мафії, яку справді вигнали */
  vote: 80,
  check: 100,
  save: 150,
  pour: 150,
  guess: 40,
  note: 80,
} as const;

export const MAFIA_MAX_DAYS = 9;

/** Чи скінчилась гра */
export function mafiaWinner(alive: MafiaRole[]): MafiaWinner | null {
  const m = alive.filter(isMafia).length;
  if (!m) return "town";
  return m * 2 >= alive.length ? "mafia" : null;
}
