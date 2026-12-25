import { getCurrentSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { SessionInactivityGuard } from "@/components/auth/SessionInactivityGuard";
import { CampaignTaskBar } from "@/components/marketing/CampaignTaskBar";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await getCurrentSession();

  if (!user) {
    redirect("/login");
  }

  // Strict Subdomain Gate Enforcement
  const headersList = await headers();
  const host = (headersList.get("host") || "").toLowerCase();
  const isAdminHost = host.startsWith("admin.") || host.includes("admin.dextaafrica") || host.includes("admin.dextafrica") || host.includes("admin.localhost");
  const isOpsHost = host.startsWith("ops.") || host.includes("ops.dextaafrica") || host.includes("ops.dextafrica") || host.includes("ops.localhost");

  const dept = (user.department || "").toUpperCase();

  // Keep each deployment restricted to its own portal identity.
  if (isAdminHost && dept !== "IT") {
    redirect("/login");
  }

  if (isOpsHost && dept === "IT") {
    redirect("/login");
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#fafafa] dark:bg-[#09090b]">
      {/* Real-Time Session Inactivity Guard across All Portals */}
      <SessionInactivityGuard />

      {/* Collapsible Sidebar */}
      <Sidebar user={user} />

      {/* Main Content Area */}
      <div className="relative z-10 flex flex-1 flex-col overflow-hidden min-w-0">
        <Header user={user} />
        <main className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1600px] w-full min-w-0">{children}</div>
        </main>
        <CampaignTaskBar />
      </div>
    </div>
  );
}

