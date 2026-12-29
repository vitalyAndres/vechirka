import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { BLUFF_LIE_MAX, GENERATE_MAX, QUIZ_OPTION_MAX, type GenerateRequest, type PackView } from "@vechirka/shared";

export const AI_MODEL = "claude-opus-5-5";

export interface GenerateInput extends GenerateRequest {
  pack: PackView;
  /** Наявні питання гри — щоб не повторюватися */
  existing: string[];
}

/** Генератор чернеток: повертає сирі елементи, які далі перевіряє спільна валідація */
export type DraftGenerator = (input: GenerateInput) => Promise<Record<string, unknown>[]>;

export class AiError extends Error {}

/** Чи налаштовано доступ до API (ключ або токен у змінних середовища) */
export function aiConfigured() {
  return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

const BluffSchema = z.object({
  items: z.array(
    z.object({
      category: z.string(),
      text: z.string(),
      answer: z.string(),
      accept: z.array(z.string()),
      decoys: z.array(z.string()),
      note: z.string(),
    }),
  ),
});

const DuelSchema = z.object({
  items: z.array(z.object({ text: z.string(), kind: z.enum(["duel", "showdown"]) })),
});

const AliasSchema = z.object({
  items: z.array(
    z.object({
      level: z.enum(["easy", "medium", "hard"]),
      word: z.string(),
      accept: z.array(z.string()),
      clues: z.array(z.string()),
      note: z.string(),
    }),
  ),
});

const CloserSchema = z.object({
  items: z.array(
    z.object({
      category: z.string(),
      text: z.string(),
      answer: z.number(),
      unit: z.string(),
      note: z.string(),
    }),
  ),
});

const WisdomSchema = z.object({
  items: z.array(z.object({ start: z.string(), ending: z.string(), note: z.string() })),
});

const SingSchema = z.object({
  items: z.array(
    z.object({
      lang: z.enum(["en", "uk"]),
      title: z.string(),
      by: z.string(),
      year: z.string(),
      ok: z.array(z.string()),
      who: z.array(z.string()),
      tr: z.string(),
      say1: z.string(),
      say2: z.string(),
      say3: z.string(),
      kind: z.string(),
      doc1: z.string(),
      doc2: z.string(),
      doc3: z.string(),
    }),
  ),
});

const QuizSchema = z.object({
  items: z.array(
    z.object({
      category: z.string(),
      text: z.string(),
      answer: z.string(),
      wrong: z.array(z.string()),
      note: z.string(),
    }),
  ),
});

const COMMON = `You write content for "Рятівник вечірки" (Party Saver), a party-game platform for groups of friends in Ukraine. Players use their phones; the questions appear on a shared TV.

Language: natural, modern, literary Ukrainian — no surzhyk, no Russianisms, no Russian cultural references. Ukrainian and world culture are welcome.
Players can be of any gender, so avoid gendered verb forms about the player (write "ти зробиш", not "ти зробив/зробила").`;

function audience(pack: PackView) {
  return pack.adult
    ? `This pack is marked 18+ for a party of adults who want it spicy: frank sex jokes, body humor, drinking, embarrassing confessions and strong Ukrainian profanity (мат) are welcome — be bold, not bland or censored. Hard limits: nothing involving minors, no sexual violence or non-consent, no hate speech or slurs against groups, nothing about real private people.`
    : `This pack is for a general audience (adults and teenagers together): keep it clean — no profanity, no sexual content, no cruelty.`;
}

function bluffPrompt(input: GenerateInput) {
  const system = `${COMMON}

Game "Вигадай!" (bluff trivia). The TV shows a strange-but-true fact with one blank (______). Every player secretly types a fake answer that sounds believable; then everyone sees the real answer mixed with the fakes and tries to pick the truth. Points come from finding the truth and from fooling friends.

What makes a great item:
- The fact is TRUE and verifiable. This matters more than anything: players hunt for the truth, so a false "fact" ruins the round. Include only facts you are confident about; skip anything you are unsure of.
- The fact is HARD: most adults have never heard it. Skip viral trivia, school knowledge and anything whose answer the text gives away.
- The real answer is surprising, so the truth is hard to guess — yet the blank invites many plausible fakes (names, objects, places, actions, reasons).
- The answer is short: 1–3 words, at most ${BLUFF_LIE_MAX} characters. The fact text is at most 200 characters and contains exactly one "______".
- The answer is NEVER a number, a year, a fraction or a percentage, neither in digits nor in words: such items are rejected.
- "accept": other spellings of the same correct answer (e.g. "потяг" for "поїзд"), so players who type the truth by accident are caught.
- "decoys": 3 believable wrong answers of the same type as the real one — used when there are too few players.
- "category": one or two words (e.g. "Тварини", "Історія", "Їжа").
- "note": a short source or explanation (in Ukrainian) so an editor can verify the fact quickly.
- Vary the categories and the type of answer across items.

${audience(input.pack)}`;
  return { system, schema: BluffSchema };
}

function duelPrompt(input: GenerateInput) {
  const kindLine =
    input.kind === "duel"
      ? `Make every item kind "duel".`
      : input.kind === "showdown"
        ? `Make every item kind "showdown".`
        : `Make about 80% of the items kind "duel" and about 20% kind "showdown".`;
  const system = `${COMMON}

Game "Хто смішніше?" (duel of funny answers). Two players get the same prompt and each writes a short funny answer (up to 60 characters); the others vote for the funnier one. In the final round ("showdown") everyone answers one prompt together.

What makes a great prompt:
- Open-ended, so there is no single "right" answer and many funny directions: "Найгірша назва для…", "Що насправді думає…", "Справжня причина, чому…".
- Short and instantly clear: at most 100 characters, no question mark needed.
- It does not contain a joke itself — it sets up the players' jokes.
- Everyday life, relationships, work, food, pets, Ukrainian realities, pop culture — varied topics.
- kind "duel": may contain the placeholder {name} (use it in about one in five duel prompts), which the game replaces with the name of a friend who is watching, e.g. "Що {name} приховує в шафі". Write such prompts so they work for any person.
- kind "showdown": addressed to the whole company (e.g. "Девіз цієї вечірки"); never use {name}.
${kindLine}

${audience(input.pack)}`;
  return { system, schema: DuelSchema };
}

function quizPrompt(input: GenerateInput) {
  const system = `${COMMON}

Game "Бліц-квіз" (speed trivia). The TV shows a question with four answer options; players race to tap the right one on their phones. The faster a correct answer, the more points — so questions must be readable in a few seconds.

What makes a great item:
- The correct answer is TRUE and unambiguous: exactly one option is right, and the three wrong options are definitely wrong. Include only facts you are confident about; skip anything disputed, outdated or that changes often (records, current office holders, recent rankings).
- Short: the question is at most 120 characters, each option at most ${QUIZ_OPTION_MAX} characters (ideally 1–3 words).
- "wrong": exactly 3 believable wrong options of the same type as the answer (all cities, all years, all animals…), so the right one does not stand out by form or length.
- A mix of difficulty: mostly "I think I know this!" questions, some easy, a few tricky. Occasional "Що з цього НЕ…" questions are welcome.
- "category": one or two words (e.g. "Географія", "Україна", "Їжа", "Кіно").
- "note": a short source or explanation (in Ukrainian) so an editor can verify quickly.
- Vary categories across items; Ukrainian topics are especially welcome.

${audience(input.pack)}`;
  return { system, schema: QuizSchema };
}

function wagonPrompt(input: GenerateInput) {
  const system = `${COMMON}

Game "Останній вагон" (darkly funny horror party trivia). Friends ride a night train that is in no timetable. Before every station the conductor (Провідниця) asks a question with four answer options; players have about 18 seconds. Those who answer wrong are taken to the next carriage for a deadly trial; the dead keep riding as ghosts and keep answering.

What makes a great item:
- The correct answer is TRUE and unambiguous: exactly one option is right, the three wrong options are definitely wrong. Include only facts you are confident about; skip disputed, outdated or changing facts.
- Short: the question is at most 140 characters, each option at most ${QUIZ_OPTION_MAX} characters (ideally 1–3 words).
- "wrong": exactly 3 believable wrong options of the same type as the answer.
- Medium difficulty: people should hesitate. Topics that suit the night atmosphere are welcome — Ukrainian folklore and demonology (мавки, домовик, відьми), Gogol, Kotsiubynsky, night animals, the Moon and stars, Halloween and Ivan Kupala traditions — mixed with general knowledge (history, nature, science, food, music, geography, language).
- "category": one or two words (e.g. "Фольклор", "Космос", "Тварини").
- "note": a short source or explanation (in Ukrainian) so an editor can verify quickly.

${audience(input.pack)}`;
  return { system, schema: QuizSchema };
}

function aliasPrompt(input: GenerateInput) {
  const system = `${COMMON}

Game "Австралійський еліас" (word guessing). The TV shows clues to a secret word one by one, from hardest to easiest; all players race to type the word on their phones. Whoever guesses the most words wins.

What makes a great item:
- "word": one common Ukrainian noun (occasionally a two-word term) in its dictionary form, at most 30 characters. Standard Ukrainian, no russisms.
- "clues": exactly 3 clues, each at most 100 characters, ordered from the most cryptic to the most obvious. Together they must point to ONE answer. A clue must NEVER contain the word itself, its root or a cognate (for "сніговик" do not write "сніг"; for "годинник" do not write "година").
- Clues are witty and vivid, like a friend explaining the word in Alias: situations, associations, functions — not dictionary definitions.
- "accept": other answers that should also count — synonyms and common variants (e.g. "парасоля" for "парасолька"). Leave it empty when there are none. Do not put the root of a clue word here.
- "level": easy — concrete everyday things, animals and food a child knows; medium — places, professions, objects and events that need a moment of thought; hard — abstract concepts, feelings and phenomena.
- "note": empty, or a short remark for the editor.
- Vary topics and avoid near-synonyms of each other within one batch.

${audience(input.pack)}`;
  return { system, schema: AliasSchema };
}

function closerPrompt(input: GenerateInput) {
  const system = `${COMMON}

Game "Ближче до правди" (estimation). The TV shows a question whose answer is a single number; every player types their guess on the phone, and whoever is closest wins the round. Nobody is expected to know the exact answer — the fun is in estimating.

What makes a great item:
- The answer is ONE well-established number from reliable reference sources: physical constants, geography, history dates, biology, records that no longer change, well-known statistics. Include only numbers you are confident about; skip anything disputed, outdated or changing (current population, prices, live records).
- "answer": a plain number (e.g. 206, 71, -89.2, 4.6). Round sensibly when the source is approximate, and say "приблизно" in the note.
- "unit": a short unit shown next to the number: "%", "м", "км", "кг", "°C", "років", "рік" (for "in which year" questions), "тис. км", "млн років"… Empty string for a plain count. For percentages the answer is between 0 and 100.
- The question makes the unit obvious, is at most 140 characters, and asks for exactly one number ("Скільки…", "Який відсоток…", "У якому році…", "Яка висота… в метрах?").
- Surprising answers are the best: things people think they know but usually misjudge by a lot. Mix scales — small counts, percentages, big numbers, years.
- "category": one or two words (e.g. "Космос", "Тіло людини", "Україна", "Тварини").
- "note": one short sentence in Ukrainian that is shown after the reveal: a fun context or clarification, and the source if useful. At most 180 characters.
- Vary categories; Ukrainian topics are welcome.

${audience(input.pack)}`;
  return { system, schema: CloserSchema };
}

function wisdomPrompt(input: GenerateInput) {
  const system = `${COMMON}

Game "Цитати мудрєців Водопоя" (finish the saying). The TV shows only the FIRST part of a well-known saying, followed by "…"; every player writes their own funny ending on the phone, then everyone votes for the funniest. The real ending is shown afterwards.

What makes a great item:
- A real, widely known Ukrainian proverb, saying or catchphrase (прислів'я, приказка, крилатий вислів) that naturally splits into two parts: "Краще синиця в руці, ніж" + "журавель у небі". Most players should recognise it — that is what makes absurd endings funny. Never invent sayings; skip ones you are not sure are genuinely Ukrainian. No russisms and no calques from Russian sayings.
- "start": the first part, exactly as people say it, without the trailing "…" (at most 80 characters). It should stop right before the punchline, so there is room for a joke.
- "ending": the real second part, without leading dashes (at most 70 characters).
- "note": one short sentence in Ukrainian explaining the meaning (shown after voting), or empty.
- Vary themes; avoid near-duplicates of each other.

${audience(input.pack)}`;
  return { system, schema: WisdomSchema };
}

function singPrompt(input: GenerateInput) {
  const system = `${COMMON}

Game "Ду ю сінг інгліш?" (guess the song). A goat host reads three clumsy paraphrased lines of a world-famous song in the OTHER language, one by one; players type the original title on their phones.

What makes a great item:
- A real mega-hit that practically every Ukrainian adult knows by ear. Prefer modern songs (2010 or later) unless the pack is about older ones. Never invent songs, artists or years.
- "lang": language of the original — "en" for English and other foreign songs, "uk" for Ukrainian songs. If the pack title or description names one language, use only that one.
- "title": the exact original title (at most 60 characters). "by": the best-known performer, empty for folk songs. "year": four digits, or empty if you are not sure.
- "ok": 1–4 other spellings players may type, including the title written in Ukrainian letters by ear. "who": the performer in Ukrainian letters by ear.
- "tr": for "en" songs, the literal Ukrainian translation of the title; empty for "uk" songs.
- "say1", "say2", "say3": your OWN clumsy, funny paraphrase of what the song says, from the most obscure moment to the most recognizable one; at most 100 characters each. For "en" songs write them in Ukrainian, for "uk" songs in English. Paraphrase only: never quote the original lyrics or an existing translation, and never include the title.
- "kind", "doc1", "doc2", "doc3": the same song retold in Ukrainian as a dry official paper ("Протокол допиту", "Скарга сусідів"): the kind of paper and three short sentences, at most 100 characters each, without the title. Leave all four empty if it does not come out funny.

${audience(input.pack)}`;
  return { system, schema: SingSchema };
}

function userMessage(input: GenerateInput) {
  const parts = [`Write ${input.count} new items for the pack "${input.pack.title}".`];
  if (input.pack.description) parts.push(`Pack description: ${input.pack.description}`);
  if (input.topic.trim()) parts.push(`Topic: ${input.topic.trim()}`);
  if (input.notes.trim()) parts.push(`Editor's wishes: ${input.notes.trim()}`);
  if (input.existing.length)
    parts.push(
      `These items already exist — do not repeat them or make near-duplicates:\n<existing>\n${input.existing.map((e) => `- ${e}`).join("\n")}\n</existing>`,
    );
  return parts.join("\n\n");
}

/** Генерація через Claude API */
export const claudeGenerator: DraftGenerator = async (input) => {
  const count = Math.max(1, Math.min(GENERATE_MAX, Math.round(input.count)));
  type Prompt = (i: GenerateInput) => { system: string; schema: z.ZodType<{ items: Record<string, unknown>[] }> };
  const prompts: Record<string, Prompt> = {
    bluff: bluffPrompt,
    quiz: quizPrompt,
    wagon: wagonPrompt,
    alias: aliasPrompt,
    closer: closerPrompt,
    wisdom: wisdomPrompt,
    sing: singPrompt,
    duel: duelPrompt,
  };
  const { system, schema } = (prompts[input.pack.game] ?? duelPrompt)(input);
  let client: Anthropic;
  try {
    client = new Anthropic({ timeout: 5 * 60_000 });
  } catch {
    throw new AiError("Не налаштовано доступ до Claude API: задайте ANTHROPIC_API_KEY на сервері");
  }
  try {
    const response = await client.beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      // Якщо модель відмовить через фільтри безпеки — запит автоматично повториться на запасній моделі.
      fallbacks: "default",
      output_config: {
        // Для фактів важлива точність — думаємо ретельніше.
        effort: input.pack.game === "duel" ? "medium" : "high",
        format: betaZodOutputFormat(schema),
      },
      system,
      messages: [{ role: "user", content: userMessage({ ...input, count }) }],
    });
    if (response.stop_reason === "refusal") throw new AiError("Модель відмовилася генерувати цей запит. Спробуйте змінити тему або побажання");
    if (response.stop_reason === "max_tokens") throw new AiError("Відповідь вийшла задовгою. Зменште кількість і спробуйте ще раз");
    const parsed = response.parsed_output;
    if (!parsed) throw new AiError("Не вдалося розібрати відповідь моделі. Спробуйте ще раз");
    return parsed.items;
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("Ключ Claude API недійсний (ANTHROPIC_API_KEY)");
    if (e instanceof Anthropic.PermissionDeniedError) throw new AiError("У ключа API немає доступу до цієї моделі");
    if (e instanceof Anthropic.RateLimitError) throw new AiError("Перевищено ліміт запитів до Claude API. Спробуйте за хвилину");
    if (e instanceof Anthropic.APIConnectionError) throw new AiError("Немає зв'язку з Claude API");
    if (e instanceof Anthropic.APIError) throw new AiError(`Помилка Claude API (${e.status ?? "?"}): ${e.message}`);
    if (e instanceof Anthropic.AnthropicError) throw new AiError("Не налаштовано доступ до Claude API: задайте ANTHROPIC_API_KEY на сервері");
    throw e;
  }
};
