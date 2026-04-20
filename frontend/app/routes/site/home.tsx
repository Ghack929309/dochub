import { useEffect, useRef, useState } from "react";
import { Link, redirect } from "react-router";
import {
  motion,
  useInView,
  useScroll,
  useTransform,
  AnimatePresence,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  Upload,
  Camera,
  Mail,
  Cloud,
  FileText,
  Folder,
  Receipt,
  Landmark,
  Scale,
  HeartPulse,
  Briefcase,
  Building2,
  ShieldCheck,
  Search,
  Check,
  Play,
  CircleCheck,
} from "lucide-react";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/home";

/* ============================================================================
 * FONTS + ROUTE CONFIG
 * ============================================================================ */

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&family=Instrument+Serif:ital@0;1&display=swap",
  },
];

export function meta() {
  return [
    { title: "DocSavvy — Stop filing. Just ask." },
    {
      name: "description",
      content:
        "The AI personal document vault. DocSavvy reads every PDF, receipt, and Gmail attachment, files it into the right category, and finds anything in plain English.",
    },
  ];
}

export async function loader({ request }: Route.LoaderArgs) {
  const headers = new Headers();
  const supabase = createSupabaseClient(request, headers);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    throw redirect("/dashboard", { headers });
  }
  return Response.json(null, { headers });
}

/* ============================================================================
 * MOTION PRIMITIVES
 * ============================================================================ */

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
const EASE_IO = [0.32, 0.72, 0, 1] as const;

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 36, filter: "blur(10px)" },
  show: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.95, ease: EASE_OUT_EXPO },
  },
};

const stagger: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.08, delayChildren: 0.05 },
  },
};

/* ============================================================================
 * PAGE
 * ============================================================================ */

export default function Home() {
  const { scrollYProgress } = useScroll();
  const glowA = useTransform(scrollYProgress, [0, 1], [0, 240]);
  const glowB = useTransform(scrollYProgress, [0, 1], [0, -180]);

  return (
    <main
      className="relative min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-[#050505] text-white antialiased"
      style={{
        fontFamily:
          '"Geist", ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif',
      }}
    >
      <GlobalStyle />

      {/* Ambient fixed background */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <motion.div
          style={{ y: glowA }}
          className="absolute -top-40 left-1/3 h-[720px] w-[960px] -translate-x-1/2 rounded-full blur-[140px]"
        >
          <div
            className="h-full w-full opacity-60"
            style={{
              background:
                "radial-gradient(closest-side, rgba(120,91,255,.55), rgba(120,91,255,0))",
            }}
          />
        </motion.div>
        <motion.div
          style={{ y: glowB }}
          className="absolute top-[46%] -left-40 h-[620px] w-[720px] rounded-full blur-[140px]"
        >
          <div
            className="h-full w-full opacity-55"
            style={{
              background:
                "radial-gradient(closest-side, rgba(52,211,153,.35), rgba(52,211,153,0))",
            }}
          />
        </motion.div>
        <div
          className="absolute bottom-0 right-[-10%] h-[520px] w-[640px] rounded-full blur-[140px] opacity-50"
          style={{
            background:
              "radial-gradient(closest-side, rgba(99,102,241,.45), rgba(99,102,241,0))",
          }}
        />
        <div className="absolute inset-0 opacity-[0.045] [background-image:radial-gradient(rgba(255,255,255,0.8)_0.5px,transparent_0.5px)] [background-size:3px_3px]" />
      </div>

      <NavIsland />

      <Hero />

      <TrustStrip />

      <IngestSection />

      <UnderstandSection />

      <OrganizeSection />

      <RetrieveSection />

      <BilingualStrip />

      <Pricing />

      <FinalCta />

      <Footer />
    </main>
  );
}

/* ============================================================================
 * GLOBAL STYLE (fonts, custom utilities)
 * ============================================================================ */

function GlobalStyle() {
  return (
    <style>{`
      .font-mono { font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace; font-feature-settings: "ss01", "ss02"; }
      .font-serif-accent { font-family: "Instrument Serif", ui-serif, Georgia, serif; }
      .tracking-wider-xs { letter-spacing: .22em; }

      .bezel {
        border-radius: 2rem;
        padding: 6px;
        background: linear-gradient(180deg, rgba(255,255,255,0.08), rgba(255,255,255,0.02));
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,0.06),
          0 1px 0 rgba(0,0,0,0.6),
          0 30px 80px -30px rgba(0,0,0,0.8);
      }
      .bezel-inner {
        border-radius: calc(2rem - 6px);
        background: linear-gradient(180deg, rgba(14,14,18,.9), rgba(8,8,12,.92));
        box-shadow: inset 0 1px 1px rgba(255,255,255,0.06);
      }

      @keyframes pulseDot { 0%, 100% { transform: scale(1); opacity: 1 } 50% { transform: scale(1.6); opacity: .55 } }
      .pulse-dot::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: 9999px;
        background: currentColor;
        animation: pulseDot 1.8s ease-in-out infinite;
        opacity: .6;
      }

      @keyframes caretBlink { 0%, 49% { opacity: 1 } 50%, 100% { opacity: 0 } }
      .caret::after { content: ""; display: inline-block; width: 7px; height: 1em; margin-left: 3px; background: #C4B5FD; vertical-align: text-bottom; animation: caretBlink 1s steps(1) infinite; }

      @keyframes flow { 0% { transform: translateX(-8px); opacity: 0 } 10% { opacity: 1 } 90% { opacity: 1 } 100% { transform: translateX(calc(var(--path-len, 240px) + 8px)); opacity: 0 } }

      @keyframes sweep { 0% { transform: translateX(-100%) } 100% { transform: translateX(200%) } }
      .sweep { position: relative; overflow: hidden; }
      .sweep::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 0%, rgba(255,255,255,.08) 50%, transparent 100%); transform: translateX(-100%); animation: sweep 2.6s cubic-bezier(.32,.72,0,1) infinite; }

      .hairline { border: 1px solid rgba(255,255,255,0.06); }
      .hairline-strong { border: 1px solid rgba(255,255,255,0.10); }

      @media (prefers-reduced-motion: reduce) {
        .sweep::after, .pulse-dot::after { animation: none; }
      }
    `}</style>
  );
}

/* ============================================================================
 * NAV (Fluid Island)
 * ============================================================================ */

function NavIsland() {
  return (
    <motion.nav
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 1, ease: EASE_OUT_EXPO, delay: 0.2 }}
      className="fixed left-1/2 top-5 z-50 -translate-x-1/2"
    >
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#0B0B0F]/70 p-1.5 pl-5 backdrop-blur-2xl shadow-[0_10px_40px_rgba(0,0,0,.55)]">
        <Link to="/" className="flex items-center gap-2 pr-3">
          <LogoMark className="h-6 w-6" />
          <span className="text-[14.5px] font-medium tracking-[-0.01em]">
            DocSavvy
          </span>
        </Link>
        <div className="hidden items-center gap-6 px-4 text-[13.5px] text-white/60 md:flex">
          <a href="#ingest" className="transition-colors hover:text-white">
            How it works
          </a>
          <a href="#retrieve" className="transition-colors hover:text-white">
            Search
          </a>
          <a href="#pricing" className="transition-colors hover:text-white">
            Pricing
          </a>
        </div>
        <Link
          to="/auth/login"
          className="group flex items-center gap-1.5 rounded-full bg-white py-2 pl-4 pr-1.5 text-[13px] font-medium text-[#050505] transition-transform active:scale-[0.98]"
        >
          Start free
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/5 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:-translate-y-[1px]">
            <ArrowUpRight className="h-3 w-3 text-[#050505]" strokeWidth={2} />
          </span>
        </Link>
      </div>
    </motion.nav>
  );
}

