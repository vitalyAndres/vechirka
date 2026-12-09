import { ROOM_CODE_LENGTH } from "@vechirka/shared";

/** Коди кімнат, які зараз зайняті в цьому процесі. */
const used = new Set<string>();

/** Цифровий код: зручно вводити з телефону незалежно від розкладки. */
export function allocateRoomCode(): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    let code = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += Math.floor(Math.random() * 10);
    if (code.startsWith("0")) continue;
    if (!used.has(code)) {
      used.add(code);
      return code;
    }
  }
  throw new Error("Немає вільних кодів кімнат");
}

export function releaseRoomCode(code: string) {
  used.delete(code);
}
