'use client';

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
