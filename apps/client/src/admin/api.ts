import type { GenerateReport, GenerateRequest, ImportReport, ItemStatus, ItemView, PackView, PPAddReport, PPImageData, PPKeyState, PPSearchPage } from "@vechirka/shared";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: { method?: string; json?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin${path}`, {
      method: init.method ?? (init.json !== undefined ? "POST" : "GET"),
      headers: init.json !== undefined ? { "content-type": "application/json" } : undefined,
      body: init.json !== undefined ? JSON.stringify(init.json) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("Немає зв'язку з сервером", 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? `Помилка ${res.status}`, res.status);
  return body as T;
}

export interface AdminMeta {
  games: { id: string; title: string; emoji: string }[];
  ai: { configured: boolean; max: number };
}

export const adminApi = {
  me: () => call<{ authed: boolean }>("/me"),
  login: (password: string) => call("/login", { json: { password } }),
  logout: () => call("/logout", { json: {} }),
  meta: () => call<AdminMeta>("/meta"),
  packs: (game: string) => call<PackView[]>(`/packs?game=${encodeURIComponent(game)}`),
  createPack: (p: { game: string; title: string; description: string; adult: boolean }) => call<PackView>("/packs", { json: p }),
  updatePack: (id: string, patch: Partial<Pick<PackView, "title" | "description" | "adult" | "enabled">>) =>
    call<PackView>(`/packs/${id}`, { method: "PATCH", json: patch }),
  deletePack: (id: string) => call(`/packs/${id}`, { method: "DELETE" }),
  items: (packId: string) => call<ItemView[]>(`/packs/${packId}/items`),
  createItem: (packId: string, data: Record<string, unknown>, status: ItemStatus) =>
    call<ItemView>(`/packs/${packId}/items`, { json: { data, status } }),
  updateItem: (id: string, patch: { data?: Record<string, unknown>; status?: ItemStatus }) =>
    call<ItemView>(`/items/${id}`, { method: "PATCH", json: patch }),
  bulk: (ids: string[], action: ItemStatus | "delete") => call<{ changed: number }>("/items/bulk", { json: { ids, action } }),
  importCsv: (packId: string, csv: string, status: ItemStatus, dryRun: boolean) =>
    call<ImportReport>(`/packs/${packId}/import`, { json: { csv, status, dryRun } }),
  exportUrl: (packId: string) => `/api/admin/packs/${packId}/export.csv`,
  generate: (packId: string, req: GenerateRequest) => call<GenerateReport>(`/packs/${packId}/generate`, { json: req }),
  wherePhoto: (img: string) => call<{ id: string }>("/where/photo", { json: { img } }),
  wherePhotoUrl: (id: string) => `/api/admin/where/photo/${id}`,
  ppSearch: (q: string, page: number) => call<PPSearchPage>(`/pp/search?${new URLSearchParams({ q, page: String(page) })}`),
  ppKey: () => call<PPKeyState>("/pp/key"),
  ppSetKey: (key: string) => call<PPKeyState>("/pp/key", { json: { key } }),
  ppPreviewUrl: (id: string) => `/api/admin/pp/preview/${id}`,
  ppAdd: (packId: string, images: PPImageData[]) => call<PPAddReport>(`/packs/${packId}/pp-images`, { json: { images } }),
};
