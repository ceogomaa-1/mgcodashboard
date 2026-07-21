'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Database, AlertCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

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

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

export default function CrmLogin() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState<'azure' | 'google' | null>(null);

  const supabase = createClient();

  // Catch OAuth errors from both hash (#error_description=) and query (?error=) params
  useEffect(() => {
    const qParams = new URLSearchParams(window.location.search);
    const qError = qParams.get('error');
    if (qError) {
      setError(decodeURIComponent(qError.replace(/\+/g, ' ')));
      window.history.replaceState(null, '', window.location.pathname);
      return;
    }

    const hash = window.location.hash;
    if (!hash) return;
    const hParams = new URLSearchParams(hash.replace('#', ''));
    const hError = hParams.get('error_description');
    if (hError) {
      setError(decodeURIComponent(hError.replace(/\+/g, ' ')));
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const handleSignIn = async (provider: 'azure' | 'google') => {
    setLoading(provider);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          scopes: 'email openid profile',
          redirectTo: `${window.location.origin}/auth/callback?role=CRM`,
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <Card className="w-full max-w-md border-slate-700 bg-slate-800/50 backdrop-blur">
        <CardHeader className="text-center">
          <Link href="/techops/login" className="inline-flex items-center justify-center mb-4 text-slate-400 hover:text-white transition-colors">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to TechOps
          </Link>
          <div className="mx-auto mb-4 w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center">
            <Database className="w-8 h-8 text-emerald-500" />
          </div>
          <CardTitle className="text-2xl text-white">
            MG&amp;CO CRM
          </CardTitle>
          <p className="text-slate-400 mt-2">
            Sign in to access the team CRM
          </p>
        </CardHeader>

        <CardContent>
          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded text-red-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          <div className="space-y-3">
            <Button
              onClick={() => handleSignIn('azure')}
              disabled={loading !== null}
              className="w-full bg-[#2563EB] hover:bg-[#1d4ed8] text-white flex items-center justify-center gap-3"
            >
              <MicrosoftIcon />
              {loading === 'azure' ? 'Redirecting to Microsoft...' : 'Sign in with Microsoft'}
            </Button>

            <Button
              onClick={() => handleSignIn('google')}
              disabled={loading !== null}
              className="w-full bg-white hover:bg-slate-100 text-slate-800 flex items-center justify-center gap-3"
            >
              <GoogleIcon />
              {loading === 'google' ? 'Redirecting to Google...' : 'Sign in with Google'}
            </Button>
          </div>

          <p className="text-xs text-slate-500 text-center mt-4">
            Microsoft: @mgcotechnologies.com accounts only &middot; Google: any account
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
