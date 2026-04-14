import Link from 'next/link';
import { ChevronRight, Store, Shield, TrendingUp } from 'lucide-react';
import HeroFuturistic from '@/components/ui/hero-futuristic';
import AtlasSplineSection from '@/components/ui/atlas-spline-section';

export default function Home() {
  return (
    <main className="bg-[#030303] text-white">
      <HeroFuturistic />
      <AtlasSplineSection />

      <section className="relative px-4 pb-20 pt-12 md:px-8 md:pb-32">
        {/* Background glows */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(16,185,129,0.12),transparent_55%),radial-gradient(circle_at_15%_80%,rgba(139,92,246,0.08),transparent_40%),radial-gradient(circle_at_85%_80%,rgba(239,68,68,0.07),transparent_40%)]" />

        <div className="relative mx-auto w-full max-w-4xl">

          {/* Section title */}
          <div className="mb-8 text-center">
            <h2 className="text-4xl font-black tracking-tight md:text-6xl">MG&CO Dashboard</h2>
            <p className="mt-3 text-base text-neutral-400 md:text-lg">Your all-in-one business automation platform</p>
          </div>

          {/* Internal team pills — small, subtle, above the client card */}
          <div className="mb-5 flex items-center justify-center gap-3 flex-wrap">
            <span className="text-xs text-neutral-600 uppercase tracking-widest font-medium hidden sm:block">Team portals:</span>

            <Link
              href="/techops/login"
              className="group inline-flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900/70 px-4 py-2 text-sm font-medium text-neutral-300 backdrop-blur-sm transition-all duration-300 hover:border-red-500/40 hover:bg-red-500/10 hover:text-white hover:shadow-[0_0_20px_rgba(239,68,68,0.2)]"
            >
              <Shield className="h-3.5 w-3.5 text-red-400" />
              TechOps Portal
              <ChevronRight className="h-3 w-3 opacity-60 transition-transform duration-300 group-hover:translate-x-0.5" />
            </Link>

            <Link
              href="/salesrep/login"
              className="group inline-flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900/70 px-4 py-2 text-sm font-medium text-neutral-300 backdrop-blur-sm transition-all duration-300 hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-white hover:shadow-[0_0_20px_rgba(139,92,246,0.2)]"
            >
              <TrendingUp className="h-3.5 w-3.5 text-violet-400" />
              Sales Portal
              <ChevronRight className="h-3 w-3 opacity-60 transition-transform duration-300 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* ── CLIENT PORTAL — Large, dominant card ── */}
          <Link
            href="/client/login"
            className="group relative block overflow-hidden rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-zinc-900/90 via-zinc-950 to-black p-10 transition-all duration-500 hover:-translate-y-1 hover:border-emerald-400/50 hover:shadow-[0_0_80px_rgba(16,185,129,0.25),0_0_40px_rgba(16,185,129,0.12)] md:p-14"
          >
            {/* Animated corner glow */}
            <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.18),transparent_60%)]" />

            {/* Top badge */}
            <div className="mb-8 flex items-center justify-between">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Client Access
              </div>
              <div className="text-neutral-600 text-sm font-medium">mgcodashboard.com</div>
            </div>

            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-8">
              <div className="flex-1">
                {/* Icon */}
                <div className="mb-6 inline-flex h-20 w-20 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 shadow-[0_0_30px_rgba(16,185,129,0.15)]">
                  <Store className="h-10 w-10 text-emerald-300" />
                </div>

                <h3 className="text-4xl font-extrabold tracking-tight md:text-5xl">Client Dashboard</h3>
                <p className="mt-3 text-lg text-neutral-400">Your business, fully automated.</p>

                {/* Feature pills */}
                <div className="mt-6 flex flex-wrap gap-2">
                  {['Call Analytics', 'Booking Management', 'Weekly Reports', 'Billing & ROI'].map((feat) => (
                    <span
                      key={feat}
                      className="rounded-full border border-emerald-500/15 bg-emerald-500/8 px-3 py-1 text-sm text-emerald-200/80"
                    >
                      {feat}
                    </span>
                  ))}
                </div>
              </div>

              {/* CTA block */}
              <div className="shrink-0">
                <div className="inline-flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/15 px-8 py-4 text-base font-bold text-emerald-200 shadow-[0_0_30px_rgba(16,185,129,0.15)] transition-all duration-300 group-hover:bg-emerald-500/25 group-hover:shadow-[0_0_40px_rgba(16,185,129,0.25)]">
                  Enter Dashboard
                  <ChevronRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-1" />
                </div>
              </div>
            </div>

            {/* Bottom decoration */}
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/30 to-transparent" />
          </Link>

          {/* Divider hint */}
          <p className="mt-6 text-center text-xs text-neutral-700">
            Business owners — access your dashboard above &nbsp;·&nbsp; Team members use the portals at the top
          </p>
        </div>
      </section>

      {/* Footer */}
      <footer className="pb-8 text-center">
        <p className="text-[11px] text-neutral-700 space-x-3">
          <Link href="/terms" className="hover:text-neutral-500 transition-colors">Terms and Conditions</Link>
          <span>&middot;</span>
          <Link href="/privacy" className="hover:text-neutral-500 transition-colors">Privacy Policy</Link>
        </p>
      </footer>
    </main>
  );
}
