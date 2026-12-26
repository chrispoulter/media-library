import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import png2icons from 'png2icons';

const root = join(import.meta.dirname, '..');
const source = process.argv[2]
    ? resolve(process.argv[2])
    : join(root, 'resources', 'icon.svg');

console.log('Generating icons from:', source);

const png = await sharp(source)
    .resize(512, 512, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

// Windows executable mode uses bitmaps for small icons and PNG for larger sizes.
const ico = png2icons.createICO(png, png2icons.BILINEAR, 0, true, true);
const icns = png2icons.createICNS(png, png2icons.BILINEAR, 0);

if (!ico || !icns) {
    throw new Error('Could not generate the application icons.');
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
