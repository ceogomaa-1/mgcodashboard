"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { cn } from "@/lib/utils";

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
}: {
  children: ReactNode;
  contentClassName?: string;
}) {
  return (
    <div className={cn("client-shell", bodyFont.variable, displayFont.variable)}>
      <div className="client-shell__bg" />
      <div className="client-shell__mesh" />
      <div className={cn("relative z-10 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8", contentClassName)}>
        {children}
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
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, filter: "blur(8px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1], delay }}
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
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_340px]">
      <ClientPanel glow className="overflow-hidden p-6 sm:p-8">
        <div className="client-hero__shine" />
        {eyebrow ? <div className="client-eyebrow">{eyebrow}</div> : null}
        <h1 className="client-display mt-4 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
          {title}
        </h1>
        {subtitle ? <div className="mt-4 max-w-2xl text-sm text-slate-200/78 sm:text-base">{subtitle}</div> : null}
      </ClientPanel>
      <ClientPanel className="p-5 sm:p-6">{aside}</ClientPanel>
    </div>
  );
}
