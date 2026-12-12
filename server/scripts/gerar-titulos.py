"""Gera os títulos geográficos a partir dos CSVs distribuídos no ZIP Bamwor."""

import csv
import io
import json
from pathlib import Path
from zipfile import ZipFile

SERVER = Path(__file__).resolve().parents[1]
TOTAL = 50_000


def registros(arquivo, nome):
    caminho, = (item for item in arquivo.namelist() if item.endswith("/" + nome))
    with arquivo.open(caminho) as dados:
        return list(csv.DictReader(io.TextIOWrapper(dados, encoding="utf-8-sig")))


def main():
    with ZipFile(SERVER / "bamwor-open-data-v1.0.0.zip") as arquivo:
        paises = registros(arquivo, "global_countries.csv")
        cidades = registros(arquivo, "global_cities_public.csv")

    nomes_pais = {p["slug_en"]: p["name_pt"] or p["name_en"] for p in paises}
    codigos_pais = {
        nomes_pais[p["slug_en"]]: p["iso_code"].lower()
        for p in paises if len(p["iso_code"]) == 2 and p["iso_code"] != "XX" and nomes_pais[p["slug_en"]]
    }
    excecoes = {}
    antigos = [
        {"id": 100_000 + int(p["id"]), "nome": nomes_pais[p["slug_en"]], "tipo": "PAIS"}
        for p in sorted(paises, key=lambda p: int(p["id"]))
    ]
    titulos = []
    for cidade in sorted(cidades, key=lambda c: int(c["rank"]))[:TOTAL]:
        titulo = {
            "id": 1_000 + int(cidade["rank"]),
            "nome": cidade["city_name_pt"] or cidade["city_name"],
            "tipo": "CIDADE",
            "pais": nomes_pais.get(cidade["country_slug"], cidade["country_name"]),
        }
        regiao = cidade["administrative_region"].strip()
        if regiao:
            titulo["regiaoAdministrativa"] = regiao
        iso = cidade["iso2"].lower()
        if len(iso) == 2 and iso != "xx":
            pais = titulo["pais"]
            if pais:
                codigos_pais.setdefault(pais, iso)
            if not pais or codigos_pais[pais] != iso:
                excecoes[titulo["id"]] = iso
        titulos.append(titulo)

    if len(titulos) != TOTAL or len({t["id"] for t in titulos}) != TOTAL:
        raise ValueError("O catálogo precisa conter 50.000 títulos com IDs únicos")

    for arquivo, registros_titulos in [
        ("titulos-geograficos.json", titulos),
        ("titulos-paises-legados.json", antigos),
    ]:
        with (SERVER / arquivo).open("w", encoding="utf-8") as saida:
            saida.write("[\n")
            saida.write(",\n".join(
                json.dumps(t, ensure_ascii=False, separators=(",", ":")) for t in registros_titulos
            ))
            saida.write("\n]\n")

    with (SERVER / "codigos-de-bandeiras.json").open("w", encoding="utf-8") as saida:
        json.dump({"paises": codigos_pais, "cidades": excecoes}, saida, ensure_ascii=False, sort_keys=True, indent=2)
        saida.write("\n")

    print(f"{len(titulos)} cidades para sorteio; {len(antigos)} países preservados para partidas anteriores.")


if __name__ == "__main__":
    main()