function LogoMark({ className = "" }: { className?: string }) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-[9px] ${className}`}
      style={{
        background:
          "linear-gradient(135deg, #8B5CF6 0%, #6366F1 55%, #22D3EE 100%)",
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-white/40 to-transparent mix-blend-overlay" />
      <div className="absolute left-[4px] top-[5px] h-[3px] w-[10px] rounded-full bg-white/80" />
      <div className="absolute left-[4px] top-[10px] h-[2px] w-[7px] rounded-full bg-white/50" />
    </div>
  );
}

/* ============================================================================
 * HERO
 * ============================================================================ */

function Hero() {
  return (
    <section className="relative z-10 px-4 pt-40 md:px-8 md:pt-48">
      <div className="mx-auto flex max-w-[1240px] flex-col items-center text-center">
        <motion.div
          initial="hidden"
          animate="show"
          variants={stagger}
          className="flex flex-col items-center"
        >
          <motion.div variants={fadeUp}>
            <EyebrowPill>
              <span className="pulse-dot relative block h-1.5 w-1.5 rounded-full bg-violet-300 text-violet-300" />
              The personal document vault, rebuilt with AI
            </EyebrowPill>
          </motion.div>

          <motion.h1
            variants={fadeUp}
            className="mt-8 max-w-[1080px] font-normal leading-[1.01] tracking-[-0.04em]"
            style={{ fontSize: "clamp(3rem, 7.5vw, 6.75rem)" }}
          >
            Stop filing.{" "}
            <span className="font-serif-accent italic font-normal">Just</span>{" "}
            ask.
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="mt-8 max-w-[660px] text-[17px] leading-[1.55] text-white/60 md:text-[19px]"
          >
            DocSavvy reads every PDF, scan and Gmail attachment the moment it
            arrives, files it into the right category, and brings it back the
            second you ask — in English{" "}
            <span className="font-serif-accent italic text-white/80">
              or en français
            </span>
            .
          </motion.p>

          <motion.div
            variants={fadeUp}
            className="mt-11 flex flex-col items-center gap-3 sm:flex-row"
          >
            <CtaPrimary to="/auth/login" label="Start free — no card" />
            <a
              href="#ingest"
              className="group inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.04] px-6 py-3.5 text-[14px] font-medium text-white transition-colors hover:bg-white/[0.08]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10">
                <Play
                  className="h-2.5 w-2.5 translate-x-[0.5px] text-white"
                  fill="currentColor"
                  strokeWidth={0}
                />
              </span>
              Watch the 90-second demo
            </a>
          </motion.div>

          <motion.p
            variants={fadeUp}
            className="mt-6 font-mono text-[11px] tracking-wider-xs text-white/35"
          >
            FREE FOREVER UP TO 100 DOCS · SOC 2 TYPE II · EU + CA REGIONS
          </motion.p>
        </motion.div>

        <HeroChatDemo />
      </div>
    </section>
  );
}

function HeroChatDemo() {
  const [stage, setStage] = useState<"typing" | "thinking" | "answer">(
    "typing"
  );
  const query = "Find my T4 from last year and tell me the total income";
  const [typed, setTyped] = useState("");

  useEffect(() => {
    let i = 0;
    let raf: number;
    const start = performance.now();
    const tick = (t: number) => {
      const elapsed = t - start;
      const charTime = 30;
      const next = Math.min(query.length, Math.floor(elapsed / charTime));
      if (next !== i) {
        i = next;
        setTyped(query.slice(0, next));
      }
      if (next < query.length) raf = requestAnimationFrame(tick);
      else {
        setTimeout(() => setStage("thinking"), 350);
        setTimeout(() => setStage("answer"), 1500);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 60, scale: 0.985, filter: "blur(8px)" }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      transition={{ duration: 1.2, ease: EASE_OUT_EXPO, delay: 0.5 }}
      className="mt-20 w-full max-w-[1160px]"
    >
      <div className="bezel">
        <div className="bezel-inner overflow-hidden">
          {/* Window chrome */}
          <div className="flex h-10 items-center gap-2 border-b border-white/5 bg-black/40 px-4">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
            <div className="mx-auto rounded-md bg-white/5 px-3 py-1 font-mono text-[10.5px] text-white/45">
              docsavvy.app / ask
            </div>
          </div>

          <div className="flex min-h-[420px] flex-col md:flex-row">
            {/* Sidebar */}
            <aside className="hidden w-[232px] shrink-0 flex-col gap-1 border-r border-white/5 bg-black/30 p-4 md:flex">
              <span className="px-2 pb-2 font-mono text-[10px] tracking-wider-xs text-white/30">
                LIBRARY
              </span>
              <SidebarRow
                icon={<Sparkles className="h-3.5 w-3.5" strokeWidth={1.25} />}
                label="Ask anything"
                active
              />
              <SidebarRow
                icon={<Folder className="h-3.5 w-3.5" strokeWidth={1.25} />}
                label="All documents"
                count="142"
              />
              <span className="mt-5 px-2 pb-2 font-mono text-[10px] tracking-wider-xs text-white/30">
                CATEGORIES
              </span>
              <SidebarRow
                icon={<Receipt className="h-3.5 w-3.5" strokeWidth={1.25} />}
                label="Tax"
                count="24"
                accent="#FBBF24"
              />
              <SidebarRow
                icon={<Landmark className="h-3.5 w-3.5" strokeWidth={1.25} />}
                label="Banking"
                count="31"
                accent="#34D399"
              />
              <SidebarRow
                icon={<Scale className="h-3.5 w-3.5" strokeWidth={1.25} />}
                label="Legal"
                count="18"
                accent="#F87171"
              />
              <SidebarRow
                icon={
                  <HeartPulse className="h-3.5 w-3.5" strokeWidth={1.25} />
                }
                label="Medical"
                count="12"
                accent="#60A5FA"
              />
              <SidebarRow
                icon={<Briefcase className="h-3.5 w-3.5" strokeWidth={1.25} />}
                label="Employment"
                count="9"
                accent="#A78BFA"
              />
            </aside>

            {/* Chat area */}
            <div className="flex flex-1 flex-col gap-4 p-6 md:p-9">
              <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-wider-xs text-white/40">
                <Sparkles className="h-3 w-3 text-violet-300" strokeWidth={1.25} />
                ASK DOCSAVVY
              </div>

              {/* Question */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <span className="text-[11px] font-medium text-white/85">
                      JC
                    </span>
                  </div>
                  <p className="min-h-[24px] text-[14.5px] leading-[1.55] text-white/90">
                    {typed}
                    {stage === "typing" && <span className="caret" />}
                  </p>
                </div>
              </div>

              <AnimatePresence>
                {stage !== "typing" && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
                    className="flex items-start gap-3"
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-500">
                      <Sparkles className="h-3.5 w-3.5 text-white" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 space-y-3">
                      <span className="font-mono text-[10px] tracking-wider-xs text-white/40">
                        DOCSAVVY
                      </span>

                      {stage === "thinking" ? (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="flex items-center gap-2 text-[13.5px] text-white/60"
                        >
                          <ThinkingDots />
                          <span className="font-mono text-[11px] tracking-wider-xs">
                            RUNNING HYBRID SEARCH · SEMANTIC + TSVECTOR
                          </span>
                        </motion.div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-[14.5px] leading-[1.6] text-white/90">
                            Your 2024 T4 from{" "}
                            <span className="font-medium text-white">
                              Acme Labs Inc.
                            </span>{" "}
                            reports{" "}
                            <span className="rounded-md bg-emerald-400/15 px-1.5 py-0.5 font-medium text-emerald-300">
                              $72,400.00
                            </span>{" "}
                            in employment income, with{" "}
                            <span className="rounded-md bg-indigo-400/15 px-1.5 py-0.5 font-medium text-indigo-300">
                              $12,840.56
                            </span>{" "}
                            federal tax withheld. Issued 28 Feb 2025.
                          </p>
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.4, duration: 0.7 }}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <CitationChip>
                              T4 – Emploi 2024 – $72,400.pdf
                            </CitationChip>
                            <CitationChip>
                              acme-labs — box 14, 22
                            </CitationChip>
                          </motion.div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function SidebarRow({
  icon,
  label,
  count,
  active = false,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  count?: string;
  active?: boolean;
  accent?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors ${
        active
          ? "bg-white/[0.06] text-white"
          : "text-white/55 hover:bg-white/[0.03] hover:text-white/85"
      }`}
    >
      <div className="flex items-center gap-2.5">
        <span
          className="text-white/70"
          style={accent ? { color: accent } : undefined}
        >
          {icon}
        </span>
        <span>{label}</span>
      </div>
      {count && (
        <span className="font-mono text-[10.5px] text-white/35">{count}</span>
      )}
    </div>
  );
}

function CitationChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-400/10 px-2.5 py-1 font-mono text-[10.5px] text-violet-200">
      <span className="h-1 w-1 rounded-full bg-violet-300" />
      {children}
    </span>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex items-center gap-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          animate={{ opacity: [0.2, 1, 0.2], y: [0, -2, 0] }}
          transition={{
            duration: 1.1,
            repeat: Infinity,
            delay: i * 0.15,
            ease: "easeInOut",
          }}
          className="inline-block h-1.5 w-1.5 rounded-full bg-white/60"
        />
      ))}
    </span>
  );
}

/* ============================================================================
 * TRUST STRIP
 * ============================================================================ */

function TrustStrip() {
  const sources = [
    { name: "Upload", icon: <Upload className="h-4 w-4" strokeWidth={1.25} /> },
    { name: "Camera", icon: <Camera className="h-4 w-4" strokeWidth={1.25} /> },
    { name: "Gmail", icon: <Mail className="h-4 w-4" strokeWidth={1.25} /> },
    { name: "Outlook", icon: <Mail className="h-4 w-4" strokeWidth={1.25} /> },
    { name: "Dropbox", icon: <Cloud className="h-4 w-4" strokeWidth={1.25} /> },
    {
      name: "OneDrive",
      icon: <Cloud className="h-4 w-4" strokeWidth={1.25} />,
    },
  ];
  return (
    <section className="relative z-10 px-4 pt-32 pb-16 md:px-8">
      <div className="mx-auto max-w-[1240px]">
        <motion.p
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-15%" }}
          variants={fadeUp}
          className="text-center font-mono text-[11px] tracking-wider-xs text-white/40"
        >
          EVERY SOURCE PAPERWORK ACTUALLY ARRIVES FROM
        </motion.p>
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-10%" }}
          variants={stagger}
          className="mt-8 flex flex-wrap items-center justify-center gap-2 sm:gap-3"
        >
          {sources.map((s) => (
            <motion.div
              key={s.name}
              variants={fadeUp}
              className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-[13px] text-white/75 backdrop-blur-sm"
            >
              <span className="text-white/55">{s.icon}</span>
              {s.name}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ============================================================================
 * SECTION: INGEST
 * ============================================================================ */

function IngestSection() {
  return (
    <FeatureSection
      id="ingest"
      eyebrow="01 · INGEST"
      title={
        <>
          Paperwork, from{" "}
          <span className="font-serif-accent italic text-white/85">
            wherever
          </span>{" "}
          it hides.
        </>
      }
      lead="Drag a PDF. Snap a receipt on your phone with real-time edge detection. Connect Gmail, Outlook, Dropbox and OneDrive — DocSavvy watches every inbox and folder you own, deduplicating every file it ingests by SHA-256."
      demo={<IngestDemo />}
      reverse={false}
    />
  );
}

function IngestDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4, once: false });
  const reduced = useReducedMotion();

  const sources = [
    { name: "Gmail", color: "#EA4335", icon: <Mail className="h-3.5 w-3.5" strokeWidth={1.25} /> },
    { name: "Dropbox", color: "#0061FF", icon: <Cloud className="h-3.5 w-3.5" strokeWidth={1.25} /> },
    { name: "Camera", color: "#A78BFA", icon: <Camera className="h-3.5 w-3.5" strokeWidth={1.25} /> },
    { name: "Upload", color: "#34D399", icon: <Upload className="h-3.5 w-3.5" strokeWidth={1.25} /> },
  ];

  return (
    <div ref={ref} className="relative">
      <div className="bezel">
        <div className="bezel-inner p-6 md:p-8">
          <div className="mb-5 flex items-center justify-between">
            <span className="font-mono text-[10.5px] tracking-wider-xs text-white/40">
              PROCESSING QUEUE · LIVE
            </span>
            <span className="flex items-center gap-1.5 font-mono text-[10.5px] tracking-wider-xs text-emerald-300/80">
              <span className="relative inline-flex h-1.5 w-1.5">
                <span className="absolute inset-0 rounded-full bg-emerald-400 opacity-60 [animation:pulseDot_1.8s_ease-in-out_infinite]" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-400" />
              </span>
              SYNCING
            </span>
          </div>

          <div className="relative grid grid-cols-12 gap-6 md:gap-10">
            <div className="col-span-12 flex flex-col gap-3 md:col-span-4">
              {sources.map((s, i) => (
                <motion.div
                  key={s.name}
                  initial={{ opacity: 0, x: -16 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.08, duration: 0.7, ease: EASE_OUT_EXPO }}
                  className="relative flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3"
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                    style={{
                      background: `linear-gradient(135deg, ${s.color}40, ${s.color}10)`,
                      border: `1px solid ${s.color}40`,
                    }}
                  >
                    <span style={{ color: s.color }}>{s.icon}</span>
                  </span>
                  <div className="flex-1">
                    <div className="text-[13px] text-white">{s.name}</div>
                    <div className="font-mono text-[10.5px] text-white/40">
                      {s.name === "Camera"
                        ? "multi-page · edges detected"
                        : s.name === "Upload"
                          ? "PDF / DOCX / JPG"
                          : "oauth · read-only"}
                    </div>
                  </div>
                  {inView && !reduced && (
                    <motion.span
                      animate={{ x: [0, 220], opacity: [0, 1, 0] }}
                      transition={{
                        duration: 2.4,
                        repeat: Infinity,
                        delay: i * 0.3,
                        ease: "easeInOut",
                      }}
                      className="pointer-events-none absolute right-2 top-1/2 h-1 w-1 -translate-y-1/2 rounded-full"
                      style={{ background: s.color, boxShadow: `0 0 12px ${s.color}` }}
                    />
                  )}
                </motion.div>
              ))}
            </div>

            {/* Center pipeline */}
            <div className="col-span-12 md:col-span-8">
              <div className="relative h-full rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.03] to-transparent p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-wider-xs text-white/45">
                    <Sparkles className="h-3 w-3 text-violet-300" strokeWidth={1.25} />
                    DOCLING → GPT-4O → PGVECTOR
                  </div>
                  <div className="font-mono text-[10.5px] text-white/30">
                    SHA-256 DEDUP · 3× RETRY
                  </div>
                </div>

                <div className="space-y-2.5">
                  <QueueRow
                    icon={<Receipt className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.25} />}
                    name="T4 – Acme Labs 2024.pdf"
                    stage="classify"
                    progress={0.62}
                    delay={0}
                    inView={inView}
                  />
                  <QueueRow
                    icon={<Landmark className="h-3.5 w-3.5 text-emerald-300" strokeWidth={1.25} />}
                    name="desjardins-mar-2025.pdf"
                    stage="embed"
                    progress={0.88}
                    delay={0.2}
                    inView={inView}
                  />
                  <QueueRow
                    icon={<FileText className="h-3.5 w-3.5 text-sky-300" strokeWidth={1.25} />}
                    name="hydroquebec-avril.pdf"
                    stage="extract"
                    progress={0.32}
                    delay={0.4}
                    inView={inView}
                  />
                  <QueueRow
                    icon={<Scale className="h-3.5 w-3.5 text-rose-300" strokeWidth={1.25} />}
                    name="bail-st-denis.pdf"
                    stage="done"
                    progress={1}
                    delay={0.6}
                    inView={inView}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function QueueRow({
  icon,
  name,
  stage,
  progress,
  delay,
  inView,
}: {
  icon: React.ReactNode;
  name: string;
  stage: "extract" | "classify" | "embed" | "done";
  progress: number;
  delay: number;
  inView: boolean;
}) {
  const stageLabel = {
    extract: "EXTRACTING",
    classify: "CLASSIFYING",
    embed: "EMBEDDING",
    done: "READY",
  }[stage];
  const stageColor = {
    extract: "#60A5FA",
    classify: "#A78BFA",
    embed: "#34D399",
    done: "#FFFFFF",
  }[stage];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.7, ease: EASE_OUT_EXPO }}
      className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/30 px-3 py-2.5"
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/5">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-mono text-[12px] text-white/85">
          {name}
        </div>
        <div className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-white/5">
          <motion.div
            initial={{ width: 0 }}
            animate={inView ? { width: `${progress * 100}%` } : {}}
            transition={{
              duration: stage === "done" ? 0.8 : 1.6,
              ease: EASE_OUT_EXPO,
              delay: delay + 0.2,
            }}
            className="h-full rounded-full"
            style={{ background: stageColor }}
          />
        </div>
      </div>
      <span
        className="font-mono text-[10px] tracking-wider-xs"
        style={{ color: stageColor }}
      >
        {stage === "done" ? (
          <span className="inline-flex items-center gap-1">
            <CircleCheck className="h-3 w-3" strokeWidth={1.5} />
            {stageLabel}
          </span>
        ) : (
          stageLabel
        )}
      </span>
    </motion.div>
  );
}

