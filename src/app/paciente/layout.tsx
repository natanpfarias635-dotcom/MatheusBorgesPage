import { redirect } from "next/navigation";
import { getSession, getRoleHomePath } from "@/lib/auth";
import { PortalShell } from "@/components/PortalShell";

export const dynamic = "force-dynamic";

export default async function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.role !== "PATIENT") {
    redirect(getRoleHomePath(session.role));
  }

  return (
    <PortalShell
      role="PATIENT"
      userName={session.fullName}
      userEmail={session.email}
    >
      {children}
    </PortalShell>
  );
}
