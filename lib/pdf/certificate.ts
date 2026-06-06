"use client";

/**
 * lib/pdf/certificate.ts
 *
 * Premium "Certificate of Completion" (landscape A4) for the University of
 * Gujrat, Department of Computer Science.
 *
 * This generator renders the USER-APPROVED HTML certificate to an A4-landscape
 * PDF by rasterizing an off-screen DOM node with html2canvas and saving it via
 * jsPDF. The visual is reproduced EXACTLY from the approved template.
 *
 * Known html2canvas pitfalls handled here:
 *   1) FONTS — Cinzel, Cormorant Garamond, EB Garamond must be fully loaded
 *      before capture or html2canvas falls back to Times. We inject the Google
 *      Fonts <link>, await document.fonts.ready, explicitly load each
 *      family/weight actually used, then add a short settle timeout.
 *   2) LOGO — loaded at runtime from /uoglogo.png and converted to a same-origin
 *      data URL (prevents canvas taint). On failure we continue without it.
 *   3) SVG <use> / shared <defs> — html2canvas 1.4.1 serializes each <svg>
 *      element on its OWN, so a gradient/filter referenced by id only resolves
 *      when its <def> lives INSIDE that same <svg>. A separate zero-size <defs>
 *      svg therefore leaves the medal, corners, flanks, and flourish with
 *      unresolved url(#…) fills that render BLACK. To fix this we (a) drop the
 *      shared defs svg entirely, (b) replace <use href="#corner"> with inline
 *      corner geometry, and (c) inline a private copy of every referenced def
 *      (goldGrad, navyGrad, navyDisc, medShadow) as the first child of EACH svg
 *      that uses them. Reusing the same ids across independent <svg> elements is
 *      safe precisely because each is serialized in isolation.
 *   4) OFF-SCREEN MOUNT — a fixed container far off-screen holds the .page sized
 *      EXACTLY 1123x794 with no CSS transform; scaling happens at capture time.
 *   5) CAPTURE — html2canvas at scale 3 with explicit width/height/window dims.
 *   6) PDF — addImage the PNG to a full A4-landscape page (297x210mm) and save.
 *   7) CLEANUP — the off-screen container is removed in a finally block.
 */

const FONT_LINK_ID = "uog-cert-google-fonts";
const FONT_HREF =
  "https://fonts.googleapis.com/css2?" +
  "family=Cinzel:wght@600;700&" +
  "family=Cormorant+Garamond:ital,wght@0,600;0,700&" +
  "family=EB+Garamond:ital,wght@0,400;1,400&display=swap";

// Families/weights actually used by the template — each is explicitly loaded so
// html2canvas captures real glyphs, not a Times fallback.
const FONT_SPECS = [
  '600 13px "Cinzel"',
  '600 13.5px "Cinzel"',
  '600 23px "Cinzel"',
  '600 10.5px "Cinzel"',
  '700 50px "Cinzel"',
  '700 340px "Cinzel"',
  '600 67px "Cormorant Garamond"',
  '700 53px "Cormorant Garamond"',
  'italic 16.5px "EB Garamond"',
  'italic 15.5px "EB Garamond"',
  '400 13px "EB Garamond"',
] as const;

function sanitize(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
  return cleaned.replace(/^_+|_+$/g, "") || "Recipient";
}

/** Inject the Google Fonts <link> once, then wait for the fonts to be ready. */
async function ensureFonts(): Promise<void> {
  if (!document.getElementById(FONT_LINK_ID)) {
    const link = document.createElement("link");
    link.id = FONT_LINK_ID;
    link.rel = "stylesheet";
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }

  // Best-effort explicit loads — html2canvas needs the exact glyphs resident.
  // document.fonts is non-nullable per lib.dom, so no truthiness guard is
  // needed; the try/catch already makes any failure non-fatal.
  try {
    await Promise.all(FONT_SPECS.map((spec) => document.fonts.load(spec)));
  } catch {
    // Individual load failures are non-fatal; ready + timeout still help.
  }
  try {
    await document.fonts.ready;
  } catch {
    // Ignore — fall through to the settle delay below.
  }

  // Short settle so layout reflows with the freshly-resident fonts.
  await new Promise<void>((resolve) => setTimeout(resolve, 150));
}

