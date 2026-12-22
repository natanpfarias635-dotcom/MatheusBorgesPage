import { redirect } from "next/navigation";
import { getSession, getRoleHomePath } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PortalShell } from "@/components/PortalShell";

export const dynamic = "force-dynamic";

export default async function DoctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "DOCTOR") redirect(getRoleHomePath(session.role));

  const unreadCount = await prisma.notification.count({
    where: { recipientUserId: session.userId, readAt: null },
  });

  return (
    <PortalShell
      role="DOCTOR"
      userName={session.fullName}
      userEmail={session.email}
      unreadNotifications={unreadCount}
    >
      {children}
    </PortalShell>
  );
}
