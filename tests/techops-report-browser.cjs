// Use the isolated server and cookie fixture from client-mobile-browser.cjs.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.MGCO_PLAYWRIGHT_PATH || 'playwright-core');
const fixture = require('./portal-browser-fixture.cjs');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const context = await browser.newContext();
    await context.addCookies([{
      name: 'sb-hncjufossxegrxmqnamz-techops-auth-token',
      value: 'base64-' + Buffer.from(JSON.stringify(fixture.session(fixture.staff))).toString('base64url'),
      domain: 'localhost', path: '/',
    }]);
    const published = [], transfers = [], preparations = [];
    let failOnce = true;
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (url.hostname.endsWith('.supabase.co')) {
        if (url.pathname.startsWith('/storage/v1/object/upload/sign/')) {
          transfers.push(req.postDataBuffer());
          return json({ Key: url.pathname });
        }
        const response = await fixture.handle(req.url(), { headers: req.headers(), body: req.postData() });
        return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
      }
      if (url.hostname !== 'localhost') return route.abort();
      if (url.pathname.endsWith('/reports/upload')) {
        const body = req.postDataJSON();
        if (body.action === 'prepare') {
          preparations.push(body.name);
          return json({ id: String(preparations.length), path: 'test/' + body.name, token: 'isolated' });
        }
        if (body.name === 'chart.png' && failOnce) {
          failOnce = false;
          return json({ error: 'Fixture publication failure.' }, 503);
        }
        published.push(body.name);
        return json({ ok: true });
      }
      if (url.pathname.endsWith('/reports')) return json({ reports: published.map((file_name, id) => ({ id, file_name, created_at: '2026-12-06' })) });
      if (url.pathname.includes('/api/techops/')) return json({ error: 'Unrelated service disabled in fixture' }, 503);
      return route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', e => console.error(e.message));
    await page.goto('http://localhost:3081/techops/clients/' + fixture.clientUser.id, { waitUntil: 'domcontentloaded', timeout: 90000 });
    const input = page.locator('#client-report-files');
    await input.setInputFiles([
      { name: 'activity.csv', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('name,visits\na,1') },
      { name: 'chart.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgo=', 'base64') },
    ]);
    const button = page.getByRole('button', { name: 'Upload files', exact: true });
    await button.click();
    await page.getByRole('status').filter({ hasText: '1 of 2 files shared' }).waitFor();
    await button.click();
    await page.getByRole('status').filter({ hasText: 'Shared 1 file' }).waitFor();
    assert.deepEqual(preparations, ['activity.csv', 'chart.png']);
    assert.equal(transfers.length, 2);
    assert.match(transfers[0].toString(), /Content-Type: text\/csv/i);
    assert.deepEqual(published, ['activity.csv', 'chart.png']);
    assert.equal(await input.inputValue(), '');
    console.log('PASS TechOps CSV and image uploads, partial failure, retry without duplicates, and form reset');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
