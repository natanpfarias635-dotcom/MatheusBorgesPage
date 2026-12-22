# Dr. Matheus Borges — Plataforma de Consultoria Médica de Emagrecimento

Sistema web full-stack para venda e gestão de consultoria médica no nicho de emagrecimento (incluindo protocolos como **Mounjaro / tirzepatida** e rotina nutricional com base **TACO/TBCA**).

## Principais Módulos

- **Landing Page Comercial + Planos + Checkout (`/`, `/checkout/[slug]`):** apresentação da consultoria, metodologia, comparativo dinâmico de planos, contratação com consentimento LGPD e camada preparada para gateway **Asaas / Stripe** (PIX, cartão recorrente, boleto + webhook idempotente).
- **Autenticação & Controle de Acesso por Grupos — RBAC (`/login`, `/recuperar-senha`):**
  - **Grupo 1 — Médicos (`/medico/*`):** dashboard clínico restrito **exclusivamente aos pacientes vinculados**, caixa de notificações interna, pré-visualização de e-mails clínicos disparados, revisão de check-ins, definição de metas individuais e construtor de dieta programada com banco TACO/TBCA.
  - **Grupo 2 — Pacientes (`/paciente/*`):** Dashboard Pessoal de consumo/evolução, Aba Nutricional Inteligente (dieta programada, diário alimentar por refeição com horário/pulei/beliscos/suplementos/água, busca TACO/TBCA com medidas caseiras e cadastro de alimentos personalizados), Questionário Semanal com automação dupla (e-mail formatado + alerta no dashboard médico) e Feed da Comunidade com privacidade por apelido.
  - **Grupo 3 — Administradores (`/admin`):** gestão de vínculos médico ↔ paciente, cadastro de médicos, planos comerciais, fila de moderação da comunidade e trilha de auditoria LGPD.

## Como Executar Localmente

```bash
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Acesse `http://localhost:3000`.

### Contas de Teste (Seed)

| Perfil | E-mail | Senha | Escopo RBAC |
| :--- | :--- | :--- | :--- |
| **Paciente** | `mariana@paciente.com` | `Paciente@123` | Vinculada ao Dr. Matheus |
| **Médico 1** | `matheus@matheusborges.med.br` | `Medico@123` | Vê apenas Mariana e Rafael |
| **Médico 2** | `camila@matheusborges.med.br` | `Medico@123` | Vê apenas Juliana (teste de isolamento) |
| **Admin** | `admin@matheusborges.med.br` | `Admin@123` | Gestão geral, vínculos e moderação |

## Produção (PostgreSQL, Resend e Asaas/Stripe)

1. Copie `.env.example` para `.env` e configure `DATABASE_URL`, `JWT_SECRET`, `RESEND_API_KEY` e `ASAAS_API_KEY` (ou `STRIPE_SECRET_KEY`).
2. Para usar PostgreSQL 16 (incluso em `docker-compose.yml`), altere `provider = "postgresql"` em `prisma/schema.prisma` e rode `npx prisma db push`.

## Atualizações — Dr. Matheus Borges Coronado (CRM 274428/SP)

- Nova identidade visual (logo MBC), fotos do Dr. Matheus e link do Instagram (@dr.matheuscoronado) na página pública.
- **Vídeo pop-out** na página inicial (modal central ou player flutuante), configurável em **Admin → Vídeo da Página** (link YouTube/Vimeo/MP4 ou upload de arquivo até 150 MB, título, descrição, botão, autoplay, exibição única por sessão, teste de pré-visualização).
- **Admin → Médicos**: edição completa do cadastro (nome, e-mail, telefone, status, CRM/UF, especialidade, biografia, e-mail de questionários, nova senha) e exclusão com transferência opcional dos pacientes para outro médico.
- `Iniciar_Sistema.bat` detecta alterações no schema do banco e sincroniza automaticamente.
