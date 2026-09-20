import Link from "next/link";
import {
  Mail,
  Linkedin,
  Globe,
  Code2,
  BrainCircuit,
  ArrowLeft,
  ArrowUpRight,
} from "lucide-react";
import { VisitTracker } from "@/components/about/VisitTracker";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { AuthPanel, AuthPanelItem } from "@/components/auth/AuthPanel";

export const metadata = {
  title: "About the Developer | LabTrack",
};

const LINKS = [
  {
    href: "mailto:ranafaizaan03@gmail.com",
    icon: Mail,
    label: "Email",
    value: "ranafaizaan03@gmail.com",
    external: false,
  },
  {
    href: "https://www.linkedin.com/in/rana-faizan-ali-7b4b02252/",
    icon: Linkedin,
    label: "LinkedIn",
    value: "linkedin.com/in/rana-faizan-7b4b02252",
    external: true,
  },
  {
    href: "https://portfolio-rana-faizan03.vercel.app/",
    icon: Globe,
    label: "Portfolio",
    value: "portfolio-rana-faizan03.vercel.app",
    external: true,
  },
];

export default function AboutPage() {
  return (
    <>
      <VisitTracker />

      <AuthPanel className="mx-auto w-full max-w-xl">
        <AuthPanelItem className="mb-4">
          <div className="flex items-start gap-4">
            <Avatar
              name="Rana Faizan Ali"
              size="lg"
              className="h-14 w-14 text-base"
            />
            <PageHeader
              className="min-w-0 flex-1"
              title="Rana Faizan Ali"
              description="The developer behind LabTrack."
            />
          </div>
        </AuthPanelItem>

        <AuthPanelItem className="mb-5">
          <div className="flex flex-wrap gap-2">
            <Badge>
              <Code2 size={12} />
              Software Developer
            </Badge>
            <Badge variant="info">
              <BrainCircuit size={12} />
              AI / ML Enthusiast
            </Badge>
          </div>
        </AuthPanelItem>

        <AuthPanelItem>
          <Card>
            <CardContent className="space-y-6 pt-5">
              <p className="t-body text-[--color-muted-foreground]">
                Passionate about building intelligent, scalable web
                applications. I combine modern full-stack engineering with
                AI&nbsp;&amp;&nbsp;ML to create impactful products — from
                developer tools to smart management systems.
              </p>

              <div className="rule-fade" />

              <div className="space-y-3">
                <SectionHeading>Get in touch</SectionHeading>

                <ul className="space-y-2">
                  {LINKS.map(({ href, icon: Icon, label, value, external }) => (
                    <li key={href}>
                      <a
                        href={href}
                        {...(external
                          ? { target: "_blank", rel: "noopener noreferrer" }
                          : {})}
                        className="group flex min-h-11 items-center gap-3 rounded-lg border border-[--color-border] bg-[hsl(var(--surface-2))] px-3 py-2.5 transition-colors hover:border-[hsl(var(--accent-role)/0.5)] hover:bg-[hsl(var(--surface-3))]"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[hsl(var(--accent-role)/0.12)] text-[hsl(var(--accent-role))]">
                          <Icon size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="t-caption block leading-none">
                            {label}
                          </span>
                          <span className="block truncate text-sm text-[--color-foreground]">
                            {value}
                          </span>
                        </span>
                        <ArrowUpRight
                          size={14}
                          aria-hidden
                          className="shrink-0 text-[--color-muted-foreground] transition-colors group-hover:text-[hsl(var(--accent-role))]"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        </AuthPanelItem>

        <AuthPanelItem className="mt-5 text-center">
          <Link
            href="/"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <ArrowLeft size={14} />
            Back to app
          </Link>
        </AuthPanelItem>
      </AuthPanel>
    </>
  );
}
