export const featureLabels = {
  calendar: "Calendar", voice: "Voice AI agent", reports: "Reports & files",
  support: "Team support", rue: "Rue assistant", billing: "Billing & membership",
  smart_menu: "Smart Menu & analytics", reservations: "Reservations",
  listings: "Property listings", healthcare: "Healthcare CRM", retail: "Retail ledger",
  contractor_jobs: "Job pipeline", contractor_services: "Contractor services", contractor_portfolio: "Contractor portfolio",
} as const;
export type ClientFeature = keyof typeof featureLabels;
export type ClientFeatures = Record<ClientFeature, boolean>;
export const defaultFeatures = Object.fromEntries(Object.keys(featureLabels).map(key => [key, key !== "billing"])) as ClientFeatures;
export type DashboardSettings = { features: ClientFeatures; frozen: boolean; revision: number };
export const defaultSettings: DashboardSettings = { features: defaultFeatures, frozen: false, revision: 0 };

export function eligibleFeatures(industry?: string | null): ClientFeature[] {
  const common: ClientFeature[] = ["calendar", "voice", "reports", "support", "rue", "billing"];
  const extra: Record<string, ClientFeature[]> = {
    restaurant: ["smart_menu", "reservations"], "real estate": ["listings"], healthcare: ["healthcare"], retail: ["retail"],
    trades_contractors: ["contractor_jobs", "contractor_services", "contractor_portfolio"],
  };
  return [...common, ...(extra[industry?.trim().toLowerCase() || ""] || [])];
}
export function featureAllowed(settings: DashboardSettings, feature: ClientFeature, industry?: string | null) {
  return eligibleFeatures(industry).includes(feature) && settings.features[feature] === true &&
    (!settings.frozen || feature === "billing" || feature === "support");
}
export function featureForPath(path: string): ClientFeature | null {
  if (/^\/(api\/)?client\/billing(?:\/|$)/.test(path)) return "billing";
  if (path.startsWith("/api/calendar/") || path === "/client/calendar") return "calendar";
  if (/^\/api\/client\/(voice-agent|ai-receptionist)(\/|$)/.test(path)) return "voice";
  if (/^\/api\/client\/(reports|weekly-analysis)(\/|$)/.test(path)) return "reports";
  if (path.startsWith("/api/client/feedback")) return "support";
  if (path.startsWith("/api/client/jarvis")) return "rue";
  if (path.startsWith("/api/restaurant/reservations")) return "reservations";
  if (path.startsWith("/api/restaurant/")) return "smart_menu";
  if (/^\/(api|client)\/listings(\/|$)/.test(path)) return "listings";
  if (path.startsWith("/api/healthcare/") || path.startsWith("/dashboard/healthcare-crm")) return "healthcare";
  if (path.startsWith("/api/retail/") || path.startsWith("/dashboard/retail-ledger")) return "retail";
  if (/^\/(api|client)\/contractor\/services(\/|$)/.test(path)) return "contractor_services";
  if (/^\/(api|client)\/contractor\/portfolio(\/|$)/.test(path)) return "contractor_portfolio";
  if (/^\/(api|client)\/contractor(\/|$)/.test(path)) return "contractor_jobs";
  return null;
}
export function featureForView(view: string): ClientFeature | null {
  if (view === "smart-menu") return "smart_menu";
  return Object.hasOwn(featureLabels, view) ? view as ClientFeature : null;
}
export function isTrustedTechOps(user: { app_metadata?: Record<string, unknown> }, email: string, allowlist: string[] = []) {
  return String(user.app_metadata?.role || "").toLowerCase() === "techops" || allowlist.includes(email.trim().toLowerCase());
}
