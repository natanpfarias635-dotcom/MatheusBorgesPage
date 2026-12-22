import { NextResponse } from "next/server";
import { getSession, type SessionPayload, type UserRole } from "./auth";
import { prisma } from "./db";
import { ZodError } from "zod";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Camada 2 de segurança (Application Policy Guard):
 * Exige autenticação e valida estritamente o grupo de acesso (RBAC).
 */
export async function requireRole(
  allowedRoles?: UserRole[]
): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new HttpError(401, "Sessão expirada ou usuário não autenticado.");
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    throw new HttpError(
      403,
      "Acesso negado: seu perfil não possui permissão para este recurso."
    );
  }
  return session;
}

/**
 * Camada 3 de segurança (Isolamento Clínico Médico <-> Paciente):
 * Garante que o médico só visualize ou altere dados de pacientes
 * ativamente vinculados a ele.
 */
export async function requireDoctorPatientAccess(
  doctorId: string,
  patientId: string
): Promise<void> {
  const link = await prisma.doctorPatientLink.findFirst({
    where: {
      doctorId,
      patientId,
      status: "ACTIVE",
    },
    select: { id: true },
  });

  if (!link) {
    throw new HttpError(
      403,
      "Acesso negado: este paciente não está vinculado ao seu acompanhamento médico."
    );
  }
}

export async function getActiveDoctorForPatient(patientId: string) {
  const link = await prisma.doctorPatientLink.findFirst({
    where: { patientId, status: "ACTIVE" },
    include: {
      doctor: {
        include: {
          user: {
            select: { id: true, fullName: true, email: true },
          },
        },
      },
    },
    orderBy: { startedAt: "desc" },
  });
  return link?.doctor ?? null;
}

export function handleApiError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Dados inválidos enviados na requisição.",
        issues: error.issues,
      },
      { status: 400 }
    );
  }
  console.error("[API ERROR]", error);
  return NextResponse.json(
    { error: "Erro interno no servidor. Tente novamente em instantes." },
    { status: 500 }
  );
}
