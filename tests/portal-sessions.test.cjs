const test = require('node:test');
const assert = require('node:assert/strict');
const loader = require('./load-ts.cjs');
const portal = loader()('lib/supabase/portal.ts');

test('every portal has its own cookie and PKCE storage namespace', () => {
  const names = ['client', 'techops', 'salesrep', 'crm'].map(p => portal.portalCookieName('https://example.supabase.co', p));
  assert.equal(new Set(names).size, 4);
  assert(!names.includes('sb-example-auth-token'));
  for (const [path, expected] of [['/techops/dashboard','techops'],['/api/techops/me','techops'],['/client/dashboard','client'],['/api/client/me','client'],['/dashboard/retail-ledger','client'],['/api/contractor/jobs','client'],['/salesrep/login','salesrep'],['/api/crm/access','crm']]) assert.equal(portal.portalForPath(path), expected);
});

test('browser client survives portal switches without reusing the other portal singleton', () => {
  const originalWindow = global.window;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test';
  global.window = { location: { pathname: '/techops/dashboard' } };
  try {
    const create = loader({'@supabase/ssr': { createBrowserClient: (_u, _k, options) => ({ options }) }})('lib/supabase/client.ts').createClient;
    const staff = create();
    window.location.pathname = '/client/login';
    const client = create();
    assert.notEqual(staff, client);
    assert.equal(staff.options.isSingleton, false);
    assert.equal(staff.options.cookieOptions.name, 'sb-example-techops-auth-token');
    assert.equal(client.options.cookieOptions.name, 'sb-example-client-auth-token');
    window.location.pathname = '/techops/dashboard';
    assert.equal(create(), staff);
  } finally {
    if (originalWindow === undefined) delete global.window; else global.window = originalWindow;
    if (url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = key;
  }
});

test('server chooses the requested portal cookie, including explicit callback selection', async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test';
  try {
    const create = loader({
      'next/headers': { cookies: async () => ({ getAll: () => [], set() {} }), headers: async () => new Headers({'x-mgco-portal':'techops'}) },
      '@supabase/ssr': { createServerClient: (_u, _k, options) => options },
    })('lib/supabase/server.ts').createClient;
    assert.equal((await create()).cookieOptions.name, 'sb-example-techops-auth-token');
    assert.equal((await create('client')).cookieOptions.name, 'sb-example-client-auth-token');
  } finally {
    if (url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    if (key === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = key;
  }
});
