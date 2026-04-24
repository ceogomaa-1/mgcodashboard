'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Phone,
  Globe,
  MapPin,
  Clock,
  PhoneCall,
  Wrench,
  MessageSquare,
  CheckSquare,
  DollarSign,
  Calendar,
  Megaphone,
  StickyNote,
  CheckCircle2,
  Loader2,
  TrendingUp,
  PenLine,
  FileText,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Business Info',   icon: Building2 },
  { id: 2, label: 'Operations',      icon: Wrench },
  { id: 3, label: 'Services & Deal', icon: DollarSign },
  { id: 4, label: 'Review & Sign',   icon: PenLine },
];

const INDUSTRIES = [
  'Restaurant', 'Healthcare / Medical', 'Real Estate', 'Retail',
  'Law Firm', 'Dental / Orthodontics', 'Auto Dealership',
  'Fitness / Gym', 'Home Services', 'Other',
];
const CALL_VOLUMES   = ['Less than 50', '50 – 100', '100 – 250', '250 – 500', '500+', 'Not sure'];
const SETUPS         = ['In-house receptionist', 'Answering / call service', 'Voicemail only', 'No current coverage', 'Other'];
const SERVICES       = ['AI Voice Receptionist', 'Appointment Booking', 'Call Analytics & Reporting', 'SMS Follow-up', 'After-Hours Answering', 'Full Automation Package'];
const BUDGETS        = ['$200 – $500 / mo', '$500 – $1,000 / mo', '$1,000 – $2,000 / mo', '$2,000+ / mo', 'Not sure yet'];
const CONTRACT_LENGTHS  = ['Month-to-month', '3 months', '6 months', '12 months'];
const REFERRAL_SOURCES  = ['LinkedIn', 'Referral from client', 'Cold outreach', 'Social media', 'Google / Website', 'Event / Conference', 'Other'];
const BUSINESS_HOURS    = ['Monday – Friday (9am – 5pm)', 'Monday – Friday (8am – 6pm)', 'Monday – Saturday', '7 Days a Week', '24 / 7', 'Custom hours'];

type FormData = {
  business_name: string; owner_name: string; owner_email: string; phone: string;
  industry: string; website: string; address: string; city: string; state: string; zip_code: string;
  business_hours: string; monthly_call_volume: string; current_setup: string; pain_points: string;
  services_interested: string[]; monthly_budget: string; contract_length: string;
  referral_source: string; notes: string;
  signature_data_url: string;
};

const EMPTY: FormData = {
  business_name: '', owner_name: '', owner_email: '', phone: '',
  industry: '', website: '', address: '', city: '', state: '', zip_code: '',
  business_hours: '', monthly_call_volume: '', current_setup: '', pain_points: '',
  services_interested: [], monthly_budget: '', contract_length: '', referral_source: '', notes: '',
  signature_data_url: '',
};

