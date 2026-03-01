import Link from "next/link";
import { Mail, Linkedin, Globe, Code2, BrainCircuit } from "lucide-react";
import { VisitTracker } from "@/components/about/VisitTracker";

export const metadata = {
  title: "About the Developer | LabTrack",
};

export default function AboutPage() {
  return (
    <>
    <VisitTracker />
    <div className="flex justify-center">
      <div className="w-full max-w-xl">
        {/* Card */}
        <div className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm p-8 shadow-2xl">

          {/* Avatar / initials */}
          <div className="flex flex-col items-center gap-4 mb-8">
            <div className="h-20 w-20 rounded-full bg-linear-to-br from-violet-500 to-indigo-500 flex items-center justify-center text-white text-2xl font-bold shadow-lg shadow-violet-500/30">
              RF
            </div>
            <div className="text-center">
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Rana Faizan Ali
              </h1>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 px-3 py-0.5 text-xs font-medium text-indigo-300">
                  <Code2 size={12} />
                  Software Developer
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 border border-violet-500/30 px-3 py-0.5 text-xs font-medium text-violet-300">
                  <BrainCircuit size={12} />
                  AI / ML Enthusiast
                </span>
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-white/10 mb-6" />

          {/* About text */}
          <p className="text-sm text-slate-400 text-center leading-relaxed mb-8">
            Passionate about building intelligent, scalable web applications.
            I combine modern full-stack engineering with AI&nbsp;&amp;&nbsp;ML
            to create impactful products — from developer tools to smart
            management systems.
          </p>

          {/* Links */}
          <div className="flex flex-col gap-3">
            <a
              href="mailto:ranafaizaan03@gmail.com"
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300 hover:border-violet-500/50 hover:bg-violet-500/10 hover:text-white transition-all group"
            >
              <Mail size={16} className="text-violet-400 group-hover:text-violet-300 shrink-0" />
              <span className="truncate">ranafaizaan03@gmail.com</span>
            </a>

            <a
              href="https://www.linkedin.com/in/rana-faizan-ali-7b4b02252/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300 hover:border-blue-500/50 hover:bg-blue-500/10 hover:text-white transition-all group"
            >
              <Linkedin size={16} className="text-blue-400 group-hover:text-blue-300 shrink-0" />
              <span>linkedin.com/in/rana-faizan-7b4b02252</span>
            </a>

            <a
              href="https://portfolio-rana-faizan03.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300 hover:border-indigo-500/50 hover:bg-indigo-500/10 hover:text-white transition-all group"
            >
              <Globe size={16} className="text-indigo-400 group-hover:text-indigo-300 shrink-0" />
              <span>portfolio-rana-faizan03.vercel.app</span>
            </a>
          </div>

    
        </div>

        {/* Back link */}
        <div className="mt-4 text-center">
          <Link
            href="/"
            className="text-xs text-slate-600 hover:text-slate-400 transition-colors"
          >
            ← Back to app
          </Link>
        </div>
      </div>
    </div>
    </>
  );
}
