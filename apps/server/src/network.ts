import os from "node:os";

/** Чи це адреса, яка відкривається лише на самому комп'ютері */
export function isLoopbackHost(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return h === "localhost" || h === "::1" || h.startsWith("127.") || h === "0.0.0.0";
}

function lanRank(ip: string): number {
  if (ip.startsWith("192.168.")) return 0;
  if (ip.startsWith("10.")) return 1;
  const m = /^172\.(\d+)\./.exec(ip);
  // 172.17–172.31 часто зайняті Docker/WSL — ставимо їх нижче.
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return Number(m[1]) === 16 ? 2 : 3;
  return 4;
}

const VIRTUAL_IFACE = /docker|veth|br-|vbox|virtualbox|vmnet|vmware|wsl|hyper-v|vethernet|utun|tailscale|zerotier|loopback/i;

/** IPv4-адреса комп'ютера в локальній мережі (Wi-Fi/Ethernet), або null */
export function lanAddress(): string | null {
  const candidates: { ip: string; rank: number }[] = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      candidates.push({ ip: a.address, rank: lanRank(a.address) + (VIRTUAL_IFACE.test(name) ? 10 : 0) });
    }
  }
  candidates.sort((a, b) => a.rank - b.rank);
  return candidates[0]?.ip ?? null;
}
