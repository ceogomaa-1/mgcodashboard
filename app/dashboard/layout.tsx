import type { ReactNode } from "react";
import { ClientAccessProvider } from "@/components/client/client-access";
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <ClientAccessProvider>{children}</ClientAccessProvider>;
}
