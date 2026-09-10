export type Portal = 'client' | 'techops' | 'salesrep' | 'crm';

export function portalForPath(path: string): Portal {
  if (/^\/(?:api\/)?techops(?:\/|$)/.test(path)) return 'techops';
  if (/^\/(?:api\/)?salesrep(?:\/|$)/.test(path)) return 'salesrep';
  if (/^\/(?:api\/)?crm(?:\/|$)/.test(path)) return 'crm';
  return 'client';
}

export function portalForRole(role: string | null): Portal {
  const value = role?.toLowerCase();
  return value === 'techops' || value === 'salesrep' || value === 'crm' ? value : 'client';
}

export function portalCookieName(url: string, portal: Portal) {
  return `sb-${new URL(url).hostname.split('.')[0]}-${portal}-auth-token`;
}
