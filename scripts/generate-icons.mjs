import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import png2icons from 'png2icons';

const root = join(import.meta.dirname, '..');
const source = process.argv[2]
    ? resolve(process.argv[2])
    : join(root, 'resources', 'icon.svg');

const render = (size) =>
    sharp(source)
        .resize(size, size, {
            fit: 'contain',
            background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();

console.log('Generating icons from:', source);

const png = await render(512);
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const ico = await pngToIco(await Promise.all(icoSizes.map(render)));
const icns = png2icons.createICNS(png, png2icons.BILINEAR, 0);

if (!icns) {
    throw new Error('Could not generate the macOS ICNS icon.');
}

await mkdir(join(root, 'resources'), { recursive: true });
await mkdir(join(root, 'build'), { recursive: true });

for (const [file, bytes] of [
    ['resources/icon.png', png],
    ['build/icon.png', png],
    ['build/icon.ico', ico],
    ['build/icon.icns', icns],
]) {
    await writeFile(join(root, file), bytes);
    console.log('Written:', file);
}
