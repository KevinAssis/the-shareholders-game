export const coresTitulos = ["FF817A", "FFD65A", "67DFC0", "78A8FF", "BCA0FF"];

export function gerarCoresDeGrupos(quantidade: number): string[] {
  const cores = new Set(coresTitulos.slice(0, quantidade));
  for (let i = 1; cores.size < quantidade; i++) {
    const matiz = (i * 137.507764) % 360;
    const saturacao = .48 + (i * .414213562 % 1) * .42;
    const luz = .42 + (i * .732050808 % 1) * .4;
    const croma = saturacao * Math.min(luz, 1 - luz);
    const hex = [0, 8, 4].map((canal) => {
      const k = (canal + matiz / 30) % 12;
      const valor = luz - croma * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(valor * 255).toString(16).padStart(2, "0");
    }).join("").toUpperCase();
    cores.add(hex);
  }
  return [...cores];
}
