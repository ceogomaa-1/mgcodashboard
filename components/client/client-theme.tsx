"use client";

import { ClientAccessGate } from "./client-access";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { cn } from "@/lib/utils";
import { ClientWorkspaceChrome, type WorkspaceClient } from "./client-workspace";

const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-client-body",
});

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-client-display",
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
  return (
    <div className={cn("client-shell", bodyFont.variable, displayFont.variable)}>
      <div className={cn("client-workspace-content", contentClassName)}>
        <ClientWorkspaceChrome account={account} menuUrl={menuUrl} />
        <main id="client-main"><ClientAccessGate>{children}</ClientAccessGate></main>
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
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1 }}
      transition={{ duration: reducedMotion ? 0 : 0.2, delay: reducedMotion ? 0 : Math.min(delay, 0.1) }}
      className={className}
    >
      {children}
    </motion.div>
  );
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
    <ClientPanel className="client-welcome">
      <div className="min-w-0">
        {eyebrow ? <div className="client-eyebrow">{eyebrow}</div> : null}
        <h1 className="client-display">
          {title}
        </h1>
        {subtitle ? <div className="client-welcome-subtitle">{subtitle}</div> : null}
      </div>
      {aside ? <div className="client-welcome-aside">{aside}</div> : null}
    </ClientPanel>
  );
}
