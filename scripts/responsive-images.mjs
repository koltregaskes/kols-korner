import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const widths = [480, 960, 1600];
const byteLimit = 500_000;

export async function applyResponsiveImages(site = 'site') {
  const media = path.join(site, 'media');
  const output = path.join(media, 'responsive');
  await fs.rm(output, { recursive: true, force: true });
  await fs.mkdir(output, { recursive: true });

  const images = new Map();
  for (const name of await fs.readdir(media)) {
    if (!/\.(?:png|jpe?g|webp)$/i.test(name)) continue;
    const input = await fs.readFile(path.join(media, name));
    const image = sharp(input);
    const { autoOrient, pages } = await image.metadata();
    if (pages > 1) continue;
    const checksum = createHash('sha256').update(input).digest('hex').slice(0, 12);
    const variants = [];
    for (const width of new Set(widths.map(width => Math.min(width, autoOrient.width)))) {
      let data;
      for (const quality of [76, 62, 48, 34]) {
        data = await image.clone().autoOrient().resize({ width }).webp({ quality }).toBuffer();
        if (data.length < byteLimit) break;
      }
      if (data.length >= byteLimit) throw new Error(`WebP exceeds the image budget: ${name}, ${width}px`);
      const file = `${name}-${checksum}-${width}.webp`;
      await fs.writeFile(path.join(output, file), data);
      variants.push({ file, width });
    }
    images.set(name, { ...autoOrient, variants });
  }

  async function walk(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      if (directory === site && entry.name === 'media') continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(file);
        continue;
      }
      if (!entry.name.endsWith('.html')) continue;
      const relative = path.relative(site, file).split(path.sep).join('/');
      const prefix = path.relative(directory, output).split(path.sep).map(encodeURIComponent).join('/');
      const html = await fs.readFile(file, 'utf8');
      const updated = html.replace(/<img\b[^>]*>/gi, tag => {
        const src = tag.match(/\ssrc="([^"]+)"/i)?.[1];
        if (!src || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(src)) return tag;
        const url = new URL(src, `https://artifact.invalid/${relative}`);
        const file = decodeURIComponent(url.pathname);
        const match = file.match(/^\/media\/(?:responsive\/)?([^/]+)$/);
        if (!match) return tag;
        const name = match[1].replace(/-[a-f\d]{12}-\d+\.webp$/, '');
        const image = images.get(name);
        if (!image) return tag;

        const { variants, width, height } = image;
        const href = variant => `${prefix}/${encodeURIComponent(variant.file)}`;
        const fallback = variants.find(variant => variant.width >= 960) ?? variants.at(-1);
        const srcset = variants.map(variant => `${href(variant)} ${variant.width}w`).join(', ');
        // The homepage uses fixed-ratio crops, which can require more pixels than the box width.
        const sizes = relative === 'index.html'
          ? '(max-width: 600px) calc(200vw - 80px), (max-width: 980px) 120vw, 1280px'
          : '(max-width: 760px) 100vw, 960px';
        return tag
          .replace(/\s+(?:srcset|sizes)="[^"]*"/gi, '')
          .replace(/\ssrc="[^"]*"/i, ` src="${href(fallback)}" srcset="${srcset}" sizes="${sizes}"`)
          .replace(/^<img\b/i, element => /\swidth=/i.test(tag) || /\sheight=/i.test(tag)
            ? element : `${element} width="${width}" height="${height}"`);
      });
      if (updated !== html) await fs.writeFile(file, updated);
    }
  }

  await walk(site);
}
