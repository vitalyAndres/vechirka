/** Виконати дію лише раз для ключа (захист від подвійного монтування анімацій) */
const done = new Set<string>();
export function once(key: string, fn: () => void) {
  if (done.has(key)) return;
  done.add(key);
  if (done.size > 500) done.clear();
  fn();
}
