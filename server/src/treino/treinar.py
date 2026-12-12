import argparse
import fcntl
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
import json
from pathlib import Path
import random
import subprocess
import time

import numpy as np
import torch
from torch import nn

try:
    import orjson
except ImportError:
    orjson = None


SERVIDOR = Path(__file__).resolve().parents[2]
FAMILIAS = ("padrao", "mercado", "concentracao", "construcao", "mobilidade", "credito", "governo", "combinada")
REFERENCIAS = ("INVESTIDOR", "NEGOCIADOR", "PRUDENTE")
LIGA_FORTE = ("RETORNO", "RETORNO", "EXPANSAO", "OBRAS", "INVESTIDOR", "PRUDENTE")
LIGA_CAMPEOES = ("FOCO_TITULOS", "PLANEJADOR", "RETORNO", "EXPANSAO", "OBRAS", "PRUDENTE")
AGENTES_ATUAIS = ("ATUAL", "HIBRIDO", "HIBRIDO_TOP", "HIBRIDO_VALOR", "HIBRIDO_ROTA", "HIBRIDO_COMBINADO",
                 "HIBRIDO_LOTE", "HIBRIDO_UNITARIO", "HIBRIDO_ROTA_TOP")
HIBRIDOS_TREINAVEIS = ("HIBRIDO", "HIBRIDO_TOP", "HIBRIDO_ROTA", "HIBRIDO_LOTE", "HIBRIDO_UNITARIO", "HIBRIDO_ROTA_TOP")
ESTADO = 33
ACAO = 19
TIPOS = 25


def codificar(valor):
    return orjson.dumps(valor) if orjson else json.dumps(valor, separators=(",", ":")).encode()


def decodificar(valor):
    return orjson.loads(valor) if orjson else json.loads(valor)


class Simuladores:
    def __init__(self, processos):
        self.filas = ThreadPoolExecutor(max_workers=processos)
        self.processos = []
        try:
            for _ in range(processos):
                self.processos.append(subprocess.Popen(
                    ["node", "--import", "tsx", "src/treino/worker.ts"],
                    cwd=SERVIDOR, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                ))
        except BaseException:
            self.fechar()
            raise

    def comunicar(self, processo, comandos):
        processo.stdin.write(codificar(comandos) + b"\n")
        processo.stdin.flush()
        linha = processo.stdout.readline()
        if not linha:
            raise RuntimeError(f"Simulador saiu sem responder (código {processo.poll()})")
        resposta = decodificar(linha)
        if isinstance(resposta, dict):
            raise RuntimeError(resposta["erro"])
        if len(resposta) != len(comandos):
            raise RuntimeError("Resposta de simulação incompleta")
        return ((comando["id"], item) for comando, item in zip(comandos, resposta))

    def executar(self, comandos):
        lotes = [[] for _ in self.processos]
        for comando in comandos:
            lotes[comando["id"] % len(lotes)].append(comando)
        tarefas = [self.filas.submit(self.comunicar, processo, lote)
                   for processo, lote in zip(self.processos, lotes) if lote]
        return {indice: resposta for tarefa in tarefas for indice, resposta in tarefa.result()}

    def fechar(self):
        for processo in self.processos:
            if processo.poll() is None:
                processo.terminate()
            processo.wait()
            processo.stdin.close()
            processo.stdout.close()
        self.filas.shutdown()


class Politica(nn.Module):
    def __init__(self):
        super().__init__()
        self.contexto = nn.Sequential(nn.Linear(ESTADO, 64), nn.Tanh(), nn.Linear(64, 64))
        self.tipo = nn.Embedding(TIPOS, 12)
        self.alvo = nn.Sequential(nn.Linear(ACAO - 1 + 12, 64), nn.Tanh(), nn.Linear(64, 64))
        self.interacao = nn.Linear(64, 1)
        self.valor = nn.Sequential(nn.Tanh(), nn.Linear(64, 1))

    def forward(self, estados, acoes, mascara):
        contexto = self.contexto(estados)
        ids = acoes[..., 0].long()
        tipos = self.tipo(ids)
        contagens = torch.zeros((len(estados), TIPOS), device=estados.device, dtype=estados.dtype)
        contagens.scatter_add_(1, ids, mascara.to(estados.dtype))
        duplicacao = contagens.gather(1, ids).clamp_min(1).log()
        alvos = self.alvo(torch.cat((tipos, acoes[..., 1:]), dim=-1))
        logits = self.interacao(torch.tanh(contexto[:, None, :] + alvos)).squeeze(-1)
        return (logits - duplicacao).masked_fill(~mascara, -1e9), self.valor(contexto).squeeze(-1)


