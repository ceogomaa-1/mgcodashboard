"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Globe, Monitor, PenLine, Smartphone } from "lucide-react";
import { ClientCard } from "@/components/client/client-theme";
import { safeWebsiteUrl } from "@/lib/website-url";
import { cn } from "@/lib/utils";
import { useClientAccess } from "./client-access";

const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } } as const;

function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, box] as const;
}

/** Live, non-interactive preview of the client's connected website. */
export function WebsitePanel({ className, onConnection }: { className?: string; onConnection?: (connected: boolean) => void }) {
  const { data: workspace } = useClientAccess();
  const [url, setUrl] = useState<string | null>(null);
  const [embeddable, setEmbeddable] = useState(true);
  const [status, setStatus] = useState("Loading your website…");
  const [device, setDevice] = useState<keyof typeof VIEWPORTS>("desktop");
  const [loaded, setLoaded] = useState(false);
  const [ref, box] = useBox();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/client/website", { signal: controller.signal }).then(async res => {
      if (!res.ok) throw new Error();
      const data = await res.json();
      const site = safeWebsiteUrl(data.websiteUrl);
      setUrl(site);
      onConnection?.(Boolean(site));
      setEmbeddable(data.embeddable !== false);
      setStatus("Your team will connect your website here shortly.");
    }).catch(() => { if (!controller.signal.aborted) setStatus("Website link is temporarily unavailable. Please refresh to retry."); });
    return () => controller.abort();
    // Recheck the website when the workspace is refreshed, including after a failed request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace]);

  const viewport = VIEWPORTS[device];
  const scale = device === "desktop" ? box.width / viewport.width : box.height / viewport.height;
  const frameStyle = {
    width: viewport.width,
    height: device === "desktop" ? Math.max(viewport.height, box.height / (scale || 1)) : viewport.height,
    transform: `scale(${scale || 0})`,
    marginLeft: device === "mobile" ? -(viewport.width * scale) / 2 : 0,
    opacity: loaded ? 1 : 0,
    transition: "opacity .4s ease",
  };
  const host = url ? new URL(url).host.replace(/^www\./, "") : "";

  return <ClientCard
    title="Your Website"
    className={className}
    action={url ? "/client/website-editor" : undefined}
    actionLabel="Edit your website"
    extra={url && embeddable ? <div className="client-segment" role="group" aria-label="Preview size">
      <button type="button" aria-pressed={device === "desktop"} aria-label="Desktop preview" onClick={() => { if (device !== "desktop") { setLoaded(false); setDevice("desktop"); } }}><Monitor size={13} /></button>
      <button type="button" aria-pressed={device === "mobile"} aria-label="Mobile preview" onClick={() => { if (device !== "mobile") { setLoaded(false); setDevice("mobile"); } }}><Smartphone size={13} /></button>
    </div> : null}
  >
    <div ref={ref} className={cn("client-site", device === "mobile" && "is-mobile")}>
      <div className="client-site-fallback">
        <Globe size={26} />
        {url ? <><strong>{host}</strong><span>{embeddable ? (loaded ? "" : "Loading a live preview…") : "This website doesn't allow previews inside other pages. Open it to see it live."}</span></> : <span>{status}</span>}
      </div>
      {url && embeddable && box.width > 0 ? <iframe
        key={device}
        title={`Live preview of ${host}`}
        src={url}
        className="client-site-frame"
        style={frameStyle}
        loading="lazy"
        tabIndex={-1}
        aria-hidden="true"
        sandbox="allow-scripts allow-same-origin"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
      /> : null}
      <div className="client-site-overlay" />
      {url ? <>
        <span className="client-site-badge live">Live</span>
        <a className="client-site-nav" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${host} in a new tab`}><ChevronRight size={16} /></a>
        <div className="client-site-actions">
          <a href="/client/website-editor" className="primary"><PenLine size={13} />Manual editing</a>
          <a href={url} target="_blank" rel="noopener noreferrer">Visit site <ArrowUpRight size={13} /></a>
        </div>
        <span className="client-site-badge domain">{host}</span>
      </> : null}
    </div>
  </ClientCard>;
}
