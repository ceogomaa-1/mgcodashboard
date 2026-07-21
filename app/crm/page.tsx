'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Database, ExternalLink, LogOut, RefreshCw, Loader2 } from 'lucide-react';

// The MG&CO team CRM — the same Twenty workspace embedded in Rue OS1, framed
// full-screen behind the dashboard's Microsoft/Google sign-in gate. The embed
// URL comes from /api/crm/access after the session + allowlist check.
export default function CrmPage() {
  const [state, setState] = useState<'loading' | 'ready' | 'forbidden'>('loading');
  const [embedUrl, setEmbedUrl] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/crm/access', { cache: 'no-store' });
        if (cancelled) return;
        if (res.status === 401) {
          router.replace('/crm/login');
          return;
        }
        if (!res.ok) {
          setState('forbidden');
          return;
        }
        const data = await res.json();
        setEmbedUrl(data.embedUrl);
        setEmail(data.email || '');
        setState('ready');
      } catch {
        if (!cancelled) setState('forbidden');
      }
    })();
    return () => { cancelled = true; };
  }, [router]);

  const refreshEmbed = useCallback(() => {
    if (!iframeRef.current || !embedUrl) return;
    const u = new URL(embedUrl);
    u.searchParams.set('_refresh', String(Date.now()));
    iframeRef.current.src = u.toString();
  }, [embedUrl]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/crm/login');
  };

  if (state === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="flex items-center gap-3 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading CRM...</span>
        </div>
      </div>
    );
  }

  if (state === 'forbidden') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
        <div className="text-center text-slate-400 max-w-md">
          <Database className="w-10 h-10 mx-auto mb-4 text-slate-600" />
          <p className="text-white text-lg font-semibold mb-2">Access denied</p>
          <p className="text-sm mb-6">
            This account isn&apos;t approved for the team CRM. Sign in with your
            @mgcotechnologies.com account, or ask your admin to approve your email.
          </p>
          <button
            onClick={handleSignOut}
            className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
          >
            Sign in with a different account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-slate-900">
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-slate-800 border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center">
            <Database className="w-4 h-4 text-emerald-500" />
          </div>
          <div>
            <span className="text-white text-sm font-semibold">MG&amp;CO CRM</span>
            <span className="hidden sm:inline text-xs text-slate-500 ml-3">Shared team workspace</span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {email && <span className="hidden md:inline text-xs text-slate-500 mr-3">{email}</span>}
          <button
            onClick={refreshEmbed}
            title="Refresh CRM"
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-md transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {embedUrl && (
            <a
              href={embedUrl}
              target="_blank"
              rel="noreferrer"
              title="Open in new tab"
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-md transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
          <button
            onClick={handleSignOut}
            title="Sign out"
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-md transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CRM embed */}
      <div className="flex-1 min-h-0">
        {embedUrl && (
          <iframe
            ref={iframeRef}
            src={embedUrl}
            title="MG&CO CRM"
            className="w-full h-full border-0"
            allow="clipboard-read; clipboard-write"
          />
        )}
      </div>
    </div>
  );
}