@dataclass
class Transicao:
    estado: np.ndarray
    acoes: np.ndarray
    indice: int
    logp: float
    valor: float
    recompensa: float = 0.0
    vantagem: float = 0.0


@dataclass
class Mesa:
    pedido: dict
    trajetorias: dict = field(default_factory=lambda: defaultdict(list))


def sementes(semente, aleatorio, avaliacao=False, familia=None, referencia=None, liga_forte=False, horizonte_incerto=False,
             liga_campeoes=False):
    if avaliacao:
        numero = 6
        indice = semente % numero
        perfis = [referencia or REFERENCIAS[i % len(REFERENCIAS)] for i in range(numero)]
        perfis[indice] = "ATUAL"
        return {"semente": semente, "familia": familia or "combinada",
                "quantidade": 44 if semente % 2 else 72, "rodadas": 32, "assentos": perfis}
    numero = aleatorio.choice((4, 5, 6))
    modo = aleatorio.random()
    if modo < .30:
        perfis = ["ATUAL"] * numero
    else:
        adversarios = LIGA_CAMPEOES if liga_campeoes else LIGA_FORTE if liga_forte else REFERENCIAS
        perfis = [aleatorio.choice(adversarios) for _ in range(numero)]
        perfis[aleatorio.randrange(numero)] = "ATUAL"
        if modo > .65:
            outros = [i for i, perfil in enumerate(perfis) if perfil != "ATUAL"]
            perfis[aleatorio.choice(outros)] = "ANTERIOR"
    liga_forte = liga_forte or liga_campeoes
    return {"semente": semente, "familia": aleatorio.choice(FAMILIAS[:-1]),
            "quantidade": aleatorio.choice((32, 44, 58, 72, 96) if liga_forte else (32, 44, 58, 72)),
            "rodadas": aleatorio.choice((16, 24, 32, 48) if liga_forte else (16, 24, 32)),
            "assentos": perfis, "horizonteIncerto": horizonte_incerto and aleatorio.random() < .75}


def empacotar(estados, acoes, device):
    tamanho = max(map(len, acoes))
    dados = np.zeros((len(acoes), tamanho, ACAO), dtype=np.float32)
    mascara = np.zeros((len(acoes), tamanho), dtype=np.bool_)
    for i, opcoes in enumerate(acoes):
        dados[i, :len(opcoes)] = opcoes
        mascara[i, :len(opcoes)] = True
    return (torch.as_tensor(np.asarray(estados), device=device), torch.as_tensor(dados, device=device),
            torch.as_tensor(mascara, device=device))


def decidir(modelo, decisoes, device, avaliar):
    estados = [np.asarray(item["estado"], dtype=np.float32) for item in decisoes]
    acoes = [np.asarray(item["acoes"], dtype=np.float32) for item in decisoes]
    with torch.no_grad():
        logits, valores = modelo(*empacotar(estados, acoes, device))
        projecoes = [(i, indice, estado) for i, item in enumerate(decisoes)
                     for indice, estado in item.get("estadosProjetados", ())]
        if projecoes:
            linhas, colunas, estados_projetados = zip(*projecoes)
            futuro = torch.as_tensor(np.asarray(estados_projetados, dtype=np.float32), device=device)
            ganho = modelo.valor(modelo.contexto(futuro)).squeeze(-1) - valores[list(linhas)]
            logits[list(linhas), list(colunas)] += 4 * ganho.clamp(-.5, .5)
        log_probs = logits.log_softmax(dim=-1)
        escolha = logits.argmax(-1) if avaliar else torch.multinomial(log_probs.exp(), 1).squeeze(-1)
        dados = torch.stack((escolha, log_probs.gather(1, escolha[:, None]).squeeze(-1), valores), dim=1).cpu().tolist()
    return [Transicao(estado, opcoes, int(indice), logp, valor)
            for estado, opcoes, (indice, logp, valor) in zip(estados, acoes, dados)]


