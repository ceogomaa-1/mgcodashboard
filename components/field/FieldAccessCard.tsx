"use client";

// TechOps control: grant/revoke a contractor owner's access to the MG&CO Field
// app. Access is stored in the Field project (via its `admin` edge function),
// so this is the single switch that lets an owner sign into Field.
import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Smartphone, CheckCircle, XCircle, ExternalLink } from "lucide-react";

export function FieldAccessCard({ clientId }: { clientId: string }) {
  const [loading, setLoading] = useState(true);
  const [granted, setGranted] = useState(false);
  const [email, setEmail] = useState("");
  const [openUrl, setOpenUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/field-access`, { cache: "no-store" });
      const j = await res.json();
      if (res.ok) {
        setGranted(!!j.granted);
        setEmail(j.email || "");
        setOpenUrl(j.openUrl || "");
      } else {
        setMsg(j.error || "Failed to load Field access.");
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed to load Field access.");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (grant: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/field-access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant }),
      });
      const j = await res.json();
      if (!res.ok || !j.ok) {
        setMsg(j.error || "Action failed.");
        return;
      }
      setGranted(!!j.granted);
      setMsg(grant ? "Access enabled ✅ — the owner can now sign into Field." : "Access revoked.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 5000);
    }
  };

  return (
    <Card className="border-white/5 bg-white/[0.02]">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-white text-lg flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-emerald-400" />
          MG&amp;CO Field App
        </CardTitle>
        {loading ? null : granted ? (
          <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
            <CheckCircle className="w-3 h-3 mr-1" />
            Access On
          </Badge>
        ) : (
          <Badge className="bg-red-500/10 text-red-400 border-red-500/20">
            <XCircle className="w-3 h-3 mr-1" />
            Access Off
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex items-center justify-between gap-4">
        <div className="text-sm text-gray-400">
          {granted ? (
            <>
              <div>
                <span className="text-gray-200">{email || "This owner"}</span> can sign into the
                Field app (jobs clock, materials, reports) and invite their crew.
              </div>
              <div className="mt-1 text-xs text-gray-500">
                They see a &quot;Field App&quot; button in their contractor portal.
              </div>
            </>
          ) : (
            <div>Turn this on to let this contractor sign into the Field app and onboard their team.</div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {granted && openUrl && (
            <Button
              className="bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10"
              onClick={() => window.open(openUrl, "_blank", "noopener,noreferrer")}
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Open
            </Button>
          )}
          <Button
            className={
              granted
                ? "bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10"
                : "bg-emerald-500 hover:bg-emerald-600 text-white"
            }
            disabled={busy || loading}
            onClick={() => toggle(!granted)}
          >
            {busy ? "Working…" : granted ? "Revoke access" : "Enable access"}
          </Button>
        </div>
      </CardContent>
      {msg && <div className="px-6 pb-4 text-sm text-white/70">{msg}</div>}
    </Card>
  );
}
