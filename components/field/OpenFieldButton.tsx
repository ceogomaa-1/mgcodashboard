"use client";

// Shown in the contractor client portal only when TechOps has granted this
// owner access to the MG&CO Field app. Opens the app in a new tab with the
// owner's email prefilled; the Field app keeps them signed in after that.
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { clientButtonClass } from "@/components/client/client-theme";
import { Smartphone } from "lucide-react";

export function OpenFieldButton() {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/client/field-access", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (alive && d?.granted && d?.openUrl) setUrl(d.openUrl);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!url) return null;

  return (
    <Button
      className={clientButtonClass("primary")}
      onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
    >
      <Smartphone className="h-4 w-4" /> Field App
    </Button>
  );
}
