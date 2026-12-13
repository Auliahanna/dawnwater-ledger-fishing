// Dawnwater Ledger entry builder: copies game/ and screenshots/ into the
// output directory and writes dossier.json with the kit's own library.
// Deterministic: sorted file order, byte-for-byte copies, no network.
import { buildDossier } from './vendor/makefun-game.ts';
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

async function listFilesSorted(root: string): Promise<string[]> {
  const found: string[] = [];
  async function walk(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) found.push(full);
    }
  }
  await walk(root);
  return found.sort();
}

async function copyTree(name: string): Promise<void> {
  const sourceRoot = join(repoDir, name);
  let files: string[];
  try {
    files = await listFilesSorted(sourceRoot);
  } catch {
    console.log(`${name}/: not present, skipped`);
    return;
  }
  let bytes = 0;
  for (const source of files) {
    const dest = join(outputDir, name, relative(sourceRoot, source));
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(source, dest);
    bytes += (await stat(source)).size;
  }
  console.log(`${name}/: copied ${files.length} file(s), ${bytes} byte(s)`);
}

await mkdir(outputDir, { recursive: true });
await copyTree('game');
await copyTree('screenshots');

const dossier = buildDossier(repoDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
await writeFile(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier.json: wrote ${dossier.byteLength} byte(s) to ${outputDir}`);