/* ── Signature Pad Component ── */
function SignaturePad({
  onSigned,
  onClear,
  signed,
}: {
  onSigned: (dataUrl: string) => void;
  onClear: () => void;
  signed: boolean;
}) {
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const lastPos     = useRef<{ x: number; y: number } | null>(null);

  const getXY = (e: React.MouseEvent | React.TouchEvent) => {
    const c   = canvasRef.current!;
    const r   = c.getBoundingClientRect();
    const sx  = c.width  / r.width;
    const sy  = c.height / r.height;
    if ('touches' in e) {
      const t = e.touches[0];
      return { x: (t.clientX - r.left) * sx, y: (t.clientY - r.top) * sy };
    }
    const m = e as React.MouseEvent;
    return { x: (m.clientX - r.left) * sx, y: (m.clientY - r.top) * sy };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    setDrawing(true);
    setHasStrokes(true);
    const ctx = canvasRef.current!.getContext('2d')!;
    const p   = getXY(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    lastPos.current = p;
  };

  const doDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!drawing) return;
    e.preventDefault();
    const ctx = canvasRef.current!.getContext('2d')!;
    ctx.lineWidth   = 2.5;
    ctx.lineCap     = 'round';
    ctx.lineJoin    = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    const p = getXY(e);
    if (lastPos.current) {
      ctx.beginPath();
      ctx.moveTo(lastPos.current.x, lastPos.current.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    lastPos.current = p;
  };

  const endDraw = () => { setDrawing(false); lastPos.current = null; };

  const clearPad = () => {
    const c = canvasRef.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setHasStrokes(false);
    onClear();
  };

  const confirmSign = () => {
    if (!hasStrokes) return;
    onSigned(canvasRef.current!.toDataURL('image/png'));
  };

  if (signed) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/8 px-5 py-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/25">
          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
        </div>
        <div className="flex-1">
          <div className="text-sm font-semibold text-emerald-300">Document signed</div>
          <div className="text-xs text-emerald-600">Signature captured and ready for submission</div>
        </div>
        <button
          type="button"
          onClick={clearPad}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-neutral-400 transition-colors hover:text-white"
        >
          <RotateCcw className="h-3 w-3" /> Re-sign
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#1c2230]">
        {!hasStrokes && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="font-['Caveat',_cursive] text-xl text-white/10 select-none">
              Sign here…
            </span>
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={800}
          height={180}
          style={{ width: '100%', height: '150px', display: 'block' }}
          className="touch-none cursor-crosshair"
          onMouseDown={startDraw}
          onMouseMove={doDraw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={doDraw}
          onTouchEnd={endDraw}
        />
        <div className="absolute bottom-2 left-0 right-0 flex justify-center">
          <div className="h-px w-2/3 bg-white/10" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={clearPad}
          disabled={!hasStrokes}
          className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-medium text-neutral-400 transition-all hover:bg-white/10 hover:text-white disabled:opacity-40"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Clear
        </button>
        <button
          type="button"
          onClick={confirmSign}
          disabled={!hasStrokes}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition-all hover:shadow-orange-500/35 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <PenLine className="h-3.5 w-3.5" /> Confirm Signature
        </button>
      </div>
    </div>
  );
}

/* ── Main Page ── */
export default function NewOnboardingPage() {
  const router = useRouter();
  const [step, setStep]       = useState(1);
  const [form, setForm]       = useState<FormData>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]     = useState('');
  const [done, setDone]       = useState(false);
  const [reviewAcked, setReviewAcked] = useState(false);

  const set = (key: keyof FormData, value: string) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const toggleService = (s: string) =>
    setForm(prev => ({
      ...prev,
      services_interested: prev.services_interested.includes(s)
        ? prev.services_interested.filter(x => x !== s)
        : [...prev.services_interested, s],
    }));

  const validateStep = () => {
    if (step === 1) {
      if (!form.business_name.trim()) return 'Business name is required.';
      if (!form.owner_name.trim())    return 'Owner name is required.';
      if (!form.owner_email.trim())   return 'Email is required.';
      if (!form.phone.trim())         return 'Phone number is required.';
      if (!form.industry)             return 'Please select an industry.';
    }
    if (step === 2) {
      if (!form.business_hours)       return 'Please select business hours.';
      if (!form.monthly_call_volume)  return 'Please select monthly call volume.';
      if (!form.current_setup)        return 'Please select current setup.';
    }
    if (step === 3) {
      if (form.services_interested.length === 0) return 'Please select at least one service.';
      if (!form.monthly_budget)       return 'Please select a monthly budget.';
      if (!form.referral_source)      return 'Please select how they heard about us.';
    }
    if (step === 4) {
      if (!reviewAcked)               return 'Please confirm you have reviewed the proposal.';
      if (!form.signature_data_url)   return 'Please sign the agreement before submitting.';
    }
    return '';
  };

  const next = () => {
    const err = validateStep();
    if (err) { setError(err); return; }
    setError('');
    setStep(s => s + 1);
  };

  const back = () => { setError(''); setStep(s => s - 1); };

  const submit = async () => {
    const err = validateStep();
    if (err) { setError(err); return; }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/salesrep/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          proposal_signed_at: new Date().toISOString(),
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error || 'Submission failed');
      }
      setDone(true);
    } catch (e: any) {
      setError(e.message || 'Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  /* ── Success screen ── */
  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0f1117] p-4">
        <div className="pointer-events-none fixed inset-0">
          <div className="absolute left-1/4 top-1/4 h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-500/10 blur-[100px]" />
          <div className="absolute right-1/4 bottom-1/4 h-[350px] w-[350px] rounded-full bg-blue-500/8 blur-[90px]" />
        </div>
        <div className="relative z-10 w-full max-w-md text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full border border-orange-500/20 bg-orange-500/10 shadow-[0_0_40px_rgba(249,115,22,0.2)]">
            <CheckCircle2 className="h-10 w-10 text-orange-400" />
          </div>
          <h2 className="text-3xl font-extrabold text-white">Submitted!</h2>
          <p className="mt-3 text-neutral-400">
            <span className="font-semibold text-white">{form.business_name}</span> has been sent to TechOps for review, along with the signed proposal.
          </p>
          <div className="mt-8 flex flex-col gap-3">
            <button
              onClick={() => { setDone(false); setForm(EMPTY); setStep(1); setReviewAcked(false); }}
              className="rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition-all hover:shadow-orange-500/35"
            >
              Submit Another Client
            </button>
            <Link
              href="/salesrep/dashboard"
              className="rounded-xl border border-white/10 px-6 py-3 text-sm font-medium text-neutral-400 transition-colors hover:text-white"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f1117] text-white">
      {/* Background */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute -left-40 -top-40 h-[550px] w-[550px] rounded-full bg-orange-500/10 blur-[120px]" />
        <div className="absolute -right-40 top-0 h-[500px] w-[500px] rounded-full bg-blue-500/8 blur-[110px]" />
        <div className="absolute bottom-0 left-1/2 h-[300px] w-[300px] -translate-x-1/2 rounded-full bg-white/[0.04] blur-[80px]" />
        <div
          className="absolute inset-0 opacity-[0.1]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.4) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
      </div>

      {/* Nav */}
      <nav className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0f1117]/80 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-6 py-4">
          <Link
            href="/salesrep/dashboard"
            className="flex items-center gap-2 text-sm text-neutral-500 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <div className="flex items-center gap-1.5 text-sm">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-amber-400">
              <TrendingUp className="h-3 w-3 text-white" />
            </div>
            <span className="font-semibold text-white">New Client Onboarding</span>
          </div>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-3xl px-6 py-10">
        {/* Step Indicator */}
        <div className="mb-10">
          <div className="flex items-center justify-between">
            {STEPS.map((s, i) => {
              const Icon   = s.icon;
              const active = step === s.id;
              const isDone = step > s.id;
              return (
                <div key={s.id} className="flex flex-1 items-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-300 ${
                      isDone  ? 'border-orange-500/50 bg-orange-600 text-white shadow-[0_0_15px_rgba(249,115,22,0.3)]'
                      : active ? 'border-orange-500/50 bg-orange-500/15 text-orange-300'
                      : 'border-white/10 bg-white/[0.03] text-neutral-600'
                    }`}>
                      {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                    </div>
                    <span className={`hidden sm:block text-xs font-medium ${
                      active ? 'text-orange-300' : isDone ? 'text-neutral-400' : 'text-neutral-700'
                    }`}>
                      {s.label}
                    </span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className={`mx-2 mb-4 h-px flex-1 transition-all duration-500 ${
                      step > s.id ? 'bg-orange-500/40' : 'bg-white/[0.07]'
                    }`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Form Card */}
        <div className="overflow-hidden rounded-3xl border border-white/[0.08] bg-[#151923]/70 backdrop-blur-sm">
          <div className="h-px bg-gradient-to-r from-transparent via-orange-500/40 to-transparent" />

          <div className="p-8">
            {error && (
              <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/8 px-4 py-3 text-sm text-red-300">
                {error}
              </div>
            )}

            {/* ── STEP 1: Business Information ── */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">Business Information</h2>
                  <p className="mt-1 text-sm text-neutral-500">Start with the basics about this prospect.</p>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field icon={Building2} label="Business Name" required>
                    <input value={form.business_name} onChange={e => set('business_name', e.target.value)} placeholder="Acme Restaurant" className={inputCls} />
                  </Field>
                  <Field icon={Building2} label="Industry" required>
                    <select value={form.industry} onChange={e => set('industry', e.target.value)} className={inputCls}>
                      <option value="">Select industry…</option>
                      {INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </Field>
                  <Field icon={Building2} label="Owner / Contact Name" required>
                    <input value={form.owner_name} onChange={e => set('owner_name', e.target.value)} placeholder="John Smith" className={inputCls} />
                  </Field>
                  <Field icon={Phone} label="Phone Number" required>
                    <input type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+1 (555) 000-0000" className={inputCls} />
                  </Field>
                  <Field icon={Building2} label="Email Address" required>
                    <input type="email" value={form.owner_email} onChange={e => set('owner_email', e.target.value)} placeholder="owner@business.com" className={inputCls} />
                  </Field>
                  <Field icon={Globe} label="Website">
                    <input value={form.website} onChange={e => set('website', e.target.value)} placeholder="www.business.com" className={inputCls} />
                  </Field>
                </div>
                <div>
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-600">Location (optional)</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field icon={MapPin} label="Street Address">
                      <input value={form.address} onChange={e => set('address', e.target.value)} placeholder="123 Main St" className={inputCls} />
                    </Field>
                    <Field icon={MapPin} label="City">
                      <input value={form.city} onChange={e => set('city', e.target.value)} placeholder="Toronto" className={inputCls} />
                    </Field>
                    <Field icon={MapPin} label="Province / State">
                      <input value={form.state} onChange={e => set('state', e.target.value)} placeholder="ON" className={inputCls} />
                    </Field>
                    <Field icon={MapPin} label="Postal / Zip Code">
                      <input value={form.zip_code} onChange={e => set('zip_code', e.target.value)} placeholder="M5V 1J1" className={inputCls} />
                    </Field>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 2: Current Operations ── */}
            {step === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">Current Operations</h2>
                  <p className="mt-1 text-sm text-neutral-500">Help us understand how they currently handle calls.</p>
                </div>
                <Field icon={Clock} label="Business Hours" required>
                  <select value={form.business_hours} onChange={e => set('business_hours', e.target.value)} className={inputCls}>
                    <option value="">Select hours…</option>
                    {BUSINESS_HOURS.map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                </Field>
                <Field icon={PhoneCall} label="Estimated Monthly Call Volume" required>
                  <select value={form.monthly_call_volume} onChange={e => set('monthly_call_volume', e.target.value)} className={inputCls}>
                    <option value="">Select volume…</option>
                    {CALL_VOLUMES.map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                </Field>
                <Field icon={Wrench} label="Current Receptionist Setup" required>
                  <select value={form.current_setup} onChange={e => set('current_setup', e.target.value)} className={inputCls}>
                    <option value="">Select setup…</option>
                    {SETUPS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
                <Field icon={MessageSquare} label="Main Pain Points / Challenges">
                  <textarea
                    value={form.pain_points}
                    onChange={e => set('pain_points', e.target.value)}
                    placeholder="Describe what problems they're facing — missed calls, no after-hours coverage, etc."
                    rows={4}
                    className={`${inputCls} resize-none`}
                  />
                </Field>
              </div>
            )}

            {/* ── STEP 3: Services & Deal ── */}
            {step === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white">Services & Deal Details</h2>
                  <p className="mt-1 text-sm text-neutral-500">What are they interested in and what's the deal structure?</p>
                </div>
                <div>
                  <label className="mb-3 block text-sm font-medium text-neutral-300">
                    Services Interested In <span className="text-orange-400">*</span>
                  </label>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {SERVICES.map(svc => {
                      const checked = form.services_interested.includes(svc);
                      return (
                        <button
                          key={svc}
                          type="button"
                          onClick={() => toggleService(svc)}
                          className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-all ${
                            checked
                              ? 'border-orange-500/40 bg-orange-500/10 text-orange-100'
                              : 'border-white/[0.07] bg-white/[0.02] text-neutral-400 hover:border-white/15 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                            checked ? 'border-orange-500 bg-orange-600' : 'border-white/15'
                          }`}>
                            {checked && <CheckSquare className="h-3 w-3 text-white" />}
                          </div>
                          {svc}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field icon={DollarSign} label="Monthly Budget" required>
                    <select value={form.monthly_budget} onChange={e => set('monthly_budget', e.target.value)} className={inputCls}>
                      <option value="">Select budget…</option>
                      {BUDGETS.map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </Field>
                  <Field icon={Calendar} label="Preferred Contract Length">
                    <select value={form.contract_length} onChange={e => set('contract_length', e.target.value)} className={inputCls}>
                      <option value="">Select length…</option>
                      {CONTRACT_LENGTHS.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field icon={Megaphone} label="How Did They Hear About Us?" required className="sm:col-span-2">
                    <select value={form.referral_source} onChange={e => set('referral_source', e.target.value)} className={inputCls}>
                      <option value="">Select source…</option>
                      {REFERRAL_SOURCES.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </Field>
                </div>
                <Field icon={StickyNote} label="Additional Notes">
                  <textarea
                    value={form.notes}
                    onChange={e => set('notes', e.target.value)}
                    placeholder="Anything else TechOps should know when setting up this account…"
                    rows={4}
                    className={`${inputCls} resize-none`}
                  />
                </Field>
              </div>
            )}

            {/* ── STEP 4: Review & Sign ── */}
            {step === 4 && (
              <div className="space-y-7">
                <div>
                  <h2 className="text-xl font-bold text-white">Review Proposal & Sign</h2>
                  <p className="mt-1 text-sm text-neutral-500">
                    Review the MG&CO proposal with your client, then collect their e-signature below.
                  </p>
                </div>

                {/* PDF Viewer */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm font-medium text-neutral-300">
                      <FileText className="h-3.5 w-3.5 text-orange-400" />
                      MG&CO Proposal Document
                    </label>
                    <a
                      href="/mgco-proposal.pdf"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-neutral-400 transition-all hover:bg-white/[0.09] hover:text-white"
                    >
                      Open in tab <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1c2230]">
                    <iframe
                      src="/mgco-proposal.pdf"
                      title="MG&CO Restaurant Proposal"
                      className="w-full"
                      style={{ height: '480px', border: 'none' }}
                    />
                  </div>
                  <p className="text-[11px] text-neutral-700">
                    If the PDF does not display, use the "Open in tab" link above or ensure the file is placed at <code className="text-neutral-500">public/mgco-proposal.pdf</code>.
                  </p>
                </div>

                {/* Acknowledgement */}
                <button
                  type="button"
                  onClick={() => setReviewAcked(a => !a)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-sm text-left transition-all ${
                    reviewAcked
                      ? 'border-orange-500/40 bg-orange-500/8 text-orange-100'
                      : 'border-white/[0.08] bg-white/[0.02] text-neutral-400 hover:border-white/15'
                  }`}
                >
                  <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                    reviewAcked ? 'border-orange-500 bg-orange-600' : 'border-white/15'
                  }`}>
                    {reviewAcked && <CheckSquare className="h-3 w-3 text-white" />}
                  </div>
                  I confirm that I have reviewed the MG&CO proposal with the client and they agree to the terms outlined.
                </button>

                {/* Signature Section */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <PenLine className="h-3.5 w-3.5 text-orange-400" />
                    <label className="text-sm font-medium text-neutral-300">
                      Client Signature <span className="text-orange-400">*</span>
                    </label>
                  </div>
                  <div className={`rounded-2xl border p-4 transition-all ${
                    reviewAcked
                      ? 'border-white/[0.08] bg-[#151923]/60'
                      : 'border-white/[0.04] bg-[#151923]/30 opacity-50 pointer-events-none'
                  }`}>
                    {!reviewAcked && (
                      <p className="mb-3 text-xs text-neutral-600">
                        Please confirm you've reviewed the proposal above before signing.
                      </p>
                    )}
                    <SignaturePad
                      signed={!!form.signature_data_url}
                      onSigned={dataUrl => set('signature_data_url', dataUrl)}
                      onClear={() => set('signature_data_url', '')}
                    />
                  </div>
                  <p className="text-[11px] text-neutral-700">
                    By signing, the client acknowledges they have reviewed and agree to the MG&CO service proposal and terms.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-white/[0.06] bg-[#0f1117]/40 px-8 py-5">
            <div>
              {step > 1 && (
                <button
                  onClick={back}
                  className="flex items-center gap-2 rounded-xl border border-white/10 px-5 py-2.5 text-sm font-medium text-neutral-400 transition-colors hover:text-white hover:bg-white/[0.04]"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-neutral-700">Step {step} of {STEPS.length}</span>
              {step < STEPS.length ? (
                <button
                  onClick={next}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition-all hover:shadow-orange-500/35 active:scale-[0.98]"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={submit}
                  disabled={submitting}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-6 py-2.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition-all hover:shadow-orange-500/35 disabled:opacity-60 active:scale-[0.98]"
                >
                  {submitting
                    ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</>
                    : <><CheckCircle2 className="h-4 w-4" /> Submit to TechOps</>}
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-white/[0.09] bg-[#1c2230]/80 px-4 py-2.5 text-sm text-white placeholder:text-neutral-700 outline-none transition-all focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/25 [&>option]:bg-[#1c2230]';

function Field({
  icon: Icon,
  label,
  required,
  children,
  className = '',
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-2 flex items-center gap-1.5 text-sm font-medium text-neutral-300">
        <Icon className="h-3.5 w-3.5 text-neutral-600" />
        {label}
        {required && <span className="text-orange-400">*</span>}
      </label>
      {children}
    </div>
  );
}