/**
 * Load /uoglogo.png and return a same-origin PNG data URL (prevents canvas
 * taint when html2canvas later reads the page). Resolves null on any failure.
 */
function loadLogoDataUrl(): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = "/uoglogo.png";
  });
}

// Private <defs> copies. In html2canvas 1.4.1 each <svg> is serialized alone, so
// every svg that references url(#…) MUST carry its own copy of the referenced
// defs or the fill renders black. Reusing ids across separate svgs is safe.
const GOLD_GRAD = `<linearGradient id="goldGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a6a1d"/><stop offset=".35" stop-color="#e7c66a"/><stop offset=".55" stop-color="#c9a13f"/><stop offset="1" stop-color="#8a6a1d"/></linearGradient>`;
const NAVY_GRAD = `<linearGradient id="navyGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0e1a36"/><stop offset=".5" stop-color="#2b4a86"/><stop offset="1" stop-color="#152347"/></linearGradient>`;
const NAVY_DISC = `<radialGradient id="navyDisc" cx=".42" cy=".38" r=".78"><stop offset="0" stop-color="#2c4a85"/><stop offset="1" stop-color="#0d1830"/></radialGradient>`;
const MED_SHADOW = `<filter id="medShadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#0b1226" flood-opacity=".35"/></filter>`;

// Inline corner SVG (replaces <use href="#corner">). Each corner carries its own
// private <defs> (gold + navy) so the url(#…) fills resolve in its serialized svg.
//
// IMPORTANT: the four corners are MIRRORED with a transform INSIDE the svg
// (a <g transform>), NOT with CSS transform:scale(-1) on the wrapper. html2canvas
// 1.4.1 mis-positions elements carrying a negative CSS scale, which previously
// flung the corner diamonds into the centre — overlapping the title and name.
// SVG-internal transforms serialize correctly and stay put.
function cornerSvg(tx: number, sx: number, ty: number, sy: number): string {
  return `<svg viewBox="0 0 160 160" width="152" height="152">
  <defs>${NAVY_GRAD}${GOLD_GRAD}</defs>
  <g transform="translate(${tx},${ty}) scale(${sx},${sy})">
    <path d="M0 0 H160 L0 160 Z" fill="url(#navyGrad)"/>
    <path d="M160 0 L0 160" fill="none" stroke="url(#goldGrad)" stroke-width="3"/>
    <path d="M150 0 L0 150" fill="none" stroke="url(#goldGrad)" stroke-width="5"/>
    <path d="M120 0 L0 120" fill="none" stroke="url(#goldGrad)" stroke-width="1.4" opacity=".85"/>
    <rect x="88" y="64" width="13" height="13" transform="rotate(45 94.5 70.5)" fill="url(#goldGrad)" stroke="#7e5f1a" stroke-width=".6"/>
  </g>
</svg>`;
}
const CORNER_TL = cornerSvg(0, 1, 0, 1);
const CORNER_TR = cornerSvg(160, -1, 0, 1);
const CORNER_BL = cornerSvg(0, 1, 160, -1);
const CORNER_BR = cornerSvg(160, -1, 160, -1);

// Divider under the name — a single clean thin gold rule, NO diamond/dots.
const FLOURISH_SVG = `<line x1="10" y1="12" x2="250" y2="12" stroke="#b8902f" stroke-width="1.2"/>`;

/**
 * The approved certificate markup. Static + trusted; injected via innerHTML.
 * The runtime logo data URL is same-origin (canvas.toDataURL output), never
 * user-controlled. Dynamic TEXT values are NEVER interpolated here — they are
 * set with textContent after mount.
 *
 * Note: corners inline CORNER_SVG instead of <use>, and every svg that uses a
 * gradient/filter carries its own private <defs> copy so each id resolves
 * within that svg's own serialized subtree.
 */
