import { useEffect } from "react";
import { Link, redirect } from "react-router";
import {
  MessageCircle,
  User,
  ShieldCheck,
  Scan,
  Files,
  Check,
  Play,
  ArrowRight,
  Share2,
  Upload,
  FileText,
  Receipt,
  Folder,
  Sparkles,
  Stethoscope,
  ChevronLeft,
  ChevronRight,
  Quote,
} from "lucide-react";
import { createSupabaseClient } from "~/services/supabase.server";
import type { Route } from "./+types/home";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap",
  },
];

export function meta() {
  return [
    { title: "DocSavvy — Documents that think for you." },
    {
      name: "description",
      content:
        "The AI workspace for every PDF, receipt, contract and note you own. Drop a file, ask anything, get answers with source pins.",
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

const MARQUEE_LOGOS = [
  "Notion",
  "Figma",
  "Linear",
  "Vercel",
  "Stripe",
  "Framer",
  "Supabase",
  "Arc",
  "Raycast",
  "Cursor",
];

const PRO_FEATURES = [
  "Unlimited documents",
  "GPT-5 + Claude Opus models",
  "Shared workspaces (5 seats)",
  "Export to QBO / Xero / Notion",
  "Priority support",
];

const STARTER_FEATURES = [
  "100 documents",
  "Unlimited AI chat",
  "OCR + auto-sort",
  "Web + mobile",
];

const ENTERPRISE_FEATURES = [
  "SAML SSO + SCIM",
  "EU / US data residency",
  "Audit logs + retention",
  "Dedicated CSM",
];

export default function Home() {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "-6% 0px -4% 0px", threshold: 0.08 }
    );
    els.forEach((el) => io.observe(el));

    const mock = document.getElementById("v3-mock");
    const glowA = document.getElementById("v3-glow-a");
    const glowB = document.getElementById("v3-glow-b");
    const statement = document.getElementById("v3-statement");
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (mock) {
          const rise = Math.min(y * 0.12, 80);
          const scale = Math.min(1 + y * 0.00015, 1.04);
          mock.style.transform = `translate3d(0, ${-rise}px, 0) scale(${scale})`;
        }
        if (glowA) glowA.style.transform = `translate3d(${y * 0.05}px, ${-y * 0.04}px, 0)`;
        if (glowB) glowB.style.transform = `translate3d(${-y * 0.07}px, ${y * 0.03}px, 0)`;
        if (statement) {
          const rect = statement.getBoundingClientRect();
          const vh = window.innerHeight;
          const progress = Math.min(
            Math.max((vh - rect.top) / (vh + rect.height * 0.6), 0),
            1
          );
          statement.style.setProperty("--scrub", String(progress));
        }
        raf = 0;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <main
      className="overflow-x-hidden w-full max-w-full bg-[#05050A] text-white antialiased"
      style={{
        fontFamily:
          '"Outfit", ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
      }}
    >
      <style>{`
        [data-reveal] { opacity: 0; transform: translateY(32px); transition: opacity 1.1s cubic-bezier(.2,.7,.2,1), transform 1.1s cubic-bezier(.2,.7,.2,1); will-change: opacity, transform; }
        [data-reveal].is-in { opacity: 1; transform: translateY(0); }
        [data-reveal][data-delay="1"] { transition-delay: 80ms; }
        [data-reveal][data-delay="2"] { transition-delay: 160ms; }
        [data-reveal][data-delay="3"] { transition-delay: 240ms; }
        [data-reveal][data-delay="4"] { transition-delay: 320ms; }
        [data-reveal][data-delay="5"] { transition-delay: 400ms; }
        [data-reveal][data-delay="6"] { transition-delay: 480ms; }

        @keyframes v3-marquee { from { transform: translate3d(0,0,0); } to { transform: translate3d(-50%,0,0); } }
        .v3-marquee-track { animation: v3-marquee 38s linear infinite; }

        @keyframes v3-pulse { 0%, 100% { opacity: 1; transform: scale(1);} 50% { opacity: .55; transform: scale(1.5);} }
        .v3-pulse { animation: v3-pulse 1.8s ease-in-out infinite; }

        @keyframes v3-type {
          0%   { width: 0; }
          45%  { width: 100%; }
          55%  { width: 100%; }
          100% { width: 0; }
        }
        @keyframes v3-blink { 0%, 49% { opacity: 1 } 50%, 100% { opacity: 0 } }
        .v3-caret::after { content: ""; display: inline-block; width: 7px; height: 1em; margin-left: 3px; background: #A78BFA; vertical-align: text-bottom; animation: v3-blink 1s steps(1) infinite; }

        .v3-mono { font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }

        .v3-glass { background: rgba(12,12,20,.58); backdrop-filter: blur(18px) saturate(160%); -webkit-backdrop-filter: blur(18px) saturate(160%); }

        .v3-gradient-text { background: linear-gradient(110deg, #FFFFFF 0%, #C9C9D6 45%, #A78BFA 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }

        .v3-noise { background-image: radial-gradient(rgba(255,255,255,.04) 1px, transparent 1px); background-size: 3px 3px; }

        .v3-card { transition: transform .7s cubic-bezier(.2,.7,.2,1), border-color .4s, box-shadow .4s; }
        .v3-card:hover { transform: translateY(-4px); border-color: rgba(167,139,250,.35); box-shadow: 0 20px 60px -20px rgba(167,139,250,.35); }

        .v3-scrub [data-word] {
          opacity: calc(0.12 + var(--scrub) * 1);
          transition: opacity .3s linear;
        }

        @media (prefers-reduced-motion: reduce) {
          [data-reveal] { opacity: 1; transform: none; transition: none; }
          .v3-marquee-track, .v3-pulse { animation: none; }
        }
      `}</style>

      {/* Ambient fixed background */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div
          id="v3-glow-a"
          className="absolute -top-40 left-1/3 w-[860px] h-[560px] rounded-full blur-[120px] opacity-70"
          style={{
            background:
              "radial-gradient(closest-side, rgba(99,102,241,.55), rgba(99,102,241,0))",
          }}
        />
        <div
          id="v3-glow-b"
          className="absolute top-[42%] -left-40 w-[660px] h-[540px] rounded-full blur-[120px] opacity-60"
          style={{
            background:
              "radial-gradient(closest-side, rgba(167,139,250,.45), rgba(167,139,250,0))",
          }}
        />
        <div
          className="absolute top-[72%] -right-24 w-[560px] h-[440px] rounded-full blur-[120px] opacity-50"
          style={{
            background:
              "radial-gradient(closest-side, rgba(34,211,238,.35), rgba(34,211,238,0))",
          }}
        />
        <div className="absolute inset-0 v3-noise opacity-40" />
      </div>

      {/* ================== NAV ================== */}
      <nav className="fixed top-5 left-1/2 -translate-x-1/2 z-50 v3-glass border border-white/10 rounded-full pl-6 pr-1.5 py-1.5 flex items-center gap-2 md:gap-8 shadow-[0_10px_40px_rgba(0,0,0,.6)]">
        <Link to="/" className="flex items-center gap-2.5 pr-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6366F1] to-[#A78BFA] shadow-[0_0_20px_rgba(167,139,250,.5)]" />
          <span className="text-[15px] font-semibold tracking-tight">
            DocSavvy
          </span>
        </Link>
        <div className="hidden md:flex items-center gap-7 text-[14px] text-[#C9C9D6]">
          <a href="#product" className="hover:text-white transition-colors">
            Product
          </a>
          <a href="#workflow" className="hover:text-white transition-colors">
            How it works
          </a>
          <a href="#pricing" className="hover:text-white transition-colors">
            Pricing
          </a>
          <a href="#testimonial" className="hover:text-white transition-colors">
            Customers
          </a>
        </div>
        <Link
          to="/auth/login"
          className="bg-white text-[#05050A] text-[13.5px] font-semibold rounded-full px-5 py-2.5 hover:bg-white/90 transition-colors"
        >
          Start free
        </Link>
      </nav>

      {/* ================== HERO ================== */}
      <section className="relative z-10 pt-40 md:pt-52 pb-32 md:pb-40 px-6">
        <div className="mx-auto max-w-[1280px] flex flex-col items-center text-center">
          <div
            data-reveal
            className="inline-flex items-center gap-2.5 rounded-full bg-white/5 border border-white/15 px-4 py-1.5 v3-mono text-[11.5px] tracking-[.12em] text-[#E6E6F0]"
          >
            <span className="relative flex w-1.5 h-1.5">
              <span className="absolute inset-0 rounded-full bg-[#A78BFA] v3-pulse" />
              <span className="relative rounded-full w-1.5 h-1.5 bg-[#A78BFA]" />
            </span>
            NEW · AI CHAT v2 WITH CITATION PINS
          </div>

          <h1
            data-reveal
            data-delay="1"
            className="mt-7 max-w-[1100px] font-semibold tracking-[-0.04em] leading-[1.02] v3-gradient-text"
            style={{ fontSize: "clamp(3rem, 6.4vw, 6rem)" }}
          >
            Documents that think
            <br />
            for you.
          </h1>

          <p
            data-reveal
            data-delay="2"
            className="mt-7 max-w-[680px] text-[17px] md:text-[19px] leading-[1.55] text-[#A8A8BA]"
          >
            The AI workspace for every PDF, receipt, contract and note you own.
            Drop a file, ask anything, get answers with source pins.
          </p>

          <div
            data-reveal
            data-delay="3"
            className="mt-10 flex flex-col sm:flex-row items-center gap-3.5"
          >
            <Link
              to="/auth/login"
              className="group relative inline-flex items-center gap-2 bg-white text-[#05050A] text-[15px] font-semibold rounded-full px-7 py-4 shadow-[0_12px_40px_rgba(167,139,250,.45)] hover:shadow-[0_18px_60px_rgba(167,139,250,.6)] transition-shadow"
            >
              Start free — no card
              <ArrowRight
                className="w-4 h-4 transition-transform group-hover:translate-x-1"
                strokeWidth={2.5}
              />
            </Link>
            <a
              href="#product"
              className="inline-flex items-center gap-2.5 bg-white/5 border border-white/20 text-white text-[15px] font-medium rounded-full px-6 py-4 hover:bg-white/10 transition-colors"
            >
              <Play className="w-4 h-4" fill="currentColor" strokeWidth={0} />
              Watch the 90-sec demo
            </a>
          </div>

          <p
            data-reveal
            data-delay="4"
            className="mt-6 v3-mono text-[11px] tracking-[.18em] text-[#6D6D80] uppercase"
          >
            Free forever up to 100 docs · SOC 2 Type II · EU + US regions
          </p>

          {/* Mock product */}
          <div
            id="v3-mock"
            data-reveal
            data-delay="5"
            className="mt-20 md:mt-24 w-full max-w-[1160px] rounded-[22px] border border-white/10 bg-[#0C0C14] shadow-[0_40px_120px_rgba(0,0,0,.7)] overflow-hidden will-change-transform"
          >
            <div className="flex items-center gap-2.5 px-4 h-10 bg-[#0F0F18] border-b border-white/5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#FEBC2E]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#28C840]" />
              <div className="mx-auto v3-mono text-[11px] text-[#9A9AAD] bg-[#17171F] rounded-md px-3 py-1">
                docsavvy.app / workspace / ask
              </div>
            </div>
            <div className="flex min-h-[360px]">
              <aside className="hidden md:flex flex-col gap-1.5 w-[240px] border-r border-white/5 bg-[#0A0A12] p-4">
                <span className="v3-mono text-[10px] tracking-[.18em] text-[#6D6D80] px-2 mb-1.5">
                  WORKSPACE
                </span>
                <SidebarItem
                  icon={<MessageCircle className="w-3.5 h-3.5" />}
                  label="Ask anything"
                  active
                />
                <SidebarItem
                  icon={<Folder className="w-3.5 h-3.5" />}
                  label="All documents"
                />
                <SidebarItem
                  icon={<Receipt className="w-3.5 h-3.5" />}
                  label="Receipts"
                />
                <SidebarItem
                  icon={<FileText className="w-3.5 h-3.5" />}
                  label="Contracts"
                />
                <SidebarItem
                  icon={<Stethoscope className="w-3.5 h-3.5" />}
                  label="Medical"
                />
              </aside>
              <div className="flex-1 p-6 md:p-8 flex flex-col gap-3.5">
                <h3 className="text-[19px] font-semibold">
                  Ask anything about your documents
                </h3>
                <div className="rounded-xl border border-white/10 bg-[#12121C] px-4 py-3 flex items-center gap-2.5">
                  <User className="w-4 h-4 text-[#A78BFA]" />
                  <span className="text-[13.5px] text-[#E6E6F0]">
                    What did I spend on travel in Q1 and which receipts are
                    missing GST?
                  </span>
                </div>
                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-md bg-gradient-to-br from-[#6366F1] to-[#A78BFA]" />
                    <span className="v3-mono text-[11px] tracking-[.12em] text-[#9A9AAD]">
                      DOCSAVVY
                    </span>
                  </div>
                  <p className="text-[13.5px] leading-[1.55] text-[#E6E6F0] v3-caret">
                    You spent $4,218 across 31 travel receipts in Q1. 3 are
                    missing GST: Air Canada — Feb 12, Lyft — Mar 04, Sheraton —
                    Mar 18.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {[
                      "receipts / air-canada-feb12.pdf",
                      "receipts / lyft-mar04.pdf",
                      "receipts / sheraton-mar18.pdf",
                    ].map((c) => (
                      <span
                        key={c}
                        className="v3-mono text-[10px] rounded-full border border-[#6366F1]/40 bg-[#6366F1]/10 text-[#C4B5FD] px-2.5 py-1"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================== MARQUEE ================== */}
      <section className="relative z-10 py-16 md:py-20 border-y border-white/5">
        <p
          data-reveal
          className="text-center v3-mono text-[11.5px] tracking-[.22em] text-[#6D6D80] mb-8"
        >
          USED INSIDE TEAMS AT
        </p>
        <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
          <div className="flex gap-20 v3-marquee-track w-max whitespace-nowrap">
            {[...MARQUEE_LOGOS, ...MARQUEE_LOGOS].map((name, i) => (
              <span
                key={i}
                className="shrink-0 text-[22px] font-semibold tracking-[-0.02em] text-white/45"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ================== BENTO ================== */}
      <section id="product" className="relative z-10 px-6 py-32 md:py-48">
        <div className="mx-auto max-w-[1280px]">
          <div className="flex flex-col items-center text-center gap-5 mb-16">
            <h2
              data-reveal
              className="max-w-[1000px] font-semibold tracking-[-0.03em] leading-[1.05]"
              style={{ fontSize: "clamp(2.25rem, 4.2vw, 3.75rem)" }}
            >
              One workspace. Every document.
              <br />
              <span className="v3-gradient-text">Any question.</span>
            </h2>
            <p
              data-reveal
              data-delay="1"
              className="max-w-[640px] text-[16px] leading-[1.55] text-[#9A9AAD]"
            >
              Stop flipping between folders, PDF readers and spreadsheets.
              DocSavvy turns your pile into a single searchable, conversational
              surface.
            </p>
          </div>

          <div className="grid grid-cols-4 grid-flow-dense gap-4">
            {/* Card 1: AI Chat — col-span 2 */}
            <article
              data-reveal
              className="v3-card col-span-4 md:col-span-2 row-span-1 rounded-2xl border border-white/10 bg-[#0C0C14] p-7 md:p-8 flex flex-col gap-5 h-[380px]"
            >
              <div className="flex flex-col gap-2.5">
                <span className="v3-mono text-[10.5px] tracking-[.22em] text-[#A78BFA]">
                  AI CHAT
                </span>
                <h3 className="text-[24px] md:text-[26px] font-semibold tracking-[-0.02em] leading-[1.15]">
                  Ask in plain English. Get pinned answers.
                </h3>
              </div>
              <div className="flex-1 rounded-xl border border-white/5 bg-[#08080F] p-5 flex flex-col gap-3">
                <div className="rounded-lg bg-[#12121C] px-3.5 py-2.5 text-[12.5px] text-[#E6E6F0]">
                  Summarize the indemnity clause in acme-msa.pdf
                </div>
                <p className="text-[12.5px] leading-[1.55] text-[#C9C9D6]">
                  Acme caps indemnity at 12 months of fees. Mutual carve-outs
                  for IP infringement and confidentiality breach are uncapped.
                  Notice required within 30 days.
                </p>
                <span className="self-start v3-mono text-[10px] rounded-full border border-[#6366F1]/40 bg-[#6366F1]/10 text-[#C4B5FD] px-2.5 py-1">
                  acme-msa.pdf § 8.2
                </span>
              </div>
            </article>

            {/* Card 2: Auto-sort — col-span 1 */}
            <article
              data-reveal
              data-delay="1"
              className="v3-card col-span-2 md:col-span-1 row-span-1 rounded-2xl border border-white/10 bg-[#0C0C14] p-6 flex flex-col gap-4 h-[380px]"
            >
              <span className="v3-mono text-[10.5px] tracking-[.22em] text-[#22D3EE]">
                AUTO-SORT
              </span>
              <h3 className="text-[22px] font-semibold tracking-[-0.02em] leading-[1.15]">
                It files itself.
              </h3>
              <p className="text-[13px] leading-[1.55] text-[#9A9AAD]">
                Tax, Banking, Legal, Medical, Personal — routed the moment you
                upload.
              </p>
              <div className="flex flex-wrap gap-1.5">
                <Chip color="#60A5FA">Tax</Chip>
                <Chip color="#A3E635">Banking</Chip>
                <Chip color="#F87171">Legal</Chip>
              </div>
              <div className="mt-auto flex flex-col gap-1.5">
                <FileRow color="#60A5FA" name="w2-2025.pdf" dest="Tax" />
                <FileRow color="#A3E635" name="chase-mar.pdf" dest="Banking" />
              </div>
            </article>

            {/* Card 3: Search metric — col-span 1 (gradient stat) */}
            <article
              data-reveal
              data-delay="2"
              className="v3-card col-span-2 md:col-span-1 row-span-1 rounded-2xl p-6 h-[380px] flex flex-col justify-between relative overflow-hidden"
              style={{
                background:
                  "linear-gradient(160deg, #6366F1 0%, #312E81 100%)",
              }}
            >
              <div className="absolute -top-12 -right-10 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
              <span className="v3-mono text-[10.5px] tracking-[.22em] text-white/70 relative">
                SEARCH
              </span>
              <div className="relative">
                <div className="text-[56px] font-semibold tracking-[-0.04em] leading-none">
                  38<span className="text-[28px] opacity-70">ms</span>
                </div>
                <p className="mt-2 text-[13px] text-white/80 leading-[1.45]">
                  median query across 10k docs
                </p>
              </div>
            </article>

            {/* Card 4: Security — col-span 1 */}
            <article
              data-reveal
              className="v3-card col-span-2 md:col-span-1 row-span-1 rounded-2xl border border-white/10 bg-[#0C0C14] p-6 flex flex-col justify-between h-[380px]"
            >
              <div className="w-12 h-12 rounded-xl bg-[#22D3EE]/12 border border-[#22D3EE]/25 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#22D3EE]" />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="text-[22px] font-semibold tracking-[-0.02em] leading-[1.15]">
                  Built for paranoia.
                </h3>
                <p className="text-[13px] leading-[1.55] text-[#9A9AAD]">
                  Per-workspace encryption keys, EU/US data residency, SOC 2
                  Type II.
                </p>
              </div>
            </article>

            {/* Card 5: Scan — col-span 1 */}
            <article
              data-reveal
              data-delay="1"
              className="v3-card col-span-2 md:col-span-1 row-span-1 rounded-2xl border border-white/10 bg-[#0C0C14] p-6 flex flex-col gap-3.5 h-[380px] overflow-hidden"
            >
              <span className="v3-mono text-[10.5px] tracking-[.22em] text-[#F472B6]">
                CAPTURE
              </span>
              <h3 className="text-[20px] font-semibold tracking-[-0.02em] leading-[1.2]">
                Scan, receipt, screenshot — it all drops in.
              </h3>
              <div className="relative flex-1 rounded-xl border border-white/5 bg-[#08080F]">
                <div className="absolute top-6 left-5 w-[108px] h-[150px] rounded-lg bg-[#17171F] border border-white/10 p-3 flex flex-col gap-1.5">
                  <span className="block h-1 w-16 rounded bg-white/15" />
                  <span className="block h-1 w-20 rounded bg-white/10" />
                  <span className="block h-1 w-12 rounded bg-white/10" />
                  <span className="block h-1 w-16 rounded bg-white/5" />
                </div>
                <div
                  className="absolute top-12 left-[70px] w-[108px] h-[150px] rounded-lg bg-[#12121C] border border-[#A78BFA]/40 p-3 flex flex-col gap-1.5 shadow-[0_10px_40px_rgba(167,139,250,.25)]"
                  style={{ transform: "rotate(6deg)" }}
                >
                  <span className="block h-1 w-12 rounded bg-[#A78BFA]/70" />
                  <span className="block h-1 w-20 rounded bg-white/15" />
                  <span className="block h-1 w-16 rounded bg-white/10" />
                  <span className="block h-1 w-14 rounded bg-white/5" />
                </div>
                <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-[#05050A] border border-white/20 px-3 py-1">
                  <Scan className="w-3.5 h-3.5 text-[#F472B6]" />
                  <span className="v3-mono text-[10px] tracking-[.14em] text-white">
                    OCR
                  </span>
                </div>
              </div>
            </article>

            {/* Card 6: Activity — col-span 2 */}
            <article
              data-reveal
              data-delay="2"
              className="v3-card col-span-4 md:col-span-2 row-span-1 rounded-2xl border border-white/10 bg-[#0C0C14] p-7 md:p-8 flex flex-col gap-5 h-[380px]"
            >
              <div className="flex flex-col gap-2.5">
                <span className="v3-mono text-[10.5px] tracking-[.22em] text-[#A3E635]">
                  ACTIVITY
                </span>
                <h3 className="text-[24px] md:text-[26px] font-semibold tracking-[-0.02em] leading-[1.15]">
                  Every change, pinned to a timeline.
                </h3>
              </div>
              <div className="flex flex-col gap-2.5">
                <ActivityItem
                  icon={<Upload className="w-3.5 h-3.5 text-[#A3E635]" />}
                  bg="#A3E635"
                  title="Uploaded 14 receipts — routed to Tax"
                  meta="jonathan@sunstonehealth.com · 2 min ago"
                />
                <ActivityItem
                  icon={<MessageCircle className="w-3.5 h-3.5 text-[#A78BFA]" />}
                  bg="#A78BFA"
                  title="Asked about Q1 travel — 3 answers pinned to receipts"
                  meta="jonathan@sunstonehealth.com · 14 min ago"
                />
                <ActivityItem
                  icon={<Share2 className="w-3.5 h-3.5 text-[#22D3EE]" />}
                  bg="#22D3EE"
                  title="Shared acme-msa.pdf with accounting@acme.co"
                  meta="jonathan@sunstonehealth.com · yesterday"
                />
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ================== PINNED WORKFLOW (card stacking) ================== */}
      <section id="workflow" className="relative z-10 px-6 py-32 md:py-48">
        <div className="mx-auto max-w-[1280px] grid grid-cols-12 gap-8 md:gap-16">
          <div className="col-span-12 md:col-span-5">
            <div className="md:sticky md:top-32 flex flex-col gap-5">
              <span
                data-reveal
                className="v3-mono text-[11.5px] tracking-[.22em] text-[#A78BFA]"
              >
                HOW IT WORKS
              </span>
              <h2
                data-reveal
                data-delay="1"
                className="font-semibold tracking-[-0.035em] leading-[1.05]"
                style={{ fontSize: "clamp(2.25rem, 4.2vw, 3.5rem)" }}
              >
                Three moves.
                <br />
                Zero filing.
              </h2>
              <p
                data-reveal
                data-delay="2"
                className="max-w-[420px] text-[16px] leading-[1.6] text-[#9A9AAD]"
              >
                Drop in what you have. DocSavvy reads, classifies and indexes it
                in the background. Then you talk to your library like it's a
                coworker who's actually read every page.
              </p>
            </div>
          </div>

          <div className="col-span-12 md:col-span-7 flex flex-col gap-5">
            <WorkflowCard
              index="01"
              title="Drop a folder, a file, or a phone scan"
              body="PDFs, DOCX, images, screenshots, emails — all accepted. Per-file encryption before anything leaves your device."
              top={120}
              variant="plain"
            />
            <WorkflowCard
              index="02"
              title="AI reads, classifies, and embeds"
              body="Each page is OCR'd, summarized, tagged with a category, and indexed into a private vector store scoped to your workspace."
              top={148}
              variant="accent"
            />
            <WorkflowCard
              index="03"
              title="Ask anything. Get cited answers."
              body="Every answer comes with inline citations back to the source page. No hallucinated numbers. No context loss."
              top={176}
              variant="highlight"
            />
          </div>
        </div>
      </section>

      {/* ================== INLINE TYPOGRAPHY STATEMENT (scrub) ================== */}
      <section
        id="v3-statement"
        className="relative z-10 px-6 py-32 md:py-48 v3-scrub"
      >
        <div className="mx-auto max-w-[1200px] flex flex-col items-center text-center gap-8">
          <span className="v3-mono text-[11.5px] tracking-[.24em] text-[#6D6D80]">
            WHY TEAMS SWITCH
          </span>
          <h2
            className="font-semibold tracking-[-0.04em] leading-[1.05] flex flex-wrap items-center justify-center gap-x-5 gap-y-3"
            style={{ fontSize: "clamp(2.25rem, 5vw, 4.5rem)" }}
          >
            <span data-word>We</span>
            <span data-word>turn</span>
            <span
              data-word
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#17171F] border border-white/10"
              style={{ fontSize: "0.58em" }}
            >
              <Files className="w-5 h-5 text-[#9A9AAD]" />
              <span className="italic text-[#C9C9D6] font-medium">chaos</span>
            </span>
            <span data-word>into</span>
            <span
              data-word
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-white shadow-[0_10px_40px_rgba(167,139,250,.35)]"
              style={{
                fontSize: "0.58em",
                background:
                  "linear-gradient(120deg, #6366F1 0%, #A78BFA 100%)",
              }}
            >
              <Sparkles className="w-5 h-5" />
              <span className="font-semibold">answers</span>
            </span>
            <span data-word>—</span>
            <span data-word>with</span>
            <span data-word className="v3-gradient-text">
              receipts.
            </span>
          </h2>
          <p className="max-w-[680px] text-[16px] leading-[1.6] text-[#9A9AAD]">
            No more frantic Cmd+F through a zipped drive the night before a tax
            call. Every claim traceable. Every source one click away.
          </p>
        </div>
      </section>

      {/* ================== TESTIMONIAL ================== */}
      <section
        id="testimonial"
        className="relative z-10 px-6 py-32 md:py-40 bg-[#0A0A0F]"
      >
        <div className="mx-auto max-w-[1280px] flex flex-col items-center gap-14">
          <div className="flex flex-col items-center gap-4 text-center">
            <span
              data-reveal
              className="v3-mono text-[11.5px] tracking-[.22em] text-[#22D3EE]"
            >
              OPERATORS SAY
            </span>
            <h2
              data-reveal
              data-delay="1"
              className="max-w-[900px] font-semibold tracking-[-0.035em] leading-[1.08]"
              style={{ fontSize: "clamp(2rem, 4vw, 3.25rem)" }}
            >
              The only doc tool our accountant
              <br className="hidden md:block" /> didn't complain about.
            </h2>
          </div>

          <div className="w-full flex items-stretch gap-5">
            <button className="hidden md:flex w-14 h-14 my-auto shrink-0 rounded-full bg-white/5 border border-white/20 items-center justify-center hover:bg-white/10 transition-colors">
              <ChevronLeft className="w-5 h-5 text-[#C9C9D6]" />
            </button>

            <article
              data-reveal
              className="flex-1 rounded-3xl border border-white/10 bg-[#0C0C14] p-8 md:p-12 flex flex-col md:flex-row items-center md:items-stretch gap-8 md:gap-12"
            >
              <div
                className="relative shrink-0 w-32 h-40 md:w-36 md:h-48 rounded-2xl overflow-hidden flex items-center justify-center"
                style={{
                  background:
                    "linear-gradient(135deg, #6366F1 0%, #1E1B4B 100%)",
                }}
              >
                <span className="text-[56px] font-semibold tracking-[-0.04em] text-white/85">
                  MR
                </span>
              </div>
              <div className="flex-1 flex flex-col gap-5">
                <Quote className="w-8 h-8 text-[#A78BFA]" />
                <p className="text-[19px] md:text-[22px] leading-[1.5] font-medium tracking-[-0.01em] text-white">
                  Three years of receipts loaded in one evening. Our accountant
                  asked "wait, you already sent everything?" We used to dread
                  tax week. This year it took an hour.
                </p>
                <div className="flex items-center gap-3">
                  <span className="text-[15px] font-semibold">Maria Reyes</span>
                  <span className="w-1 h-1 rounded-full bg-[#6D6D80]" />
                  <span className="text-[14px] text-[#9A9AAD]">
                    Finance lead, Northwind Co
                  </span>
                </div>
              </div>
            </article>

            <button className="hidden md:flex w-14 h-14 my-auto shrink-0 rounded-full bg-white items-center justify-center hover:bg-white/90 transition-colors">
              <ChevronRight className="w-5 h-5 text-[#05050A]" />
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="w-8 h-1 rounded-full bg-white" />
            <span className="w-4 h-1 rounded-full bg-white/20" />
            <span className="w-4 h-1 rounded-full bg-white/20" />
            <span className="w-4 h-1 rounded-full bg-white/20" />
          </div>
        </div>
      </section>

      {/* ================== PRICING ================== */}
      <section id="pricing" className="relative z-10 px-6 py-32 md:py-48">
        <div className="mx-auto max-w-[1280px] flex flex-col items-center gap-14">
          <div className="flex flex-col items-center text-center gap-4">
            <span
              data-reveal
              className="v3-mono text-[11.5px] tracking-[.22em] text-[#A3E635]"
            >
              PRICING
            </span>
            <h2
              data-reveal
              data-delay="1"
              className="max-w-[860px] font-semibold tracking-[-0.035em] leading-[1.08]"
              style={{ fontSize: "clamp(2rem, 4vw, 3.25rem)" }}
            >
              Plans that grow with your library.
            </h2>
            <p
              data-reveal
              data-delay="2"
              className="max-w-[540px] text-[16px] leading-[1.6] text-[#9A9AAD]"
            >
              Start free. Upgrade the day your pile outgrows it. Cancel anytime.
            </p>
          </div>

          <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {/* Starter */}
            <PricingCard
              delay="1"
              plan="Starter"
              planColor="#9A9AAD"
              price="$0"
              cadence="/forever"
              tagline="For personal piles under 100 docs."
              ctaLabel="Start free"
              ctaStyle="ghost"
              features={STARTER_FEATURES}
              featureColor="#A3E635"
            />
            {/* Pro (highlighted) */}
            <PricingCard
              delay="2"
              plan="Pro"
              planColor="#A78BFA"
              price="$14"
              cadence="/month"
              tagline="For anyone drowning in receipts."
              ctaLabel="Upgrade to Pro"
              ctaStyle="primary"
              features={PRO_FEATURES}
              featureColor="#A78BFA"
              highlight
              badge="MOST PICKED"
            />
            {/* Enterprise */}
            <PricingCard
              delay="3"
              plan="Enterprise"
              planColor="#9A9AAD"
              price="Custom"
              tagline="SSO, audit logs, EU residency."
              ctaLabel="Talk to sales"
              ctaStyle="ghost"
              features={ENTERPRISE_FEATURES}
              featureColor="#22D3EE"
            />
          </div>
        </div>
      </section>

      {/* ================== CTA + FOOTER ================== */}
      <section className="relative z-10">
        <div
          className="relative overflow-hidden px-6 py-32 md:py-44 flex flex-col items-center text-center gap-7"
          style={{
            background:
              "radial-gradient(ellipse at center, #3B2D80 0%, #0A0814 55%, #05050A 100%)",
          }}
        >
          <span
            data-reveal
            className="v3-mono text-[11.5px] tracking-[.24em] text-[#A78BFA]"
          >
            READY WHEN YOU ARE
          </span>
          <h2
            data-reveal
            data-delay="1"
            className="max-w-[1040px] font-semibold tracking-[-0.045em] leading-[1.02] v3-gradient-text"
            style={{ fontSize: "clamp(2.75rem, 7vw, 6.5rem)" }}
          >
            Stop searching.
            <br />
            Start asking.
          </h2>
          <p
            data-reveal
            data-delay="2"
            className="max-w-[620px] text-[17px] leading-[1.55] text-[#A8A8BA]"
          >
            Three minutes to your first answer — no credit card, no sales call.
          </p>
          <div
            data-reveal
            data-delay="3"
            className="flex flex-col sm:flex-row items-center gap-3.5 pt-3"
          >
            <Link
              to="/auth/login"
              className="group inline-flex items-center gap-2 bg-white text-[#05050A] text-[16px] font-semibold rounded-full px-8 py-4.5 shadow-[0_12px_50px_rgba(167,139,250,.55)] hover:shadow-[0_18px_70px_rgba(167,139,250,.7)] transition-shadow"
              style={{ paddingTop: "1.125rem", paddingBottom: "1.125rem" }}
            >
              Start organizing — free
              <ArrowRight
                className="w-4 h-4 transition-transform group-hover:translate-x-1"
                strokeWidth={2.5}
              />
            </Link>
            <a
              href="mailto:sales@docsavvy.app"
              className="inline-flex items-center gap-2.5 bg-white/5 border border-white/20 text-white text-[16px] font-medium rounded-full px-7 py-4 hover:bg-white/10 transition-colors"
            >
              Book a 15-min walkthrough
              <ArrowRight className="w-4 h-4" strokeWidth={2.2} />
            </a>
          </div>
        </div>

        <footer className="px-6 pt-20 pb-10 border-t border-white/5">
          <div className="mx-auto max-w-[1280px] flex flex-col gap-12">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-10">
              <div className="col-span-2 flex flex-col gap-5 max-w-[280px]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6366F1] to-[#A78BFA]" />
                  <span className="text-[15px] font-semibold">DocSavvy</span>
                </div>
                <p className="text-[13px] leading-[1.55] text-[#6D6D80]">
                  The AI workspace for your personal and team document pile.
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
                items={["Features", "Pricing", "Changelog", "Roadmap"]}
              />
              <FooterCol
                heading="Use cases"
                items={[
                  "Tax prep",
                  "Contract review",
                  "Receipts & expenses",
                  "Medical records",
                ]}
              />
              <FooterCol
                heading="Company"
                items={["About", "Careers", "Press kit", "Contact"]}
              />
            </div>
            <div className="h-px bg-white/10" />
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <span className="v3-mono text-[11px] tracking-[.06em] text-[#6D6D80]">
                © 2026 DocSavvy, Inc. · All rights reserved.
              </span>
              <div className="flex items-center gap-3">
                <span className="relative flex w-2 h-2">
                  <span className="absolute inset-0 rounded-full bg-[#A3E635] v3-pulse" />
                  <span className="relative w-2 h-2 rounded-full bg-[#A3E635]" />
                </span>
                <span className="v3-mono text-[11px] text-[#C9C9D6]">
                  All systems nominal
                </span>
              </div>
            </div>
          </div>
        </footer>
      </section>
    </main>
  );
}

/* ================== SUBCOMPONENTS ================== */

function SidebarItem({
  icon,
  label,
  active = false,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg ${
        active
          ? "bg-[#6366F1]/18 border border-[#6366F1]/30 text-white"
          : "text-[#9A9AAD] hover:text-white"
      } transition-colors`}
    >
      <span className={active ? "text-[#A78BFA]" : "text-[#6D6D80]"}>
        {icon}
      </span>
      <span className="text-[13px] font-medium">{label}</span>
    </div>
  );
}

function Chip({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 v3-mono text-[11px]"
      style={{
        borderColor: `${color}66`,
        backgroundColor: `${color}14`,
        color,
      }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      {children}
    </span>
  );
}

function FileRow({
  color,
  name,
  dest,
}: {
  color: string;
  name: string;
  dest: string;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-[#12121C] px-3 py-2">
      <FileText className="w-3.5 h-3.5" style={{ color }} />
      <span className="v3-mono text-[11px] text-[#C9C9D6]">{name}</span>
      <span className="v3-mono text-[11px] text-[#6D6D80]">→ {dest}</span>
    </div>
  );
}

function ActivityItem({
  icon,
  bg,
  title,
  meta,
}: {
  icon: React.ReactNode;
  bg: string;
  title: string;
  meta: string;
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-white/5 bg-[#08080F] px-4 py-3">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${bg}26` }}
      >
        {icon}
      </div>
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="text-[13.5px] text-white truncate">{title}</span>
        <span className="v3-mono text-[10.5px] text-[#6D6D80] truncate">
          {meta}
        </span>
      </div>
    </div>
  );
}

function WorkflowCard({
  index,
  title,
  body,
  top,
  variant,
}: {
  index: string;
  title: string;
  body: string;
  top: number;
  variant: "plain" | "accent" | "highlight";
}) {
  const background =
    variant === "highlight"
      ? "linear-gradient(135deg, #1C1740 0%, #0C0C14 100%)"
      : "#0C0C14";
  const border =
    variant === "highlight"
      ? "rgba(167,139,250,.35)"
      : "rgba(255,255,255,.08)";
  const badgeClass =
    variant === "plain"
      ? "bg-white/5 border-white/10 text-white"
      : variant === "accent"
        ? "bg-[#6366F1]/20 border-[#6366F1]/40 text-[#A78BFA]"
        : "bg-[#A78BFA] border-[#A78BFA] text-[#05050A]";

  return (
    <div
      data-reveal
      className="md:sticky will-change-transform"
      style={{ top: `${top}px` }}
    >
      <div
        className="rounded-3xl border p-7 md:p-8 flex flex-col gap-4 shadow-[0_20px_60px_rgba(0,0,0,.5)]"
        style={{ background, borderColor: border }}
      >
        <div className="flex items-center gap-4">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center v3-mono text-[13px] font-semibold ${badgeClass}`}
          >
            {index}
          </div>
          <h3 className="text-[20px] md:text-[22px] font-semibold tracking-[-0.02em]">
            {title}
          </h3>
        </div>
        <p className="text-[14.5px] leading-[1.6] text-[#C9C9D6]">{body}</p>
      </div>
    </div>
  );
}

function PricingCard({
  delay,
  plan,
  planColor,
  price,
  cadence,
  tagline,
  ctaLabel,
  ctaStyle,
  features,
  featureColor,
  highlight = false,
  badge,
}: {
  delay: string;
  plan: string;
  planColor: string;
  price: string;
  cadence?: string;
  tagline: string;
  ctaLabel: string;
  ctaStyle: "primary" | "ghost";
  features: string[];
  featureColor: string;
  highlight?: boolean;
  badge?: string;
}) {
  return (
    <article
      data-reveal
      data-delay={delay}
      className={`relative flex flex-col gap-5 rounded-3xl p-8 ${
        highlight
          ? "border border-[#A78BFA]/40 shadow-[0_20px_60px_rgba(167,139,250,.25)] md:-translate-y-2"
          : "border border-white/10"
      }`}
      style={{
        background: highlight
          ? "linear-gradient(160deg, #1C1740 0%, #0C0C14 100%)"
          : "#0C0C14",
      }}
    >
      <div className="flex items-center justify-between">
        <span
          className="text-[15px] font-semibold"
          style={{ color: planColor }}
        >
          {plan}
        </span>
        {badge && (
          <span className="v3-mono text-[10px] tracking-[.14em] rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/20 text-[#E9D5FF] px-2.5 py-1">
            {badge}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-end gap-1.5">
          <span className="font-semibold tracking-[-0.045em] leading-none text-[52px]">
            {price}
          </span>
          {cadence && (
            <span className="text-[13px] text-[#9A9AAD] mb-1.5">{cadence}</span>
          )}
        </div>
        <p className="text-[13px] text-[#9A9AAD]">{tagline}</p>
      </div>
      <Link
        to="/auth/login"
        className={`w-full text-center rounded-full px-5 py-3 text-[14px] font-semibold transition-colors ${
          ctaStyle === "primary"
            ? "bg-white text-[#05050A] hover:bg-white/90"
            : "bg-white/5 border border-white/20 text-white hover:bg-white/10"
        }`}
      >
        {ctaLabel}
      </Link>
      <ul className="flex flex-col gap-2.5 pt-2">
        {features.map((f) => (
          <li key={f} className="flex items-center gap-2.5">
            <Check
              className="w-3.5 h-3.5 shrink-0"
              style={{ color: featureColor }}
              strokeWidth={2.5}
            />
            <span className="text-[14px] text-[#E6E6F0]">{f}</span>
          </li>
        ))}
      </ul>
    </article>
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
      className="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-[#C9C9D6] hover:text-white hover:bg-white/10 transition-colors"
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

function FooterCol({ heading, items }: { heading: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-3.5">
      <span className="text-[13px] font-semibold">{heading}</span>
      {items.map((i) => (
        <a
          key={i}
          href="#"
          className="text-[13px] text-[#6D6D80] hover:text-[#C9C9D6] transition-colors"
        >
          {i}
        </a>
      ))}
    </div>
  );
}