def pontuar(placar, assento):
    meu = placar[assento]
    outros = [valor for i, valor in enumerate(placar) if i != assento]
    return sum((meu > outro) - (meu < outro) for outro in outros) / len(outros)


def fechar_trajetoria(trajetoria, recompensa):
    if not trajetoria:
        return
    trajetoria[-1].recompensa += recompensa
    vantagem = 0.0
    proximo_valor = 0.0
    for item in reversed(trajetoria):
        delta = item.recompensa + .997 * proximo_valor - item.valor
        vantagem = delta + .997 * .985 * vantagem
        item.vantagem = vantagem
        proximo_valor = item.valor


def coletar(simuladores, atual, anterior, pedidos, device, avaliar=False, gulosa=True, placares=None,
            simultaneas=None, modelo_hibrido=None):
    mesas = [Mesa(pedido) for pedido in pedidos]
    limite = min(len(mesas), simultaneas or len(mesas))
    proximas = iter(range(limite, len(mesas)))
    respostas = simuladores.executar([{"id": i, "pedido": mesas[i].pedido} for i in range(limite)])
    transicoes, resultados = [], []
    acoes = Counter()
    invalidas = 0
    passos = 0
    while respostas:
        pendentes = {"ATUAL": [], "ANTERIOR": [], "HIBRIDO": []}
        comandos = []
        for i, resposta in respostas.items():
            mesa = mesas[i]
            if "placar" in resposta:
                nova = next(proximas, None)
                if nova is not None:
                    comandos.append({"id": nova, "pedido": mesas[nova].pedido})
                placar = resposta["placar"]
                if placares is not None:
                    placares[i] = placar
                passos += resposta["passos"]
                lugares = [j for j, perfil in enumerate(mesa.pedido["assentos"]) if perfil in AGENTES_ATUAIS]
                adversarios = [j for j, perfil in enumerate(mesa.pedido["assentos"]) if perfil not in AGENTES_ATUAIS]
                for j in lugares:
                    fechar_trajetoria(mesa.trajetorias[j], pontuar(placar, j))
                    transicoes.extend(mesa.trajetorias[j])
                    if adversarios:
                        maximo = max(placar)
                        vitoria = 1 / placar.count(maximo) if placar[j] == maximo else 0
                        resultados.append((i, (mesa.pedido["familia"], vitoria, pontuar(placar, j))))
                continue
            decisao = resposta["decisao"]
            assento = decisao["assento"]
            if resposta.get("invalida"):
                invalidas += 1
                if mesa.trajetorias[assento]:
                    mesa.trajetorias[assento][-1].recompensa -= .02
            perfil = mesa.pedido["assentos"][assento]
            destino = "HIBRIDO" if perfil.startswith("HIBRIDO") and modelo_hibrido is not None else (
                "ATUAL" if perfil in AGENTES_ATUAIS else perfil)
            pendentes[destino].append((i, decisao))
        for perfil, pendentes_do_perfil in pendentes.items():
            if not pendentes_do_perfil:
                continue
            modelo = atual if perfil == "ATUAL" else anterior if perfil == "ANTERIOR" else modelo_hibrido
            escolhas = decidir(modelo, [de for _, de in pendentes_do_perfil], device, avaliar and gulosa)
            for (i, decisao), escolha in zip(pendentes_do_perfil, escolhas):
                if perfil == "ATUAL" and not avaliar:
                    mesas[i].trajetorias[decisao["assento"]].append(escolha)
                acoes[int(escolha.acoes[escolha.indice, 0])] += 1
                comandos.append({"id": i, "acao": escolha.indice})
        respostas = simuladores.executar(comandos) if comandos else {}
    return transicoes, [dado for _, dado in sorted(resultados)], acoes, invalidas, passos


