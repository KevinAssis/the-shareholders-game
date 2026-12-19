import { settings } from "./common";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T;
const input = (id: string) => el<HTMLInputElement>(id);
let config = settings();
let feedbackTimer: ReturnType<typeof setTimeout>;
function feedback(text: string) {
  const area = el("feedback");
  area.textContent = text;
  area.hidden = false;
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => (area.hidden = true), 4500);
}

function save(): boolean {
  const error = Android.save(JSON.stringify(config));
  if (error) {
    feedback(error);
    config = settings();
    return false;
  }
  feedback("Configuração salva.");
  return true;
}
function renderAccount() {
  el("account").textContent = Android.accountId()
    ? "Os avisos acompanham todas as partidas vinculadas à sua conta."
    : "Abra o jogo e entre na sua conta para receber avisos de todas as suas partidas.";
}
function valueIn(control: HTMLInputElement, fallback: number): number {
  const value = control.valueAsNumber;
  return Number.isFinite(value) ? Math.max(Number(control.min), Math.min(Number(control.max), Math.round(value))) : fallback;
}
function renderServer() {
  input("server").value = config.server;
}
function approveHttp(server: string): boolean {
  if (!server.startsWith("http:") || server === config.approvedHttp) return true;
  const host = new URL(server).hostname;
  if (["127.0.0.1", "localhost", "10.0.2.2"].includes(host)) return true;
  return confirm("Este servidor usa HTTP. O login e a sessão trafegam sem criptografia. Conectar a " + server + "?");
}
renderServer();
input("newTurn").checked = config.alerts.turn;
input("remind").value = String(config.alerts.remind);
input("low").value = String(config.alerts.low);
input("daily").checked = config.alerts.daily;
input("dailyTime").value = config.alerts.dailyTime;
renderAccount();

function saveServer(): boolean {
  const server = Android.origin(input("server").value.trim());
  if (!server) {
    feedback("Informe a URL HTTP ou HTTPS do servidor.");
    return false;
  }
  if (!approveHttp(server)) return false;
  config.server = server;
  config.approvedHttp = server.startsWith("http:") ? server : null;
  const saved = save();
  renderServer();
  renderAccount();
  return saved;
}
el("saveServer").onclick = saveServer;
el("openGame").onclick = () => {
  if (input("server").value.trim() === config.server && Android.openGame()) return;
  if (saveServer() && !Android.openGame()) feedback("Endereço do servidor inválido.");
};

el("saveAlerts").onclick = () => {
  config.alerts = { turn: input("newTurn").checked, remind: valueIn(input("remind"), 60),
    low: valueIn(input("low"), 0), daily: input("daily").checked, dailyTime: input("dailyTime").value || "19:00" };
  save();
};
function renderStatus() {
  el("status").textContent = Android.state();
  el("start").hidden = Android.running();
  el("stop").hidden = !Android.running();
}
el("start").onclick = () => {
  if (!Android.accountId()) return feedback("Abra o jogo e entre na sua conta primeiro.");
  if (save()) Android.start();
};
el("stop").onclick = () => Android.stop();
el("notifications").onclick = () => Android.notifications();
el("battery").onclick = () => Android.battery();
renderStatus();
setInterval(renderStatus, 500);
