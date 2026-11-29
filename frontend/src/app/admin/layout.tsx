import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminAccessProvider } from "@/lib/admin-access";

// L'administration est réservée à l'équipe : elle n'apparaît pas dans les moteurs de recherche.
export const metadata: Metadata = {
  title: "PlugStudy · Administration",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminAccessProvider>{children}</AdminAccessProvider>;
}
