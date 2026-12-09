import type { ConnStatus } from "../lib/useRoom";

export function ConnectionBanner({ status }: { status: ConnStatus }) {
  if (status !== "reconnecting") return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-sun py-2 text-center font-bold text-night shadow-lg">
      Відновлюємо з'єднання…
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <div className="rounded-2xl bg-cream px-6 py-3 text-lg font-bold text-night shadow-2xl">{text}</div>
    </div>
  );
}
