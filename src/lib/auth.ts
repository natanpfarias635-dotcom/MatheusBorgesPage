import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "./db";

export type UserRole = "ADMIN" | "DOCTOR" | "PATIENT";

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
  fullName: string;
  doctorId?: string | null;
  patientId?: string | null;
}

export const SESSION_COOKIE_NAME = "mb_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "mb-consultoria-medica-dev-secret-change-in-production-2026";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(
  payload: SessionPayload
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.userId || !payload.role || !payload.email) {
      return null;
    }
    return {
      userId: String(payload.userId),
      email: String(payload.email),
      role: payload.role as UserRole,
      fullName: String(payload.fullName || ""),
      doctorId: payload.doctorId ? String(payload.doctorId) : null,
      patientId: payload.patientId ? String(payload.patientId) : null,
    };
  } catch {
    return null;
  }
}

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "DOCTOR":
      return "/medico";
    case "PATIENT":
    default:
      return "/paciente";
  }
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 dias
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  // Validação em banco para garantir conta ativa e dados atualizados
  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      email: true,
      role: true,
      fullName: true,
      status: true,
      doctorProfile: { select: { id: true } },
      patientProfile: { select: { id: true } },
    },
  });

  if (!user || user.status !== "ACTIVE") {
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
    fullName: user.fullName,
    doctorId: user.doctorProfile?.id ?? null,
    patientId: user.patientProfile?.id ?? null,
  };
}
