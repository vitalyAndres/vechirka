/** Текст факту з виділеним пропуском ______ */
export function QuestionText({ text, fill, className = "" }: { text: string; fill?: string | null; className?: string }) {
  const parts = text.split(/_{3,}/);
  return (
    <p className={`leading-tight font-black text-balance ${className}`}>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 &&
            (fill ? (
              <span className="rounded-lg bg-sun px-2 text-night">{fill}</span>
            ) : (
              <span className="mx-1 inline-block w-[4em] translate-y-[0.1em] border-b-[0.12em] border-sun" />
            ))}
        </span>
      ))}
    </p>
  );
}
