import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "mb_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "mb-consultoria-medica-dev-secret-change-in-production-2026";
  return new TextEncoder().encode(secret);
}

function getHomeForRole(role: string): string {
  if (role === "ADMIN") return "/admin";
  if (role === "DOCTOR") return "/medico";
  return "/paciente";
}

/**
 * Camada 1 de segurança (Perímetro RBAC):
 * Bloqueia acesso não autenticado ou cruzado entre grupos de acesso
 * (/paciente, /medico, /admin) antes de renderizar qualquer página protegida.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPatientRoute = pathname.startsWith("/paciente");
  const isDoctorRoute = pathname.startsWith("/medico");
  const isAdminRoute = pathname.startsWith("/admin");

  if (!isPatientRoute && !isDoctorRoute && !isAdminRoute) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const role = String(payload.role || "");

    if (isPatientRoute && role !== "PATIENT") {
      return NextResponse.redirect(new URL(getHomeForRole(role), request.url));
    }
    if (isDoctorRoute && role !== "DOCTOR") {
      return NextResponse.redirect(new URL(getHomeForRole(role), request.url));
    }
    if (isAdminRoute && role !== "ADMIN") {
      return NextResponse.redirect(new URL(getHomeForRole(role), request.url));
    }

    return NextResponse.next();
  } catch {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }
}

export const config = {
  matcher: ["/paciente/:path*", "/medico/:path*", "/admin/:path*"],
};
