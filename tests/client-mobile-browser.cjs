// Run against the isolated server with portal-browser-fixture.cjs preloaded.
// All records below are test fixtures; no production writes or provider calls.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.MGCO_PLAYWRIGHT_PATH || 'playwright');
const fixture = require('./portal-browser-fixture.cjs');
const root = 'http://localhost:3081';
const { defaultFeatures } = require('./load-ts.cjs')()('lib/client-controls.ts');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    context.setDefaultTimeout(10000);
    await context.addCookies([{ name: 'sb-hncjufossxegrxmqnamz-client-auth-token', value: 'base64-' + Buffer.from(JSON.stringify(fixture.session(fixture.clientUser))).toString('base64url'), domain: 'localhost', path: '/' }]);
    let newFile = false;
    let industry = 'Restaurant', failed = false, report = true, features = { ...defaultFeatures, billing: true }, reads = 0;
    const requests = [];
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      requests.push(url.pathname);
      if (url.hostname.endsWith('.supabase.co')) {
        const response = await fixture.handle(req.url(), { headers: req.headers(), body: req.postData() });
        return route.fulfill({ status: response.status, body: await response.text(), headers: Object.fromEntries(response.headers) });
      }
      if (url.hostname !== 'localhost') return route.abort();
      if (url.pathname === '/api/client/workspace') return json({ client: { id: fixture.clientUser.id, business_name: 'Mobile verification workspace', owner_email: fixture.clientUser.email, industry, status: 'Active' }, integration: { google_calendar_connected: false, retell_connected: false, restaurant_menu_url: 'https://example.invalid/menu' }, settings: { features, frozen: false, revision: 0 } });
      if (url.pathname === '/api/client/weekly-analysis') { reads++; return failed ? json({ error: 'test outage' }, 503) : json({ report: report ? { id: 'report', week_start: '2026-10-26', week_end: '2026-11-01', analysis_json: { summary: { title: 'Your weekly business update', subtitle: 'A summary shared by your team.' }, kpis: [{ id: 'calls', label: 'Calls answered', value: 42, unit: null, changePercent: 12 }] } } : null }); }
      if (url.pathname === '/api/client/reports') return json({ reports: report ? [{ id: 'file', file_name: 'Weekly business report.pdf', created_at: '2026-11-02', download_url: '/test-report.pdf' }, ...(newFile ? [{ id: 'csv', file_name: 'Visits.csv', created_at: '2026-11-03', download_url: '/test-visits.csv' }] : [])] : [] });
      if (url.pathname === '/test-report.pdf') return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' });
      if (url.pathname === '/api/client/website') return json({ websiteUrl: null });
      if (url.pathname === '/api/client/voice-agent/analytics') return failed ? json({ error: 'test outage' }, 503) : json({ connected: false });
      if (url.pathname === '/api/restaurant/site-visits') return failed ? json({}, 503) : json({ total30d: 14, uniqueVisitors30d: 8, byDay: {}, topReferrers: [], deviceSplit: { mobile: 8, desktop: 6, tablet: 0 } });
      if (url.pathname === '/api/restaurant/reservations' && req.method() === 'PATCH') return json({}, 503);
      if (url.pathname === '/api/restaurant/reservations') return json({ reservations: [{ id: 'reservation', customer_name: 'Test Guest', party_size: 2, reservation_date: '2026-11-03', reservation_time: '18:00', status: 'confirmed' }] });
      return route.continue();
    });
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const more = () => page.getByRole('button', { name: 'More workspace tools' });
    await page.goto(root + '/client/dashboard#overview', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Your weekly business update' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Connections', exact: true }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Previous metric' }).count(), 0);
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal overflow at ${width}`);
      if (process.env.MGCO_SCREENSHOTS) await page.screenshot({ path: `${process.env.MGCO_SCREENSHOTS}/client-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('link', { name: 'View reports', exact: true }).click();
    await page.getByRole('heading', { name: 'Reports & files', exact: true }).waitFor();
    const download = page.getByRole('link', { name: 'Download', exact: true });
    assert.equal(await download.getAttribute('href'), '/test-report.pdf');
    await page.getByRole('button', { name: 'Notification inbox, 1 unread' }).click();
    const inbox = page.getByRole('dialog', { name: 'Notification inbox' });
    await inbox.getByRole('button', { name: 'Mark all as read (1)' }).click();
    await inbox.getByRole('button', { name: 'Close notification inbox' }).click();
    newFile = true;
    await page.getByRole('button', { name: 'Refresh workspace' }).click();
    await page.getByRole('button', { name: 'Notification inbox, 1 unread' }).click();
    assert.equal(await inbox.getByRole('link', { name: 'Visits.csv' }).getAttribute('href'), '/test-visits.csv');
    await page.keyboard.press('Escape');
    await page.getByText('Visits.csv', { exact: true }).filter({ visible: true }).waitFor();
    assert.equal((await page.request.get(root + '/api/client/weekly-analysis')).status(), 200); // Real route + isolated database boundary.
    await more().click();
    await page.getByRole('dialog').getByRole('link', { name: 'Team support' }).click();
    await page.locator('textarea').fill('Unsent message must survive switching views');
    await page.locator('.client-mobile-nav').getByRole('link', { name: 'Calendar', exact: true }).click();
    await page.goBack();
    assert.equal(await page.locator('textarea').inputValue(), 'Unsent message must survive switching views');
    await more().click();
    await page.getByRole('dialog').getByRole('link', { name: 'Reservations', exact: true }).click();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'reservation was not updated' }).waitFor();
    assert(await page.getByText('Confirmed', { exact: true }).isVisible());
    await more().click();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').isVisible(), false);
    const before = reads;
    await page.getByRole('button', { name: 'Refresh workspace' }).click();
    await page.waitForFunction(() => !document.querySelector('[aria-label="Refresh workspace"] .client-spin'));
    await page.waitForTimeout(250);
    assert(reads > before, 'workspace refresh must reload reports');
    report = false;
    await page.goto(root + '/client/dashboard#overview', { waitUntil: 'domcontentloaded' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Your first report is on its way' }).waitFor();
    failed = true;
    await page.getByRole('button', { name: 'Refresh workspace' }).click();
    await page.getByRole('heading', { name: 'Report temporarily unavailable' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Calls this week' }).count(), 0);
    assert.equal(await page.getByRole('heading', { name: 'Menu visits', exact: true }).count(), 0);
    failed = false;
    for (const [value, home, tools] of [
      ['Restaurant', '/client/dashboard', ['Reservations', 'Smart Menu']],
      ['trades_contractors', '/client/contractor', ['My services', 'Portfolio']],
      ['Real Estate', '/client/listings', []],
      ['Healthcare', '/dashboard/healthcare-crm', []],
      ['Retail', '/dashboard/retail-ledger', []],
      ['Legal Services', '/client/dashboard', []],
    ]) {
      industry = value;
      await page.goto(root + '/client/dashboard#overview', { waitUntil: 'domcontentloaded' });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Your first report is on its way' }).waitFor();
      assert.equal(await page.locator('.client-mobile-nav').getByRole('link', { name: 'Overview' }).getAttribute('href'), home);
      await more().click();
      for (const name of tools) assert(await page.getByRole('dialog').getByRole('link', { name, exact: true }).isVisible());
      await page.keyboard.press('Escape');
    }
    features = { ...features, voice: false, reports: false, calendar: false };
    await page.getByRole('button', { name: 'Refresh workspace' }).click();
    await page.getByRole('heading', { name: 'Your first report is on its way' }).waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.client-mobile-nav').getByRole('link', { name: 'Reports & files' }).count(), 0);
    assert.equal(await page.getByRole('button', { name: /Notification inbox/ }).count(), 0);
    await page.goto(root + '/client/dashboard#reports', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'This section is unavailable' }).waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('link', { name: 'Back to overview' }).click();
    assert.equal(await page.locator('.client-reveal').first().evaluate(el => getComputedStyle(el).animationName), 'none');
    assert.deepEqual(errors, []);
    console.log('PASS mobile widths, report/data/empty/error states, downloads, navigation, Back, drafts, refresh, failed mutations, industry routes, permissions, reduced motion and console');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
