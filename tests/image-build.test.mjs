import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const buildScript = fileURLToPath(new URL('../scripts/build.mjs', import.meta.url));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBFsAAAAASUVORK5CYII=', 'base64');
const webp = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');

test('build renders quoted image sources and refreshes thumbnails when source bytes change', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'kk-image-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await Promise.all(['content', 'site/media', 'site/news', 'news-digests'].map(dir =>
    mkdir(path.join(root, dir), { recursive: true })
  ));
  const write = (file, data) => writeFile(path.join(root, file), data);
  const read = (file) => readFile(path.join(root, file), 'utf8');
  const build = () => execFileSync(process.execPath, [buildScript], {
    cwd: root,
    env: { ...process.env, CONTENT_DIR: 'content', CWEBP_PATH: path.join(root, 'no-cwebp') },
    stdio: 'pipe'
  });

  // Pad the source past the variant size threshold without needing an encoder.
  const source = Buffer.concat([png, Buffer.alloc(401 * 1024)]);
  const fingerprint = createHash('sha256').update(source).digest('hex').slice(0, 16);
  const variant = `image-fixture-${fingerprint}.webp`;
  const anchor = (image) => `<a href="./posts/image-fixture/" class="lead-photo">${image}</a>`;
  await write('content/source.png', source);
  await write('content/fixture.md', '---\ntitle: Image Fixture\ndate: 2026-02-24\nimage: source.png\n---\nFixture article.\n');
  await write(`site/media/${variant}`, webp);
  await write('site-config.json', JSON.stringify({ contactEmail: 'fixture@example.com' }));
  await write('site/news/index.html', '<!doctype html><head><title>News</title></head>');
  await write('site/index.html', `<!doctype html><head><title>Home</title></head><p class="dateline"><span class="hash">##</span></p>
    ${anchor(`<img src="./media/${variant}\u0002 alt="Image Fixture" />`)}`);

  build();
  const home = await read('site/index.html');
  assert.doesNotMatch(home, /\u0002/);
  assert.ok(home.includes(`src="./media/${variant}" alt="Image Fixture"`));
  assert.ok((await read('site/posts/index.html')).includes(`src="../media/${variant}"`));
  assert.ok((await read('site/posts/image-fixture/index.html')).includes(`src="../../media/${variant}"`));

  // Change the contents at the same path. The old variant is still on disk and
  // cwebp is unavailable, so all three surfaces must use the updated original.
  source[source.length - 1] = 1;
  await write('content/source.png', source);
  build();
  const pages = [
    ['site/posts/index.html', '..'],
    ['site/posts/image-fixture/index.html', '../..'],
    ['site/index.html', '.']
  ];
  for (const [file, base] of pages) {
    const html = await read(file);
    assert.ok(html.includes(`src="${base}/media/image-fixture.png" alt="Image Fixture"`), file);
    assert.ok(!html.includes(variant), file);
  }
  assert.deepEqual(await readFile(path.join(root, 'site/media/image-fixture.png')), source);
  assert.deepEqual(await readFile(path.join(root, 'site/media', variant)), webp);
});
