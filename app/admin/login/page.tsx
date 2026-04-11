'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Lock, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';

type Step = 'passcode' | 'totp';

export default function AdminLogin() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('passcode');

  // Passcode step
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeLoading, setPasscodeLoading] = useState(false);

  // TOTP step
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [totpLoading, setTotpLoading] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);

  const [error, setError] = useState('');
  const totpRef = useRef<HTMLInputElement>(null);

  // ── Step 1: Verify passcode server-side, then load QR ──────────────────────
  const handlePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPasscodeLoading(true);
    try {
      const res = await fetch('/api/admin/auth/verify-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid passcode');
        setPasscode('');
        return;
      }
      // Passcode OK — load QR and move to TOTP step
      setStep('totp');
      loadQr();
    } catch {
      setError('Network error. Try again.');
    } finally {
      setPasscodeLoading(false);
    }
  };

  const loadQr = async () => {
    setQrLoading(true);
    try {
      const res = await fetch('/api/admin/auth/totp-qr');
      if (res.ok) {
        const { qrDataUrl: qr } = await res.json();
        setQrDataUrl(qr);
      }
    } finally {
      setQrLoading(false);
      setTimeout(() => totpRef.current?.focus(), 150);
    }
  };

  // ── Step 2: Verify TOTP (passcode already validated via cookie) ────────────
  const handleTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totpCode.length !== 6) {
      setError('Enter all 6 digits');
      return;
    }
    setError('');
    setTotpLoading(true);
    try {
      const res = await fetch('/api/admin/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ totpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Verification failed');
        setTotpCode('');
        return;
      }
      router.push('/admin/dashboard');
    } catch {
      setError('Network error. Try again.');
    } finally {
      setTotpLoading(false);
    }
  };

  // Auto-submit when 6 digits entered
  useEffect(() => {
    if (totpCode.length === 6 && step === 'totp' && !totpLoading) {
      const form = document.getElementById('totp-form') as HTMLFormElement;
      form?.requestSubmit();
    }
  }, [totpCode, step, totpLoading]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-black flex items-center justify-center p-4">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[500px] h-[500px] rounded-full bg-amber-500/5 blur-[120px]" />
      </div>
      {/* Fine grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.8) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.8) 1px,transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />

      <div className="relative z-10 w-full max-w-sm">
        <Link href="/" className="mb-8 inline-flex items-center gap-2 text-xs text-neutral-600 transition-colors hover:text-neutral-400">
          <ArrowLeft className="h-3.5 w-3.5" />
          Return
        </Link>

        <div className="rounded-2xl border border-white/8 bg-white/[0.025] backdrop-blur-2xl overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.9)]">
          {/* Amber top line */}
          <div className="h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" />

          <div className="p-8">
            {/* Header */}
            <div className="mb-7 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-amber-400/20 bg-amber-400/8 shadow-[0_0_25px_rgba(251,191,36,0.1)]">
                <Lock className="h-5 w-5 text-amber-300" />
              </div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-amber-400/60 uppercase mb-1">MG&CO</p>
              <h1 className="text-xl font-semibold text-white tracking-tight">
                {step === 'passcode' ? 'Admin Access' : 'Authenticator'}
              </h1>
              <p className="mt-1 text-xs text-neutral-500">
                {step === 'passcode' ? 'Enter your private passcode' : 'Open Microsoft Authenticator and enter the code'}
              </p>
            </div>

            {/* Error */}
            {error && (
              <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-red-500/20 bg-red-500/8 px-3.5 py-3 text-xs text-red-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}

            {/* ── Step 1: Passcode ── */}
            {step === 'passcode' && (
              <form onSubmit={handlePasscode} className="space-y-4">
                <div>
                  <label className="mb-2 block text-xs font-medium text-neutral-500 tracking-wide">Passcode</label>
                  <div className="relative">
                    <input
                      type={showPasscode ? 'text' : 'password'}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="••••••••••"
                      autoFocus
                      required
                      className="w-full rounded-xl border border-white/8 bg-white/[0.04] py-3 pl-4 pr-11 text-sm text-white placeholder:text-neutral-700 outline-none transition-all focus:border-amber-400/30 focus:ring-1 focus:ring-amber-400/15"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPasscode((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-700 hover:text-neutral-400 transition-colors"
                    >
                      {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={passcodeLoading || !passcode}
                  className="w-full rounded-xl border border-amber-400/20 bg-amber-400/8 py-3 text-sm font-semibold text-amber-300 transition-all hover:bg-amber-400/14 hover:border-amber-400/30 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {passcodeLoading ? <Loader2 className="h-4 w-4 mx-auto animate-spin" /> : 'Continue'}
                </button>
              </form>
            )}

            {/* ── Step 2: QR + TOTP on same screen ── */}
            {step === 'totp' && (
              <div className="space-y-6">
                {/* QR Code */}
                <div className="flex flex-col items-center">
                  {qrLoading ? (
                    <div className="flex h-[180px] w-[180px] items-center justify-center rounded-xl border border-white/8 bg-white/[0.02]">
                      <Loader2 className="h-5 w-5 text-amber-400/40 animate-spin" />
                    </div>
                  ) : qrDataUrl ? (
                    <div className="rounded-xl overflow-hidden border border-white/10 p-2.5 bg-white shadow-[0_0_30px_rgba(251,191,36,0.08)]">
                      <img src={qrDataUrl} alt="Scan with Microsoft Authenticator" className="w-[160px] h-[160px] block" />
                    </div>
                  ) : null}
                  <p className="mt-2.5 text-[10px] text-neutral-600 text-center">
                    Scan with <span className="text-neutral-400">Microsoft Authenticator</span> if first time
                  </p>
                </div>

                {/* TOTP input — auto-submits on 6 digits */}
                <form id="totp-form" onSubmit={handleTotp} className="space-y-4">
                  <div>
                    <label className="mb-2 block text-xs font-medium text-neutral-500 tracking-wide text-center">
                      6-digit code
                    </label>
                    <input
                      ref={totpRef}
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => {
                        setError('');
                        setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      }}
                      placeholder="000000"
                      required
                      className="w-full rounded-xl border border-white/8 bg-white/[0.04] py-3.5 px-4 text-center text-2xl font-mono tracking-[0.55em] text-white placeholder:text-neutral-800 outline-none transition-all focus:border-amber-400/30 focus:ring-1 focus:ring-amber-400/15"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={totpLoading || totpCode.length !== 6}
                    className="w-full rounded-xl border border-amber-400/20 bg-amber-400/8 py-3 text-sm font-semibold text-amber-300 transition-all hover:bg-amber-400/14 hover:border-amber-400/30 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
                  >
                    {totpLoading ? <Loader2 className="h-4 w-4 mx-auto animate-spin" /> : 'Verify & Enter'}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => { setStep('passcode'); setTotpCode(''); setError(''); setQrDataUrl(''); }}
                  className="w-full text-center text-xs text-neutral-700 hover:text-neutral-400 transition-colors"
                >
                  ← Back
                </button>
              </div>
            )}
          </div>

          <div className="border-t border-white/5 bg-black/40 px-8 py-3.5 text-center text-[10px] text-neutral-700 tracking-[0.15em] uppercase">
            Authorized access only
          </div>
        </div>
      </div>
    </div>
  );
}
