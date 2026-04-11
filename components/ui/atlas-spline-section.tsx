'use client';

import Link from 'next/link';
import { Crown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Spotlight } from '@/components/ui/spotlight';
import { SplineScene } from '@/components/ui/splite';

export default function AtlasSplineSection() {
  return (
    <section className="px-4 py-16 md:px-8 md:py-24">
      <Card className="relative mx-auto h-auto w-full max-w-7xl overflow-hidden border border-white/10 bg-black/[0.96] shadow-[0_0_60px_rgba(255,0,0,0.14)]">
        <Spotlight className="-top-40 left-0 md:left-60 md:-top-20" fill="#ffffff" />
        <div className="flex min-h-[560px] flex-col lg:flex-row">
          <div className="relative z-10 flex flex-1 flex-col justify-center p-8 md:p-12">
            <h2 className="bg-gradient-to-b from-neutral-50 to-neutral-400 bg-clip-text text-4xl font-bold text-transparent md:text-5xl">
              Meet Atlas -- Your Ai Business Operator
            </h2>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-neutral-300">
              Build, deploy, and manage intellegent workflows inside the MG&CO Playground.
            </p>

            {/* Admin Portal — bottom-left, subtle */}
            <div className="mt-10">
              <Link
                href="/admin/login"
                className="group inline-flex items-center gap-2 rounded-lg border border-amber-400/15 bg-amber-400/5 px-3.5 py-2 text-xs font-medium text-amber-400/60 backdrop-blur-sm transition-all duration-300 hover:border-amber-400/35 hover:bg-amber-400/10 hover:text-amber-300 hover:shadow-[0_0_20px_rgba(251,191,36,0.1)]"
              >
                <Crown className="h-3.5 w-3.5" />
                Admin Portal
              </Link>
            </div>
          </div>
          <div className="relative h-[420px] flex-1 lg:h-auto">
            <SplineScene
              scene="https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode"
              className="h-full w-full"
            />
          </div>
        </div>
      </Card>
    </section>
  );
}
