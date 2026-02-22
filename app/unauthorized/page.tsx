import Link from "next/link";
import { ShieldOff } from "lucide-react";

/** Standalone unauthorized page — link to /unauthorized from middleware or API redirects */
export default function UnauthorizedPage() {
  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{
        background: "hsl(220 20% 8%)",
        backgroundImage:
          "radial-gradient(circle, hsl(220 16% 22% / 0.5) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div className="text-center space-y-6 px-6 max-w-md">
        {/* Icon badge */}
        <div
          className="mx-auto w-20 h-20 rounded-2xl flex items-center justify-center"
          style={{
            background: "hsl(38 92% 50% / 0.1)",
            border: "1px solid hsl(38 92% 50% / 0.35)",
            boxShadow: "0 0 32px hsl(38 92% 50% / 0.15)",
            color: "hsl(38 92% 68%)",
          }}
        >
          <ShieldOff size={36} />
        </div>

        <div className="space-y-2">
          <h1
            className="text-3xl font-bold"
            style={{ color: "hsl(213 31% 91%)" }}
          >
            Access Denied
          </h1>
          <p className="text-sm" style={{ color: "hsl(215 20% 55%)" }}>
            You don&apos;t have permission to view this page. If you believe
            this is a mistake, please contact your administrator.
          </p>
        </div>

        <div className="flex gap-3 justify-center flex-wrap">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium text-white transition-all"
            style={{
              background: "hsl(245 73% 66%)",
              boxShadow: "0 0 20px hsl(245 73% 66% / 0.35)",
            }}
          >
            Sign in with another account
          </Link>
          <Link
            href="javascript:history.back()"
            className="inline-flex items-center gap-2 rounded-lg border px-5 py-2.5 text-sm font-medium transition-all hover:brightness-110"
            style={{
              borderColor: "hsl(220 16% 24%)",
              color: "hsl(215 20% 65%)",
            }}
          >
            Go back
          </Link>
        </div>
      </div>
    </div>
  );
}
