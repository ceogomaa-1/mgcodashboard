'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import { ArrowLeft, TrendingUp, Lock, AlertCircle, Loader2 } from 'lucide-react';

const SALES_PASSCODE = 'mgco202';

export default function SalesRepLogin() {
  const [step, setStep] = useState<'passcode' | 'auth'>('passcode');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const supabase = createClient();

  const handlePasscode = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode === SALES_PASSCODE) {
      setStep('auth');
      setError('');
      sessionStorage.setItem('salesrep_verified', 'true');
    } else {
      setError('Incorrect passcode. Contact your manager.');
      setPasscode('');
    }
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback?role=SALESREP`,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed. Try again.');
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
                {step === 'passcode' ? 'Enter your team passcode to continue' : 'Sign in with your Google account'}
              </p>
            </div>

            {/* Error */}
            {error && (
              <div className="mb-5 flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Step 1: Passcode */}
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

            {/* Step 2: Google Sign In */}
            {step === 'auth' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => { setStep('passcode'); setError(''); }}
                  className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-white transition-colors"
                >
                  <ArrowLeft className="h-3 w-3" /> Back
                </button>

                <button
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-white py-3 text-sm font-semibold text-black transition-all hover:bg-neutral-100 hover:shadow-lg active:scale-[0.98] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                  )}
                  {loading ? 'Redirecting…' : 'Continue with Google'}
                </button>

                <p className="text-center text-xs text-neutral-600">
                  Use your MG&CO work Google account
                </p>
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
