// Team CRM access — the MG&CO Twenty workspace (same instance embedded in Rue OS1).
// Server-side only: the embed URL and allowlist never ship to the client bundle;
// the /crm page obtains the URL through /api/crm/access after session verification.

const DEFAULT_CRM_EMBED_URL = 'https://colorful-maroon-tiger.crm.jarvismgco.com'

export function getCrmEmbedUrl(): string {
  return (process.env.CRM_EMBED_URL || DEFAULT_CRM_EMBED_URL).replace(/\/+$/, '')
}

// Email rule: any @mgcotechnologies.com account, plus any address listed in
// CRM_ALLOWED_EMAILS (comma-separated).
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

// Full access rule: Google sign-ins are open (any Google account); Microsoft
// sign-ins must pass the email rule above. The CRM's real data stays behind
// Twenty's own workspace membership either way.
type CrmUser = {
  email?: string | null
  app_metadata?: { provider?: string; providers?: string[] }
}

export function isCrmUserAllowed(user: CrmUser | null | undefined): boolean {
  if (!user) return false
  if (isCrmEmailAllowed(user.email)) return true
  const providers = [
    user.app_metadata?.provider,
    ...(user.app_metadata?.providers || []),
  ].filter(Boolean)
  return providers.includes('google')
}
