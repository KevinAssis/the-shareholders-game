import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';

const [banco, xadrez, release] = process.argv.slice(2);
const entrada = join(xadrez, 'server/src/index.ts');
const fonte = await readFile(entrada, 'utf8');
const inicio = 'async function main(): Promise<void> {';
const listen = /^  const server = app\.listen\(PORT, \(\) => \{\r?\n[\s\S]*?^  \}\);/m;
const chamada = /}\s*void main\(\);\s*$/;
const inicializacao = fonte.slice(fonte.indexOf(inicio));
if (!fonte.includes(inicio) || !listen.test(inicializacao) || !chamada.test(inicializacao) ||
    !/^  attachWs\(server(?:, [^\n]+)?\);/m.test(inicializacao)) {
  throw new Error('A inicialização do Xadrez mudou. Revise o adaptador do deploy conjunto.');
}
const fonteConjunta = fonte.replace(inicio, 'export async function abrirXadrez(server: ReturnType<typeof app.listen>) {')
  .replace(listen, '')
  .replace(chamada, '  return app;\n}\n');

const comum = {
  bundle: true, platform: 'node', format: 'esm',
  external: ['express', 'cors'],
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
};
await build({
  ...comum,
  stdin: {
    contents: fonteConjunta,
    sourcefile: entrada,
    resolveDir: dirname(entrada),
    loader: 'ts',
  },
  outfile: join(release, 'xadrez.mjs'),
});
await build({
  ...comum,
  absWorkingDir: banco,
  entryPoints: ['server/src/servico.ts'],
  alias: { '@core': './core/src/index.ts' },
  outfile: join(release, 'banco/server/src/lib/servico.mjs'),
});
