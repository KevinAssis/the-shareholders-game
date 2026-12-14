import { api, settings, type Account } from "./common";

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
function renderAccounts() {
  const list = el("player");
  list.textContent = "";
  for (const player of config.players) {
    const row = document.createElement("p");
    row.textContent = "#" + player.id + " · " + player.name + " ";
    const remove = document.createElement("button");
    remove.textContent = "Remover";
    remove.className = "secondary";
    remove.onclick = () => {
      config.players = config.players.filter((p) => p.id !== player.id);
      save();
      renderAccounts();
    };
    row.appendChild(remove);
    list.appendChild(row);
  }
  el("logout").hidden = !config.players.length;
}
function valueIn(control: HTMLInputElement, fallback: number): number {
  const value = control.valueAsNumber;
  return Number.isFinite(value) ? Math.max(Number(control.min), Math.min(Number(control.max), Math.round(value))) : fallback;
}
function renderServer() {
  input("server").value = config.server;
  el<HTMLAnchorElement>("openSite").href = config.server;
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
input("minutes").value = String(config.minutes);
renderAccounts();

el("saveServer").onclick = () => {
  const server = Android.origin(input("server").value.trim());
  if (!server) return feedback("Informe a URL HTTP ou HTTPS do servidor.");
  if (config.server !== server) {
    if (config.players.length && !confirm("Ao mudar de servidor, as partidas salvas serão removidas. Continuar?")) return;
  }
  if (!approveHttp(server)) return;
  if (config.server !== server) config = { ...config, server, players: [] };
  config.approvedHttp = server.startsWith("http:") ? server : null;
  save();
  renderServer();
  renderAccounts();
};
el("openSite").onclick = (event) => {
  event.preventDefault();
  if (!Android.openSite(config.server)) feedback("Endereço do servidor inválido.");
};

function login(form: HTMLFormElement) {
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!config.server) return feedback("Salve a URL do servidor primeiro.");
    const fields = new FormData(form);
    const name = String(fields.get("username") ?? "").trim();
    const server = config.server;
    if (server.startsWith("http:") && config.approvedHttp !== server) {
      if (!approveHttp(server)) return;
      config.approvedHttp = server;
      if (!save()) return;
    }
    const submit = form.querySelector("button")!;
    submit.disabled = true;
    try {
      const game = String(Number(fields.get("game")));
      if (config.players.length >= 50 && !config.players.some((p) => p.id === game)) {
        return feedback("Você já acompanha 50 partidas.");
      }
      const account = await api<Account>(server, "/jogadores/" + game + "/auth", "", {
        nome: name, senha: fields.get("password"), avisos: true,
      });
      if (server !== config.server) return;
      if (account.id !== game || !account.token.startsWith("vez.")) return feedback("Atualize o servidor do jogo.");
      config.players = [...config.players.filter((p) => p.id !== game), account];
      form.reset();
      save();
      renderAccounts();
    } catch (error) {
      feedback(error instanceof Error ? error.message : "Erro de login.");
    } finally {
      (form.elements.namedItem("password") as HTMLInputElement).value = "";
      submit.disabled = false;
    }
  };
}
login(el<HTMLFormElement>("playerForm"));
el("logout").onclick = () => { config.players = []; save(); renderAccounts(); };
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
  if (!config.players.length) return feedback("Adicione uma partida para receber os avisos.");
  config.minutes = valueIn(input("minutes"), 60);
  if (save()) Android.start(config.minutes);
};
el("stop").onclick = () => Android.stop();
el("notifications").onclick = () => Android.notifications();
el("battery").onclick = () => Android.battery();
renderStatus();
setInterval(renderStatus, 500);
