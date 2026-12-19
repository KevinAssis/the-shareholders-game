import { HttpError, requestAlerts, settings } from "./common";

interface Turn {
  id: string;
  nome: string;
  rodada: number | null;
  expiraEm?: number;
}
interface TimedTurn extends Turn { received: number; serverNow: number }
interface Reminder { turn: string; lastAlert: number; low: boolean }
interface ReminderState {
  scope: string;
  daily: string;
  games: Record<string, Reminder>;
}
const ACTIVE_POLL_MS = 60000;
const OFFLINE_POLL_MS = 15000;
let config = settings();
let account = Android.accountId();
let epoch = 0;
let socket: WebSocket | null = null;
let socketRetry = 0;
let lastSync = -Infinity;
let pendingRefresh = false;
let syncing = false;
let lastStatus = "";
let playerTurns: TimedTurn[] = [];
let playerSynced = false;

let reminders: ReminderState = JSON.parse(Android.reminders()) as ReminderState;
const stamp = (g: Turn) => [g.id, g.rodada].join(":");

function status(text: string) {
  if (lastStatus === text) return;
  lastStatus = text;
  Android.status(text);
}
function persistReminders() { Android.saveReminders(JSON.stringify(reminders)); }
function scopeReminders(scope = account ? config.server + "/" + account : "") {
  if (scope !== reminders.scope) {
    for (const id of Object.keys(reminders.games ?? {})) cancelTurnAlerts(id);
    Android.cancelAlert("daily");
    reminders = { scope, daily: "", games: {} };
    persistReminders();
  }
}

function cancelTurnAlerts(id: string) {
  Android.cancelAlert("turn:" + id);
  Android.cancelAlert("clock:" + id);
}

function remainingMs(game: TimedTurn) {
  return (game.expiraEm ?? Infinity) - game.serverNow - (performance.now() - game.received);
}

function mine(g: TimedTurn) {
  return g.rodada !== null && remainingMs(g) > 0;
}

function alertTurns() {
  if (!account || !playerSynced || !Android.canNotify()) return;
  const pending = playerTurns.filter(mine);
  const currentIds = new Set(pending.map((g) => g.id));
  let changed = false;
  for (const id of Object.keys(reminders.games)) {
    if (!currentIds.has(id)) {
      cancelTurnAlerts(id);
      delete reminders.games[id];
      changed = true;
    }
  }
  const now = Date.now();
  const local = new Date(now);
  const when = [local.getHours(), local.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");
  const day = [local.getFullYear(), local.getMonth() + 1, local.getDate()].join("-");
  for (const game of pending) {
    let seen = reminders.games[game.id];
    const turn = stamp(game);
    if (!seen || seen.turn !== turn) {
      cancelTurnAlerts(game.id);
      seen = reminders.games[game.id] = { turn, lastAlert: now, low: false };
      if (config.alerts.turn) Android.alert("turn:" + game.id, "Sua vez", game.nome, config.server, game.id);
      changed = true;
    } else if (config.alerts.remind > 0 && now - seen.lastAlert >= config.alerts.remind * 60000) {
      Android.alert("turn:" + game.id, "A partida está esperando sua jogada", game.nome, config.server, game.id);
      seen.lastAlert = now;
      changed = true;
    }
    if (!seen.low && config.alerts.low > 0 && game.expiraEm) {
      const remaining = remainingMs(game);
      if (remaining > 0 && remaining <= config.alerts.low * 60000) {
        const seconds = Math.ceil(remaining / 1000);
        const time = seconds >= 60 ? `${Math.floor(seconds / 60)} min e ${seconds % 60} s` : `${seconds} s`;
        Android.alert("clock:" + game.id, "Seu relógio está acabando", `${game.nome} · restam ${time}`, config.server, game.id);
        seen.low = true;
        changed = true;
      }
    }
  }
  if (config.alerts.daily && pending.length && reminders.daily !== day && when >= config.alerts.dailyTime) {
    Android.alert("daily", "Partidas pendentes", `É sua vez em ${pending.length} ${pending.length === 1 ? "partida" : "partidas"}.`,
      config.server, pending.length === 1 ? pending[0].id : null);
    reminders.daily = day;
    changed = true;
  }
  if (!pending.length) Android.cancelAlert("daily");
  if (changed) persistReminders();
}

function connect() {
  if (!config.server || !account || socket || Date.now() < socketRetry) return;
  try {
    const ws = new WebSocket(config.server.replace(/^http/, "ws") + "/api/ws?canal=avisos");
    socket = ws;
    ws.onopen = () => { if (socket === ws) void refresh(); };
    ws.onmessage = ({ data }) => {
      if (socket !== ws) return;
      try {
        const event = JSON.parse(String(data));
        if (playerTurns.some((game) => game.id === String(event.idJogo))) void refresh();
      } catch { /* Eventos desconhecidos podem ser ignorados. */ }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      socketRetry = Date.now() + OFFLINE_POLL_MS;
      void refresh();
    };
  } catch {
    socketRetry = Date.now() + OFFLINE_POLL_MS;
  }
}

async function refresh() {
  if (syncing) {
    pendingRefresh = true;
    return;
  }
  const { server } = config;
  if (!server || !account) {
    status("Entre na sua conta no jogo para receber os avisos");
    return;
  }
  syncing = true;
  lastSync = Date.now();
  const generation = epoch;
  try {
    const { agora, partidas } = await requestAlerts<{ agora: number; partidas: Turn[] }>(server);
    if (generation !== epoch || account !== Android.accountId()) return;
    const received = performance.now();
    playerTurns = partidas.map((game) => ({ ...game, received, serverNow: agora }));
    playerSynced = true;
    scopeReminders();
    alertTurns();
    if (!partidas.length) return status("Nenhuma partida em andamento ou em preparação na sua conta");
    status(socket?.readyState === WebSocket.OPEN ? "Aguardando turnos · conectado" : "Aguardando turnos · consulta periódica");
  } catch (error) {
    if (generation === epoch) {
      playerSynced = false;
      if (error instanceof HttpError && error.status === 401) {
        playerTurns = [];
        scopeReminders("");
        status("Entre novamente na sua conta no jogo para receber os avisos");
      } else status("Falha ao atualizar as partidas");
    }
  } finally {
    syncing = false;
    if (pendingRefresh) {
      pendingRefresh = false;
      void refresh();
    }
  }
}

window.settingsChanged = () => {
  epoch++;
  config = settings();
  account = Android.accountId();
  playerTurns = [];
  playerSynced = false;
  const previous = socket;
  socket = null;
  previous?.close();
  socketRetry = 0;
  scopeReminders();
  connect();
  void refresh();
};

window.monitorTick = () => {
  connect();
  alertTurns();
  const every = socket?.readyState === WebSocket.OPEN ? ACTIVE_POLL_MS : OFFLINE_POLL_MS;
  if (Date.now() - lastSync >= every) void refresh();
};

scopeReminders();
connect();
void refresh();
