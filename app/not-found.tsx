import Link from "next/link";
import { Home, AlertTriangle } from "lucide-react";

export default function NotFound() {
  return (
    <div
      className="min-h-screen flex items-center justify-center bg-[hsl(220_20%_8%)]"
      style={{
        backgroundImage:
          "radial-gradient(circle, hsl(220 16% 22% / 0.5) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }}
    >
      <div className="text-center space-y-6 px-6">
        {/* Glow number */}
        <div
          className="text-[10rem] font-black leading-none select-none"
          style={{
            background:
              "linear-gradient(135deg, hsl(245 73% 66%), hsl(280 80% 70%))",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            filter: "drop-shadow(0 0 40px hsl(245 73% 66% / 0.4))",
          }}
        >
          404
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-[hsl(213_31%_91%)]">
            Page not found
          </h1>
          <p className="text-[hsl(215_20%_55%)] max-w-sm mx-auto">
            The page you&apos;re looking for doesn&apos;t exist or has been
            moved.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-[hsl(245_73%_66%)] px-5 py-2.5 text-sm font-medium text-white shadow-[0_0_20px_hsl(245_73%_66%/0.4)] hover:brightness-110 transition-all"
        >
          <Home size={16} /> Back home
        </Link>
      </div>
    </div>
  );
}
