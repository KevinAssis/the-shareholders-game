import { validateBytes } from "gltf-validator";
import { imageSize } from "image-size";

type Modelo = {
  asset?: { version?: string };
  buffers?: { uri?: string; byteLength: number }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
  accessors?: { count: number; sparse?: unknown }[];
  nodes?: { camera?: number; skin?: number; mesh?: number }[];
  meshes?: { primitives: { mode?: number; targets?: unknown; indices?: number; attributes: { POSITION?: number } }[] }[];
  images?: { uri?: string; bufferView?: number; mimeType?: string }[];
  scenes?: unknown[];
  scene?: number;
  extensionsUsed?: unknown[];
  extensionsRequired?: unknown[];
  animations?: unknown[];
  skins?: unknown[];
  cameras?: unknown[];
};

export async function modeloPeaoValido(bytes: Buffer): Promise<boolean> {
  try {
    if (bytes.length < 28 || bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2 ||
      bytes.readUInt32LE(8) !== bytes.length || bytes.readUInt32LE(16) !== 0x4e4f534a) return false;
    const json = bytes.readUInt32LE(12);
    const bin = 20 + json;
    if (json > 128 * 1024 || bin + 8 > bytes.length || bytes.readUInt32LE(bin + 4) !== 0x004e4942 ||
      bytes.readUInt32LE(bin) !== bytes.length - bin - 8) return false;
    const modelo = JSON.parse(bytes.toString("utf8", 20, bin)) as Modelo;
    if (modelo.asset?.version !== "2.0" || modelo.buffers?.length !== 1 || modelo.buffers[0].uri !== undefined ||
      !Array.isArray(modelo.scenes) || modelo.scenes.length !== 1 || (modelo.scene ?? 0) !== 0 ||
      modelo.extensionsUsed?.length || modelo.extensionsRequired?.length || modelo.animations?.length ||
      modelo.skins?.length || modelo.cameras?.length || !Array.isArray(modelo.nodes) || modelo.nodes.length > 80 ||
      modelo.nodes.some((no) => no.camera !== undefined || no.skin !== undefined) ||
      !Array.isArray(modelo.accessors) || modelo.accessors.length > 200 ||
      modelo.accessors.some(({ count, sparse }) => !Number.isSafeInteger(count) || count < 1 || count > 90_000 || sparse !== undefined) ||
      !Array.isArray(modelo.meshes) || !modelo.meshes.length || modelo.meshes.length > 40) return false;

    let triangulos = 0;
    let primitivas = 0;
    for (const no of modelo.nodes) {
      if (no.mesh === undefined) continue;
      for (const primitiva of modelo.meshes[no.mesh].primitives) {
        if (++primitivas > 80 || (primitiva.mode ?? 4) !== 4 || primitiva.targets !== undefined) return false;
        const indice = primitiva.indices ?? primitiva.attributes.POSITION;
        if (indice === undefined) return false;
        triangulos += modelo.accessors[indice].count / 3;
      }
    }
    if (!triangulos || triangulos > 30_000) return false;

    const imagens = modelo.images ?? [];
    if (!Array.isArray(imagens) || imagens.length > 6) return false;
    let pixels = 0;
    for (const imagem of imagens) {
      if (imagem.uri !== undefined || imagem.bufferView === undefined ||
        (imagem.mimeType !== "image/png" && imagem.mimeType !== "image/jpeg")) return false;
      const { byteOffset = 0, byteLength } = modelo.bufferViews![imagem.bufferView];
      const inicio = bin + 8 + byteOffset;
      if (!Number.isSafeInteger(byteOffset) || byteOffset < 0 || !Number.isSafeInteger(byteLength) ||
        byteLength < 1 || inicio + byteLength > bytes.length) return false;
      const { width, height, type } = imageSize(bytes.subarray(inicio, inicio + byteLength));
      if (type !== (imagem.mimeType === "image/png" ? "png" : "jpg") ||
        width < 1 || height < 1 || width > 1024 || height > 1024) return false;
      pixels += width * height;
    }
    if (pixels > 2_097_152) return false;

    const relatorio = await validateBytes(bytes, { maxIssues: 24 });
    return relatorio.issues.numErrors === 0;
  } catch {
    return false;
  }
}
