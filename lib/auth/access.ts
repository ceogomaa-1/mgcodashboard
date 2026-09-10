import { isTrustedTechOps } from "@/lib/client-controls";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Portal } from '@/lib/supabase/portal';

const techOpsEmails = (process.env.TECHOPS_EMAILS || "")
  .split(",")
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

type AuthResult = {
  userId: string;
  email: string;
};

type AccessError = {
  ok: false;
  error: string;
  status: number;
};

type AuthenticatedUserOk = {
  ok: true;
  auth: AuthResult;
  user: {
    app_metadata?: Record<string, unknown>;
    user_metadata?: Record<string, unknown>;
  };
};

type TechOpsOk = {
  ok: true;
  auth: AuthResult;
};

type ClientIdentity = {
  id: string;
  business_name: string | null;
  owner_email: string | null;
  industry: string | null;
  status: string | null;
};

type ClientByEmailOk = {
  ok: true;
  auth: AuthResult;
  client: ClientIdentity;
};

export async function requireAuthenticatedUser(portal?: Portal): Promise<AuthenticatedUserOk | AccessError> {
  const supabase = await createClient(portal);
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    return { ok: false, error: "Unauthorized", status: 401 };
  }

  const email = data.user.email?.trim().toLowerCase();
  if (!email) {
    return { ok: false, error: "Unauthorized", status: 401 };
  }

  return {
    ok: true,
    auth: {
      userId: data.user.id,
      email,
    } satisfies AuthResult,
    user: data.user,
  };
}

// TechOps auth uses Microsoft OAuth (Azure AD) via Supabase — see app/techops/login/page.tsx
export async function requireTechOps(): Promise<TechOpsOk | AccessError> {
  const authRes = await requireAuthenticatedUser('techops');
  if (!authRes.ok) return authRes;

  const { auth, user } = authRes;

  if (isTrustedTechOps(user, auth.email, techOpsEmails)) {
    return { ok: true, auth };
  }

  // Existing TechOps sessions can predate the server-managed app_metadata role.
  // The active staff directory is authoritative and cannot be edited by clients.
  const { data: member, error } = await supabaseAdmin
    .from("techops_members")
    .select("id")
    .ilike("email", auth.email.replace(/[\\%_]/g, "\\$&"))
    .ilike("status", "active")
    .maybeSingle();

  if (error) {
    return { ok: false, error: "Staff access is temporarily unavailable", status: 503 };
  }
  if (!member) {
    return { ok: false, error: "Forbidden", status: 403 };
  }
  return { ok: true, auth };
}

export async function getClientByAuthEmail(): Promise<ClientByEmailOk | AccessError> {
  const authRes = await requireAuthenticatedUser('client');
  if (!authRes.ok) return authRes;

  const { auth } = authRes;

  const { data: client, error } = await supabaseAdmin
    .from("clients")
    .select("id,business_name,owner_email,industry,status")
    .ilike("owner_email", auth.email.replace(/[\\%_]/g, "\\$&"))
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message, status: 500 };
  }

  if (!client) {
    return { ok: false, error: "Client not found", status: 404 };
  }

  return { ok: true, auth, client };
}
