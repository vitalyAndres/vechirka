"""Будує apps/server/assets/uk-stress.bin.br — наголоси 2,8 млн українських словоформ для озвучки (tts/stress.ts).

Джерело — словник пакунка ukrainian-word-stress (lang-uk, ліцензія MIT). Він не потрібен для гри, лише для перебудови:
  python -m venv env && env/bin/pip install marisa-trie brotli
  env/bin/python build-stress.py <тека пакунка>/data/stress.trie ../assets/uk-stress.bin.br

Формат: слова за абеткою, кожне — [скільки літер спільних із попереднім][решта літер][номер наголошеної голосної].
Остання літера слова має прапорець 64. Кожні 64 слова спільна частина починається з нуля — це точки для пошуку.
"""
import sys

import brotli
import marisa_trie

VOWELS = "аеєиіїоуюя"
LETTERS = "'-абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
BLOCK = 64

src, out = sys.argv[1:]
trie = marisa_trie.BytesTrie()
trie.load(src)

stress, skip = {}, set()
for word, value in trie.items():
    w = word.lower().replace("’", "'")
    if not set(w) <= set(LETTERS) or sum(c in VOWELS for c in w) < 2:
        continue
    readings = {value} if b"\xfe" not in value else {r.split(b"\xfe")[0] for r in value.split(b"\xff") if r}
    # За́мок і замо́к: без змісту речення не розрізнити — їх не чіпаємо
    if len(readings) != 1 or not value:
        skip.add(w)
        continue
    # Два наголоси — рівноправні варіанти або складне слово, де головний другий
    at = list(readings.pop())[-1]
    if not 0 < at <= len(w) or w[at - 1] not in VOWELS:
        skip.add(w)
        continue
    n = sum(c in VOWELS for c in w[:at]) - 1
    if stress.setdefault(w, n) != n:
        skip.add(w)

code = {c: i + 1 for i, c in enumerate(LETTERS)}
words = sorted((w for w in stress if w not in skip), key=lambda w: [code[c] for c in w])
data, prev = bytearray(), ""
for i, w in enumerate(words):
    same = 0
    if i % BLOCK:
        while same < min(len(prev), len(w) - 1) and prev[same] == w[same]:
            same += 1
    data.append(same)
    data += bytes(code[c] for c in w[same:-1])
    data.append(code[w[-1]] + 64)
    data.append(stress[w])
    prev = w
packed = brotli.compress(bytes(data), quality=11, lgwin=24)
open(out, "wb").write(packed)
print(f"{len(words)} слів, {len(data) / 1e6:.1f} МБ у пам'яті, {len(packed) / 1e6:.2f} МБ на диску")
