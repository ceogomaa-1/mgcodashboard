'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Lock, Smartphone, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';

type Step = 'passcode' | 'totp-setup' | 'totp-verify';

export default function AdminLogin() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('passcode');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [totpUri, setTotpUri] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [setupLoading, setSetupLoading] = useState(false);
  const totpInputRef = useRef<HTMLInputElement>(null);

  const handlePasscode = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!passcode.trim()) return;
    // Passcode is validated server-side on final submit; this just moves the flow
    setStep('totp-setup');
    fetchQr();
  };

  const fetchQr = async () => {
    setSetupLoading(true);
    try {
      const res = await fetch('/api/admin/auth/totp-qr');
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || 'Failed to load QR code');
        setStep('passcode');
        return;
      }
      const { qrDataUrl: qr, uri } = await res.json();
      setQrDataUrl(qr);
      setTotpUri(uri);
    } catch {
      setError('Network error. Try again.');
      setStep('passcode');
    } finally {
      setSetupLoading(false);
    }
  };

  const handleTotpInput = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 6);
    setTotpCode(digits);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totpCode.length !== 6) {
      setError('Enter the 6-digit code from your authenticator app');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode, totpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Verification failed');
        setTotpCode('');
        setLoading(false);
        return;
      }
      router.push('/admin/dashboard');
    } catch {
      setError('Network error. Try again.');
      setLoading(false);
    }
  };

  useEffect(() => {
    if (step === 'totp-verify') {
      setTimeout(() => totpInputRef.current?.focus(), 100);
    }
  }, [step]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-black flex items-center justify-center p-4">
      {/* Ambient light */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-amber-500/5 blur-[120px]" />
        <div className="absolute bottom-0 left-0 w-[300px] h-[300px] rounded-full bg-white/2 blur-[80px]" />
      </div>

      {/* Fine grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.025]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.5) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.5) 1px,transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />

      <div className="relative z-10 w-full max-w-sm">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-xs text-neutral-600 transition-colors hover:text-neutral-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Return
        </Link>

        {/* Card */}
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] backdrop-blur-2xl overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.8)]">
          {/* Gold top line */}
          <div className="h-px bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />

          <div className="p-8">
            {/* Header */}
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-amber-400/20 bg-amber-400/8 shadow-[0_0_30px_rgba(251,191,36,0.12)]">
                <Lock className="h-6 w-6 text-amber-300" />
              </div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-amber-400/70 uppercase mb-1.5">
                MG&CO
              </p>
              <h1 className="text-xl font-semibold text-white tracking-tight">
                {step === 'passcode' && 'Admin Access'}
                {step === 'totp-setup' && 'Authenticator Setup'}
                {step === 'totp-verify' && 'Two-Factor Auth'}
              </h1>
              <p className="mt-1 text-xs text-neutral-500">
                {step === 'passcode' && 'Enter your private passcode'}
                {step === 'totp-setup' && 'Scan with Microsoft Authenticator'}
                {step === 'totp-verify' && 'Enter the 6-digit code'}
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
              <form onSubmit={handlePasscode} className="space-y-5">
                <div>
                  <label className="mb-2 block text-xs font-medium text-neutral-400 tracking-wide">
                    Passcode
                  </label>
                  <div className="relative">
                    <input
                      type={showPasscode ? 'text' : 'password'}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder="••••••••"
                      autoFocus
                      required
                      className="w-full rounded-xl border border-white/8 bg-white/[0.04] py-3 pl-4 pr-11 text-sm text-white placeholder:text-neutral-700 outline-none transition-all focus:border-amber-400/30 focus:ring-1 focus:ring-amber-400/20 focus:bg-white/[0.06]"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPasscode((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-600 hover:text-neutral-300 transition-colors"
                    >
                      {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-amber-400/10 border border-amber-400/20 py-3 text-sm font-semibold text-amber-300 transition-all hover:bg-amber-400/15 hover:border-amber-400/35 hover:shadow-[0_0_25px_rgba(251,191,36,0.12)] active:scale-[0.98]"
                >
                  Continue
                </button>
              </form>
            )}

            {/* ── Step 2: TOTP Setup — QR Code ── */}
            {step === 'totp-setup' && (
              <div className="space-y-6">
                {setupLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 text-amber-400/50 animate-spin" />
                  </div>
                ) : (
                  <>
                    <div className="space-y-3 text-xs text-neutral-400">
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-amber-400/20 bg-amber-400/8 text-[10px] font-bold text-amber-300">1</span>
                        <span>Open <span className="text-white">Microsoft Authenticator</span> on your phone</span>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-amber-400/20 bg-amber-400/8 text-[10px] font-bold text-amber-300">2</span>
                        <span>Tap <span className="text-white">+</span> → <span className="text-white">Scan QR code</span></span>
                      </div>
                      <div className="flex items-start gap-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-amber-400/20 bg-amber-400/8 text-[10px] font-bold text-amber-300">3</span>
                        <span>Scan the code below, then tap <span className="text-white">Continue</span></span>
                      </div>
                    </div>

                    {/* QR Code */}
                    {qrDataUrl && (
                      <div className="flex flex-col items-center gap-3">
                        <div className="rounded-xl overflow-hidden border border-white/10 p-3 bg-white">
                          <img src={qrDataUrl} alt="TOTP QR Code" className="w-[200px] h-[200px]" />
                        </div>
                        <p className="text-[10px] text-neutral-600">
                          Can't scan?{' '}
                          <button
                            type="button"
                            onClick={() => navigator.clipboard.writeText(totpUri)}
                            className="text-amber-400/70 hover:text-amber-300 transition-colors"
                          >
                            Copy URI
                          </button>
                        </p>
                      </div>
                    )}

                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => { setStep('passcode'); setError(''); }}
                        className="flex-1 rounded-xl border border-white/8 py-3 text-sm text-neutral-400 hover:text-white hover:border-white/15 transition-all"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => { setStep('totp-verify'); setError(''); }}
                        className="flex-1 rounded-xl bg-amber-400/10 border border-amber-400/20 py-3 text-sm font-semibold text-amber-300 transition-all hover:bg-amber-400/15"
                      >
                        <span className="flex items-center justify-center gap-2">
                          <Smartphone className="h-4 w-4" />
                          I've scanned it
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── Step 3: TOTP Verify ── */}
            {step === 'totp-verify' && (
              <form onSubmit={handleVerify} className="space-y-5">
                <div>
                  <label className="mb-2 block text-xs font-medium text-neutral-400 tracking-wide">
                    6-digit code
                  </label>
                  <input
                    ref={totpInputRef}
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => handleTotpInput(e.target.value)}
                    placeholder="000000"
                    required
                    className="w-full rounded-xl border border-white/8 bg-white/[0.04] py-3 px-4 text-center text-2xl font-mono tracking-[0.5em] text-white placeholder:text-neutral-700 outline-none transition-all focus:border-amber-400/30 focus:ring-1 focus:ring-amber-400/20"
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setStep('totp-setup'); setTotpCode(''); setError(''); fetchQr(); }}
                    className="flex-1 rounded-xl border border-white/8 py-3 text-sm text-neutral-400 hover:text-white hover:border-white/15 transition-all"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={loading || totpCode.length !== 6}
                    className="flex-1 rounded-xl bg-amber-400/10 border border-amber-400/20 py-3 text-sm font-semibold text-amber-300 transition-all hover:bg-amber-400/15 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 mx-auto animate-spin" />
                    ) : (
                      'Verify & Enter'
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-white/5 bg-black/30 px-8 py-4 text-center text-[10px] text-neutral-700 tracking-widest uppercase">
            Authorized access only
          </div>
        </div>
      </div>
    </div>
  );
}