function buildTemplate(logoDataUrl: string | null): string {
  return `
<style>
  .uog-cert-root{
    --navy:#16264c; --navy-deep:#0d1830; --navy-soft:#2b4a86;
    --gold:#b8902f; --gold-bright:#e7c66a; --gold-deep:#7e5f1a; --gold-pale:#efe2bd;
    --accent:#8a1c3b; --ink:#21232b; --muted:#6a6f80;
    --paper:#fffdf7; --paper-edge:#f7efdd;
  }
  .uog-cert-root *{ box-sizing:border-box; }
  .uog-cert-root .page{ position:relative; width:1123px; height:794px; overflow:hidden;
    background:linear-gradient(158deg,#fffdf8 0%, #fdf8ec 55%, #faf3e4 100%);
    color:#21232b; font-family:'EB Garamond', Georgia, serif; }
  .uog-cert-root .guilloche{ position:absolute; inset:0; pointer-events:none;
    background-image:repeating-linear-gradient(45deg, rgba(184,144,47,.055) 0 1px, transparent 1px 7px),
                     repeating-linear-gradient(-45deg, rgba(184,144,47,.055) 0 1px, transparent 1px 7px); }
  .uog-cert-root .vignette{ position:absolute; inset:0; pointer-events:none;
    background:radial-gradient(120% 120% at 50% 45%, transparent 58%, rgba(120,90,30,.07) 100%); }
  .uog-cert-root .watermark{ position:absolute; left:50%; top:51%; transform:translate(-50%,-50%);
    font-family:'Cinzel',serif; font-weight:700; font-size:340px; letter-spacing:14px;
    color:rgba(22,38,76,.045); white-space:nowrap; }
  .uog-cert-root .frame-outer{ position:absolute; inset:22px; border:2.4px solid var(--navy); }
  .uog-cert-root .frame-inner{ position:absolute; inset:30px; border:1px solid var(--gold); }
  .uog-cert-root .frame-hair { position:absolute; inset:34px; border:.6px solid rgba(184,144,47,.5); }
  .uog-cert-root .corner{ position:absolute; width:152px; height:152px; line-height:0; }
  .uog-cert-root .corner.tl{ top:0; left:0; } .uog-cert-root .corner.tr{ top:0; right:0; }
  .uog-cert-root .corner.bl{ bottom:0; left:0; } .uog-cert-root .corner.br{ bottom:0; right:0; }
  .uog-cert-root .content{ position:absolute; inset:0; padding:48px 84px 52px; display:flex; flex-direction:column; z-index:3; }
  .uog-cert-root .top-block{ text-align:center; }
  .uog-cert-root .logo{ height:76px; width:auto; display:block; margin:0 auto 9px; }
  .uog-cert-root .dept{ font-family:'Cinzel',serif; font-weight:600; font-size:13px; letter-spacing:4.5px; color:var(--navy); text-transform:uppercase; }
  .uog-cert-root .top-rule{ width:230px; border-top:1px solid var(--gold); margin:11px auto 0; position:relative; opacity:.75; }
  .uog-cert-root .top-rule::after{ content:""; position:absolute; left:50%; top:-3px; width:6px; height:6px; transform:translateX(-50%) rotate(45deg); background:var(--gold); }
  .uog-cert-root .mid-block{ flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; }
  .uog-cert-root .title{ font-family:'Cormorant Garamond',serif; font-weight:600; font-size:67px; line-height:.96; color:var(--navy); letter-spacing:1.5px; }
  .uog-cert-root .subrow{ display:flex; align-items:center; gap:16px; margin-top:18px; }
  .uog-cert-root .sub{ font-family:'Cinzel',serif; font-weight:600; font-size:13.5px; letter-spacing:7px; color:var(--navy); text-transform:uppercase; }
  .uog-cert-root .flank{ width:58px; height:18px; }
  .uog-cert-root .lead{ font-style:italic; font-size:16.5px; color:var(--muted); margin-top:24px; }
  .uog-cert-root .name{ font-family:'Cormorant Garamond',serif; font-weight:700; font-size:53px; line-height:1.04; color:var(--accent); margin-top:5px; }
  .uog-cert-root .flourish{ width:252px; height:22px; margin-top:5px; }
  .uog-cert-root .lead2{ font-style:italic; font-size:15.5px; color:var(--muted); margin-top:15px; }
  .uog-cert-root .course{ font-family:'Cinzel',serif; font-weight:600; font-size:23px; letter-spacing:1.4px; color:var(--navy); margin-top:9px; }
  .uog-cert-root .meta{ font-size:13px; letter-spacing:1.6px; color:var(--muted); margin-top:11px; }
  .uog-cert-root .meta b{ color:var(--ink); font-weight:600; }
  .uog-cert-root .bottom-block{ display:flex; align-items:center; justify-content:center; }
  .uog-cert-root .seal-rule{ flex:1; max-width:300px; height:10px; position:relative; margin:0 30px; }
  .uog-cert-root .seal-rule::before{ content:""; position:absolute; top:50%; left:0; right:0; height:1.4px; transform:translateY(-50%); background:linear-gradient(to right, rgba(184,144,47,0), var(--gold) 72%); }
  .uog-cert-root .seal-rule.right::before{ background:linear-gradient(to left, rgba(184,144,47,0), var(--gold) 72%); }
  .uog-cert-root .seal-rule::after{ content:""; position:absolute; top:50%; width:7px; height:7px; transform:translate(-50%,-50%) rotate(45deg); background:var(--gold); }
  .uog-cert-root .seal-rule.left::after{ left:100%; } .uog-cert-root .seal-rule.right::after{ left:0; }
  .uog-cert-root .medal{ width:120px; height:auto; display:block; margin:0 auto; }
  .uog-cert-root .grade-letter{ font-family:'Cinzel',serif; font-weight:700; font-size:50px; fill:#f3da8c; }
  .uog-cert-root .grade-cap{ font-family:'Cinzel',serif; font-weight:600; font-size:10.5px; letter-spacing:2.5px; color:var(--navy); margin-top:6px; }
  .uog-cert-root .footer{ text-align:center; margin-top:20px; font-size:10.5px; letter-spacing:.5px; color:var(--muted); }
  .uog-cert-root .footer b{ color:var(--navy); font-weight:600; letter-spacing:1px; }
</style>
<div class="page">
  <div class="guilloche"></div><div class="vignette"></div><div class="watermark">UOG</div>
  <div class="frame-outer"></div><div class="frame-inner"></div><div class="frame-hair"></div>
  <span class="corner tl">${CORNER_TL}</span><span class="corner tr">${CORNER_TR}</span>
  <span class="corner bl">${CORNER_BL}</span><span class="corner br">${CORNER_BR}</span>
  <div class="content">
    <div class="top-block">
      ${
        logoDataUrl
          ? `<img class="logo" src="${logoDataUrl}" alt="University of Gujrat">`
          : ""
      }
      <div class="dept" id="certDept">Department of Computer Science</div>
      <div class="top-rule"></div>
    </div>
    <div class="mid-block">
      <div class="title">Certificate</div>
      <div class="subrow">
        <span class="sub">of Completion</span>
      </div>
      <div class="lead">This certificate is proudly presented to</div>
      <div class="name" id="certName">Student Name</div>
      <svg class="flourish" width="252" height="22" viewBox="0 0 260 24">${FLOURISH_SVG}</svg>
      <div class="lead2">for outstanding achievement in</div>
      <div class="course" id="certCourse">Object-Oriented Programming Lab</div>
      <div class="meta" id="certRollLine">Roll No.&nbsp; <b id="certRoll">21-CS-101</b></div>
    </div>
    <div class="bottom-block">
      <span class="seal-rule left"></span>
      <div class="medal-wrap">
        <svg class="medal" width="120" height="150" viewBox="0 0 200 250">
          <defs>${NAVY_GRAD}${GOLD_GRAD}${NAVY_DISC}${MED_SHADOW}</defs>
          <g filter="url(#medShadow)">
            <path d="M86 150 L114 150 L108 232 L100 214 L92 232 Z" fill="url(#navyGrad)" transform="rotate(-14 100 96)"/>
            <path d="M86 150 L114 150 L108 232 L100 214 L92 232 Z" fill="url(#goldGrad)" transform="rotate(14 100 96)"/>
          </g>
          <circle cx="100" cy="96" r="80" fill="url(#goldGrad)" filter="url(#medShadow)"/>
          <circle cx="100" cy="96" r="80" fill="none" stroke="#7e5f1a" stroke-width="1.2" stroke-dasharray="2 3"/>
          <circle cx="100" cy="96" r="71" fill="none" stroke="#7e5f1a" stroke-width="1.4"/>
          <circle cx="100" cy="96" r="66" fill="url(#navyDisc)"/>
          <circle cx="100" cy="96" r="66" fill="none" stroke="url(#goldGrad)" stroke-width="1.6"/>
          <circle cx="100" cy="96" r="57" fill="none" stroke="url(#goldGrad)" stroke-width=".8" opacity=".55"/>
          <text id="certGrade" class="grade-letter" x="100" y="98" text-anchor="middle" dominant-baseline="central">A</text>
          <ellipse cx="78" cy="66" rx="40" ry="20" fill="#ffffff" opacity=".10"/>
        </svg>
        <div class="grade-cap">Grade Awarded</div>
      </div>
      <span class="seal-rule right"></span>
    </div>
    <div class="footer">Department of Computer Science</div>
  </div>
</div>`;
}

