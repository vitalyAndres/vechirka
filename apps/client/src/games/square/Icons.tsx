import type { SqCharge } from "@vechirka/shared";

/** Значки ваг: на кнопках телефона й у правилах */
export function WeightIcon({ kind, className = "h-9 w-9" }: { kind: SqCharge; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" stroke="#231a26" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {kind === "feather" && (
        <>
          <path d="M40 6Q20 6 13 21Q9 30 12 37Q27 38 34 28Q41 18 40 6z" fill="#fffaf0" />
          <path d="M7 43L30 17M19 30L30 29M24 23L35 20" />
        </>
      )}
      {kind === "lead" && (
        <>
          <path d="M16 15L8 40H40L32 15z" fill="#8b97a5" />
          <circle cx="24" cy="10" r="5.5" fill="#c9d0d8" />
          <path d="M19 26v8M25 28q5-5 5 1q0 5-5 5v-6" strokeWidth={3} />
        </>
      )}
      {kind === "spring" && (
        <>
          <path d="M13 42H35M13 6H35" />
          <path d="M14 38L35 32L13 25L35 18L14 11" stroke="#231a26" strokeWidth={8} />
          <path d="M14 38L35 32L13 25L35 18L14 11" stroke="#a6d84b" strokeWidth={3.4} />
        </>
      )}
    </svg>
  );
}
