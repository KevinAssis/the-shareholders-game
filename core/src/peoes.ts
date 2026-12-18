export const iconesPeao = {
  Animais: {
    raposa: "Raposa", tartaruga: "Tartaruga", gato: "Gato", cachorro: "Cachorro", panda: "Panda",
    polvo: "Polvo", coruja: "Coruja", abelha: "Abelha", pinguim: "Pinguim", borboleta: "Borboleta",
    coelho: "Coelho", sapo: "Sapo", tubarao: "Tubarão", ourico: "Ouriço", dinossauro: "Dinossauro",
  },
  Fantasia: {
    robo: "Robô", astronauta: "Astronauta", fantasma: "Fantasma", alien: "Alienígena", monstrinho: "Monstrinho",
    unicornio: "Unicórnio", dragao: "Dragão", mago: "Mago", ninja: "Ninja", sereia: "Sereia",
    fada: "Fada", pocoes: "Poção", castelo: "Castelo",
  },
  Veículos: {
    carro: "Carro", foguete: "Foguete", bicicleta: "Bicicleta", trem: "Trem", onibus: "Ônibus",
    aviao: "Avião", barco: "Barco", helicoptero: "Helicóptero", "disco-voador": "Disco voador", skate: "Skate",
  },
  Objetos: {
    peao: "Peão de xadrez", dado: "Dado", coroa: "Coroa", diamante: "Diamante", trofeu: "Troféu",
    controle: "Controle", alvo: "Alvo", cafe: "Café", pizza: "Pizza", trevo: "Trevo", boliche: "Boliche", presente: "Presente",
  },
} as const;

type Categorias = typeof iconesPeao;
export type IconePeao = { [C in keyof Categorias]: keyof Categorias[C] }[keyof Categorias];

export interface AparenciaPeao {
  iconePeao?: IconePeao;
  fotoPeao?: string;
  modeloPeao?: string;
  corPeao?: string;
  nomeComIcone?: boolean;
}

export interface PreferenciaPeao {
  iconePeao: IconePeao | null;
  fotoPeao: string | null;
  modeloPeao?: string | null;
  corPeao: string | null;
  nomeComIcone: boolean;
}

export const preferenciaPeaoPadrao: PreferenciaPeao = { iconePeao: null, fotoPeao: null, corPeao: null, nomeComIcone: false };
export const ladoFotoPeao = 64;

export interface EspacoPeoesSalvos {
  arquivos: number;
  usoBytes: number;
  limiteBytes: number;
  reservaDiscoBytes: number;
  livreDiscoBytes: number;
  restanteBytes: number;
}

export function ehIconePeao(valor: unknown): valor is IconePeao {
  return typeof valor === "string" && Object.values(iconesPeao).some((grupo) => Object.hasOwn(grupo, valor));
}