export interface CertificateInput {
  name: string;
  rollNumber: string | null;
  /** Accepted but NEVER rendered (roll number only). */
  section?: string | null;
  /** Defaults to "OOP Lab". */
  course?: string;
  /** Letter grade; if null/empty the medal letter shows "—". */
  grade: string | null;
  /** Accepted; not shown in this design. */
  issuedAt: Date;
}

export async function generateCertificate(input: CertificateInput): Promise<void> {
  const course = input.course ?? "OOP Lab";

  // 1) Fonts + 2) logo, in parallel — both gate a faithful capture.
  const [, logoDataUrl] = await Promise.all([ensureFonts(), loadLogoDataUrl()]);

  // 4) Off-screen mount: fixed, far off-screen, no CSS transform on .page.
  const container = document.createElement("div");
  container.className = "uog-cert-root";
  container.style.position = "fixed";
  container.style.left = "-100000px";
  container.style.top = "0";
  container.style.width = "1123px";
  container.style.height = "794px";
  container.style.margin = "0";
  container.style.padding = "0";
  container.style.zIndex = "-1";
  container.style.pointerEvents = "none";
  container.innerHTML = buildTemplate(logoDataUrl);
  document.body.appendChild(container);

  try {
    const pageEl = container.querySelector<HTMLDivElement>(".page");
    if (!pageEl) {
      throw new Error("certificate template failed to mount");
    }

    // Dynamic TEXT values via textContent — never interpolate user text as HTML.
    const nameEl = container.querySelector<HTMLElement>("#certName");
    if (nameEl) {
      nameEl.textContent = input.name;
    }

    const courseEl = container.querySelector<HTMLElement>("#certCourse");
    if (courseEl) {
      courseEl.textContent = course;
    }

    const deptEl = container.querySelector<HTMLElement>("#certDept");
    if (deptEl) {
      deptEl.textContent = "Department of Computer Science";
    }

    // Roll number: set the value, or hide the whole meta line if absent.
    const roll = input.rollNumber?.trim();
    const rollLineEl = container.querySelector<HTMLElement>("#certRollLine");
    const rollEl = container.querySelector<HTMLElement>("#certRoll");
    if (roll) {
      if (rollEl) {
        rollEl.textContent = roll;
      }
    } else if (rollLineEl) {
      rollLineEl.style.display = "none";
    }

    // Grade: medal letter, or "—" when null/empty (medal is always kept).
    const gradeEl = container.querySelector<SVGTextElement>("#certGrade");
    if (gradeEl) {
      const grade = input.grade?.trim();
      gradeEl.textContent = grade ? grade : "—";
    }

    // 5) Capture. Re-await fonts.ready post-mount so reflow is settled.
    try {
      await document.fonts.ready;
    } catch {
      // Non-fatal.
    }

    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(pageEl, {
      scale: 3,
      useCORS: true,
      backgroundColor: "#fffdf7",
      logging: false,
      width: 1123,
      height: 794,
      windowWidth: 1123,
      windowHeight: 794,
    });

    // 6) PDF — full A4 landscape (297 x 210 mm).
    const { default: jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 297, 210);
    pdf.save(`Certificate_of_Completion_${sanitize(input.name)}.pdf`);
  } finally {
    // 7) Cleanup the off-screen container; keep the cached font <link>.
    container.remove();
  }
}
