import { useEffect, useState } from "react";
import { serverUrl } from "./colyseus";

function isLoopback(hostname: string) {
  const h = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return h === "localhost" || h === "::1" || h.startsWith("127.") || h === "0.0.0.0";
}

/**
 * Адреса, яку бачать телефони (для QR і підказки на екрані).
 * Якщо екран відкрито як localhost, сервер підказує IP комп'ютера в локальній мережі.
 */
export function useJoinBase(): string {
  const [base, setBase] = useState(location.origin);
  useEffect(() => {
    let alive = true;
    fetch(`${serverUrl()}/join-info`)
      .then((r) => r.json())
      .then((info: { publicUrl: string | null; lanHost: string | null }) => {
        if (!alive) return;
        if (info.publicUrl) setBase(info.publicUrl);
        else if (info.lanHost && isLoopback(location.hostname))
          setBase(`${location.protocol}//${info.lanHost}${location.port ? `:${location.port}` : ""}`);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return base;
}
