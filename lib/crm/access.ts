// Team CRM access — the MG&CO Twenty workspace (same instance embedded in Rue OS1).
// Server-side only: the embed URL and allowlist never ship to the client bundle;
// the /crm page obtains the URL through /api/crm/access after session verification.

const DEFAULT_CRM_EMBED_URL = 'https://colorful-maroon-tiger.crm.jarvismgco.com'

export function getCrmEmbedUrl(): string {
  return (process.env.CRM_EMBED_URL || DEFAULT_CRM_EMBED_URL).replace(/\/+$/, '')
}

// Allowed: any @mgcotechnologies.com account (Microsoft or Google), plus any address
// listed in CRM_ALLOWED_EMAILS (comma-separated) — for teammates signing in with
// a personal Google account.
export function isCrmEmailAllowed(email: string | null | undefined): boolean {
  const normalized = (email || '').trim().toLowerCase()
  if (!normalized) return false
  if (normalized.endsWith('@mgcotechnologies.com')) return true

  const extra = (process.env.CRM_ALLOWED_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
  return extra.includes(normalized)
}
