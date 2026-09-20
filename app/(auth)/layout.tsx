/**
 * The signed-out shell.
 *
 * One centred column, a 16px gutter that survives a 320px phone, and an
 * ambient wash built from the accent token rather than three hard-coded
 * purples. `overflow-hidden` keeps the wash from ever producing a horizontal
 * scrollbar.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[hsl(var(--background))]">
      {/* Ambient light. Decorative only — hidden from the accessibility tree. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-[hsl(var(--accent-role)/0.18)] blur-[130px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-48 -right-40 h-[28rem] w-[28rem] rounded-full bg-[hsl(var(--info)/0.12)] blur-[130px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-[hsl(var(--accent-role)/0.4)] to-transparent"
      />

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6 sm:py-14">
        <div className="w-full max-w-5xl">{children}</div>
      </main>

      <footer className="relative z-10 px-4 pb-6 text-center">
        <p className="t-caption">
          © {new Date().getFullYear()} University of Gujrat — LabTrack
        </p>
      </footer>
    </div>
  );
}
