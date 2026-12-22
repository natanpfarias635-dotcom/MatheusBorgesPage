import { NextResponse } from "next/server";
import { getSession, getRoleHomePath } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 200 });
  }
  return NextResponse.json({
    user: session,
    homePath: getRoleHomePath(session.role),
  });
}