def atualizar(modelo, otimizador, itens, device, aleatorio):
    if not itens:
        return {}
    vantagens = np.asarray([item.vantagem for item in itens], dtype=np.float32)
    normalizadas = (vantagens - vantagens.mean()) / max(1e-6, vantagens.std())
    ordem = list(range(len(itens)))
    perdas = []
    for _ in range(3):
        aleatorio.shuffle(ordem)
        for inicio in range(0, len(ordem), 256):
            ids = ordem[inicio:inicio + 256]
            lote = [itens[i] for i in ids]
            entradas = empacotar([i.estado for i in lote], [i.acoes for i in lote], device)
            logits, valores = modelo(*entradas)
            indices = torch.tensor([i.indice for i in lote], device=device)
            anterior = torch.tensor([i.logp for i in lote], device=device)
            vantagem = torch.as_tensor(normalizadas[ids], device=device)
            alvo = torch.tensor([i.vantagem + i.valor for i in lote], device=device)
            distribuicao = torch.distributions.Categorical(logits=logits)
            razao = (distribuicao.log_prob(indices) - anterior).exp()
            politica = -torch.minimum(razao * vantagem, razao.clamp(.8, 1.2) * vantagem).mean()
            valor = nn.functional.smooth_l1_loss(valores, alvo)
            entropia = distribuicao.entropy().mean()
            perda = politica + .5 * valor - .01 * entropia
            otimizador.zero_grad(set_to_none=True)
            perda.backward()
            nn.utils.clip_grad_norm_(modelo.parameters(), .5)
            otimizador.step()
            perdas.append(torch.stack((politica.detach(), valor.detach(), entropia.detach())))
    politica, valor, entropia = torch.stack(perdas).mean(0).cpu().tolist()
    return {"politica": politica, "valor": valor, "entropia": entropia}


def resumo(resultados):
    grupos = defaultdict(list)
    for familia, vitoria, rank in resultados:
        grupos[familia].append((vitoria, rank))
    return {familia: {"n": len(dados), "vitorias": round(sum(v for v, _ in dados), 2),
                      "rank": round(sum(r for _, r in dados) / len(dados), 4)}
            for familia, dados in sorted(grupos.items())}


def salvar(destino, atual, otimizador, anteriores, aleatorio, jogos, atualizacoes, segundos):
    temporario = destino.with_suffix(".tmp")
    torch.save({"modelo": atual.state_dict(), "otimizador": otimizador.state_dict(),
                "jogos": jogos, "atualizacoes": atualizacoes, "segundos": segundos, "historico": anteriores,
                "random": aleatorio.getstate(), "torch": torch.get_rng_state(),
                "cuda": torch.cuda.get_rng_state() if torch.cuda.is_available() else None}, temporario)
    temporario.replace(destino)


