import { NextResponse } from "next/server";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST() {
  const session = await getSession();
  if (session) {
    await recordAuditLog({
      actorUserId: session.userId,
      action: "AUTH_LOGOUT",
      resourceType: "User",
      resourceId: session.userId,
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
