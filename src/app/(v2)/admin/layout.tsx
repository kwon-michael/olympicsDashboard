import type { Metadata } from "next";
import { AdminTabs } from "@/components/v2/admin/admin-tabs";

// ============================================
// /admin — the control panel
// ============================================
// Admins only. Middleware turns everyone else away, and every action checks the
// role again on the server, so this layout is navigation rather than security.

export const metadata: Metadata = {
  title: "Control panel | Virtualympics™",
  robots: { index: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <AdminTabs />
      {children}
    </div>
  );
}
