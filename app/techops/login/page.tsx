'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Shield, AlertCircle, ArrowLeft, Database } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const TECHOPS_PASSCODE = 'mgco101';

function MicrosoftIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

export default function TechOpsLogin() {
  const router = useRouter();
  const [step, setStep] = useState<'passcode' | 'auth'>('passcode');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const supabase = createClient('techops');

  useEffect(() => {
    let active = true;
    const resume = async () => {
      try {
        const response = await fetch('/api/techops/me', { cache: 'no-store' });
        if (active && response.ok) router.replace('/techops/dashboard');
      } catch { /* Keep sign-in available when the network is offline. */ }
    };
    void resume();
    window.addEventListener('pageshow', resume);
    return () => { active = false; window.removeEventListener('pageshow', resume); };
  }, [router]);

  // Catch OAuth errors from both hash (#error_description=) and query (?error=) params
  useEffect(() => {
    const verified = sessionStorage.getItem('techops_verified') === 'true';
    if (verified) setStep('auth');

    const qParams = new URLSearchParams(window.location.search);
    const qError = qParams.get('error');
    if (qError) {
      if (verified) setStep('auth');
      setError(decodeURIComponent(qError.replace(/\+/g, ' ')));
      window.history.replaceState(null, '', window.location.pathname);
      return;
    }

    const hash = window.location.hash;
    if (!hash) return;
    const hParams = new URLSearchParams(hash.replace('#', ''));
    const hError = hParams.get('error_description');
    if (hError) {
      if (verified) setStep('auth');
      setError(decodeURIComponent(hError.replace(/\+/g, ' ')));
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const handlePasscodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode === TECHOPS_PASSCODE) {
      setStep('auth');
      setError('');
      sessionStorage.setItem('techops_verified', 'true');
    } else {
      setError('Invalid passcode. Access denied.');
      setPasscode('');
    }
  };

  const handleMicrosoftSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'azure',
        options: {
          scopes: 'email openid profile',
          redirectTo: `${window.location.origin}/auth/callback?role=TECHOPS`,
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
      setLoading(false);
    }
  };

  if (step === 'passcode') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
        <Card className="w-full max-w-md border-slate-700 bg-slate-800/50 backdrop-blur">
          <CardHeader className="text-center">
            <Link href="/" className="inline-flex items-center justify-center mb-4 text-slate-400 hover:text-white transition-colors">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to portal selection
            </Link>
            <div className="mx-auto mb-4 w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center">
              <Shield className="w-8 h-8 text-blue-500" />
            </div>
            <CardTitle className="text-2xl text-white">
              TechOps Access
            </CardTitle>
            <p className="text-slate-400 mt-2">
              Enter the security passcode to continue
            </p>
          </CardHeader>

          <CardContent>
            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded text-red-500 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                <span className="text-sm">{error}</span>
              </div>
            )}

            <form onSubmit={handlePasscodeSubmit} className="space-y-4">
              <div>
                <label className="text-white text-sm font-medium block mb-2">
                  Security Passcode
                </label>
                <Input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter passcode"
                  className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  required
                  autoFocus
                />
              </div>
              <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700">
                Continue
              </Button>
            </form>

            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-700" />
              <span className="text-xs text-slate-500 uppercase tracking-widest">or</span>
              <div className="h-px flex-1 bg-slate-700" />
            </div>

            <Button
              asChild
              variant="outline"
              className="w-full border-slate-600 bg-slate-700/40 text-white hover:bg-slate-700 hover:text-white"
            >
              <Link href="/crm/login" className="flex items-center justify-center gap-2">
                <Database className="w-4 h-4 text-emerald-400" />
                Access CRM
              </Link>
            </Button>
            <p className="text-xs text-slate-500 text-center mt-3">
              Team CRM — sign in with Microsoft or Google
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <Card className="w-full max-w-md border-slate-700 bg-slate-800/50 backdrop-blur">
        <CardHeader className="text-center">
          <button
            onClick={() => setStep('passcode')}
            className="inline-flex items-center justify-center mb-4 text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </button>
          <div className="mx-auto mb-4 w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center">
            <Shield className="w-8 h-8 text-blue-500" />
          </div>
          <CardTitle className="text-2xl text-white">
            TechOps Sign In
          </CardTitle>
          <p className="text-slate-400 mt-2">
            Sign in with your @mgcotechnologies.com Microsoft account
          </p>
        </CardHeader>

        <CardContent>
          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded text-red-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          <Button
            onClick={handleMicrosoftSignIn}
            disabled={loading}
            className="w-full bg-[#2563EB] hover:bg-[#1d4ed8] text-white flex items-center justify-center gap-3"
          >
            <MicrosoftIcon />
            {loading ? 'Redirecting to Microsoft...' : 'Sign in with Microsoft'}
          </Button>

          <p className="text-xs text-slate-500 text-center mt-4">
            Only @mgcotechnologies.com accounts are permitted
          </p>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-700" />
            <span className="text-xs text-slate-500 uppercase tracking-widest">or</span>
            <div className="h-px flex-1 bg-slate-700" />
          </div>

          <Button
            asChild
            variant="outline"
            className="w-full border-slate-600 bg-slate-700/40 text-white hover:bg-slate-700 hover:text-white"
          >
            <Link href="/crm/login" className="flex items-center justify-center gap-2">
              <Database className="w-4 h-4 text-emerald-400" />
              Access CRM
            </Link>
          </Button>
          <p className="text-xs text-slate-500 text-center mt-3">
            Team CRM — sign in with Microsoft or Google
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