def duelo(args, simuladores, atual, anterior, aleatorio, device):
    totais = defaultdict(Counter)
    cenario = random.Random(args.seed_duelo)
    for primeiro in range(0, args.avaliar, args.mesas):
        pedidos = []
        indices = []
        for i in range(primeiro, min(primeiro + args.mesas, args.avaliar)):
            familia = FAMILIAS[(i // 6) % len(FAMILIAS)]
            pedido = sementes(args.seed_duelo + i, aleatorio, True, familia, "EXPANSAO")
            assento = pedido["assentos"].index("ATUAL")
            retorno = (assento + 1 + (i // (6 * len(FAMILIAS))) % 5) % 6
            pedido["assentos"][retorno] = args.rival
            pedido["assentos"][assento] = "HIBRIDO" if args.hibrido else args.agente
            if args.liga_ampla:
                pedido["semente"] = cenario.randrange(1_010_000_000, 2**32)
                pedido["rodadas"] = cenario.choice((20, 32, 48, 64))
                pedido["quantidade"] = cenario.choice((32, 44, 58, 72, 96))
            if args.horizonte_incerto:
                pedido["horizonteIncerto"] = True
            if args.obras_em_lote:
                pedido["obrasEmLote"] = True
            if i % 2:
                outros = [j for j in range(6) if j not in (assento, retorno)]
                for j, perfil in zip(outros, ("EXPANSAO", "OBRAS", "INVESTIDOR", "PRUDENTE")):
                    pedido["assentos"][j] = perfil
            indices.append((assento, retorno))
            pedidos.append(pedido)
        placares = {}
        _, _, _, invalidas, _ = coletar(simuladores, atual, anterior, pedidos, device, True, args.gulosa, placares)
        for i, (assento, retorno) in enumerate(indices):
            placar = placares[i]
            maximo = max(placar)
            for total in (totais["geral"], totais[pedidos[i]["familia"]]):
                total["n"] += 1
                total["rede_vitorias"] += (1 / placar.count(maximo)) if placar[assento] == maximo else 0
                total["retorno_vitorias"] += (1 / placar.count(maximo)) if placar[retorno] == maximo else 0
                total["rede_a_frente"] += int(placar[assento] > placar[retorno])
                total["retorno_a_frente"] += int(placar[retorno] > placar[assento])
        print(json.dumps({"avaliadas": primeiro + len(pedidos), "invalidas_lote": invalidas,
                          "agente": "HIBRIDO" if args.hibrido else args.agente, "rival": args.rival,
                          "duelo": totais}), flush=True)


def torneio(args, simuladores, atual, anterior, device, modelo_hibrido=None):
    cenario = random.Random(args.seed_duelo)
    placares_por_familia = defaultdict(Counter)
    for primeiro in range(0, args.avaliar, args.mesas):
        pedidos = []
        for i in range(primeiro, min(primeiro + args.mesas, args.avaliar)):
            familia = FAMILIAS[(i // 6) % len(FAMILIAS)]
            mesa = ["ATUAL", args.agente, args.rival, "RETORNO", "EXPANSAO", "OBRAS"]
            cenario.shuffle(mesa)
            pedidos.append({"semente": cenario.randrange(1_010_000_000, 2**32), "familia": familia,
                            "quantidade": cenario.choice((32, 44, 58, 72, 96)),
                            "rodadas": cenario.choice((20, 32, 48, 64)),
                            "assentos": mesa, "horizonteIncerto": args.horizonte_incerto,
                            "obrasEmLote": args.obras_em_lote})
        placares = {}
        coletar(simuladores, atual, anterior, pedidos, device, True, args.gulosa, placares, modelo_hibrido=modelo_hibrido)
        for i, pedido in enumerate(pedidos):
            placar = placares[i]
            maximo = max(placar)
            indices = [pedido["assentos"].index(perfil) for perfil in ("ATUAL", args.agente, args.rival)]
            for grupo in ("geral", pedido["familia"]):
                totais = placares_por_familia[grupo]
                totais["partidas"] += 1
                for perfil, j in zip(("rede", "hibrido", "codigo"), indices):
                    totais[perfil + "_vitorias"] += (1 / placar.count(maximo)) if placar[j] == maximo else 0
                    totais[perfil + "_rank"] += pontuar(placar, j)
                    totais[perfil + "_a_frente"] += sum(placar[j] > placar[k] for k in indices if k != j)
        print(json.dumps({"avaliadas": primeiro + len(pedidos), "torneio": placares_por_familia}), flush=True)


def executar(args):
    torch.set_num_threads(2)
    device = torch.device(args.device if args.device != "auto" else ("cuda" if torch.cuda.is_available() else "cpu"))
    torch.manual_seed(args.semente)
    aleatorio = random.Random(args.semente)
    atual, anterior = Politica().to(device), Politica().to(device)
    otimizador = torch.optim.Adam(atual.parameters(), lr=3e-4)
    jogos = atualizacoes = 0
    segundos_anteriores = 0.0
    historico = [{k: v.detach().cpu().clone() for k, v in atual.state_dict().items()}]
    destino = args.saida / "checkpoint.pt"
    args.saida.mkdir(parents=True, exist_ok=True)
    if destino.exists() and not args.aleatorio:
        salvo = torch.load(destino, map_location="cpu", weights_only=True)
        atual.load_state_dict(salvo["modelo"])
        otimizador.load_state_dict(salvo["otimizador"])
        jogos, atualizacoes = salvo["jogos"], salvo["atualizacoes"]
        segundos_anteriores = salvo.get("segundos", 0.0)
        historico = salvo["historico"]
        aleatorio.setstate(salvo["random"])
        torch.set_rng_state(salvo["torch"])
        if device.type == "cuda" and salvo["cuda"] is not None:
            torch.cuda.set_rng_state(salvo["cuda"], device)
    elif args.avaliar and not args.aleatorio:
        raise FileNotFoundError(destino)
    print(json.dumps({"device": str(device), "retomando_em": jogos, "meta": args.partidas, "seed": args.semente,
                      "liga_forte": args.liga_forte, "liga_campeoes": args.liga_campeoes, "horizonte_incerto": args.horizonte_incerto,
                      "treinar_hibrido": args.treinar_hibrido, "obras_em_lote": args.obras_em_lote,
                      "limite_minutos": args.limite_minutos}), flush=True)
    simuladores = Simuladores(args.processos)
    inicio = time.monotonic()
    try:
        if args.semente_amostragem is not None:
            torch.manual_seed(args.semente_amostragem)
        if args.torneio:
            modelo_hibrido = None
            if args.checkpoint_hibrido:
                pesos = torch.load(args.checkpoint_hibrido, map_location="cpu", weights_only=True)["modelo"]
                modelo_hibrido = Politica().to(device)
                modelo_hibrido.load_state_dict(pesos)
                if args.semente_amostragem is not None:
                    torch.manual_seed(args.semente_amostragem)
            torneio(args, simuladores, atual, anterior, device, modelo_hibrido)
            return
        if args.duelo:
            duelo(args, simuladores, atual, anterior, aleatorio, device)
            return
        if args.avaliar:
            grupos = defaultdict(list)
            controles = defaultdict(list)
            for primeiro in range(0, args.avaliar, args.mesas):
                pedidos = [
                    {**sementes(1_500_000_000 + i, aleatorio, True, FAMILIAS[(i // 18) % len(FAMILIAS)],
                                REFERENCIAS[(i // 6) % len(REFERENCIAS)]),
                     "horizonteIncerto": args.horizonte_incerto, "obrasEmLote": args.obras_em_lote}
                    for i in range(primeiro, min(primeiro + args.mesas, args.avaliar))
                ]
                _, resultados, _, invalidas, _ = coletar(
                    simuladores, atual, anterior, pedidos, device, True, args.gulosa)
                espelho = []
                for i, pedido in enumerate(pedidos):
                    assentos = pedido["assentos"]
                    referencia = next(perfil for perfil in assentos if perfil != "ATUAL")
                    espelho.append({"id": i, "pedido": {**pedido, "assentos": [referencia] * len(assentos)}})
                base = simuladores.executar(espelho)
                for i, (pedido, (familia, vitoria, rank)) in enumerate(zip(pedidos, resultados)):
                    assento = pedido["assentos"].index("ATUAL")
                    referencia = espelho[i]["pedido"]["assentos"][assento]
                    grupos[referencia].append((familia, vitoria, rank))
                    placar = base[i]["placar"]
                    maximo = max(placar)
                    pontos = 1 / placar.count(maximo) if placar[assento] == maximo else 0
                    controles[referencia].append((familia, pontos, pontuar(placar, assento)))
                print(json.dumps({"avaliadas": primeiro + len(pedidos), "invalidas_lote": invalidas,
                                  "resultados": {perfil: resumo(dados) for perfil, dados in grupos.items()},
                                  "controle": {perfil: resumo(dados) for perfil, dados in controles.items()}}), flush=True)
            return
        while jogos < args.partidas:
            if args.limite_minutos and time.monotonic() - inicio >= args.limite_minutos * 60:
                print(json.dumps({"fim": "limite_de_tempo", "jogos": jogos}), flush=True)
                break
            lote = min(args.episodios_por_lote or args.mesas, args.partidas - jogos)
            anterior.load_state_dict(aleatorio.choice(historico))
            pedidos = [sementes(aleatorio.randrange(1, 1_000_000_000), aleatorio, liga_forte=args.liga_forte,
                                horizonte_incerto=args.horizonte_incerto, liga_campeoes=args.liga_campeoes)
                       for _ in range(lote)]
            if args.treinar_hibrido:
                for pedido in pedidos:
                    pedido["assentos"] = [args.treinar_hibrido if perfil == "ATUAL" else perfil for perfil in pedido["assentos"]]
            if args.obras_em_lote:
                for pedido in pedidos:
                    pedido["obrasEmLote"] = True
            itens, resultados, acoes, invalidas, passos = coletar(simuladores, atual, anterior, pedidos, device,
                                                                  simultaneas=args.mesas)
            perdas = atualizar(atual, otimizador, itens, device, aleatorio)
            jogos += lote
            atualizacoes += 1
            if atualizacoes % 5 == 0:
                historico.append({k: v.detach().cpu().clone() for k, v in atual.state_dict().items()})
                historico = historico[-12:]
            segundos = segundos_anteriores + time.monotonic() - inicio
            salvar(destino, atual, otimizador, historico, aleatorio, jogos, atualizacoes, segundos)
            linha = {"jogos": jogos, "episodios_lote": lote, "passos_lote": passos, "segundos": round(segundos, 2),
                     "decisoes_lote": sum(acoes.values()), "invalidas_lote": invalidas,
                     "acoes": dict(acoes), "resultados_lote": resumo(resultados), **perdas}
            print(json.dumps(linha), flush=True)
            with (args.saida / "treino.ndjson").open("a") as arquivo:
                print(json.dumps(linha), file=arquivo)
    finally:
        simuladores.fechar()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--partidas", type=int, default=100_000)
    parser.add_argument("--avaliar", type=int, default=0)
    parser.add_argument("--gulosa", action="store_true")
    parser.add_argument("--duelo", action="store_true", help="põe o Retorno na mesma mesa da política neural")
    parser.add_argument("--hibrido", action="store_true", help="usa o cálculo de retorno para selecionar nível e alvo da obra")
    parser.add_argument("--agente", choices=AGENTES_ATUAIS, default="ATUAL")
    parser.add_argument("--rival", default="RETORNO", help="perfil concorrente no duelo")
    parser.add_argument("--torneio", action="store_true", help="mede rede, híbrido e rival de código na mesma mesa")
    parser.add_argument("--checkpoint-hibrido", type=Path, help="usa pesos diferentes no assento híbrido do torneio")
    parser.add_argument("--seed-duelo", type=int, default=1_950_000_000)
    parser.add_argument("--liga-ampla", action="store_true", help="varia tamanho e duração no duelo")
    parser.add_argument("--horizonte-incerto", action="store_true", help="oculta o limite real de rodadas da política")
    parser.add_argument("--obras-em-lote", action="store_true", help="oferece lotes de construção à rede pura")
    parser.add_argument("--aleatorio", action="store_true", help="avalia a política inicial com os mesmos pesos aleatórios do treino")
    parser.add_argument("--mesas", type=int, default=48)
    parser.add_argument("--episodios-por-lote", type=int, default=0,
                        help="repõe partidas que terminam até completar o lote de atualização")
    parser.add_argument("--processos", type=int, default=6)
    parser.add_argument("--liga-forte", action="store_true", help="inclui Retorno, Obras e Expansão como adversários")
    parser.add_argument("--liga-campeoes", action="store_true", help="inclui Planejador e Proprietário entre os adversários")
    parser.add_argument("--treinar-hibrido", choices=HIBRIDOS_TREINAVEIS, help="treina com as ações filtradas pelo algoritmo")
    parser.add_argument("--limite-minutos", type=float, default=0, help="para com checkpoint ao atingir o limite entre lotes")
    parser.add_argument("--semente", type=int, default=20261)
    parser.add_argument("--semente-amostragem", type=int, help="semente fixa para amostragem na avaliação")
    parser.add_argument("--device", choices=("auto", "cpu", "cuda"), default="auto")
    parser.add_argument("--saida", type=Path, required=True)
    args = parser.parse_args()
    if min(args.mesas, args.partidas, args.processos) < 1 or args.episodios_por_lote < 0 or args.avaliar < 0 or args.limite_minutos < 0 or ((args.aleatorio or args.duelo) and not args.avaliar) or (args.hibrido and not args.duelo):
        parser.error("quantidades inválidas")
    if args.torneio and (not args.avaliar or args.agente == "ATUAL" or args.rival in ("RETORNO", "EXPANSAO", "OBRAS")):
        parser.error("informe a quantidade, um híbrido e um rival de código distinto dos perfis de referência")
    if args.semente_amostragem is not None and not args.avaliar:
        parser.error("semente de amostragem é reservada à avaliação")
    if args.treinar_hibrido and args.avaliar:
        parser.error("para avaliação use a opção agente")
    if args.checkpoint_hibrido and not args.torneio:
        parser.error("checkpoint híbrido separado requer torneio")
    if args.avaliar:
        executar(args)
    else:
        args.saida.mkdir(parents=True, exist_ok=True)
        with (args.saida / "treino.lock").open("a") as trava:
            try:
                fcntl.flock(trava, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                parser.error(f"já existe um treinamento em {args.saida}")
            executar(args)