/* ============================================================================
 * SECTION: UNDERSTAND
 * ============================================================================ */

function UnderstandSection() {
  return (
    <FeatureSection
      id="understand"
      eyebrow="02 · UNDERSTAND"
      title={
        <>
          It reads{" "}
          <span className="font-serif-accent italic text-white/85">every</span>{" "}
          page. Every number. Every date.
        </>
      }
      lead="docling pulls the text out — even from blurry phone photos. Then GPT-4o-mini writes a human-readable title, classifies it into one of 13 categories, extracts the issuing organization, document date, every dollar amount and named entity — and stamps a confidence score so you know when to double-check."
      demo={<UnderstandDemo />}
      reverse
    />
  );
}

function UnderstandDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4, once: true });

  const fields = [
    {
      label: "TITLE",
      value: "T4 – Emploi 2024 – $72,400",
      tone: "white",
    },
    {
      label: "CATEGORY",
      value: "Tax",
      chip: { bg: "#FBBF2420", color: "#FBBF24" },
    },
    {
      label: "ISSUING ORG",
      value: "Acme Labs Inc.",
      tone: "white",
    },
    {
      label: "DOCUMENT DATE",
      value: "28 February 2025",
      tone: "white",
    },
    {
      label: "AMOUNTS",
      values: ["$72,400.00", "$12,840.56", "$2,890.15"],
    },
    {
      label: "ENTITIES",
      tags: ["Employer", "SIN", "Tax Year", "Box 14", "Box 22"],
    },
    {
      label: "CONFIDENCE",
      value: "98%",
      confidence: 0.98,
    },
  ];

  return (
    <div ref={ref} className="relative">
      <div className="bezel">
        <div className="bezel-inner overflow-hidden">
          <div className="grid grid-cols-12">
            {/* Mock document preview */}
            <div className="col-span-12 border-b border-white/5 bg-gradient-to-br from-white/[0.02] to-transparent p-6 md:col-span-5 md:border-b-0 md:border-r">
              <div className="relative mx-auto aspect-[1/1.25] w-full max-w-[260px] overflow-hidden rounded-lg bg-[#F6F4EE] text-[#111] shadow-[0_20px_60px_rgba(0,0,0,0.4)]">
                <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-[#E5E1D6] px-3 py-1.5 font-mono text-[8.5px] uppercase tracking-wider-xs text-black/70">
                  <span>Agence du revenu du Canada</span>
                  <span>T4 · 2024</span>
                </div>
                <div className="p-4 pt-7">
                  <div className="font-mono text-[9px] uppercase tracking-wider-xs text-black/50">
                    Feuillet / Slip
                  </div>
                  <div className="mt-1 h-2 w-3/4 rounded bg-black/80" />
                  <div className="mt-1.5 h-2 w-1/2 rounded bg-black/40" />

                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="flex flex-col gap-1 rounded bg-black/5 p-2">
                        <span className="font-mono text-[7px] uppercase text-black/45">
                          Box {14 + i}
                        </span>
                        <span className="h-1.5 w-3/4 rounded bg-black/60" />
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 h-1 w-full rounded bg-black/20" />
                  <div className="mt-1 h-1 w-5/6 rounded bg-black/10" />
                  <div className="mt-1 h-1 w-2/3 rounded bg-black/10" />
                </div>
                {inView && (
                  <motion.div
                    initial={{ y: "-20%", opacity: 0 }}
                    animate={{ y: "120%", opacity: [0, 1, 0] }}
                    transition={{
                      duration: 2.6,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="pointer-events-none absolute inset-x-0 h-16 bg-gradient-to-b from-violet-400/0 via-violet-400/30 to-violet-400/0"
                  />
                )}
              </div>

              <div className="mt-4 flex items-center justify-center gap-2 font-mono text-[10px] tracking-wider-xs text-white/45">
                <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
                DOCLING · OCR · 3.2S
              </div>
            </div>

            {/* Fields reveal */}
            <motion.div
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-10%" }}
              variants={{
                hidden: {},
                show: {
                  transition: { staggerChildren: 0.12, delayChildren: 0.1 },
                },
              }}
              className="col-span-12 flex flex-col gap-1 p-6 md:col-span-7 md:p-8"
            >
              <div className="mb-3 flex items-center gap-2 font-mono text-[10.5px] tracking-wider-xs text-white/40">
                <Sparkles className="h-3 w-3 text-violet-300" strokeWidth={1.25} />
                GPT-4O-MINI · STRUCTURED OUTPUT
              </div>

              {fields.map((f) => (
                <motion.div
                  key={f.label}
                  variants={{
                    hidden: { opacity: 0, y: 14, filter: "blur(8px)" },
                    show: {
                      opacity: 1,
                      y: 0,
                      filter: "blur(0px)",
                      transition: { duration: 0.7, ease: EASE_OUT_EXPO },
                    },
                  }}
                  className="grid grid-cols-[110px_1fr] items-center gap-3 border-b border-white/5 py-2.5 last:border-b-0"
                >
                  <span className="font-mono text-[10px] tracking-wider-xs text-white/40">
                    {f.label}
                  </span>
                  <div className="text-[13.5px] text-white/90">
                    {f.chip ? (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px]"
                        style={{ background: f.chip.bg, color: f.chip.color }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: f.chip.color }}
                        />
                        {f.value}
                      </span>
                    ) : f.tags ? (
                      <div className="flex flex-wrap gap-1.5">
                        {f.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[10.5px] text-white/75"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    ) : f.values ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {f.values.map((v) => (
                          <span
                            key={v}
                            className="rounded-md bg-emerald-400/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300"
                          >
                            {v}
                          </span>
                        ))}
                      </div>
                    ) : f.confidence !== undefined ? (
                      <div className="flex items-center gap-3">
                        <div className="relative h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
                          <motion.div
                            initial={{ width: 0 }}
                            whileInView={{ width: `${f.confidence * 100}%` }}
                            viewport={{ once: true }}
                            transition={{
                              duration: 1.2,
                              ease: EASE_OUT_EXPO,
                              delay: 1.2,
                            }}
                            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-300"
                          />
                        </div>
                        <span className="font-mono text-[12px] text-emerald-300">
                          {f.value}
                        </span>
                      </div>
                    ) : (
                      <span className="font-medium">{f.value}</span>
                    )}
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * SECTION: ORGANIZE
 * ============================================================================ */

function OrganizeSection() {
  return (
    <FeatureSection
      id="organize"
      eyebrow="03 · ORGANIZE"
      title={
        <>
          No folders.{" "}
          <span className="font-serif-accent italic text-white/85">No</span>{" "}
          renaming. Ever.
        </>
      }
      lead="Every document lands in one of 13 categories automatically — Tax, Banking, Legal, Medical, Real Estate, Insurance, Receipts, 6 more. Disagree with a call? Fix it in two taps. DocSavvy logs the correction and tunes itself for next time."
      demo={<OrganizeDemo />}
      reverse={false}
    />
  );
}

function OrganizeDemo() {
  const categories = [
    { name: "Tax", icon: <Receipt className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#FBBF24", target: true },
    { name: "Banking", icon: <Landmark className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#34D399" },
    { name: "Legal", icon: <Scale className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#F87171" },
    { name: "Medical", icon: <HeartPulse className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#60A5FA" },
    { name: "Employment", icon: <Briefcase className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#A78BFA" },
    { name: "Government", icon: <Building2 className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#94A3B8" },
    { name: "Insurance", icon: <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#22D3EE" },
    { name: "Real Estate", icon: <Building2 className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#F472B6" },
    { name: "Education", icon: <FileText className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#818CF8" },
    { name: "Receipts", icon: <Receipt className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#FB923C" },
    { name: "Invoices", icon: <FileText className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#38BDF8" },
    { name: "Contracts", icon: <Scale className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#A3E635" },
    { name: "Other", icon: <Folder className="h-3.5 w-3.5" strokeWidth={1.25} />, color: "#6D6D80" },
  ];

  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4, once: false });

  useEffect(() => {
    if (!inView) return;
    let t: ReturnType<typeof setTimeout>;
    const sequence = [3, 7, 10, 1, 0, 0, 0];
    let i = 0;
    const tick = () => {
      setActiveIdx(sequence[i]);
      i = (i + 1) % sequence.length;
      t = setTimeout(tick, i === sequence.length - 1 ? 1800 : 260);
    };
    tick();
    return () => clearTimeout(t);
  }, [inView]);

  return (
    <div ref={ref} className="bezel">
      <div className="bezel-inner p-6 md:p-8">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10.5px] tracking-wider-xs text-white/40">
            AUTO-ROUTER · LIVE
          </span>
          <span className="font-mono text-[10.5px] tracking-wider-xs text-white/30">
            13 CATEGORIES · 96% ACCURACY
          </span>
        </div>

        {/* Incoming file */}
        <div className="mt-6 mb-5 flex justify-center">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.9, ease: EASE_OUT_EXPO }}
            className="sweep inline-flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5"
          >
            <Receipt className="h-4 w-4 text-amber-300" strokeWidth={1.25} />
            <span className="font-mono text-[12px] text-white/90">
              T4 – Acme Labs 2024.pdf
            </span>
            <span className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/50">
              INCOMING
            </span>
          </motion.div>
        </div>

        {/* Routing lines */}
        <div className="relative mx-auto h-14 max-w-[720px]">
          <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
            {[0, 1, 2, 3, 4].map((i) => {
              const x = 15 + i * 17.5;
              return (
                <motion.path
                  key={i}
                  d={`M 50 0 Q ${x + (50 - x) * 0.5} 24 ${x} 56`}
                  stroke={i === 0 ? "#FBBF24" : "rgba(255,255,255,0.08)"}
                  strokeWidth={i === 0 ? 1.2 : 0.8}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                  pathLength={1}
                  initial={{ strokeDasharray: "1 1", strokeDashoffset: 1 }}
                  animate={{ strokeDashoffset: 0 }}
                  transition={{
                    duration: 1.6,
                    delay: 0.3 + i * 0.08,
                    ease: EASE_OUT_EXPO,
                  }}
                  style={{ strokeLinecap: "round" }}
                />
              );
            })}
          </svg>
        </div>

        {/* Category grid */}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-7">
          {categories.map((c, i) => {
            const active = activeIdx === i;
            const isTarget = i === 0;
            return (
              <motion.div
                key={c.name}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{
                  delay: i * 0.04,
                  duration: 0.6,
                  ease: EASE_OUT_EXPO,
                }}
                className={`flex flex-col items-start gap-2 rounded-xl border px-3 py-3 transition-colors duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  active
                    ? "border-white/40 bg-white/[0.08]"
                    : "border-white/10 bg-white/[0.02]"
                }`}
                style={
                  active
                    ? {
                        borderColor: `${c.color}99`,
                        background: `${c.color}15`,
                        boxShadow: `0 10px 40px -10px ${c.color}66`,
                      }
                    : undefined
                }
                animate={active ? { scale: isTarget ? 1.04 : 1.02 } : { scale: 1 }}
              >
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-md"
                  style={{
                    background: `${c.color}26`,
                    color: c.color,
                  }}
                >
                  {c.icon}
                </span>
                <span className="text-[12px] text-white/90">{c.name}</span>
                <span className="font-mono text-[9.5px] text-white/35">
                  {isTarget
                    ? "24 docs"
                    : i === 1
                      ? "31"
                      : i === 2
                        ? "18"
                        : i === 6
                          ? "12"
                          : "—"}
                </span>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * SECTION: RETRIEVE (Hybrid Search)
 * ============================================================================ */

function RetrieveSection() {
  return (
    <FeatureSection
      id="retrieve"
      eyebrow="04 · RETRIEVE"
      title={
        <>
          Ask like you would a{" "}
          <span className="font-serif-accent italic text-white/85">
            colleague
          </span>
          .
        </>
      }
      lead="Hybrid search fuses semantic embeddings (pgvector HNSW, 512-dim) with full-text tsvector search using Reciprocal Rank Fusion. Ask “income proof for 2023” and DocSavvy returns your T4s, pay stubs and employment letters — even when none of those words appear verbatim."
      demo={<RetrieveDemo />}
      reverse
    />
  );
}

function RetrieveDemo() {
  const semantic = [
    { name: "T4 – Emploi 2024 – $72,400", score: 0.94 },
    { name: "Pay Stub — Acme Labs Apr 2024", score: 0.89 },
    { name: "Letter of Employment — Acme 2023", score: 0.82 },
  ];
  const keyword = [
    { name: "T4 – Emploi 2024 – $72,400", score: 0.91 },
    { name: "NOA 2023 – Revenu Québec", score: 0.77 },
    { name: "RL-1 – Emploi 2023", score: 0.69 },
  ];
  const fused = [
    { name: "T4 – Emploi 2024 – $72,400", score: 1.00, cat: "Tax", color: "#FBBF24" },
    { name: "Pay Stub — Acme Labs Apr 2024", score: 0.78, cat: "Employment", color: "#A78BFA" },
    { name: "NOA 2023 – Revenu Québec", score: 0.63, cat: "Tax", color: "#FBBF24" },
  ];

  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.4, once: true });

  return (
    <div ref={ref} className="bezel">
      <div className="bezel-inner overflow-hidden">
        <div className="border-b border-white/5 bg-black/30 p-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5">
            <Search className="h-4 w-4 text-white/45" strokeWidth={1.25} />
            <span className="text-[13.5px] text-white/85">
              income proof for 2023
            </span>
            <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] tracking-wider-xs text-white/35">
              <span className="h-1 w-1 rounded-full bg-violet-400" /> 38MS
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <FilterChip label="Tax" color="#FBBF24" />
            <FilterChip label="2023" color="#A78BFA" />
            <FilterChip label="Income" color="#34D399" />
            <span className="font-mono text-[10px] text-white/30">
              · suggested from query
            </span>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-0">
          {/* Semantic column */}
          <div className="col-span-12 border-b border-white/5 p-5 md:col-span-4 md:border-b-0 md:border-r">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10.5px] tracking-wider-xs text-indigo-300">
                SEMANTIC · pgvector
              </span>
              <span className="font-mono text-[10px] text-white/30">HNSW</span>
            </div>
            <div className="space-y-2">
              {semantic.map((r, i) => (
                <ResultRow
                  key={r.name}
                  name={r.name}
                  score={r.score}
                  rank={i + 1}
                  color="#818CF8"
                  inView={inView}
                  delay={i * 0.1}
                />
              ))}
            </div>
          </div>

          {/* Keyword column */}
          <div className="col-span-12 border-b border-white/5 p-5 md:col-span-4 md:border-b-0 md:border-r">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10.5px] tracking-wider-xs text-emerald-300">
                KEYWORD · tsvector
              </span>
              <span className="font-mono text-[10px] text-white/30">BM25</span>
            </div>
            <div className="space-y-2">
              {keyword.map((r, i) => (
                <ResultRow
                  key={r.name}
                  name={r.name}
                  score={r.score}
                  rank={i + 1}
                  color="#34D399"
                  inView={inView}
                  delay={i * 0.1 + 0.25}
                />
              ))}
            </div>
          </div>

          {/* Fused column */}
          <div className="col-span-12 p-5 md:col-span-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10.5px] tracking-wider-xs text-white">
                FUSED · RRF
              </span>
              <span className="font-mono text-[10px] text-white/30">k=60</span>
            </div>
            <div className="space-y-2">
              {fused.map((r, i) => (
                <motion.div
                  key={r.name}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{
                    duration: 0.7,
                    ease: EASE_OUT_EXPO,
                    delay: i * 0.1 + 0.6,
                  }}
                  className={`relative flex items-start gap-3 rounded-xl border px-3 py-2.5 ${
                    i === 0
                      ? "border-white/25 bg-white/[0.06]"
                      : "border-white/10 bg-white/[0.02]"
                  }`}
                >
                  <span
                    className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md font-mono text-[10px] font-medium"
                    style={{
                      background: `${r.color}26`,
                      color: r.color,
                    }}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] text-white/90">
                      {r.name}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className="rounded px-1.5 py-0.5 font-mono text-[9.5px]"
                        style={{
                          background: `${r.color}20`,
                          color: r.color,
                        }}
                      >
                        {r.cat}
                      </span>
                      <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/5">
                        <motion.div
                          initial={{ width: 0 }}
                          whileInView={{ width: `${r.score * 100}%` }}
                          viewport={{ once: true }}
                          transition={{
                            duration: 1.2,
                            ease: EASE_OUT_EXPO,
                            delay: i * 0.1 + 0.9,
                          }}
                          className="h-full rounded-full"
                          style={{ background: r.color }}
                        />
                      </div>
                      <span className="font-mono text-[9.5px] text-white/40">
                        {r.score.toFixed(2)}
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>

        {/* Snippet preview */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: EASE_OUT_EXPO, delay: 1.1 }}
          className="border-t border-white/5 bg-gradient-to-b from-white/[0.02] to-transparent p-5 md:p-6"
        >
          <div className="mb-2 flex items-center gap-2 font-mono text-[10.5px] tracking-wider-xs text-white/40">
            <Sparkles className="h-3 w-3 text-violet-300" strokeWidth={1.25} />
            CONTEXT SNIPPET · T4 – EMPLOI 2024 – $72,400.PDF
          </div>
          <p className="text-[13px] leading-[1.6] text-white/75">
            “Revenus d'emploi (case 14){" "}
            <mark className="rounded bg-emerald-400/20 px-1 text-emerald-200">
              $72,400.00
            </mark>{" "}
            · Impôt fédéral retenu{" "}
            <mark className="rounded bg-indigo-400/20 px-1 text-indigo-200">
              $12,840.56
            </mark>{" "}
            · Employeur <mark className="rounded bg-amber-400/20 px-1 text-amber-200">Acme Labs Inc.</mark>{" "}
            · Année d'imposition 2024.”
          </p>
        </motion.div>
      </div>
    </div>
  );
}

function ResultRow({
  name,
  score,
  rank,
  color,
  inView,
  delay,
}: {
  name: string;
  score: number;
  rank: number;
  color: string;
  inView: boolean;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.7, ease: EASE_OUT_EXPO, delay }}
      className="flex items-start gap-2 rounded-lg border border-white/5 bg-white/[0.01] px-2.5 py-2"
    >
      <span
        className="mt-0.5 font-mono text-[10px]"
        style={{ color }}
      >
        #{rank}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] text-white/85">{name}</div>
        <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/5">
          <motion.div
            initial={{ width: 0 }}
            animate={inView ? { width: `${score * 100}%` } : {}}
            transition={{
              duration: 1.1,
              ease: EASE_OUT_EXPO,
              delay: delay + 0.2,
            }}
            className="h-full rounded-full"
            style={{ background: color }}
          />
        </div>
      </div>
      <span className="font-mono text-[9.5px] text-white/30">
        {score.toFixed(2)}
      </span>
    </motion.div>
  );
}

function FilterChip({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10.5px]"
      style={{
        borderColor: `${color}66`,
        background: `${color}14`,
        color,
      }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

/* ============================================================================
 * BILINGUAL STRIP
 * ============================================================================ */

function BilingualStrip() {
  return (
    <section className="relative z-10 px-4 py-28 md:px-8 md:py-40">
      <div className="mx-auto max-w-[1240px]">
        <motion.div
          initial={{ opacity: 0, y: 40, filter: "blur(10px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: true, margin: "-10%" }}
          transition={{ duration: 1, ease: EASE_OUT_EXPO }}
          className="bezel"
        >
          <div className="bezel-inner px-6 py-14 md:px-16 md:py-20">
            <div className="grid grid-cols-12 items-center gap-8">
              <div className="col-span-12 md:col-span-7">
                <span className="font-mono text-[10.5px] tracking-wider-xs text-violet-300">
                  BUILT BILINGUAL
                </span>
                <h3
                  className="mt-4 font-normal leading-[1.05] tracking-[-0.035em]"
                  style={{ fontSize: "clamp(2rem, 4.4vw, 3.5rem)" }}
                >
                  <span className="font-serif-accent italic text-white/85">
                    Parle
                  </span>{" "}
                  français.
                </h3>
                <p className="mt-5 max-w-[520px] text-[16px] leading-[1.6] text-white/60">
                  Fluent in T4s, RL-1s, NOAs, RAMQ and every form Revenu Québec
                  has ever printed. The classification prompt is tuned for
                  bilingual documents — English output for English queries,
                  French pour les requêtes en français.
                </p>
              </div>
              <div className="col-span-12 md:col-span-5">
                <div className="flex flex-wrap gap-2">
                  {[
                    "T4",
                    "T1 Générale",
                    "RL-1",
                    "NOA",
                    "RAMQ",
                    "Hydro-Québec",
                    "SAAQ",
                    "Revenu Québec",
                    "CNESST",
                    "RRQ",
                  ].map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[11px] text-white/75"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ============================================================================
 * PRICING
 * ============================================================================ */

type Tier = {
  name: string;
  price: string;
  cadence?: string;
  tagline: string;
  cta: string;
  style: "primary" | "ghost";
  highlight?: boolean;
  badge?: string;
  features: string[];
  color: string;
};

function Pricing() {
  const tiers: Tier[] = [
    {
      name: "Starter",
      price: "$0",
      cadence: "forever",
      tagline: "For one person, one messy drawer.",
      cta: "Start free",
      style: "ghost",
      features: [
        "100 documents",
        "Unlimited AI chat",
        "Camera scan + upload",
        "Gmail + Dropbox sources",
        "Hybrid search",
      ],
      color: "#94A3B8",
    },
    {
      name: "Pro",
      price: "$9",
      cadence: "/month",
      tagline: "For anyone drowning in paperwork.",
      cta: "Upgrade to Pro",
      style: "primary",
      highlight: true,
      badge: "MOST PICKED",
      features: [
        "Unlimited documents",
        "All 6 integrations · Outlook + OneDrive",
        "Priority processing queue",
        "Tax prep export (CSV + PDF)",
        "Smart reminders for renewals",
      ],
      color: "#A78BFA",
    },
    {
      name: "Household",
      price: "$19",
      cadence: "/month",
      tagline: "One vault for the whole family.",
      cta: "Start 14-day trial",
      style: "ghost",
      features: [
        "Everything in Pro",
        "Up to 4 members",
        "Owner / Member / Viewer roles",
        "Shared audit log",
        "Data export + backup",
      ],
      color: "#22D3EE",
    },
  ];

  return (
    <section id="pricing" className="relative z-10 px-4 py-28 md:px-8 md:py-44">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto mb-16 max-w-[820px] text-center">
          <motion.div
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, margin: "-10%" }}
            variants={stagger}
          >
            <motion.div variants={fadeUp}>
              <EyebrowPill>PRICING</EyebrowPill>
            </motion.div>
            <motion.h2
              variants={fadeUp}
              className="mt-6 font-normal leading-[1.03] tracking-[-0.035em]"
              style={{ fontSize: "clamp(2.25rem, 4.6vw, 3.75rem)" }}
            >
              One library. Every document you'll{" "}
              <span className="font-serif-accent italic text-white/85">
                ever
              </span>{" "}
              need.
            </motion.h2>
            <motion.p
              variants={fadeUp}
              className="mt-5 text-[16px] leading-[1.6] text-white/55"
            >
              Start free. Upgrade the day your pile outgrows it. Cancel
              anytime.
            </motion.p>
          </motion.div>
        </div>

        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-10%" }}
          variants={stagger}
          className="grid grid-cols-1 gap-5 md:grid-cols-3"
        >
          {tiers.map((tier) => (
            <motion.article
              key={tier.name}
              variants={fadeUp}
              whileHover={{ y: -4 }}
              transition={{ duration: 0.5, ease: EASE_IO }}
              className={`relative ${tier.highlight ? "md:-translate-y-2" : ""}`}
            >
              <div
                className={`bezel ${
                  tier.highlight ? "ring-1 ring-violet-400/30" : ""
                }`}
                style={
                  tier.highlight
                    ? {
                        background:
                          "linear-gradient(180deg, rgba(139,92,246,.18), rgba(139,92,246,0.02))",
                      }
                    : undefined
                }
              >
                <div className="bezel-inner flex h-full flex-col gap-5 p-7 md:p-8">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[14px] font-medium"
                      style={{ color: tier.color }}
                    >
                      {tier.name}
                    </span>
                    {tier.highlight && (
                      <span className="rounded-full border border-violet-400/40 bg-violet-400/15 px-2.5 py-1 font-mono text-[9.5px] tracking-wider-xs text-violet-200">
                        {tier.badge}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex items-end gap-1.5">
                      <span
                        className="font-normal leading-none tracking-[-0.045em]"
                        style={{ fontSize: "clamp(2.5rem, 4vw, 3rem)" }}
                      >
                        {tier.price}
                      </span>
                      {tier.cadence && (
                        <span className="mb-1.5 text-[13px] text-white/50">
                          {tier.cadence}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-[13px] text-white/55">
                      {tier.tagline}
                    </p>
                  </div>
                  {tier.style === "primary" ? (
                    <CtaPrimary to="/auth/login" label={tier.cta} size="md" />
                  ) : (
                    <Link
                      to="/auth/login"
                      className="group inline-flex items-center justify-between gap-2 rounded-full border border-white/15 bg-white/[0.03] px-5 py-3 text-[13.5px] font-medium text-white transition-colors hover:bg-white/[0.07]"
                    >
                      {tier.cta}
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
                        <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                      </span>
                    </Link>
                  )}
                  <ul className="flex flex-col gap-2.5 pt-1">
                    {tier.features.map((f) => (
                      <li
                        key={f}
                        className="flex items-start gap-2.5 text-[13.5px] text-white/80"
                      >
                        <Check
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.75}
                          style={{ color: tier.color }}
                        />
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.article>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ============================================================================
 * FINAL CTA
 * ============================================================================ */

function FinalCta() {
  return (
    <section className="relative z-10 overflow-hidden px-4 py-28 md:px-8 md:py-44">
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(120,91,255,.35) 0%, rgba(5,5,10,0) 60%)",
        }}
      />
      <div className="mx-auto flex max-w-[1040px] flex-col items-center text-center">
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-10%" }}
          variants={stagger}
          className="flex flex-col items-center"
        >
          <motion.div variants={fadeUp}>
            <EyebrowPill>
              <span className="pulse-dot relative block h-1.5 w-1.5 rounded-full bg-violet-300 text-violet-300" />
              READY WHEN YOU ARE
            </EyebrowPill>
          </motion.div>
          <motion.h2
            variants={fadeUp}
            className="mt-7 font-normal leading-[1.02] tracking-[-0.045em]"
            style={{ fontSize: "clamp(2.75rem, 7vw, 6.5rem)" }}
          >
            Stop searching.{" "}
            <span className="font-serif-accent italic text-white/85">
              Start
            </span>{" "}
            asking.
          </motion.h2>
          <motion.p
            variants={fadeUp}
            className="mt-6 max-w-[600px] text-[16.5px] leading-[1.6] text-white/60"
          >
            Three minutes to your first answer. No credit card. Free forever up
            to 100 documents.
          </motion.p>
          <motion.div
            variants={fadeUp}
            className="mt-10 flex flex-col items-center gap-3 sm:flex-row"
          >
            <CtaPrimary
              to="/auth/login"
              label="Start organizing — free"
              size="lg"
            />
            <a
              href="mailto:sales@docsavvy.app"
              className="group inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.04] px-6 py-4 text-[15px] font-medium text-white transition-colors hover:bg-white/[0.08]"
            >
              Book a 15-min walkthrough
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5">
                <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
              </span>
            </a>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

/* ============================================================================
 * FOOTER
 * ============================================================================ */

function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/5 px-4 pb-10 pt-20 md:px-8">
      <div className="mx-auto max-w-[1240px]">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-5">
          <div className="col-span-2 flex max-w-[300px] flex-col gap-5">
            <Link to="/" className="flex items-center gap-2">
              <LogoMark className="h-6 w-6" />
              <span className="text-[15px] font-medium">DocSavvy</span>
            </Link>
            <p className="text-[13px] leading-[1.6] text-white/45">
              The AI vault for the paper life of one person, one couple or one
              family. Built in Québec.
            </p>
            <div className="flex items-center gap-2.5">
              <SocialIcon label="X">
                <BrandX />
              </SocialIcon>
              <SocialIcon label="GitHub">
                <BrandGithub />
              </SocialIcon>
              <SocialIcon label="LinkedIn">
                <BrandLinkedin />
              </SocialIcon>
            </div>
          </div>
          <FooterCol
            heading="Product"
            items={["How it works", "Search", "Pricing", "Changelog"]}
          />
          <FooterCol
            heading="Use cases"
            items={[
              "Tax prep",
              "Receipts & expenses",
              "Medical records",
              "Household vault",
            ]}
          />
          <FooterCol
            heading="Company"
            items={["About", "Press kit", "Careers", "Contact"]}
          />
        </div>
        <div className="mt-14 h-px w-full bg-white/5" />
        <div className="mt-6 flex flex-col items-start justify-between gap-3 md:flex-row md:items-center">
          <span className="font-mono text-[11px] text-white/35">
            © 2026 DocSavvy, Inc. · Fait à Montréal
          </span>
          <div className="flex items-center gap-3">
            <span className="relative inline-flex h-2 w-2">
              <span className="absolute inset-0 rounded-full bg-emerald-400 opacity-60 [animation:pulseDot_1.8s_ease-in-out_infinite]" />
              <span className="relative h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="font-mono text-[11px] text-white/60">
              All systems nominal
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ============================================================================
 * SHARED PRIMITIVES
 * ============================================================================ */

function EyebrowPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-wider-xs text-white/75">
      {children}
    </span>
  );
}

function CtaPrimary({
  to,
  label,
  size = "md",
}: {
  to: string;
  label: string;
  size?: "md" | "lg";
}) {
  const sizing =
    size === "lg"
      ? "pl-7 pr-2 py-3 text-[15.5px]"
      : "pl-6 pr-1.5 py-3 text-[14px]";
  const circleSize = size === "lg" ? "h-8 w-8" : "h-7 w-7";

  return (
    <Link
      to={to}
      className={`group relative inline-flex items-center gap-2 rounded-full bg-white font-medium text-[#050505] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] ${sizing}`}
      style={{
        boxShadow:
          "0 12px 40px -8px rgba(139,92,246,.4), inset 0 1px 0 rgba(255,255,255,0.6)",
      }}
    >
      {label}
      <span
        className={`flex items-center justify-center rounded-full bg-black/5 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:translate-x-0.5 group-hover:-translate-y-[1px] ${circleSize}`}
      >
        <ArrowUpRight
          className="h-3.5 w-3.5 text-[#050505] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:scale-110"
          strokeWidth={2}
        />
      </span>
    </Link>
  );
}

function FeatureSection({
  id,
  eyebrow,
  title,
  lead,
  demo,
  reverse,
}: {
  id: string;
  eyebrow: string;
  title: React.ReactNode;
  lead: string;
  demo: React.ReactNode;
  reverse: boolean;
}) {
  return (
    <section id={id} className="relative z-10 px-4 py-28 md:px-8 md:py-40">
      <div className="mx-auto max-w-[1240px]">
        <motion.div
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-12%" }}
          variants={stagger}
          className="grid grid-cols-12 items-start gap-10 md:gap-16"
        >
          <div
            className={`col-span-12 md:col-span-5 ${reverse ? "md:order-2" : ""}`}
          >
            <div className="md:sticky md:top-32 flex flex-col gap-5">
              <motion.div variants={fadeUp}>
                <EyebrowPill>{eyebrow}</EyebrowPill>
              </motion.div>
              <motion.h2
                variants={fadeUp}
                className="font-normal leading-[1.02] tracking-[-0.035em]"
                style={{ fontSize: "clamp(2.25rem, 4.4vw, 3.75rem)" }}
              >
                {title}
              </motion.h2>
              <motion.p
                variants={fadeUp}
                className="max-w-[440px] text-[16px] leading-[1.65] text-white/60"
              >
                {lead}
              </motion.p>
            </div>
          </div>
          <motion.div
            variants={fadeUp}
            className={`col-span-12 md:col-span-7 ${reverse ? "md:order-1" : ""}`}
          >
            {demo}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

function FooterCol({ heading, items }: { heading: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-3.5">
      <span className="text-[13px] font-medium">{heading}</span>
      {items.map((i) => (
        <a
          key={i}
          href="#"
          className="text-[13px] text-white/45 transition-colors hover:text-white/80"
        >
          {i}
        </a>
      ))}
    </div>
  );
}

function SocialIcon({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <a
      href="#"
      aria-label={label}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-white/70 transition-colors hover:bg-white/[0.07] hover:text-white"
    >
      {children}
    </a>
  );
}

function BrandX() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M18.244 2H21l-6.52 7.451L22 22h-6.07l-4.76-6.23L5.7 22H3l7.02-8.02L2 2h6.19l4.29 5.67L18.244 2Zm-1.07 18h1.68L7.07 4h-1.8l11.904 16Z" />
    </svg>
  );
}

function BrandGithub() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 .5C5.648.5.5 5.648.5 12c0 5.08 3.292 9.386 7.862 10.904.575.105.787-.25.787-.555 0-.274-.01-1-.016-1.963-3.197.695-3.873-1.54-3.873-1.54-.523-1.33-1.278-1.684-1.278-1.684-1.044-.714.08-.7.08-.7 1.155.08 1.762 1.186 1.762 1.186 1.026 1.758 2.692 1.25 3.35.957.103-.745.402-1.25.73-1.538-2.553-.29-5.238-1.277-5.238-5.686 0-1.256.448-2.284 1.184-3.089-.118-.29-.513-1.46.112-3.046 0 0 .966-.31 3.166 1.18a10.96 10.96 0 0 1 2.884-.388c.978.004 1.963.132 2.884.388 2.198-1.49 3.163-1.18 3.163-1.18.628 1.586.233 2.756.115 3.046.737.805 1.183 1.833 1.183 3.089 0 4.42-2.69 5.392-5.253 5.678.413.356.78 1.057.78 2.132 0 1.54-.014 2.78-.014 3.16 0 .307.208.666.793.553C20.214 21.383 23.5 17.08 23.5 12 23.5 5.648 18.352.5 12 .5Z" />
    </svg>
  );
}

function BrandLinkedin() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M20.452 20.452h-3.554V14.88c0-1.329-.025-3.04-1.853-3.04-1.855 0-2.138 1.447-2.138 2.942v5.67H9.353V9h3.414v1.561h.049c.476-.9 1.637-1.85 3.37-1.85 3.604 0 4.268 2.37 4.268 5.455v6.286ZM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125ZM7.119 20.452H3.555V9h3.564v11.452ZM22.225 0H1.771C.792 0 0 .774 0 1.728v20.544C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.272V1.728C24 .774 23.2 0 22.222 0h.003Z" />
    </svg>
  );
}
