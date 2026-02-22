"use client";

import { useEffect } from "react";
import { AlertOctagon } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "hsl(220 20% 8%)",
          backgroundImage:
            "radial-gradient(circle, hsl(220 16% 22% / 0.5) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div
          style={{ textAlign: "center", padding: "2rem", maxWidth: "480px" }}
        >
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "hsl(0 72% 58% / 0.15)",
              border: "1px solid hsl(0 72% 58% / 0.35)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.5rem",
              color: "hsl(0 72% 68%)",
            }}
          >
            <AlertOctagon size={28} />
          </div>
          <h1
            style={{
              color: "hsl(213 31% 91%)",
              fontSize: "1.5rem",
              fontWeight: 700,
              margin: "0 0 0.5rem",
            }}
          >
            Something went wrong
          </h1>
          <p
            style={{
              color: "hsl(215 20% 55%)",
              fontSize: "0.9rem",
              marginBottom: "1.5rem",
            }}
          >
            {error.message || "An unexpected error occurred."}
            {error.digest && (
              <span
                style={{
                  display: "block",
                  marginTop: "0.25rem",
                  fontSize: "0.75rem",
                  opacity: 0.6,
                }}
              >
                Error ID: {error.digest}
              </span>
            )}
          </p>
          <button
            onClick={reset}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.6rem 1.5rem",
              borderRadius: "0.5rem",
              background: "hsl(245 73% 66%)",
              color: "#fff",
              fontWeight: 600,
              fontSize: "0.9rem",
              border: "none",
              cursor: "pointer",
              boxShadow: "0 0 20px hsl(245 73% 66% / 0.35)",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
