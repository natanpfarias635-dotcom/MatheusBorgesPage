import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError, requireRole } from "@/lib/rbac";
import { getPublicVideoConfig } from "@/lib/site-config";

export async function GET() {
  try {
    await requireRole(["ADMIN"]);

    const [doctors, patients, plans, reports, auditLogs, recentEmails, video] =
      await Promise.all([
        prisma.doctorProfile.findMany({
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
                status: true,
              },
            },
            _count: {
              select: {
                patientLinks: { where: { status: "ACTIVE" } },
                dietPlans: true,
                nutritionGoals: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        }),
        prisma.patientProfile.findMany({
          include: {
            user: { select: { id: true, fullName: true, email: true, status: true } },
            doctorLinks: {
              where: { status: "ACTIVE" },
              include: {
                doctor: { include: { user: { select: { fullName: true } } } },
              },
              take: 1,
            },
            subscriptions: {
              include: { plan: { select: { name: true } } },
              orderBy: { createdAt: "desc" },
              take: 1,
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.plan.findMany({ orderBy: { displayOrder: "asc" } }),
        prisma.communityReport.findMany({
          include: {
            post: {
              select: {
                id: true,
                content: true,
                status: true,
                author: { select: { id: true, communityDisplayName: true } },
                authorUser: { select: { id: true, fullName: true, role: true } },
              },
            },
            reporter: { select: { fullName: true, role: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
        prisma.auditLog.findMany({
          include: { actor: { select: { fullName: true, role: true } } },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
        prisma.emailOutbox.findMany({
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            id: true,
            toEmail: true,
            templateName: true,
            subject: true,
            status: true,
            createdAt: true,
            sentAt: true,
          },
        }),
        getPublicVideoConfig(),
      ]);

    return NextResponse.json({
      doctors: doctors.map((d) => ({
        id: d.id,
        userId: d.userId,
        fullName: d.user.fullName,
        email: d.user.email,
        phone: d.user.phone,
        status: d.user.status,
        crm: `${d.crm}-${d.crmUf}`,
        crmNumber: d.crm,
        crmUf: d.crmUf,
        specialty: d.specialty,
        bio: d.bio,
        avatarUrl: d.avatarUrl,
        notificationEmail: d.notificationEmail,
        notifyOnCheckinEmail: d.notifyOnCheckinEmail,
        activePatientsCount: d._count.patientLinks,
        dietPlansCount: d._count.dietPlans,
        nutritionGoalsCount: d._count.nutritionGoals,
      })),
      patients: patients.map((p) => ({
        id: p.id,
        userId: p.userId,
        fullName: p.user.fullName,
        email: p.user.email,
        communityDisplayName: p.communityDisplayName,
        communityIsMuted: p.communityIsMuted,
        activeDoctorId: p.doctorLinks[0]?.doctorId ?? null,
        activeDoctorName: p.doctorLinks[0]?.doctor.user.fullName ?? "Sem médico",
        planName: p.subscriptions[0]?.plan.name ?? "Sem plano",
        subscriptionStatus: p.subscriptions[0]?.status ?? "NONE",
      })),
      plans: plans.map((p) => ({
        ...p,
        features: JSON.parse(p.featuresJson) as string[],
      })),
      reports,
      auditLogs,
      recentEmails,
      video,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
