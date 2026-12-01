"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowUpRight, Check, ChevronUp, Copy, ClipboardPaste, Eye, Globe, Image as ImageIcon, Layers3, Loader2, Monitor, MousePointer2, Plus, Redo2, Save, Smartphone, Sparkles, Square, Tablet, Trash2, Type, Undo2, Upload, Video, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { EditorDocument, EditorPatch, EditorBlock } from "@/lib/website-editor/schema";
const EMPTY_DOCUMENT: EditorDocument = { version: 1, patches: [] };

type Selection = EditorPatch & { canEditText: boolean };
type ComponentSelection = { blockId: string; selector: string; page: string; path: number[]; tag: string; canEditText: boolean; text: string; href: string; src: string; alt: string; style: Record<string, string> };
type Asset = { storagePath: string; path: string; previewUrl: string };
type WebsitePage = { path: string; label: string };
type StaleIssue = { page: string; selector: string };
type Setup = { pages?: WebsitePage[]; head: string; installed: boolean; websiteUrl: string; document: EditorDocument; draft?: { document: EditorDocument; baseSha: string; assets: Asset[]; pendingHead?: string; savedAt?: string } };
const elementName = (tag: string) => ({ img: "Image", a: "Link", p: "Paragraph", div: "Container", span: "Text", h1: "Main heading", h2: "Heading", h3: "Heading", li: "List item" }[tag] || tag);
const fieldClass = "w-full rounded-xl border border-white/10 bg-white/[.045] px-3 py-2.5 text-sm text-slate-100 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/10";
const smallButton = "rounded-lg border border-white/10 p-2 text-slate-300 transition duration-150 hover:bg-white/10 hover:text-white active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-30";
async function request(body: unknown) {
  const res = await fetch("/api/client/website-editor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json(); if (!res.ok) throw Object.assign(new Error(data.error || "Something went wrong. Please retry."), { code: data.code, issues: data.issues }); return data;
}
function colorHex(color?: string) {
  if (color?.startsWith("#")) return color;
  const rgb = color?.match(/\d+/g); return rgb?.length && rgb.length >= 3 ? "#" + rgb.slice(0, 3).map(n => Number(n).toString(16).padStart(2, "0")).join("") : "#ffffff";
}
function mediaPreview(value: string | undefined, base: string) {
  try { const url = new URL(value || "", base); return ["https:", "http:"].includes(url.protocol) ? url.href : undefined; }
  catch { return undefined; }
}
function componentMedia(html: string, assets: Asset[], preview: boolean) {
  if (!html || typeof DOMParser === "undefined") return html;
  const dom = new DOMParser().parseFromString(html, "text/html");
  for (const el of dom.body.querySelectorAll("[src], [poster]")) for (const key of ["src", "poster"]) {
    const value = el.getAttribute(key);
    const asset = assets.find(a => preview ? a.path === value : a.previewUrl === value);
    if (asset) el.setAttribute(key, preview ? asset.previewUrl : asset.path);
  }
  return dom.body.innerHTML;
}

export function WebsiteEditor() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [doc, setDoc] = useState<EditorDocument>(EMPTY_DOCUMENT);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [component, setComponent] = useState<ComponentSelection | null>(null);
  const [clipboard, setClipboard] = useState("");
  const [pasteRequest, setPasteRequest] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(false);
  const [width, setWidth] = useState(0);
  const [tab, setTab] = useState<"design" | "insert" | "changes">("design");
  const [history, setHistory] = useState<EditorDocument[]>([]);
  const [future, setFuture] = useState<EditorDocument[]>([]);
  const [page, setPage] = useState("/");
  const [pages, setPages] = useState<WebsitePage[]>([{ path: "/", label: "Home" }]);
  const [pageInput, setPageInput] = useState("/");
  const [frameVersion, setFrameVersion] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [staleIssues, setStaleIssues] = useState<StaleIssue[]>([]);
  const [publishStage, setPublishStage] = useState("BUILDING");
  const [publishSlow, setPublishSlow] = useState(false);
  const [publishStarted, setPublishStarted] = useState(0);
  const [publishElapsed, setPublishElapsed] = useState(0);
  const [blockKind, setBlockKind] = useState<EditorBlock["kind"]>("section");
  const [blockText, setBlockText] = useState("Something wonderful starts here.");
  const [blockUrl, setBlockUrl] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const session = useRef("");
  const docRef = useRef(doc); docRef.current = doc;
  const dirty = history.length > 0;
  const origin = setup ? new URL(setup.websiteUrl).origin : "";
  const post = useCallback((type: string, data: object = {}) => {
    if (origin) frame.current?.contentWindow?.postMessage({ channel: "mgco-editor", session: session.current, type, ...data }, origin);
  }, [origin]);
  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/client/website-editor"); const data: Setup & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPages(data.pages || [{ path: "/", label: "Home" }]); setSetup(data); setDoc(data.draft?.document || data.document); setAssets(data.draft?.assets || []);
      let storedPending: string | null = null;
      try { storedPending = localStorage.getItem("editor-publish:" + data.websiteUrl); } catch {}
      const sameSnapshot = !data.draft || JSON.stringify(data.draft.document) === JSON.stringify(data.document);
      const publishing = data.draft?.pendingHead || (sameSnapshot && storedPending === data.head ? storedPending : null);
      if (publishing && /^[a-f0-9]{40}$/.test(publishing)) { setPending(publishing); setPublishStarted(Date.parse(data.draft?.savedAt || "") || Date.now()); }
      if (data.draft) {
        setSaved(true);
        setSetup({ ...data, head: data.draft.baseSha }); setHistory([data.document]);
        setNotice(publishing ? "Your publish is still in progress. We’ve picked up where you left off." : data.draft.baseSha !== data.head ? "Your saved draft is open. We’ll combine it with compatible website updates when you publish." : "Welcome back. Your saved draft is ready.");
        for (const asset of data.draft.assets || []) request({ action: "media", storagePath: asset.storagePath }).then(updated => setAssets(previous => previous.map(a => a.path === updated.path ? updated : a))).catch(() => setError("An uploaded draft asset expired. Please upload it again."));
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open your website."); }
  }, []);
  useEffect(() => { session.current = crypto.randomUUID(); void load(); }, [load]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      const d = event.data;
      if (event.origin !== origin || event.source !== frame.current?.contentWindow || d?.channel !== "mgco-editor" || d.session !== session.current) return;
      if (d.type === "ready") { setReady(true); if (typeof d.page === 'string') setPageInput(d.page); }
      if (d.type === "pages" && Array.isArray(d.pages)) {
        const valid = d.pages.filter((p: WebsitePage) => typeof p.path === 'string' && /^\/(?!\/)/.test(p.path) && !/[?#\\]/.test(p.path) && typeof p.label === 'string');
        setPages(previous => [...new Map([...previous,...valid].map(p => [p.path,p])).values()].sort((a,b) => a.path.localeCompare(b.path)));
      }
      if (d.type === "media-error") setError(d.message);
      if (d.type === "selected") { setSelected(d.element); setComponent(null); setTab("design"); }
      if (d.type === "component-selected") { setComponent(d.element); setSelected(null); setTab("design"); }
      if (d.type === "copied" && typeof d.html === "string" && d.html) { setClipboard(componentMedia(d.html, assets, false)); setNotice("Component copied. Select a destination on any page and paste it."); }
      if (d.type === "paste-request") setPasteRequest(n => n + 1);
      if (d.type === "moved") {
        const x = Math.max(-10000, Math.min(10000, d.x)), y = Math.max(-10000, Math.min(10000, d.y));
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const latest = docRef.current;
        if (d.blockId) {
          const owner = latest.patches.find(p => p.page === page && p.blocks?.some(b => b.id === d.blockId));
          if (owner) change({ ...latest, patches: latest.patches.map(p => p === owner ? { ...p, blocks: p.blocks?.map(b => b.id === d.blockId ? { ...b, x, y } : b) } : p) });
        } else if (selected && selected.selector === d.selector && selected.page === page) patch({ x, y }, selected);
      }
      if (d.type === "component-updated" && typeof d.html === "string") {
        const latest = docRef.current;
        const owner = latest.patches.find(p => p.page === page && p.blocks?.some(b => b.id === d.blockId));
        if (owner) change({ ...latest, patches: latest.patches.map(p => p === owner ? { ...p, blocks: p.blocks?.map(b => b.id === d.blockId ? { ...b, html: componentMedia(d.html, assets, false) } : b) } : p) });
      }
      if (d.type === "applied") setSkipped(d.skipped || 0);
      if (d.type === "notice") setNotice(d.message);
    }
    window.addEventListener("message", receive); return () => window.removeEventListener("message", receive);
  }, [origin, page, selected, assets]);
  useEffect(() => {
    if (!setup?.installed || ready) return;
    const timer = setInterval(() => post("connect"), 1500);
    return () => clearInterval(timer);
  }, [setup?.installed, ready, post]);
  useEffect(() => {
    if (!ready) return;
    const preview = JSON.parse(JSON.stringify(doc)) as EditorDocument;
    const url = (value?: string) => assets.find(a => a.path === value)?.previewUrl || value;
    for (const p of preview.patches) { if (p.src) p.src = url(p.src); if (p.backgroundSrc) p.backgroundSrc = url(p.backgroundSrc); for (const b of p.blocks || []) { if (b.url) b.url = url(b.url); if (b.html) b.html = componentMedia(b.html, assets, true); } }
    post("document", { document: preview });
  }, [doc, assets, ready, post]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty && !saved) e.preventDefault(); };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saved]);
  useEffect(() => {
    if (!pending || !origin) return;
    try { localStorage.setItem("editor-publish:" + setup!.websiteUrl, pending); } catch {}
    const storageKey = "editor-publish:" + setup!.websiteUrl;
    let stopped = false, polling = false;
    setPublishSlow(false);
    const slowTimer = setTimeout(() => setPublishSlow(true), 120000);
    const poll = async () => {
      if (polling) return; polling = true;
      try {
        const res = await fetch("/api/client/website-editor?deployment=" + pending, { cache: "no-store" });
        if (!res.ok) throw new Error("Status unavailable");
        const data = await res.json(); if (stopped) return;
        setPublishStage(data.status);
        if (data.status === "READY") {
          try { localStorage.removeItem(storageKey); } catch {}
          setPending(null); setAssets([]); setSaved(false); setHistory([]); setFuture([]);
          setNotice("Published. Your website is live."); setError(""); setReady(false); setFrameVersion(n => n + 1);
        } else if (["ERROR", "CANCELED"].includes(data.status)) {
          try { localStorage.removeItem(storageKey); } catch {}
          setPending(null); setHistory(h => h.length ? h : [docRef.current]);
          setError("Publishing did not finish. Your draft is safe. Review your changes and try publishing again.");
        }
      } catch { if (!stopped) setPublishStage("RECONNECTING"); }
      finally { polling = false; }
    };
    const timer = setInterval(poll, 5000); void poll();
    return () => { stopped = true; clearInterval(timer); clearTimeout(slowTimer); };
  }, [pending, origin, setup]);
  useEffect(() => {
    if (!publishStarted || (!pending && busy !== "Publishing")) return;
    const tick = () => setPublishElapsed(Math.max(0, Math.floor((Date.now() - publishStarted) / 1000)));
    tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer);
  }, [publishStarted, pending, busy]);
  function change(next: EditorDocument) { setPublishStage("IDLE"); const previous = docRef.current; setHistory(h => [...h.slice(-49), previous]); setFuture([]); docRef.current = next; setDoc(next); setSaved(false); }
  function patch(fields: Partial<EditorPatch>, target = selected) {
    if (!target) return;
    const latest = docRef.current;
    const current = latest.patches.find(p => p.selector === target.selector && p.page === target.page);
    const value: EditorPatch = { selector: target.selector, tag: target.tag, originalText: target.originalText, page: target.page, ...current, ...fields };
    change({ version: 1, patches: [...latest.patches.filter(p => p !== current), value] });
  }
  function paste() {
    if (!clipboard) { setNotice("Copy a component first, then select where to paste it."); return; }
    if (!selected && !component) { setNotice("Select an element on the destination page first."); return; }
    const latest = docRef.current;
    const anchor = component ? latest.patches.find(p => p.page === component.page && p.selector === component.selector) : latest.patches.find(p => p.page === selected?.page && p.selector === selected?.selector);
    const target = selected || anchor;
    if (!target) return;
    const newBlock: EditorBlock = { id: crypto.randomUUID(), kind: "component", text: "Copied component", html: clipboard };
    const blocks = [...(anchor?.blocks || [])];
    const index = component ? blocks.findIndex(b => b.id === component.blockId) : blocks.length - 1;
    blocks.splice(index + 1, 0, newBlock);
    const value: EditorPatch = { selector: target.selector, tag: target.tag, originalText: target.originalText, page: target.page, ...anchor, blocks };
    change({ version: 1, patches: [...latest.patches.filter(p => p !== anchor), value] });
    setNotice("Component pasted. Click it to edit its text, links, or media; drag it to position it.");
  }
  function editComponent(field: "text" | "href" | "src" | "alt", value: string) {
    if (!component) return;
    setComponent(c => c ? { ...c, [field]: value } : c);
    post("component-edit", { blockId: component.blockId, path: component.path, field, value });
  }
  function editComponentStyle(key: string, value: string) {
    if (!component) return;
    setComponent(c => c ? { ...c, style: { ...c.style, [key]: value } } : c);
    post("component-edit", { blockId: component.blockId, path: component.path, field: "style", key, value });
  }
  function removeComponent() {
    if (!component) return;
    const latest = docRef.current;
    change({ ...latest, patches: latest.patches.map(p => ({ ...p, blocks: p.blocks?.filter(b => b.id !== component.blockId) })) });
    setComponent(null);
  }
  useEffect(() => { if (pasteRequest) paste(); }, [pasteRequest]);
  function navigatePage(path: string) {
    if (!/^\/(?!\/)/.test(path) || /[?#\\]/.test(path)) { setError('Select a website page or enter a path such as /about.'); return; }
    if (path === page && ready) return;
    setPage(path); setPageInput(path); setReady(false); setSelected(null); setComponent(null); setSkipped(0); setError('');
  }
  const current = selected ? doc.patches.find(p => p.selector === selected.selector && p.page === selected.page) : undefined;
  function appearance(key: string, value: string) { patch({ style: { ...current?.style, [key]: value } }); }
  function undo() { if (!history.length) return; setFuture(f => [doc, ...f]); setDoc(history[history.length - 1]); setHistory(h => h.slice(0, -1)); setSaved(false); }
  function redo() { if (!future.length) return; setHistory(h => [...h, doc]); setDoc(future[0]); setFuture(f => f.slice(1)); setSaved(false); }
  async function save(publish = false) {
    if (!setup || pending) return; if (publish) { setPublishStarted(Date.now()); setPublishElapsed(0); setPublishStage("PREPARING"); } setBusy(publish ? "Publishing" : "Saving draft"); setError("");
    try {
      const data = await request({ action: publish ? "publish" : "draft", document: doc, baseSha: setup.head, assets: assets.map(({ path, storagePath }) => ({ path, storagePath })) });
      if (publish) { const publishedDocument = data.document || doc; setDoc(publishedDocument); docRef.current = publishedDocument; setSetup({ ...setup, head: data.head, document: publishedDocument }); setPublishStage("BUILDING"); setPending(data.head); setHistory([]); setFuture([]); setNotice("Changes saved. Your website is building…"); }
      else { setSaved(true); setNotice("Draft saved privately. Your live website is unchanged."); }
    } catch (e) {
      if (publish) setPublishStage("ERROR");
      const problem = e as Error & { code?: string; issues?: StaleIssue[] };
      if (problem.code === "STALE_ELEMENTS" && Array.isArray(problem.issues)) { setStaleIssues(problem.issues); setTab("changes"); }
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally { setBusy(""); }
  }
  async function reviewLatest() {
    setBusy("Loading the latest website"); setError("");
    try {
      const res = await fetch("/api/client/website-editor"); const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSetup(data); setSelected(null); setReady(false); setFrameVersion(n => n + 1);
      setNotice("Your draft is now previewing the latest website. Check your changes carefully before publishing.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load the latest website."); }
    finally { setBusy(""); }
  }
  async function install() {
    setBusy("Connecting your website"); setError("");
    try { const result = await request({ action: "install" }); setSetup(s => s ? { ...s, installed: true, head: result.head } : s); setPending(result.head); setNotice("Preparing your website for visual editing. This usually takes a minute."); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not connect."); } finally { setBusy(""); }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (!/^(image\/(png|jpeg|webp|gif|avif)|video\/(mp4|webm|quicktime))$/.test(file.type) || file.size > 25 * 1024 * 1024) { setError("Choose a JPG, PNG, WebP, GIF, AVIF, MP4, WebM, or MOV up to 25 MB."); return; }
    const target = tab === "design" ? selected : null;
    if (target && ((target.tag === 'img' || target.backgroundSrc) && !file.type.startsWith('image/') || target.tag === 'video' && !file.type.startsWith('video/'))) { setError('Choose an image for a photo or a video for a video element.'); return; }
    setBusy("Uploading media"); setError("");
    try {
      const response = await fetch("/api/client/jarvis/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size }) });
      const signed = await response.json(); if (!response.ok) throw new Error(signed.error);
      const { error: uploadError } = await createClient("client").storage.from("jarvis-attachments").uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type });
      if (uploadError) throw uploadError;
      const asset = await request({ action: "media", storagePath: signed.path }); setAssets(a => [...a, asset]);
      if (target && ["img", "video"].includes(target.tag)) patch({ src: asset.path }, target);
      else if (target?.backgroundSrc) patch({ backgroundSrc: asset.path }, target);
      else { setBlockUrl(asset.path); setBlockKind(file.type.startsWith("video") ? "video" : "image"); setTab("insert"); }
      setNotice("Upload ready. It becomes public only when you publish.");
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed."); } finally { setBusy(""); if (fileInput.current) fileInput.current.value = ""; }
  }
  function insertBlock() {
    if (!selected) { setNotice("Select a website element first. Your new block will go immediately after it."); return; }
    if (["button", "image", "video"].includes(blockKind) && !blockUrl) { setError("Add a link or upload media first."); return; }
    patch({ blocks: [...(current?.blocks || []), { id: crypto.randomUUID(), kind: blockKind, text: blockText, ...(blockUrl ? { url: blockUrl } : {}) }] });
  }
  const thumbnail = mediaPreview(assets.find(a => a.path === (current?.src || selected?.src))?.previewUrl || current?.src || selected?.src, setup?.websiteUrl || "");
  const frameUrl = setup ? new URL(page, setup.websiteUrl).href : "";
  return <main className="website-studio flex min-h-screen flex-col bg-[#101115] text-slate-100">
    <header className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
      <div className="flex items-center gap-4"><Link href="/client/dashboard" aria-label="Back to dashboard" className={smallButton}><ArrowLeft size={18}/></Link><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300"><Layers3 size={21}/></div><div><h1 className="text-base font-semibold tracking-tight">Website Studio <span className="ml-2 rounded border border-indigo-400/20 px-1.5 py-0.5 text-[9px] uppercase tracking-widest text-indigo-300">Private</span></h1><p aria-live="polite" className="mt-1 flex items-center gap-2 text-xs text-slate-400"><span className={`h-1.5 w-1.5 rounded-full ${pending ? "bg-sky-300 animate-pulse" : dirty && !saved ? "bg-amber-300" : "bg-emerald-300"}`}/>{!setup ? error ? "Connection needs attention" : "Opening your website…" : pending ? "Publishing your changes" : saved ? "Draft saved" : dirty ? "Unpublished changes" : "Up to date"}</p></div></div>
      <div className="flex items-center gap-2"><button aria-label="Undo" onClick={undo} disabled={!history.length || !!busy || !!pending} className={smallButton}><Undo2 size={17}/></button><button aria-label="Redo" onClick={redo} disabled={!future.length || !!busy || !!pending} className={smallButton}><Redo2 size={17}/></button><span className="mx-2 h-6 w-px bg-white/10"/><button onClick={() => save()} disabled={!dirty || !!busy || !!pending} className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-medium disabled:opacity-40">{saved ? <Check size={15}/> : <Save size={15}/>} Save draft</button><button onClick={() => save(true)} disabled={!dirty || !ready || !!busy || !!pending || skipped > 0} className="flex items-center gap-2 rounded-xl bg-indigo-400 px-5 py-2.5 text-xs font-semibold text-[#101115] hover:bg-indigo-300 disabled:opacity-40">{pending || busy ? <Loader2 size={15} className="animate-spin"/> : <ArrowUpRight size={15}/>} {pending ? "Publishing…" : "Publish changes"}</button></div>
    </header>
    {(error || notice || busy) && <div role={error ? "alert" : "status"} className={`flex items-center justify-between gap-3 border-b px-6 py-3 text-xs ${error ? "border-rose-400/20 bg-rose-400/10 text-rose-200" : "border-indigo-400/10 bg-indigo-400/5 text-indigo-200"}`}><span>{error || busy || notice}</span><button aria-label="Dismiss message" onClick={() => { setError(""); setNotice(""); }}><X size={15}/></button></div>}
    {(pending || busy === "Publishing" || publishStage === "READY") && <section aria-label="Publishing progress" role="status" className="border-b border-sky-400/20 bg-sky-400/[.06] px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-medium">{publishStage === "READY" ? "Your changes are live" : publishStage === "PREPARING" ? "Saving changes and preparing your images" : publishStage === "VERIFYING" ? "Checking your live website" : publishStage === "RECONNECTING" ? "Reconnecting to publishing status" : "Putting your changes online"}</p><p className="mt-1 text-xs text-slate-400">{publishStage === "READY" ? "Verified on your public website. Everyone can now see your changes." : publishSlow || publishElapsed > 180 ? "Taking longer than usual. Your draft is safe; we’re still checking." : "Usually 1–3 minutes. This bar shows completed stages, not an exact countdown."}</p></div><span className="text-xs tabular-nums text-slate-400">{Math.floor(publishElapsed / 60)}m {publishElapsed % 60}s elapsed</span></div>
      <div role="progressbar" aria-label="Website publishing stages" aria-valuemin={0} aria-valuemax={4} aria-valuenow={publishStage === "READY" ? 4 : publishStage === "VERIFYING" ? 3 : pending ? 2 : 1} aria-valuetext={publishStage === "READY" ? "Live and verified" : publishStage === "VERIFYING" ? "Verifying the public website" : pending ? "Building the website" : "Saving changes"} className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sky-300 transition-[width] duration-700 motion-reduce:transition-none" style={{width:publishStage === "READY" ? "100%" : publishStage === "VERIFYING" ? "75%" : pending ? "50%" : "25%"}}/></div>
      <ol className="mt-2 grid grid-cols-4 text-[11px] text-slate-400"><li>Save & upload</li><li className="text-center">Build</li><li className="text-center">Verify live site</li><li className="text-right">Live</li></ol>
    </section>}
    <div className="flex flex-1 flex-col xl:flex-row">
      <aside className="flex w-full flex-col border-b border-white/10 xl:w-72 xl:shrink-0 xl:border-b-0 xl:border-r">
        <div className="grid grid-cols-3 gap-1 border-b border-white/10 p-3">{([['design', MousePointer2, 'Design'], ['insert', Plus, 'Insert'], ['changes', Layers3, 'Changes']] as const).map(([id, Icon, label]) => <button key={id} onClick={() => setTab(id)} className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs ${tab === id ? 'bg-white/10 text-white' : 'text-slate-500 hover:text-white'}`}><Icon size={13}/>{label}</button>)}</div>
        <fieldset disabled={!!busy || !!pending} className="min-w-0 max-h-[45vh] space-y-6 disabled:opacity-60 transition-opacity duration-200 overflow-y-auto p-5 xl:max-h-[calc(100vh-190px)]">
          {tab === "design" && <div className="flex gap-2"><button onClick={() => post("copy")} disabled={!selected && !component} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/10 py-2.5 text-xs disabled:opacity-30"><Copy size={14}/>Copy</button><button onClick={paste} disabled={!clipboard || (!selected && !component)} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/10 py-2.5 text-xs disabled:opacity-30"><ClipboardPaste size={14}/>Paste</button></div>}
          {tab === "design" && !selected && !component && <div className="py-8"><div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-indigo-400/20 bg-indigo-400/5 text-indigo-300"><MousePointer2 size={22}/></div><h2 className="text-sm font-medium">What would you like to change?</h2><p className="mt-3 text-xs leading-6 text-slate-400">Click an element to edit it. Copy it, select a destination on any page, then paste. Drag a selected element to reposition it.</p><div className="mt-8 rounded-xl border border-white/5 bg-white/[.025] p-4 text-xs leading-6 text-slate-500"><Sparkles size={16} className="mb-2 text-indigo-300"/>1. Select something on the page. 2. Make your changes. 3. Publish when you’re ready.</div></div>}
          {tab === "design" && component && <div className="space-y-4"><div><p className="text-[10px] uppercase tracking-[.2em] text-slate-500">Copied component</p><h2 className="mt-2 text-sm font-medium capitalize">{elementName(component.tag)}</h2><p className="mt-2 text-xs text-slate-500">Click a child element to edit it, or drag the component to move it.</p></div>{component.canEditText && <label className="block space-y-2 text-xs text-slate-400"><span>Text</span><textarea rows={3} className={fieldClass} value={component.text} onChange={e => editComponent("text", e.target.value)}/></label>}{component.tag === "a" && <label className="block space-y-2 text-xs text-slate-400"><span>Link destination</span><input className={fieldClass} value={component.href} onChange={e => editComponent("href", e.target.value)}/></label>}{["img","video"].includes(component.tag) && <label className="block space-y-2 text-xs text-slate-400"><span>Media URL</span><input className={fieldClass} value={component.src} onChange={e => editComponent("src", e.target.value)}/></label>}{component.tag === "img" && <label className="block space-y-2 text-xs text-slate-400"><span>Image description</span><input className={fieldClass} value={component.alt} onChange={e => editComponent("alt", e.target.value)}/></label>}<button onClick={removeComponent} className="flex items-center gap-2 text-xs text-rose-300"><Trash2 size={14}/>Remove copied component</button></div>}
          {tab === "design" && component && <div className="space-y-4 border-t border-white/10 pt-5"><h3 className="text-[10px] uppercase tracking-[.2em] text-slate-500">Appearance</h3>{([['color','Text color'],['backgroundColor','Background']] as const).map(([key,label]) => <label key={key} className="flex items-center justify-between text-xs text-slate-400">{label}<input aria-label={label} type="color" className="h-7 w-9 cursor-pointer bg-transparent" value={colorHex(component.style[key])} onChange={e => editComponentStyle(key,e.target.value)}/></label>)}<div className="grid grid-cols-2 gap-3">{([['fontSize','Text size'],['borderRadius','Corners'],['padding','Spacing']] as const).map(([key,label]) => <label key={key} className="space-y-2 text-xs text-slate-400"><span>{label} · px</span><input type="number" min={0} max={999} className={fieldClass} value={parseInt(component.style[key] || "0") || 0} onChange={e => editComponentStyle(key,Math.max(0,Math.min(999,Number(e.target.value))) + "px")}/></label>)}</div><label className="block space-y-2 text-xs text-slate-400"><span>Alignment</span><select className={fieldClass} value={component.style.textAlign || "left"} onChange={e => editComponentStyle("textAlign",e.target.value)}>{['left','center','right'].map(v => <option key={v} className="bg-[#17181f]">{v}</option>)}</select></label></div>}
          {tab === "design" && selected && <>
            <div className="flex items-center justify-between"><div><p className="text-[10px] uppercase tracking-[.2em] text-slate-500">Selected element</p><h2 className="mt-2 text-sm font-medium capitalize">{elementName(selected.tag)}</h2></div><button title="Select parent section" aria-label="Select parent section" onClick={() => post("parent")} className={smallButton}><ChevronUp size={16}/></button></div>
            {selected.canEditText && <label className="block space-y-2 text-xs text-slate-400"><span>Text content</span><textarea rows={4} className={fieldClass} value={current?.text ?? selected.text ?? ""} onChange={e => patch({ text: e.target.value })}/></label>}
            {selected.tag === "a" && <label className="block space-y-2 text-xs text-slate-400"><span>Link destination</span><input className={fieldClass} value={current?.href ?? selected.href ?? ""} onChange={e => patch({ href: e.target.value })} placeholder="https://… or /contact"/></label>}
            {(["img", "video"].includes(selected.tag) || selected.backgroundSrc) && <div className="space-y-3">{selected.tag === "img" && thumbnail && <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/20"><Image unoptimized width={240} height={144} alt={current?.alt || selected.alt || "Selected image"} className="h-full w-full object-contain" src={thumbnail}/></div>}<label className="block space-y-2 text-xs text-slate-400"><span>Media URL</span><input className={fieldClass} value={selected.backgroundSrc && !["img","video"].includes(selected.tag) ? current?.backgroundSrc ?? selected.backgroundSrc : current?.src ?? selected.src ?? ""} onChange={e => patch(selected.backgroundSrc && !["img","video"].includes(selected.tag) ? { backgroundSrc: e.target.value } : { src: e.target.value })}/></label><button disabled={!!busy || !ready} onClick={() => fileInput.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-indigo-400/30 p-4 text-xs text-indigo-300"><Upload size={16}/> Replace with an upload</button>{selected.tag === "img" && <label className="block space-y-2 text-xs text-slate-400"><span>Image description</span><input className={fieldClass} value={current?.alt ?? selected.alt ?? ""} onChange={e => patch({ alt: e.target.value })}/></label>}</div>}
            <div className="space-y-4 border-t border-white/10 pt-5"><h3 className="text-[10px] uppercase tracking-[.2em] text-slate-500">Appearance</h3>{([['color','Text color'],['backgroundColor','Background']] as const).map(([key,label]) => <label key={key} className="flex items-center justify-between text-xs text-slate-400">{label}<div className="flex items-center gap-2 rounded-lg border border-white/10 p-1.5"><span className="text-[10px] uppercase">{colorHex(current?.style?.[key] || selected.style?.[key])}</span><input aria-label={label} type="color" className="h-6 w-7 cursor-pointer bg-transparent" value={colorHex(current?.style?.[key] || selected.style?.[key])} onChange={e => appearance(key,e.target.value)}/></div></label>)}
              <div className="grid grid-cols-2 gap-3">{([['fontSize','Text size'],['borderRadius','Corners'],['padding','Spacing']] as const).map(([key,label]) => <label key={key} className="space-y-2 text-xs text-slate-400"><span>{label} · px</span><input type="number" min={0} max={999} className={fieldClass} value={parseInt(current?.style?.[key] || selected.style?.[key] || "0") || 0} onChange={e => appearance(key,Math.max(0,Math.min(999,Number(e.target.value))) + "px")}/></label>)}</div>
              <label className="block space-y-2 text-xs text-slate-400"><span>Alignment</span><select className={fieldClass} value={current?.style?.textAlign || selected.style?.textAlign || "left"} onChange={e => appearance("textAlign",e.target.value)}>{['left','center','right'].map(v => <option key={v} className="bg-[#17181f]">{v}</option>)}</select></label>
            </div>
            <div className="flex gap-2 border-t border-white/10 pt-5"><button onClick={() => patch({ hidden: !current?.hidden })} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/10 py-2.5 text-xs text-slate-400"><Eye size={14}/>{current?.hidden ? "Show element" : "Hide element"}</button><button title="Reset this element" aria-label="Reset this element" onClick={() => change({ version: 1, patches: doc.patches.filter(p => p !== current) })} className={smallButton}><Undo2 size={14}/></button></div>
          </>}
          {tab === "insert" && <><div><h2 className="text-sm font-medium">Add to your page</h2><p className="mt-2 text-xs leading-6 text-slate-500">Add a block after your selected element. Use the up arrow in Design to select a whole section.</p></div><div className="grid grid-cols-2 gap-2">{([['section',Square,'Section'],['text',Type,'Text'],['button',ArrowUpRight,'Button'],['image',ImageIcon,'Image'],['video',Video,'Video']] as const).map(([kind,Icon,label]) => <button key={kind} onClick={() => setBlockKind(kind)} className={`flex items-center gap-2 rounded-xl border px-3 py-4 text-xs ${kind === blockKind ? 'border-indigo-400/50 bg-indigo-400/10 text-indigo-200' : 'border-white/10 text-slate-400'}`}><Icon size={17}/>{label}</button>)}</div><label className="block space-y-2 text-xs text-slate-400"><span>{["image","video"].includes(blockKind) ? "Description" : "Text"}</span><textarea rows={3} className={fieldClass} value={blockText} onChange={e => setBlockText(e.target.value)}/></label>{["button","image","video"].includes(blockKind) && <label className="block space-y-2 text-xs text-slate-400"><span>{blockKind === "button" ? "Destination" : "Media URL"}</span><input className={fieldClass} value={blockUrl} onChange={e => setBlockUrl(e.target.value)}/></label>}{["image","video"].includes(blockKind) && <button className="flex items-center gap-2 text-xs text-indigo-300" onClick={() => fileInput.current?.click()}><Upload size={15}/> Upload from your device</button>}<button onClick={insertBlock} disabled={!selected} className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-3 text-xs font-medium disabled:opacity-30"><Plus size={15}/> Add {blockKind}</button>{(current?.blocks || []).map((b,i) => <div key={b.id} className="space-y-2 rounded-xl border border-white/10 p-3"><div className="flex items-center justify-between text-xs"><span className="capitalize">{b.kind} {i+1}</span><button aria-label="Remove inserted block" onClick={() => patch({blocks:current?.blocks?.filter(x => x.id !== b.id)})}><Trash2 size={13}/></button></div><input aria-label="Block text" className={fieldClass} value={b.text} onChange={e => patch({blocks:current?.blocks?.map(x => x.id === b.id ? {...x,text:e.target.value} : x)})}/>{b.url && <input aria-label="Block URL" className={fieldClass} value={b.url} onChange={e => patch({blocks:current?.blocks?.map(x => x.id === b.id ? {...x,url:e.target.value} : x)})}/>}<button className="text-xs text-slate-400 disabled:opacity-30" disabled={i === 0} onClick={() => {const blocks=[...(current?.blocks || [])];[blocks[i-1],blocks[i]]=[blocks[i],blocks[i-1]];patch({blocks});}}>Move up</button></div>)}</>}
          {tab === "changes" && <><h2 className="text-sm font-medium">Review your changes</h2><button onClick={reviewLatest} disabled={!!busy} className="text-xs text-indigo-300">Review latest website with this draft</button>{staleIssues.length > 0 && <div role="alert" className="space-y-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs leading-5 text-amber-100"><strong className="block text-sm">{staleIssues.length} edits need your review</strong><p>Your draft is saved. These program-page elements changed on the live website, so publishing is paused to protect your edits. Open each page, reapply the intended change to its current element, then remove the old entry.</p><div className="max-h-56 space-y-2 overflow-y-auto">{staleIssues.map(issue => { const patch = doc.patches.find(p => p.page === issue.page && p.selector === issue.selector); return <button key={issue.page+issue.selector} onClick={() => navigatePage(issue.page)} className="block w-full rounded-lg border border-amber-300/20 p-2 text-left hover:bg-amber-300/10"><span className="font-semibold">{issue.page}</span><span className="mt-1 block text-amber-100/70">{patch?.text || patch?.originalText || "Visual change"}</span></button>; })}</div></div>}<p className="text-xs leading-6 text-slate-500">{doc.patches.length} customized elements. Reset any element to its original website design.</p>{doc.patches.map(p => <div key={p.page+p.selector} className="rounded-xl border border-white/10 p-3"><div className="flex items-center justify-between text-xs"><button onClick={() => navigatePage(p.page)} className="font-medium capitalize text-left hover:text-sky-300">{elementName(p.tag)} <span className="text-slate-500">· {p.page}</span></button><button aria-label="Reset change" onClick={() => change({version:1,patches:doc.patches.filter(x => x !== p)})}><Trash2 size={13}/></button></div><p className="mt-2 truncate text-xs text-slate-500">{p.text || p.originalText || 'Appearance or media update'}</p></div>)}</>}
        </fieldset>
        <div className="mt-auto hidden items-center gap-2 border-t border-white/10 p-5 text-[10px] text-slate-600 xl:flex"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/> Only your account can publish here</div>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col bg-[#191a20]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-5 py-3"><div className="flex flex-wrap items-center gap-3 text-xs text-slate-400"><Globe size={14}/><label className="flex items-center gap-2"><span>Website page</span><select aria-label="Website page" disabled={!setup || !!busy} className="max-w-[260px] rounded-lg border border-white/15 bg-[#17181f] px-3 py-2 text-sm text-white" value={pageInput} onChange={e => navigatePage(e.target.value)}>{[...new Map([...pages, {path:pageInput,label:pages.find(p => p.path === pageInput)?.label || pageInput}].map(p => [p.path,p])).values()].map(p => <option key={p.path} value={p.path}>{p.label} {p.path !== '/' ? `(${p.path})` : ''}</option>)}</select></label><details><summary className="cursor-pointer text-xs">Enter page path</summary><form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); navigatePage(pageInput); }}><input aria-label="Page path" className="w-36 rounded-md border border-white/10 bg-transparent px-2 py-1.5 text-xs" value={pageInput} onChange={e => setPageInput(e.target.value)}/><button className="text-indigo-300">Go</button></form></details></div><div className="flex items-center gap-1 rounded-lg bg-black/20 p-1">{([[0,Monitor,'Desktop'],[768,Tablet,'Tablet'],[390,Smartphone,'Mobile']] as const).map(([value,Icon,label]) => <button aria-label={label} title={label} key={value} onClick={() => setWidth(value)} className={`rounded-md px-3 py-1.5 ${width === value ? 'bg-white/10 text-white' : 'text-slate-500'}`}><Icon size={15}/></button>)}</div></div>
        <div className="relative flex min-h-[650px] flex-1 justify-center overflow-auto p-3 sm:p-7" style={{backgroundImage:'radial-gradient(#ffffff0b 1px, transparent 1px)',backgroundSize:'18px 18px'}}>
          {!setup ? <div className="m-auto text-center"><Loader2 className="mx-auto animate-spin text-indigo-300"/><p className="mt-4 text-sm text-slate-400">{error ? 'Your website could not be opened.' : 'Opening your creative space…'}</p>{error && <button className="mt-4 text-sm text-indigo-300" onClick={load}>Retry connection</button>}</div> : !setup.installed ? <div className="m-auto max-w-md rounded-3xl border border-white/10 bg-[#15161b] p-10 text-center shadow-2xl"><Layers3 size={38} className="mx-auto text-indigo-300"/><h2 className="mt-6 text-2xl font-medium tracking-tight">Meet your new canvas.</h2><p className="mt-4 text-sm leading-7 text-slate-400">Connect visual editing to your website. Your visitors will keep seeing the normal site; this workspace is just for you.</p><button disabled={!!busy} onClick={install} className="mt-8 rounded-xl bg-indigo-400 px-6 py-3 text-sm font-semibold text-slate-950">Enable manual editing</button></div> : <div className="relative h-[calc(100vh-210px)] min-h-[600px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white shadow-2xl transition-[width] duration-300" style={{width:width || '100%',maxWidth:'100%'}}><iframe key={frameVersion+page} ref={frame} title="Private website editing preview" src={frameUrl} onLoad={() => post("connect")} sandbox="allow-scripts allow-same-origin" referrerPolicy="origin" className={`h-full w-full border-0 ${pending || busy ? "pointer-events-none" : ""}`}/>{!ready && <div className="absolute inset-0 flex items-center justify-center bg-[#15161b]/95 p-8"><div className="max-w-sm text-center"><Loader2 className="mx-auto animate-spin text-indigo-300"/><h2 className="mt-5 font-medium">{pending ? 'Preparing your website…' : 'Connecting the editing canvas…'}</h2><p className="mt-3 text-xs leading-6 text-slate-400">{pending ? 'Your changes are building. This view will refresh when they are live.' : 'If this takes longer than a minute, refresh the preview. Your team may need to enable embedding for this website.'}</p><button onClick={() => setFrameVersion(n=>n+1)} className="mt-5 text-xs text-indigo-300">Refresh preview</button></div></div>}</div>}
        </div>
        <footer className="flex items-center justify-between border-t border-white/5 px-6 py-3 text-[10px] text-slate-500"><span>{skipped ? `${skipped} changes no longer match the website. Reset them in Changes before publishing.` : ready ? 'Click anything to select · Select parent for sections · Changes stay private until published' : 'Private preview'}</span>{setup && <a href={setup.websiteUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1">View live site <ArrowUpRight size={11}/></a>}</footer>
      </section>
    </div><input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime" onChange={e=>upload(e.target.files?.[0])}/>
  </main>;
}
