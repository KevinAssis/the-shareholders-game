export const DEFAULT_SERVER = "http://node.waifly.com:27230/the-shareholders-game";

export interface Config {
  server: string;
  approvedHttp: string | null;
  alerts: { turn: boolean; remind: number; low: number; daily: boolean; dailyTime: string };
}
declare global {
  interface Window {
    reply(id: number, status: number, text: string): void;
    settingsChanged?: () => void;
    monitorTick?: () => void;
  }
  const Android: {
    settings(): string;
    accountId(): string;
    save(text: string): string;
    origin(url: string): string;
    openGame(): boolean;
    state(): string;
    monitorEnabled(): boolean;
    nightEnabled(): boolean;
    nightStart(): string;
    nightEnd(): string;
    canScheduleNight(): boolean;
    saveNight(enabled: boolean, start: string, end: string): boolean;
    allowNightSchedule(): void;
    allowed(): boolean;
    notifications(): void;
    battery(): void;
    start(): void;
    stop(): void;
    reminders(): string;
    saveReminders(json: string): void;
    status(text: string): void;
    canNotify(): boolean;
    alert(key: string, title: string, text: string, server: string, game: string | null): void;
    cancelAlert(key: string): void;
  };
  const Network: { requestAlerts(id: number, server: string): void };
}

const defaults: Config = {
  server: DEFAULT_SERVER, approvedHttp: null,
  alerts: { turn: true, remind: 60, low: 0, daily: true, dailyTime: "19:00" },
};
export function settings(): Config {
  const stored = JSON.parse(Android.settings()) as Partial<Config> & { vaultError?: true };
  if (stored.vaultError) throw new Error("O armazenamento protegido está indisponível.");
  return {
    server: stored.server || DEFAULT_SERVER,
    approvedHttp: stored.approvedHttp ?? null,
    alerts: { ...defaults.alerts, ...stored.alerts },
  };
}

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

const pending = new Map<number, { ok: (value: any) => void; error: (error: Error) => void }>();
let nextRequest = 0;
window.reply = (id, status, text) => {
  const handlers = pending.get(id);
  pending.delete(id);
  if (!handlers) return;
  let result;
  try { result = JSON.parse(text); } catch { /* O servidor pode responder HTML. */ }
  if (status >= 200 && status < 300 && result != null) handlers.ok(result);
  else handlers.error(new HttpError(status, result?.erro ?? result?.error ?? `Resposta inválida do servidor (HTTP ${status}).`));
};
export function requestAlerts<T>(server: string): Promise<T> {
  const id = ++nextRequest;
  return new Promise((ok, error) => {
    pending.set(id, { ok, error });
    Network.requestAlerts(id, server);
  });
}
