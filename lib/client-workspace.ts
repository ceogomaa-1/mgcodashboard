// Navigation mirrors the existing industry guards; aliases do not grant new modules.
export type ClientView = "overview" | "calendar" | "voice" | "reports" | "support" | "smart-menu" | "reservations";
export const clientViews: ClientView[] = ["overview", "calendar", "voice", "reports", "support", "smart-menu", "reservations"];

export function clientHome(industry?: string | null) {
  switch (industry?.trim().toLowerCase()) {
    case "trades_contractors": return "/client/contractor";
    case "real estate": return "/client/listings";
    case "healthcare": return "/dashboard/healthcare-crm";
    case "retail": return "/dashboard/retail-ledger";
    default: return "/client/dashboard";
  }
}

export function clientTools(industry?: string | null) {
  switch (industry?.trim().toLowerCase()) {
    case "restaurant": return [{ label: "Reservations", href: "/client/dashboard#reservations" }, { label: "Smart Menu", href: "/client/dashboard#smart-menu" }];
    case "trades_contractors": return [{ label: "Job pipeline", href: "/client/contractor" }, { label: "My services", href: "/client/contractor/services" }, { label: "Portfolio", href: "/client/contractor/portfolio" }];
    case "real estate": return [{ label: "Property listings", href: "/client/listings" }];
    case "healthcare": return [{ label: "Healthcare CRM", href: "/dashboard/healthcare-crm" }];
    // The ledger's own tabs preserve customer, transaction and report filter state.
    case "retail": return [{ label: "Retail ledger", href: "/dashboard/retail-ledger" }];
    default: return [];
  }
}
