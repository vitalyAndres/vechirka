/** Мінімальний CSV (RFC 4180): лапки, переноси рядків у лапках, роздільник «,» або «;». */

export function detectDelimiter(text: string): "," | ";" | "\t" {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => first.split(ch).length - 1;
  const tab = count("\t");
  const semi = count(";");
  const comma = count(",");
  if (tab > semi && tab > comma) return "\t";
  return semi > comma ? ";" : ",";
}

export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function cell(v: string, delimiter: string) {
  return /["\r\n]/.test(v) || v.includes(delimiter) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(rows: string[][], delimiter = ","): string {
  return rows.map((r) => r.map((c) => cell(c, delimiter)).join(delimiter)).join("\r\n") + "\r\n";
}

/**
 * Рядки CSV → об'єкти за колонками. Перший рядок — заголовок, якщо містить назви колонок;
 * інакше колонки беруться за порядком.
 */
export function rowsToRecords(rows: string[][], columns: string[]): { records: Record<string, string>[]; headerLine: boolean } {
  if (!rows.length) return { records: [], headerLine: false };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const headerLine = head.some((h) => columns.includes(h));
  const order = headerLine ? head : columns;
  const body = headerLine ? rows.slice(1) : rows;
  return {
    headerLine,
    records: body.map((r) => {
      const rec: Record<string, string> = {};
      order.forEach((col, i) => {
        if (columns.includes(col)) rec[col] = r[i] ?? "";
      });
      // Зайві непорожні клітинки — найчастіше кома в тексті без лапок
      if (r.slice(order.length).some((c) => c.trim()))
        rec.__error = `Забагато колонок (${r.length} замість ${order.length}). Текст із комою візьміть у лапки: "…, …"`;
      return rec;
    }),
  };
}
