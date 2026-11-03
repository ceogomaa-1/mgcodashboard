"use client";

import { ClientAccessGate } from "./client-access";
import { useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Inter } from "next/font/google";
import { cn } from "@/lib/utils";
import { ClientWorkspaceChrome, useClientView, type WorkspaceClient } from "./client-workspace";

const bodyFont = Inter({
  subsets: ["latin"],
  variable: "--font-client-body",
});

export function clientButtonClass(kind: "primary" | "secondary" | "ghost" = "secondary") {
  if (kind === "primary") {
    return "client-soft-button client-soft-button-primary";
  }
  if (kind === "ghost") {
    return "client-soft-button client-soft-button-ghost";
  }
  return "client-soft-button";
}

export function clientInputClass(extra?: string) {
  return cn("client-field", extra);
}

export function clientPillClass(kind: "default" | "success" | "info" | "warning" = "default") {
  if (kind === "success") return "client-pill client-pill-success";
  if (kind === "info") return "client-pill client-pill-info";
  if (kind === "warning") return "client-pill client-pill-warning";
  return "client-pill";
}

export function ClientShell({
  children,
  contentClassName,
  account,
  menuUrl,
}: {
  children: ReactNode;
  contentClassName?: string;
  account?: WorkspaceClient | null;
  menuUrl?: string | null;
}) {
  const view = useClientView();
  const pathname = usePathname();
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = mainRef.current?.animate([{ opacity: 0.3, transform: "translateY(8px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 240, easing: "cubic-bezier(.22,1,.36,1)" });
    return () => animation?.cancel();
  }, [pathname, view]);
  return (
    <div className={cn("client-shell", bodyFont.variable)}>
      <div className="client-backdrop" aria-hidden="true" />
      <div className={cn("client-workspace-content", contentClassName)}>
        <ClientWorkspaceChrome account={account} menuUrl={menuUrl} />
        <main id="client-main" ref={mainRef}><ClientAccessGate>{children}</ClientAccessGate></main>
        <footer className="client-footer"><span>MG&CO TECHNOLOGIES INC.</span><span>Client dashboard</span></footer>
      </div>
    </div>
  );
}

export function ClientReveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  // A CSS entrance always settles at full opacity, even if JS animation frames are throttled.
  return <div className={cn("client-reveal", className)} style={{ animationDelay: `${Math.min(delay, 0.3)}s` }}>{children}</div>;
}

export function ClientPanel({
  children,
  className,
  glow = false,
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return <div className={cn("client-panel", glow && "client-panel-glow", className)}>{children}</div>;
}

/** A dashboard tile: title row with an optional round "more" action, then content. */
export function ClientCard({
  title,
  action,
  actionLabel,
  extra,
  children,
  className,
}: {
  title: ReactNode;
  action?: string;
  actionLabel?: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("client-panel client-card", className)}>
      <header className="client-card-head">
        <h2>{title}</h2>
        <div className="client-card-head-extra">
          {extra}
          {action ? action.startsWith("#")
            // Dashboard views switch on hashchange, which client-side Link navigation does not fire.
            ? <a href={action} className="client-more" aria-label={actionLabel || "Open"} title={actionLabel}><ArrowUpRight size={17} /></a>
            : <Link href={action} className="client-more" aria-label={actionLabel || "Open"} title={actionLabel}><ArrowUpRight size={17} /></Link> : null}
        </div>
      </header>
      {children}
    </section>
  );
}

/** Copper status switch. Read-only switches describe a connection; they never change settings. */
export function ClientToggle({ on, label, onChange }: { on: boolean; label: string; onChange?: (next: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-readonly={onChange ? undefined : true}
      tabIndex={onChange ? 0 : -1}
      onClick={onChange ? () => onChange(!on) : undefined}
      className={cn("client-toggle", on && "is-on", !onChange && "is-readonly")}
    >
      <span />
    </button>
  );
}

export function ClientHero({
  eyebrow,
  title,
  subtitle,
  aside,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="client-welcome">
      <div className="min-w-0">
        {eyebrow ? <div className="client-eyebrow">{eyebrow}</div> : null}
        <h1 className="client-display">
          {title}
        </h1>
        {subtitle ? <div className="client-welcome-subtitle">{subtitle}</div> : null}
      </div>
      {aside ? <div className="client-welcome-aside">{aside}</div> : null}
    </div>
  );
}
