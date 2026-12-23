"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Apple,
  Bell,
  ClipboardCheck,
  Database,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  User,
  X,
  MessageSquareHeart,
} from "lucide-react";
import type { UserRole } from "@/lib/auth";
import { BrandMark } from "@/components/BrandMark";

interface PortalShellProps {
  role: UserRole;
  userName: string;
  userEmail: string;
  unreadNotifications?: number;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

export function PortalShell({
  role,
  userName,
  userEmail,
  unreadNotifications = 0,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems: NavItem[] =
    role === "PATIENT"
      ? [
          { href: "/paciente", label: "Meu Dashboard", icon: <Activity size={18} /> },
          {
            href: "/paciente/nutricao",
            label: "Aba Nutricional",
            icon: <Apple size={18} />,
          },
          {
            href: "/paciente/questionario",
            label: "Questionário Semanal",
            icon: <ClipboardCheck size={18} />,
          },
          {
            href: "/paciente/comunidade",
            label: "Feed da Comunidade",
            icon: <MessageSquareHeart size={18} />,
          },
          {
            href: "/paciente/perfil",
            label: "Perfil & LGPD",
            icon: <User size={18} />,
          },
        ]
      : role === "DOCTOR"
      ? [
          {
            href: "/medico",
            label: "Meus Pacientes",
            icon: <Users size={18} />,
          },
          {
            href: "/medico/comunidade",
            label: "Feed da Comunidade",
            icon: <MessageSquareHeart size={18} />,
          },
          {
            href: "/medico/notificacoes",
            label: "Notificações",
            icon: <Bell size={18} />,
            badge: unreadNotifications,
          },
          {
            href: "/medico/alimentos",
            label: "Banco TACO / Alimentos",
            icon: <Database size={18} />,
          },
          {
            href: "/medico/configuracoes",
            label: "Configurações & E-mail",
            icon: <Settings size={18} />,
          },
        ]
      : [
          {
            href: "/admin",
            label: "Painel Administrativo",
            icon: <Shield size={18} />,
          },
          {
            href: "/admin/comunidade",
            label: "Feed da Comunidade",
            icon: <MessageSquareHeart size={18} />,
          },
        ];

  const roleLabel =
    role === "DOCTOR"
      ? "Área do Médico Consultor"
      : role === "ADMIN"
      ? "Administração Clínica"
      : "Área do Paciente";

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="portal-layout">
      {/* Topbar Mobile */}
      <header className="portal-topbar">
        <div className="brand-lockup">
          <BrandMark size={38} />
          <div>
            <div className="brand-name" style={{ fontSize: 16 }}>
              Dr. Matheus Borges Coronado
            </div>
            <span className="brand-sub">{roleLabel}</span>
          </div>
        </div>
        <button
          type="button"
          id="mobile-menu-toggle"
          className="btn btn-secondary btn-sm"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Abrir menu de navegação"
        >
          {mobileOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </header>

      {/* Backdrop mobile */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(20,30,27,0.45)",
            zIndex: 55,
          }}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`portal-sidebar ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Navegação do portal"
      >
        <div>
          <Link href="/" className="brand-lockup" onClick={() => setMobileOpen(false)}>
            <BrandMark size={38} />
            <div>
              <div className="brand-name" style={{ fontSize: 16 }}>Dr. Matheus Borges Coronado</div>
              <span className="brand-sub">{roleLabel}</span>
            </div>
          </Link>

          <nav className="portal-nav">
            {navItems.map((item) => {
              const isRoot =
                item.href === "/paciente" ||
                item.href === "/medico" ||
                item.href === "/admin";
              const active = isRoot
                ? pathname === item.href
                : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`portal-nav-link ${active ? "active" : ""}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <span className="portal-nav-link-inner">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="badge badge-danger tabular">{item.badge}</span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div
          style={{
            borderTop: "1px solid var(--border-subtle)",
            paddingTop: 16,
            marginTop: 20,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ padding: "0 6px" }}>
            <div style={{ fontWeight: 600, fontSize: 13, color: "var(--ink-primary)" }}>
              {userName}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--ink-muted)",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {userEmail}
            </div>
          </div>
          <button
            type="button"
            id="portal-logout-btn"
            className="btn btn-ghost btn-sm"
            style={{ justifyContent: "flex-start", width: "100%" }}
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <LogOut size={16} />
            <span>{loggingOut ? "Saindo..." : "Sair da conta"}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="portal-main">
        <div className="portal-content">{children}</div>
      </main>
    </div>
  );
}
