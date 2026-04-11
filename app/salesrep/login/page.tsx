'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import { ArrowLeft, TrendingUp, Lock, Mail, AlertCircle, Loader2, CheckCircle2 } from 'lucide-react';

const SALES_PASSCODE = 'mgco202';

export default function SalesRepLogin() {
  const [step, setStep] = useState<'passcode' | 'email'>('passcode');
  const [passcode, setPasscode] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const supabase = createClient();

  const handlePasscode = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode === SALES_PASSCODE) {
      setStep('email');
      setError('');
      sessionStorage.setItem('salesrep_verified', 'true');
    } else {
      setError('Incorrect passcode. Contact your manager.');
      setPasscode('');
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?role=SALESREP`,
        },
      });
      if (error) throw error;
      setSent(true);
    } catch (err: any) {
      setError(err.message || 'Failed to send link. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#030303] p-4 relative overflow-hidden">
      {/* Background glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_40%_40%,rgba(139,92,246,0.12),transparent_55%),radial-gradient(circle_at_75%_70%,rgba(245,158,11,0.07),transparent_50%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(0,0,0,0.8))]" />

      <div className="relative z-10 w-full max-w-md">
        {/* Back link */}
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm text-neutral-500 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to portal selection
        </Link>

        {/* Card */}
        <div className="overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/80 backdrop-blur-xl shadow-2xl">
          {/* Top accent bar */}
          <div className="h-0.5 bg-gradient-to-r from-transparent via-violet-500 to-transparent" />

          <div className="p-8">
            {/* Logo mark */}
            <div className="mb-8 flex flex-col items-center text-center">
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 shadow-[0_0_30px_rgba(139,92,246,0.2)]">
                <TrendingUp className="h-8 w-8 text-violet-400" />
              </div>
              <h1 className="text-2xl font-bold text-white">Sales Team Portal</h1>
              <p className="mt-1.5 text-sm text-neutral-400">
                {step === 'passcode' ? 'Enter your team passcode to continue' : 'Sign in with your work email'}
              </p>
            </div>

            {/* Error */}
            {error && (
              <div className="mb-5 flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Step: Passcode */}
            {step === 'passcode' && (
              <form onSubmit={handlePasscode} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-medium text-neutral-300">
                    Team Passcode
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                    <input
                      type="password"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="Enter passcode"
                      autoFocus
                      required
                      className="w-full rounded-xl border border-white/10 bg-zinc-800/60 py-3 pl-10 pr-4 text-sm text-white placeholder:text-neutral-600 outline-none transition-all focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/30"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-[0_0_25px_rgba(139,92,246,0.35)] active:scale-[0.98]"
                >
                  Continue
                </button>
              </form>
            )}

            {/* Step: Email / Magic Link */}
            {step === 'email' && !sent && (
              <form onSubmit={handleMagicLink} className="space-y-5">
                <button
                  type="button"
                  onClick={() => { setStep('passcode'); setError(''); }}
                  className="mb-1 inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-white transition-colors"
                >
                  <ArrowLeft className="h-3 w-3" /> Back
                </button>
                <div>
                  <label className="mb-2 block text-sm font-medium text-neutral-300">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@mgco.com"
                      autoFocus
                      required
                      className="w-full rounded-xl border border-white/10 bg-zinc-800/60 py-3 pl-10 pr-4 text-sm text-white placeholder:text-neutral-600 outline-none transition-all focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/30"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-[0_0_25px_rgba(139,92,246,0.35)] active:scale-[0.98] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {loading ? 'Sending…' : 'Send Magic Link'}
                </button>
                <p className="text-center text-xs text-neutral-600">
                  We'll email you a one-click sign-in link
                </p>
              </form>
            )}

            {/* Step: Sent confirmation */}
            {sent && (
              <div className="flex flex-col items-center gap-4 py-4 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-violet-500/20 bg-violet-500/10">
                  <CheckCircle2 className="h-7 w-7 text-violet-400" />
                </div>
                <div>
                  <p className="font-semibold text-white">Check your inbox</p>
                  <p className="mt-1 text-sm text-neutral-400">
                    We sent a magic link to <span className="text-violet-300">{email}</span>
                  </p>
                </div>
                <button
                  onClick={() => setSent(false)}
                  className="mt-2 text-xs text-neutral-600 underline-offset-2 hover:text-neutral-400 hover:underline"
                >
                  Resend or use a different email
                </button>
              </div>
            )}
          </div>

          {/* Bottom bar */}
          <div className="border-t border-white/5 bg-zinc-950/40 px-8 py-4 text-center text-xs text-neutral-600">
            MG&CO Sales Team &nbsp;·&nbsp; Authorized access only
          </div>
        </div>
      </div>
    </div>
  );
}
