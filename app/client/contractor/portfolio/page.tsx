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
import { ChevronRight, Plus, Pencil, Trash2, Check, X, Upload, Images, Tag } from "lucide-react";

type PortfolioEntry = {
  id: string;
  job_id: string | null;
  service_tags: string[];
  location: string | null;
  before_photos: string[];
  after_photos: string[];
  completion_date: string | null;
  published: boolean;
  created_at: string;
  client_id: string;
};

type EntryForm = {
  service_tags: string;
  location: string;
  completion_date: string;
};

const EMPTY_FORM: EntryForm = { service_tags: "", location: "", completion_date: "" };

export default function ContractorPortfolio() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<PortfolioEntry[]>([]);
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<EntryForm>(EMPTY_FORM);
  const [beforeFiles, setBeforeFiles] = useState<FileList | null>(null);
  const [afterFiles, setAfterFiles] = useState<FileList | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EntryForm>(EMPTY_FORM);
  const [editBeforeFiles, setEditBeforeFiles] = useState<FileList | null>(null);
  const [editAfterFiles, setEditAfterFiles] = useState<FileList | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [photoView, setPhotoView] = useState<{ entry: PortfolioEntry; type: "before" | "after" } | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  // per-card before/after toggle
  const [cardView, setCardView] = useState<Record<string, "before" | "after">>({});

  async function loadData() {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/client/login"); return; }

      const { data: clientRow } = await supabase
        .from("clients")
        .select("id")
        .eq("owner_email", user.email)
        .maybeSingle();

      if (clientRow) setClientId(clientRow.id);

      const res = await fetch("/api/contractor/portfolio", { cache: "no-store" });
      const json = res.ok ? await res.json() : null;
      setEntries(Array.isArray(json?.entries) ? json.entries : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  async function uploadPhotosToStorage(entryId: string, files: FileList, type: "before" | "after"): Promise<string[]> {
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      const path = `${clientId}/${type}/${entryId}/${Date.now()}-${file.name}`;
      const { data, error: uploadErr } = await supabase.storage
        .from("contractor-photos")
        .upload(path, file, { upsert: true });
      if (!uploadErr && data) {
        const { data: urlData } = supabase.storage.from("contractor-photos").getPublicUrl(data.path);
        urls.push(urlData.publicUrl);
      }
    }
    return urls;
  }

  async function handleCreate() {
    setSaving(true);
    setError("");
    try {
      const tags = form.service_tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      // Create entry first (no photos)
      const res = await fetch("/api/contractor/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_tags: tags,
          location: form.location.trim() || null,
          completion_date: form.completion_date || null,
          before_photos: [],
          after_photos: [],
        }),
      });

      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || "Failed to create entry");
      }
      const { entry } = await res.json();

      // Upload photos
      const beforeUrls = beforeFiles ? await uploadPhotosToStorage(entry.id, beforeFiles, "before") : [];
      const afterUrls = afterFiles ? await uploadPhotosToStorage(entry.id, afterFiles, "after") : [];

      if (beforeUrls.length > 0 || afterUrls.length > 0) {
        const patchRes = await fetch(`/api/contractor/portfolio/${entry.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ before_photos: beforeUrls, after_photos: afterUrls }),
        });
        if (patchRes.ok) {
          const { entry: updated } = await patchRes.json();
          setEntries((prev) => [updated, ...prev]);
        } else {
          setEntries((prev) => [entry, ...prev]);
        }
      } else {
        setEntries((prev) => [entry, ...prev]);
      }

      setForm(EMPTY_FORM);
      setBeforeFiles(null);
      setAfterFiles(null);
      setShowForm(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(entry: PortfolioEntry) {
    setEditSaving(true);
    setError("");
    try {
      const tags = editForm.service_tags.split(",").map((t) => t.trim()).filter(Boolean);
      const newBefore = editBeforeFiles ? await uploadPhotosToStorage(entry.id, editBeforeFiles, "before") : [];
      const newAfter = editAfterFiles ? await uploadPhotosToStorage(entry.id, editAfterFiles, "after") : [];

      const res = await fetch(`/api/contractor/portfolio/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_tags: tags,
          location: editForm.location.trim() || null,
          completion_date: editForm.completion_date || null,
          before_photos: [...entry.before_photos, ...newBefore],
          after_photos: [...entry.after_photos, ...newAfter],
        }),
      });

      if (!res.ok) throw new Error("Failed to update");
      const { entry: updated } = await res.json();
      setEntries((prev) => prev.map((e) => (e.id === entry.id ? updated : e)));
      setEditingId(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await fetch(`/api/contractor/portfolio/${id}`, { method: "DELETE" });
      setEntries((prev) => prev.filter((e) => e.id !== id));
    } finally {
      setDeletingId(null);
    }
  }

  function startEdit(entry: PortfolioEntry) {
    setEditingId(entry.id);
    setEditForm({
      service_tags: entry.service_tags.join(", "),
      location: entry.location || "",
      completion_date: entry.completion_date || "",
    });
    setEditBeforeFiles(null);
    setEditAfterFiles(null);
    setShowForm(false);
  }

  function getDisplayPhoto(entry: PortfolioEntry): string | null {
    const view = cardView[entry.id] || "after";
    const photos = view === "after" ? entry.after_photos : entry.before_photos;
    const fallback = view === "after" ? entry.before_photos : entry.after_photos;
    return photos[0] || fallback[0] || null;
  }

  function toggleCardView(id: string) {
    setCardView((prev) => {
      const current = prev[id] || "after";
      return { ...prev, [id]: current === "after" ? "before" : "after" };
    });
  }

  return (
    <ClientShell>
      <ClientReveal>
        <ClientHero
          eyebrow="Portfolio"
          title="Work Gallery"
          subtitle="Showcase your completed projects. Before & after transformations build trust and attract new clients."
          aside={
            <div className="space-y-3">
              <div className={clientPillClass("success")}>{entries.length} project{entries.length !== 1 ? "s" : ""}</div>
              <div className="client-ambient-border rounded-[1.3rem] px-4 py-3 text-sm text-white/85">
                {entries.filter((e) => e.after_photos.length > 0).length} with after photos
              </div>
            </div>
          }
        />
      </ClientReveal>

      <ClientReveal delay={0.08} className="mt-6 flex flex-wrap gap-3">
        <Button className={clientButtonClass("primary")} onClick={() => { setShowForm(true); setEditingId(null); setError(""); }}>
          <Plus className="h-4 w-4" /> Add Portfolio Entry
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

      {/* Add form */}
      {showForm && (
        <ClientReveal delay={0.1} className="mt-4">
          <ClientPanel className="p-5 sm:p-6">
            <div className="mb-4 text-base font-semibold text-white">New Portfolio Entry</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                  Service Tags (comma-separated)
                </label>
                <input
                  className="client-field w-full"
                  placeholder="Bathroom Renovation, Tiling, Plumbing"
                  value={form.service_tags}
                  onChange={(e) => setForm((f) => ({ ...f, service_tags: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">Location</label>
                <input
                  className="client-field w-full"
                  placeholder="Brooklyn, NY"
                  value={form.location}
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                  Completion Date
                </label>
                <input
                  className="client-field w-full"
                  type="date"
                  value={form.completion_date}
                  onChange={(e) => setForm((f) => ({ ...f, completion_date: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                  Before Photos
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-3 text-sm text-slate-400 hover:border-white/20 transition">
                  <Upload className="h-4 w-4" />
                  {beforeFiles && beforeFiles.length > 0
                    ? `${beforeFiles.length} selected`
                    : "Upload before photos"}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setBeforeFiles(e.target.files)} />
                </label>
              </div>
              <div>
                <label className="mb-1.5 block text-xs uppercase tracking-widest text-slate-400/60">
                  After Photos
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-3 text-sm text-slate-400 hover:border-white/20 transition">
                  <Upload className="h-4 w-4" />
                  {afterFiles && afterFiles.length > 0
                    ? `${afterFiles.length} selected`
                    : "Upload after photos"}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setAfterFiles(e.target.files)} />
                </label>
              </div>
            </div>
            <div className="mt-4 flex gap-3">
              <Button className={clientButtonClass("primary")} disabled={saving} onClick={handleCreate}>
                <Check className="h-4 w-4" /> {saving ? "Saving…" : "Add to Portfolio"}
              </Button>
              <Button className={clientButtonClass("ghost")} onClick={() => { setShowForm(false); setError(""); }}>
                <X className="h-4 w-4" /> Cancel
              </Button>
            </div>
          </ClientPanel>
        </ClientReveal>
      )}

      {/* Gallery grid */}
      {loading ? (
        <ClientReveal delay={0.12} className="mt-6">
          <ClientPanel className="p-10 text-center text-slate-400">Loading portfolio…</ClientPanel>
        </ClientReveal>
      ) : entries.length === 0 ? (
        <ClientReveal delay={0.12} className="mt-6">
          <ClientPanel className="p-10 text-center">
            <Images className="mx-auto mb-4 h-12 w-12 text-slate-600" />
            <div className="text-base font-medium text-slate-300">No portfolio entries yet</div>
            <div className="mt-1 text-sm text-slate-500">
              Mark a job as "Job Done" to auto-create an entry, or add past work manually above.
            </div>
          </ClientPanel>
        </ClientReveal>
      ) : (
        <ClientReveal delay={0.12} className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => {
            const displayPhoto = getDisplayPhoto(entry);
            const currentView = cardView[entry.id] || "after";
            const hasAfter = entry.after_photos.length > 0;
            const hasBefore = entry.before_photos.length > 0;

            return (
              <ClientPanel key={entry.id} className="overflow-hidden p-0">
                {editingId === entry.id ? (
                  /* Inline edit */
                  <div className="p-4">
                    <div className="mb-3 text-sm font-medium text-white">Edit Entry</div>
                    <div className="space-y-3">
                      <input
                        className="client-field w-full"
                        placeholder="Service tags (comma-separated)"
                        value={editForm.service_tags}
                        onChange={(e) => setEditForm((f) => ({ ...f, service_tags: e.target.value }))}
                      />
                      <input
                        className="client-field w-full"
                        placeholder="Location"
                        value={editForm.location}
                        onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))}
                      />
                      <input
                        className="client-field w-full"
                        type="date"
                        value={editForm.completion_date}
                        onChange={(e) => setEditForm((f) => ({ ...f, completion_date: e.target.value }))}
                      />
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400 hover:text-white transition">
                        <Upload className="h-3.5 w-3.5" />
                        {editBeforeFiles?.length ? `${editBeforeFiles.length} before` : "Add more before photos"}
                        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setEditBeforeFiles(e.target.files)} />
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400 hover:text-white transition">
                        <Upload className="h-3.5 w-3.5" />
                        {editAfterFiles?.length ? `${editAfterFiles.length} after` : "Add more after photos"}
                        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setEditAfterFiles(e.target.files)} />
                      </label>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button className={clientButtonClass("primary") + " flex-1"} disabled={editSaving} onClick={() => handleUpdate(entry)}>
                        <Check className="h-3.5 w-3.5" /> {editSaving ? "Saving…" : "Save"}
                      </Button>
                      <Button className={clientButtonClass("ghost")} onClick={() => setEditingId(null)}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Photo display */}
                    <div className="relative aspect-[4/3] bg-slate-800/60 overflow-hidden">
                      {displayPhoto ? (
                        <img
                          src={displayPhoto}
                          alt={currentView}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-600">
                          <Images className="h-10 w-10" />
                        </div>
                      )}
                      {/* Before/After toggle */}
                      {(hasBefore || hasAfter) && (
                        <button
                          onClick={() => toggleCardView(entry.id)}
                          className="absolute bottom-2 right-2 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm hover:bg-black/80 transition"
                        >
                          {currentView === "after" ? (hasBefore ? "← Before" : "After") : (hasAfter ? "After →" : "Before")}
                        </button>
                      )}
                      <div className="absolute top-2 left-2 rounded-lg bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white/80 backdrop-blur-sm capitalize">
                        {currentView}
                      </div>
                    </div>

                    {/* Card body */}
                    <div className="p-4">
                      {/* Tags */}
                      {entry.service_tags.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {entry.service_tags.map((tag, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-xs text-amber-300/80"
                            >
                              <Tag className="h-2.5 w-2.5" />
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs text-slate-500/70">
                        <div>
                          {entry.completion_date
                            ? new Date(entry.completion_date + "T00:00:00").toLocaleDateString("en-US", {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })
                            : entry.location || "—"}
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => startEdit(entry)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-white/10 hover:text-white transition"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(entry.id)}
                            disabled={deletingId === entry.id}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/20 hover:text-red-400 transition disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Photo counts */}
                      <div className="mt-2 flex gap-3 text-xs text-slate-500/50">
                        <span>{entry.before_photos.length} before</span>
                        <span>{entry.after_photos.length} after</span>
                        {entry.location && <span>· {entry.location}</span>}
                      </div>
                    </div>
                  </>
                )}
              </ClientPanel>
            );
          })}
        </ClientReveal>
      )}

      {/* Lightbox */}
      {photoView && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm p-4"
          onClick={() => setPhotoView(null)}
        >
          <img
            src={(photoView.type === "before" ? photoView.entry.before_photos : photoView.entry.after_photos)[activePhotoIdx]}
            alt={photoView.type}
            className="max-h-[90vh] max-w-full rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </ClientShell>
  );
}
