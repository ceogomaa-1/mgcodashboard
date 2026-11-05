'use client'

import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function ClientLoginPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient('client'), [])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [email,setEmail]=useState('')
  const [sending,setSending]=useState(false)
  const [sent,setSent]=useState(false)
  const [cooldown,setCooldown]=useState(0)

  useEffect(()=>{
    if(new URLSearchParams(window.location.search).has('error'))setError('That sign-in link has expired or was already used. Enter your email below to get a new one.')
  },[])
  useEffect(()=>{if(!cooldown)return;const timer=setTimeout(()=>setCooldown(c=>c-1),1000);return()=>clearTimeout(timer)},[cooldown])

  async function loginWithEmail(event:FormEvent) {
    event.preventDefault();if(sending||loading||cooldown)return
    setSending(true);setError(null)
    try {
      const res=await fetch('/api/auth/send-client-magic-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.trim()})})
      if(!res.ok){setError(res.status===429?'Please wait a minute before requesting another link.':'We could not send your sign-in link just yet. Please try again shortly.');if(res.status===429)setCooldown(60);return}
      setSent(true);setCooldown(60)
    }catch{setError('Check your internet connection and try again.')}
    finally{setSending(false)}
  }

  useEffect(() => {
    let active = true
    const resume = async () => {
      try {
        const response = await fetch('/api/client/me', { cache: 'no-store' })
        if (active && response.ok) router.replace('/client/dashboard')
      } catch { /* Keep sign-in available when the network is offline. */ }
    }
    void resume()
    window.addEventListener('pageshow', resume)
    return () => { active = false; window.removeEventListener('pageshow', resume) }
  }, [router])

  async function loginWithGoogle() {
    setLoading(true)
    setError(null)

    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : process.env.NEXT_PUBLIC_SITE_URL

      if (!origin) throw new Error('Missing site URL (window.location.origin unavailable)')

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${origin}/auth/callback?role=CLIENT`,
        },
      })

      if (error) throw error
      // user will be redirected by Supabase
    } catch {
      setError('Google sign-in could not start. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-6">
        <h1 className="text-2xl font-semibold">Client Login</h1>
        <div className="text-white/60 mt-2">
          Use the email assigned to your client profile. No Google account or password needed.
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={loginWithEmail} className="mt-6 space-y-3">
          <label htmlFor="client-email" className="block text-sm font-medium">Email address</label>
          <input id="client-email" name="email" type="email" autoComplete="email" inputMode="email" required maxLength={254} value={email} onChange={event=>{setEmail(event.target.value);setSent(false)}} placeholder="you@yourbusiness.com" className="w-full rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-base text-white outline-none focus:border-orange-300" />
          <button type="submit" disabled={sending||loading||cooldown>0} className="w-full rounded-xl bg-[#edb07d] px-4 py-3 font-semibold text-black hover:bg-[#f2c49f] disabled:opacity-60">{sending?'Sending sign-in link…':cooldown?`Send again in ${cooldown}s`:sent?'Send another link':'Continue with email'}</button>
        </form>
        {sent&&<div role="status" className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-400/10 p-4 text-sm text-emerald-100"><p className="font-semibold">Check your inbox</p><p className="mt-1 leading-relaxed">If {email.trim()} matches your client profile, you’ll receive a private sign-in link. Open it to go straight to your dashboard. Check your spam folder too.</p></div>}
        <div className="mt-6 flex items-center gap-3 text-xs text-white/40"><span className="h-px flex-1 bg-white/10"/>or<span className="h-px flex-1 bg-white/10"/></div>
        <button
          onClick={loginWithGoogle}
          disabled={loading||sending}
          className="mt-4 w-full px-4 py-3 rounded-xl bg-white text-black font-semibold hover:opacity-90 disabled:opacity-60"
        >
          {loading ? 'Redirecting…' : 'Continue with Google'}
        </button>

        <button
          onClick={() => router.push('/')}
          className="mt-3 w-full px-4 py-3 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10"
        >
          Back
        </button>
      </div>
    </div>
  )
}
