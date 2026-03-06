import Link from 'next/link';
import { Briefcase, ChevronRight, Store } from 'lucide-react';
import HeroFuturistic from '@/components/ui/hero-futuristic';
import AtlasSplineSection from '@/components/ui/atlas-spline-section';

const portals = [
  {
    href: '/techops/login',
    icon: Briefcase,
    iconBg: 'bg-red-500/15',
    iconColor: 'text-red-300',
    glow: 'group-hover:shadow-[0_0_40px_rgba(239,68,68,0.35)]',
    title: 'TechOps Portal',
    subtitle: 'For MG&CO technical team members',
    bullets: ['Manage client accounts', 'Configure integrations', 'Handle support tickets'],
  },
  {
    href: '/client/login',
    icon: Store,
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-emerald-300',
    glow: 'group-hover:shadow-[0_0_40px_rgba(16,185,129,0.35)]',
    title: 'Client Dashboard',
    subtitle: 'For business owners',
    bullets: ['View call analytics', 'Manage bookings', 'Track billing & ROI'],
  },
];

export default function Home() {
  return (
    <main className="bg-[#030303] text-white">
      <HeroFuturistic />
      <AtlasSplineSection />

      <section className="relative px-4 pb-16 pt-10 md:px-8 md:pb-24">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(239,68,68,0.16),transparent_45%),radial-gradient(circle_at_80%_100%,rgba(16,185,129,0.14),transparent_45%)]" />
        <div className="relative mx-auto w-full max-w-7xl">
          <div className="mb-12 text-center">
            <h2 className="text-4xl font-black tracking-tight md:text-6xl">MG&CO Dashboard</h2>
            <p className="mt-3 text-base text-neutral-300 md:text-xl">Choose your portal to continue</p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 md:gap-8">
            {portals.map((portal) => {
              const Icon = portal.icon;
              return (
                <Link
                  key={portal.href}
                  href={portal.href}
                  className={`group relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-zinc-900/95 via-zinc-950/95 to-black p-8 transition-all duration-500 hover:-translate-y-1 hover:border-white/40 ${portal.glow}`}
                >
                  <div className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.12),transparent_55%)]" />
                  <div className="relative z-10">
                    <div className={`mb-6 inline-flex h-16 w-16 items-center justify-center rounded-xl ${portal.iconBg}`}>
                      <Icon className={`h-8 w-8 ${portal.iconColor}`} />
                    </div>
                    <h3 className="text-3xl font-extrabold tracking-tight">{portal.title}</h3>
                    <p className="mt-2 text-neutral-300">{portal.subtitle}</p>
                    <ul className="mt-6 space-y-2 text-neutral-200">
                      {portal.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-center gap-2">
                          <span className="text-red-300">✓</span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-7 inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-white/80 transition-colors group-hover:text-white">
                      Enter Portal
                      <ChevronRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
