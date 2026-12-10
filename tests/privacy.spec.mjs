import {test, expect} from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin = 'https://koltregaskes.com', root = path.resolve('site');
const types = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png'};
for (const routePath of ['/', '/news/', '/privacy.html', '/contact/']) test(`privacy boundary ${routePath}`, async ({page, context}, info) => {
  const requests = [];
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    requests.push({origin: url.origin, path: url.pathname, method: request.method()});
    if (url.origin !== origin) return route.abort();
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (file !== root && !file.startsWith(root + path.sep)) return route.abort();
    try {
      if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
      return route.fulfill({body: await fs.readFile(file), contentType: types[path.extname(file)] || 'application/octet-stream'});
    } catch { return route.fulfill({status: 404, body: 'missing'}); }
  });
  await page.goto(origin + routePath);
  await page.waitForLoadState('networkidle');
  const theme = page.locator('[data-theme-toggle]').first();
  if (await theme.count()) await theme.click();
  const storage = await page.evaluate(() => ({local: Object.keys(localStorage), session: Object.keys(sessionStorage)}));
  const cookies = await context.cookies();
  await info.attach('privacy-boundary.json', {body: JSON.stringify({route: routePath,
    scope: 'Local artifact; external requests recorded then blocked. No provider cookie/log or final-host claim.',
    requests, storage, cookieCount: cookies.length}, null, 2), contentType: 'application/json'});
  expect(requests.filter(r => r.origin !== origin).map(r => r.origin)).toEqual(
    requests.filter(r => r.origin !== origin && r.origin === 'https://fonts.googleapis.com').map(r => r.origin));
  expect(requests.every(r => r.method === 'GET')).toBe(true);
  expect(cookies).toEqual([]);
  expect(storage.session).toEqual([]);
  expect(storage.local.filter(key => !['kk-theme', 'news-favorites', 'news-flags'].includes(key))).toEqual([]);
  if (await theme.count()) expect(storage.local).toContain('kk-theme');
  if (routePath === '/privacy.html') {
    await expect(page.locator('main')).toContainText('GoatCounter');
    await expect(page.locator('main')).toContainText('Google Fonts');
    await expect(page.locator('a[href="mailto:contact@elusionworks.com"]')).toHaveCount(1);
  }
});

for (const signal of ['none', 'gpc', 'dnt']) {
  test(`GoatCounter sends only the path and respects ${signal} privacy signals`, async ({page}) => {
    const {getSecurityHeaders} = await import('../scripts/meta-security.mjs');
    const url = origin + '/test-page/?private=example#private';
    const events = [];
    await page.addInitScript(signal => {
      Object.defineProperties(navigator, {
        webdriver: {get: () => false},
        globalPrivacyControl: {get: () => signal === 'gpc'},
        doNotTrack: {get: () => signal === 'dnt' ? '1' : '0'}
      });
    }, signal);
    await page.route('https://kols-korner.goatcounter.com/**', async route => {
      const request = route.request();
      events.push({url: request.url(), method: request.method(), headers: await request.allHeaders()});
      await route.fulfill({status: 204});
    });
    await page.route(origin + '/assets/goatcounter.js', async route => route.fulfill({
      path: path.join(root, 'assets/goatcounter.js'), contentType: 'text/javascript'
    }));
    await page.route(origin + '/test-page/**', async route => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><head>${getSecurityHeaders()}</head>
        <body><script src="/assets/goatcounter.js"></script></body>`
    }));
    await page.goto(url, {waitUntil: 'networkidle'});
    if (signal !== 'none') {
      expect(events).toEqual([]);
      return;
    }
    expect(events).toHaveLength(1);
    expect(events[0].url).toBe('https://kols-korner.goatcounter.com/count?p=%2Ftest-page%2F');
    expect(events[0].method).toBe('GET');
    expect(events[0].headers.referer).toBeUndefined();
    expect(events[0].headers.cookie).toBeUndefined();
  });
}
