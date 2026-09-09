import { requireClientFeature } from "@/lib/client-controls-server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type RealEstateClient = {
  id: string;
  business_name: string | null;
  owner_email: string | null;
  industry: string | null;
};

export async function requireRealEstateClient() {
  const access = await requireClientFeature("listings");
  if (!access.ok) return { error: access.error, status: access.status };
  const supabase = await createClient();

  const { data: u, error: uErr } = await supabase.auth.getUser();
  if (uErr) return { error: uErr.message, status: 401 };

  const email = u?.user?.email?.trim();
  if (!email) return { error: "Not authenticated", status: 401 };

  const { data: client, error: cErr } = await supabaseAdmin
    .from("clients")
    .select("id,business_name,owner_email,industry")
    .eq("owner_email", email)
    .maybeSingle();

  if (cErr) return { error: cErr.message, status: 500 };
  if (!client) return { error: "Client not found", status: 404 };
  if (client.industry !== "Real Estate") return { error: "Forbidden", status: 403 };

  return { client: client as RealEstateClient };
}
