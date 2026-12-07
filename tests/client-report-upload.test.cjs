const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');

test('signed report uploads publish verified objects once, scoped to the selected client', async () => {
  const objects = new Map(), rows = new Map();
  let staff = true, allowed = true, client = 'club';
  const config = { name: 'client-reports', allowed_mime_types: ['application/pdf', 'image/png'], file_size_limit: 26214400 };
  const db = {
    storage: {
      listBuckets: async () => ({ data: [config] }),
      updateBucket: async (name, options) => {
        assert.equal(name, config.name);
        assert.equal(options.public, false);
        config.allowed_mime_types = options.allowedMimeTypes;
        return {};
      },
      from: () => ({
        createSignedUploadUrl: async path => ({ data: { token: 'fixture', path } }),
        info: async path => objects.has(path) ? { data: objects.get(path) } : { error: 'missing' },
        createSignedUrl: async path => {
          assert(objects.has(path));
          return { data: { signedUrl: 'https://example.invalid/download' } };
        },
      }),
    },
    from(table) {
      const filters = {};
      const matching = () => [...rows.values()].filter(row => Object.entries(filters).every(([k, v]) => row[k] === v));
      return {
        select() { return this; }, order() { return this; },
        eq(k, v) { filters[k] = v; return this; },
        async limit() { return { data: matching() }; },
        async maybeSingle() { return { data: table === 'clients' ? { id: filters.id } : matching()[0] }; },
        async upsert(row, options) {
          assert.deepEqual(options, { onConflict: 'id', ignoreDuplicates: true });
          if (!rows.has(row.id)) rows.set(row.id, row);
          return {};
        },
      };
    },
  };
  const load = loadTs({
    '@/lib/supabase/admin': { supabaseAdmin: db },
    '@/lib/auth/access': { requireTechOps: async () => staff ? { ok: true, auth: { userId: 'staff' } } : { ok: false, status: 403 } },
    '@/lib/client-controls-server': { requireClientFeature: async feature => {
      assert.equal(feature, 'reports');
      return allowed ? { ok: true, client: { id: client } } : { ok: false, status: 403 };
    } },
  });
  const upload = load('app/api/techops/clients/[id]/reports/upload/route.ts');
  const feed = load('app/api/client/reports/route.ts');
  const download = load('app/api/client/reports/[id]/route.ts');
  const target = id => ({ params: Promise.resolve({ id }) });
  const send = (action, file, extra = {}, cid = 'club') =>
    upload.POST(new Request('http://localhost', {
      method: 'POST', body: JSON.stringify({ action, ...file, ...extra }),
    }), target(cid));
  for (const [name, type, contentType] of [
    ['activity & costs #2.CSV', 'application/vnd.ms-excel', 'text/csv'], ['visits.csv', '', 'text/csv'],
    ['photo.jpg', 'image/jpeg', 'image/jpeg'], ['chart.png', '', 'image/png'],
    ['report.pdf', 'application/pdf', 'application/pdf'],
  ]) {
    const file = { name, type, size: 10 * 1024 * 1024 };
    const prepared = await send('prepare', file);
    assert.equal(prepared.status, 200);
    const { id, path } = await prepared.json();
    assert.equal((await send('complete', file, { id })).status, 409);
    objects.set(path, { size: file.size, contentType });
    assert.equal((await send('complete', file, { id }, 'other')).status, 409);
    assert.equal((await send('complete', { ...file, size: 4 }, { id })).status, 400);
    assert.equal((await send('complete', file, { id })).status, 200);
    assert.equal((await send('complete', file, { id })).status, 200);
    const redirect = await download.GET(null, target(id));
    assert.equal(redirect.status, 307);
    assert.equal(new URL(redirect.headers.get('location')).searchParams.get('download'), name);
  }
  assert(config.allowed_mime_types.includes('text/csv'));
  assert.equal(rows.size, 5);
  assert.equal((await (await feed.GET()).json()).reports.length, 5);
  client = 'other';
  assert.equal((await (await feed.GET()).json()).reports.length, 0);
  assert.equal((await download.GET(null, target([...rows.keys()][0]))).status, 404);
  assert.equal((await send('prepare', { name: 'page.html', type: 'text/html', size: 2 })).status, 400);
  assert.equal((await send('prepare', { name: 'big.csv', size: 26 * 1024 * 1024 })).status, 400);
  staff = false;
  assert.equal((await send('prepare', { name: 'data.csv', size: 2 })).status, 403);
  allowed = false;
  assert.equal((await feed.GET()).status, 403);
  assert.equal((await download.GET(null, target([...rows.keys()][0]))).status, 403);
});
