"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ClientHero,
  ClientPanel,
  ClientReveal,
  ClientShell,
  clientButtonClass,
} from "@/components/client/client-theme";
import { ChevronRight, Plus, Trash2, Send, Upload, DollarSign } from "lucide-react";

type SavedService = { id: string; name: string; price: number; price_type: "flat" | "starting_from" };
type SelectedService = { name: string; price: number; price_type: "flat" | "starting_from" };

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

export default function NewContractorJob() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [savedServices, setSavedServices] = useState<SavedService[]>([]);
  const [clientId, setClientId] = useState("");
  const [clientName, setClientName] = useState("");

  // Form fields
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [selectedServices, setSelectedServices] = useState<SelectedService[]>([]);
  const [customServiceName, setCustomServiceName] = useState("");
  const [customServicePrice, setCustomServicePrice] = useState("");
  const [notes, setNotes] = useState("");
  const [quoteOverride, setQuoteOverride] = useState<string>("");
  const [beforeFiles, setBeforeFiles] = useState<FileList | null>(null);

  const [saving, setSaving] = useState(false);
  const [sendingProposal, setSendingProposal] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const autoTotal = useMemo(
    () => selectedServices.reduce((s, item) => s + item.price, 0),
    [selectedServices],
  );
  const quoteTotal = quoteOverride !== "" ? parseFloat(quoteOverride) || 0 : autoTotal;

  useEffect(() => {
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/client/login"); return; }

      const { data: clientRow } = await supabase
        .from("clients")
        .select("id, business_name")
        .eq("owner_email", user.email)
        .maybeSingle();

      if (clientRow) {
        setClientId(clientRow.id);
        setClientName(clientRow.business_name || "");
      }

      const res = await fetch("/api/contractor/services", { cache: "no-store" });
      const json = res.ok ? await res.json() : null;
      setSavedServices(Array.isArray(json?.services) ? json.services : []);
    }
    init();
  }, []);

  function addSavedService(svc: SavedService) {
    if (selectedServices.some((s) => s.name === svc.name)) return;
    setSelectedServices((prev) => [...prev, { name: svc.name, price: svc.price, price_type: svc.price_type }]);
  }

  function addCustomService() {
    if (!customServiceName.trim()) return;
    setSelectedServices((prev) => [
      ...prev,
      { name: customServiceName.trim(), price: parseFloat(customServicePrice) || 0, price_type: "flat" },
    ]);
    setCustomServiceName("");
    setCustomServicePrice("");
  }

  function removeService(index: number) {
    setSelectedServices((prev) => prev.filter((_, i) => i !== index));
  }

  function updateServicePrice(index: number, price: string) {
    setSelectedServices((prev) =>
      prev.map((s, i) => (i === index ? { ...s, price: parseFloat(price) || 0 } : s)),
    );
  }

  async function uploadPhotos(jobId: string): Promise<string[]> {
    if (!beforeFiles || beforeFiles.length === 0) return [];
    const urls: string[] = [];
    for (const file of Array.from(beforeFiles)) {
      const path = `${clientId}/before/${jobId}/${Date.now()}-${file.name}`;
      const { data, error } = await supabase.storage
        .from("contractor-photos")
        .upload(path, file, { upsert: true });
      if (!error && data) {
        const { data: urlData } = supabase.storage.from("contractor-photos").getPublicUrl(data.path);
        urls.push(urlData.publicUrl);
      }
    }
    return urls;
  }

  async function handleSubmit(sendProposal = false) {
    setError("");
    setSuccess("");
    if (!customerName.trim()) { setError("Customer name is required."); return; }
    if (sendProposal && !customerEmail.trim()) { setError("Customer email is required to send a proposal."); return; }

    setSaving(true);
    if (sendProposal) setSendingProposal(true);

    try {
      // Create the job first (no photos yet)
      const res = await fetch("/api/contractor/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_email: customerEmail.trim() || null,
          customer_phone: customerPhone.trim() || null,
          services_json: selectedServices,
          quote_total: quoteTotal,
          notes: notes.trim() || null,
          before_photos: [],
        }),
      });

      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to create job");
      }

      const { job } = await res.json();

      // Upload photos and update job
      const photoUrls = await uploadPhotos(job.id);
      if (photoUrls.length > 0) {
        await fetch(`/api/contractor/jobs/${job.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ before_photos: photoUrls }),
        });
      }

      // Send proposal email if requested
      if (sendProposal && customerEmail.trim()) {
        const propRes = await fetch("/api/contractor/send-proposal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            job_id: job.id,
            customer_name: customerName.trim(),
            customer_email: customerEmail.trim(),
            services_json: selectedServices,
            quote_total: quoteTotal,
            notes: notes.trim() || null,
          }),
        });
        if (!propRes.ok) {
          const j = await propRes.json();
          // Don't fail the whole flow — job was created
          setSuccess(`Job created! Note: proposal email failed — ${j.error}`);
          router.push("/client/contractor");
          return;
        }
        setSuccess("Job created and proposal sent!");
      } else {
        setSuccess("Job created successfully!");
      }

      router.push("/client/contractor");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
      setSendingProposal(false);
    }
  }

  return (
    <ClientShell>
      <ClientReveal>
        <ClientHero
          eyebrow="New Job"
          title="Add Client / Job"
          subtitle="Fill in the details, pick services, upload before photos, and send a branded proposal in one step."
          aside={
            <div className="space-y-3">
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm text-white/85">
                {clientName || "Your Business"}
              </div>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm font-semibold text-amber-300">
                {formatCurrency(quoteTotal)} estimated
              </div>
            </div>
          }
        />
      </ClientReveal>

      <ClientReveal delay={0.08} className="mt-6 flex gap-3">
        <Button className={clientButtonClass("ghost")} onClick={() => router.push("/client/contractor")}>
          <ChevronRight className="h-4 w-4 rotate-180" /> Back
        </Button>
      </ClientReveal>

      {error && (
        <ClientReveal delay={0.1} className="mt-4">
          <ClientPanel className="p-4 text-sm text-red-400">{error}</ClientPanel>
        </ClientReveal>
      )}
      {success && (
        <ClientReveal delay={0.1} className="mt-4">
          <ClientPanel className="p-4 text-sm text-emerald-400">{success}</ClientPanel>
        </ClientReveal>
      )}

      <ClientReveal delay={0.12} className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Main form */}
        <div className="space-y-5">
          {/* Client info */}
          <ClientPanel className="p-5 sm:p-6">
            <div className="mb-4 text-sm font-semibold uppercase tracking-widest text-slate-400/70">
              Client Information
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                  Customer Name *
                </label>
                <input
                  className="client-field w-full"
                  placeholder="John Smith"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                  Email
                </label>
                <input
                  className="client-field w-full"
                  type="email"
                  placeholder="john@example.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                  Phone
                </label>
                <input
                  className="client-field w-full"
                  type="tel"
                  placeholder="+1 (555) 000-0000"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>
            </div>
          </ClientPanel>

          {/* Services */}
          <ClientPanel className="p-5 sm:p-6">
            <div className="mb-4 text-sm font-semibold uppercase tracking-widest text-slate-400/70">
              Services
            </div>

            {/* Saved service selector */}
            {savedServices.length > 0 && (
              <div className="mb-4">
                <label className="mb-2 block text-xs uppercase tracking-widest text-slate-400/60">
                  Add from my saved services
                </label>
                <div className="flex flex-wrap gap-2">
                  {savedServices.map((svc) => {
                    const added = selectedServices.some((s) => s.name === svc.name);
                    return (
                      <button
                        key={svc.id}
                        disabled={added}
                        onClick={() => addSavedService(svc)}
                        className={`rounded-xl border px-3 py-1.5 text-sm transition ${
                          added
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400 cursor-default"
                            : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        {added ? "✓ " : "+ "}{svc.name}{" "}
                        <span className="text-xs opacity-60">
                          {svc.price_type === "starting_from" ? "from " : ""}{formatCurrency(svc.price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom service */}
            <div className="mb-4 flex gap-2">
              <input
                className="client-field flex-1"
                placeholder="Custom service name…"
                value={customServiceName}
                onChange={(e) => setCustomServiceName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomService(); } }}
              />
              <input
                className="client-field w-28"
                type="number"
                min="0"
                step="0.01"
                placeholder="Price"
                value={customServicePrice}
                onChange={(e) => setCustomServicePrice(e.target.value)}
              />
              <Button className={clientButtonClass()} onClick={addCustomService} disabled={!customServiceName.trim()}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {/* Selected services list */}
            {selectedServices.length > 0 && (
              <div className="space-y-2">
                {selectedServices.map((s, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 rounded-xl bg-white/[0.04] border border-white/10 px-4 py-2.5"
                  >
                    <div className="min-w-0 flex-1 text-sm text-slate-300">{s.name}</div>
                    <div className="flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5 text-amber-400/60" />
                      <input
                        className="w-24 rounded-lg bg-white/5 border border-white/10 px-2 py-1 text-sm text-amber-300 text-right focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                        type="number"
                        min="0"
                        step="0.01"
                        value={s.price}
                        onChange={(e) => updateServicePrice(i, e.target.value)}
                      />
                    </div>
                    <button
                      onClick={() => removeService(i)}
                      className="shrink-0 rounded-lg bg-white/5 p-1.5 text-slate-500 hover:bg-red-500/20 hover:text-red-400 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {selectedServices.length === 0 && (
              <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-sm text-slate-500">
                No services added yet
              </div>
            )}
          </ClientPanel>

          {/* Before photos */}
          <ClientPanel className="p-5 sm:p-6">
            <div className="mb-3 text-sm font-semibold uppercase tracking-widest text-slate-400/70">
              Before Photos
            </div>
            <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-6 transition hover:border-white/20 hover:bg-white/[0.04]">
              <Upload className="h-8 w-8 text-slate-500" />
              <div className="text-sm text-slate-400">
                {beforeFiles && beforeFiles.length > 0
                  ? `${beforeFiles.length} photo${beforeFiles.length > 1 ? "s" : ""} selected`
                  : "Click to upload before photos"}
              </div>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => setBeforeFiles(e.target.files)}
              />
            </label>
          </ClientPanel>

          {/* Notes */}
          <ClientPanel className="p-5 sm:p-6">
            <div className="mb-3 text-sm font-semibold uppercase tracking-widest text-slate-400/70">
              Notes (optional)
            </div>
            <textarea
              className="client-field w-full resize-none"
              rows={3}
              placeholder="Special instructions, scope details, access info…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </ClientPanel>
        </div>

        {/* Sidebar: quote summary + actions */}
        <div className="space-y-5">
          <ClientPanel className="p-5">
            <div className="mb-4 text-sm font-semibold uppercase tracking-widest text-slate-400/70">
              Quote Summary
            </div>

            {selectedServices.length === 0 ? (
              <div className="text-sm text-slate-500 mb-4">Add services to see a quote total.</div>
            ) : (
              <div className="mb-4 space-y-2">
                {selectedServices.map((s, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="text-slate-400 truncate pr-3">{s.name}</span>
                    <span className="shrink-0 text-white/80">{formatCurrency(s.price)}</span>
                  </div>
                ))}
                <div className="mt-3 border-t border-white/10 pt-3 flex items-center justify-between">
                  <span className="text-sm text-slate-400">Auto-total</span>
                  <span className="font-semibold text-white">{formatCurrency(autoTotal)}</span>
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                Override Total ($)
              </label>
              <input
                className="client-field w-full"
                type="number"
                min="0"
                step="0.01"
                placeholder={String(autoTotal)}
                value={quoteOverride}
                onChange={(e) => setQuoteOverride(e.target.value)}
              />
              <p className="mt-1.5 text-xs text-slate-500">Leave blank to use auto-calculated total.</p>
            </div>

            <div className="mt-5 rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3">
              <div className="text-xs uppercase tracking-widest text-amber-400/60">Total Quote</div>
              <div className="mt-1 text-2xl font-bold text-amber-300">{formatCurrency(quoteTotal)}</div>
            </div>
          </ClientPanel>

          {/* Actions */}
          <ClientPanel className="p-5 space-y-3">
            <Button
              className={clientButtonClass("primary") + " w-full"}
              disabled={saving}
              onClick={() => handleSubmit(false)}
            >
              {saving && !sendingProposal ? "Creating…" : "Create Job (Lead)"}
            </Button>
            <Button
              className={clientButtonClass() + " w-full"}
              disabled={saving || !customerEmail.trim()}
              onClick={() => handleSubmit(true)}
            >
              <Send className="h-4 w-4" />
              {sendingProposal ? "Sending…" : "Create + Send Proposal"}
            </Button>
            {!customerEmail.trim() && (
              <p className="text-xs text-slate-500 text-center">Add customer email to send proposal.</p>
            )}
          </ClientPanel>
        </div>
      </ClientReveal>
    </ClientShell>
  );
}
