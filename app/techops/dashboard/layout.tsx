import { redirect } from "next/navigation";
import { requireTechOps } from "@/lib/auth/access";

export const dynamic = "force-dynamic";

export default async function TechOpsDashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const access = await requireTechOps();

  if (!access.ok) {
    redirect("/techops/login");
  }

  return children;
}
