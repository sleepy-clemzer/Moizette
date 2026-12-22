// Génère toutes les icônes de la PWA à partir de assets/icon.svg.
import { copyFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const source = 'assets/icon.svg';
const out = 'public/icons';
await mkdir(out, { recursive: true });

const sizes = { 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable-512.png': 512, 'apple-touch-icon.png': 180 };
await Promise.all(
  Object.entries(sizes).map(([name, size]) =>
    sharp(source, { density: 300 }).resize(size, size).png().toFile(`${out}/${name}`),
  ),
);
await copyFile(source, `${out}/favicon.svg`);
console.log(`Icônes générées dans ${out}`);
