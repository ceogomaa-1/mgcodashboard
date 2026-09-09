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
  clientPillClass,
} from "@/components/client/client-theme";
import { ChevronRight, Plus, Pencil, Trash2, Check, X, DollarSign, Wrench } from "lucide-react";

type Service = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  price_type: "flat" | "starting_from";
  created_at: string;
};

type ServiceForm = { name: string; description: string; price: string; price_type: "flat" | "starting_from" };

const EMPTY_FORM: ServiceForm = { name: "", description: "", price: "", price_type: "flat" };

function formatCurrency(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

export default function ContractorServices() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState<Service[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ServiceForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<ServiceForm>(EMPTY_FORM);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function checkAuth() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push("/client/login"); return false; }
    return true;
  }

  async function loadServices() {
    setLoading(true);
    try {
      const res = await fetch("/api/contractor/services", { cache: "no-store" });
      const json = res.ok ? await res.json() : null;
      setServices(Array.isArray(json?.services) ? json.services : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    checkAuth().then((ok) => { if (ok) loadServices(); });
  }, []);

  async function handleCreate() {
    if (!form.name.trim()) { setError("Service name is required."); return; }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/contractor/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim() || null,
          price: parseFloat(form.price) || 0,
          price_type: form.price_type,
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to save");
      }
      const { service } = await res.json();
      setServices((prev) => [...prev, service]);
      setForm(EMPTY_FORM);
      setShowForm(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(id: string) {
    if (!editForm.name.trim()) { setError("Service name is required."); return; }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/contractor/services/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name.trim(),
          description: editForm.description.trim() || null,
          price: parseFloat(editForm.price) || 0,
          price_type: editForm.price_type,
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to update");
      }
      const { service } = await res.json();
      setServices((prev) => prev.map((s) => (s.id === id ? service : s)));
      setEditingId(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await fetch(`/api/contractor/services/${id}`, { method: "DELETE" });
      setServices((prev) => prev.filter((s) => s.id !== id));
    } finally {
      setDeletingId(null);
    }
  }

  function startEdit(s: Service) {
    setEditingId(s.id);
    setEditForm({ name: s.name, description: s.description || "", price: String(s.price), price_type: s.price_type });
    setShowForm(false);
  }

  return (
    <ClientShell>
      <ClientReveal>
        <ClientHero
          eyebrow="My Services"
          title="Services & Packages"
          subtitle="Define the services you offer. These populate your job quotes automatically."
          aside={
            <div className="space-y-3">
              <div className={clientPillClass("info")}>{services.length} service{services.length !== 1 ? "s" : ""}</div>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm text-white/85">
                Used in all new job quotes
              </div>
            </div>
          }
        />
      </ClientReveal>

      <ClientReveal delay={0.08} className="mt-6 flex flex-wrap gap-3">
        <Button className={clientButtonClass("primary")} onClick={() => { setShowForm(true); setEditingId(null); setError(""); }}>
          <Plus className="h-4 w-4" /> Add New Service
        </Button>
        <Button className={clientButtonClass("ghost")} onClick={() => router.push("/client/dashboard#overview")}>
          <ChevronRight className="h-4 w-4 rotate-180" /> Back to Overview
        </Button>
      </ClientReveal>

      {error && (
        <ClientReveal delay={0.1} className="mt-4">
          <ClientPanel className="p-4 text-sm text-red-400">{error}</ClientPanel>
        </ClientReveal>
      )}

      {/* Add service form */}
      {showForm && (
        <ClientReveal delay={0.1} className="mt-4">
          <ClientPanel className="p-5 sm:p-6">
            <div className="mb-4 text-base font-semibold text-white">New Service</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Service Name *</label>
                <input
                  className="client-field w-full"
                  placeholder="e.g. Full Bathroom Renovation"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Description (optional)</label>
                <textarea
                  className="client-field w-full resize-none"
                  rows={2}
                  placeholder="What's included…"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Price ($)</label>
                <input
                  className="client-field w-full"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Pricing Type</label>
                <select
                  className="client-field w-full"
                  value={form.price_type}
                  onChange={(e) => setForm((f) => ({ ...f, price_type: e.target.value as "flat" | "starting_from" }))}
                >
                  <option value="flat">Flat Rate</option>
                  <option value="starting_from">Starting From</option>
                </select>
              </div>
            </div>
            <div className="mt-4 flex gap-3">
              <Button className={clientButtonClass("primary")} disabled={saving} onClick={handleCreate}>
                <Check className="h-4 w-4" /> {saving ? "Saving…" : "Save Service"}
              </Button>
              <Button className={clientButtonClass("ghost")} onClick={() => { setShowForm(false); setError(""); }}>
                <X className="h-4 w-4" /> Cancel
              </Button>
            </div>
          </ClientPanel>
        </ClientReveal>
      )}

      {/* Service list */}
      {loading ? (
        <ClientReveal delay={0.12} className="mt-6">
          <ClientPanel className="p-8 text-center text-slate-400">Loading services…</ClientPanel>
        </ClientReveal>
      ) : services.length === 0 ? (
        <ClientReveal delay={0.12} className="mt-6">
          <ClientPanel className="p-10 text-center">
            <Wrench className="mx-auto mb-4 h-10 w-10 text-slate-600" />
            <div className="text-base font-medium text-slate-300">No services yet</div>
            <div className="mt-1 text-sm text-slate-500">Add your first service to start creating job quotes.</div>
          </ClientPanel>
        </ClientReveal>
      ) : (
        <ClientReveal delay={0.12} className="mt-6 space-y-3">
          {services.map((s) => (
            <ClientPanel key={s.id} className="p-4 sm:p-5">
              {editingId === s.id ? (
                /* Inline edit form */
                <div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Service Name *</label>
                      <input
                        className="client-field w-full"
                        value={editForm.name}
                        onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Description</label>
                      <textarea
                        className="client-field w-full resize-none"
                        rows={2}
                        value={editForm.description}
                        onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Price ($)</label>
                      <input
                        className="client-field w-full"
                        type="number"
                        min="0"
                        step="0.01"
                        value={editForm.price}
                        onChange={(e) => setEditForm((f) => ({ ...f, price: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/70">Pricing Type</label>
                      <select
                        className="client-field w-full"
                        value={editForm.price_type}
                        onChange={(e) => setEditForm((f) => ({ ...f, price_type: e.target.value as "flat" | "starting_from" }))}
                      >
                        <option value="flat">Flat Rate</option>
                        <option value="starting_from">Starting From</option>
                      </select>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-3">
                    <Button className={clientButtonClass("primary")} disabled={saving} onClick={() => handleUpdate(s.id)}>
                      <Check className="h-4 w-4" /> {saving ? "Saving…" : "Update"}
                    </Button>
                    <Button className={clientButtonClass("ghost")} onClick={() => setEditingId(null)}>
                      <X className="h-4 w-4" /> Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                /* Display row */
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-medium text-white">{s.name}</div>
                    {s.description && (
                      <div className="mt-0.5 text-sm text-slate-400/70 line-clamp-2">{s.description}</div>
                    )}
                    <div className="mt-2 flex items-center gap-1.5 text-sm">
                      <DollarSign className="h-3.5 w-3.5 text-amber-400/70" />
                      <span className="font-semibold text-amber-300">
                        {s.price_type === "starting_from" ? "From " : ""}{formatCurrency(s.price)}
                      </span>
                      <span className="text-slate-500/60 text-xs">
                        · {s.price_type === "starting_from" ? "starting from" : "flat rate"}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      onClick={() => startEdit(s)}
                      className="rounded-lg bg-white/5 p-2 text-slate-400 hover:bg-white/10 hover:text-white transition"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(s.id)}
                      disabled={deletingId === s.id}
                      className="rounded-lg bg-white/5 p-2 text-slate-400 hover:bg-red-500/20 hover:text-red-400 transition disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </ClientPanel>
          ))}
        </ClientReveal>
      )}
    </ClientShell>
  );
}
