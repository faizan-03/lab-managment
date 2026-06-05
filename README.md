# LabTrack — Lab Management System

LabTrack is a full-stack lab management platform built with **Next.js (App Router)** and **TypeScript**.  
It appears designed for managing lab operations with secure authentication, role-aware workflows, PDF/report handling, email-based verification, and AI-assisted evaluation logic.

> Repository: `faizan-03/lab-managment`  
> Live URL: https://labtrack025.vercel.app/

---

## 🚀 Features

- **Modern full-stack architecture** using Next.js App Router
- **Type-safe backend and frontend** with TypeScript + Zod
- **Authentication system** with:
  - Access + refresh JWT tokens
  - Secure HTTP-only cookies
  - OTP/email verification flows
- **Role-aware user model** (as inferred from auth payloads)
- **Database layer** with Prisma ORM
- **Soft-delete behavior** for user records via Prisma extension
- **Rate limiting** backed by Upstash Redis (custom INCR/EXPIRE strategy)
- **Email notifications** (OTP, welcome, password reset) using Nodemailer + Gmail SMTP
- **Supabase storage integration** for private file buckets
- **AI key rotation utility** for Gemini API usage limits
- **Charts and analytics support** (Chart.js + react-chartjs-2 + Vercel Analytics)
- **Tailwind CSS v4** UI styling with reusable components/hooks

---

## 🧱 Tech Stack

### Core
- **Next.js** `16.1.6`
- **React** `19.2.3`
- **TypeScript** `^5`

### Database & ORM
- **Prisma** `^5.22.0`
- **@prisma/client** `^5.22.0`

### Validation & Forms
- **zod**
- **react-hook-form**
- **@hookform/resolvers**

### Auth & Security
- **jose** (JWT signing/verification)
- **bcryptjs**
- Cookie hardening (httpOnly, secure, sameSite=strict)

### Storage & Infra
- **@supabase/supabase-js** (private bucket file storage)
- **@upstash/redis** (rate limits + key counters)
- **@upstash/ratelimit** installed but custom Redis limiter is used in code

### Email
- **nodemailer**

### UI / UX
- **tailwindcss v4**
- **radix-ui**
- **framer-motion**
- **lucide-react**
- **sonner**
- **chart.js**, **react-chartjs-2**

---

## 📁 Project Structure (high-level)

```text
.
├── app/                  # Next.js App Router pages/routes/layouts
├── components/           # Shared UI components
├── hooks/                # Reusable React hooks (e.g. useApi)
├── lib/
│   ├── ai/               # AI-related logic (e.g., API key rotation)
│   ├── auth/             # JWT + cookie auth utilities
│   ├── db/               # Prisma client setup/extensions
│   ├── email/            # Transactional email logic
│   ├── ratelimit/        # Redis-backed fixed-window rate limiting
│   └── storage/          # Supabase storage helpers
├── prisma/               # Prisma schema/migrations/seed
├── public/               # Static assets
├── types/                # Shared TypeScript types
├── package.json
├── next.config.ts
└── tsconfig.json
