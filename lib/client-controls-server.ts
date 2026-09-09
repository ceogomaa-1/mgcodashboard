import { getClientByAuthEmail } from "@/lib/auth/access";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { defaultFeatures, featureAllowed, type ClientFeature, type DashboardSettings } from "@/lib/client-controls";

export async function readDashboardSettings(clientId: string): Promise<DashboardSettings> {
  const { data, error } = await supabaseAdmin.from("client_dashboard_settings").select("features,frozen,revision").eq("client_id", clientId).maybeSingle();
  // Missing row preserves existing accounts; a missing table or outage must not grant access.
  if (error) throw new Error("Client settings are temporarily unavailable. Please try again.");
  return { features: { ...defaultFeatures, ...data?.features }, frozen: data?.frozen === true, revision: data?.revision || 0 };
}
export async function requireClientFeature(feature: ClientFeature) {
  const identity = await getClientByAuthEmail();
  if (!identity.ok) return identity;
  try {
    const settings = await readDashboardSettings(identity.client.id);
    if (!featureAllowed(settings, feature, identity.client.industry)) return {
      ok: false as const, status: 403, error: settings.frozen ? "Your account is frozen. Billing and support remain available where enabled." : "This section is not enabled for your account.",
    };
    return { ...identity, settings };
  } catch {
    return { ok: false as const, status: 503, error: "Client settings are temporarily unavailable. Please try again." };
  }
}
