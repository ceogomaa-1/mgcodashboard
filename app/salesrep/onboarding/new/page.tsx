'use client';

import { useRef, useState, useId, isValidElement, cloneElement } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { SalesSidebar } from '@/components/sales/sidebar';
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
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#242320]">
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
          className="sales-primary"
        >
          <PenLine className="h-3.5 w-3.5" /> Confirm Signature
        </button>
      </div>
    </div>
  );
}

/* ── Main Page ── */
export default function NewOnboardingPage() {
  const reduceMotion = useReducedMotion();
  const [direction, setDirection] = useState(1);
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
    setDirection(1);
    setStep(s => s + 1);
  };

  const back = () => { setError(''); setDirection(-1); setStep(s => s - 1); };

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
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  /* ── Success screen ── */
  if (done) {
    return (
      <div className="sales-workspace sales-onboarding"><SalesSidebar active="new"/><main className="sales-main sales-success"><div className="sales-panel sales-success-card">
        <div className="relative z-10 w-full max-w-md text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full border border-[#dbb28c]/20 bg-[#dbb28c]/10 ">
            <CheckCircle2 className="h-10 w-10 text-[#dbb28c]" />
          </div>
          <h2 className="text-3xl font-medium text-white">Submitted!</h2>
          <p className="mt-3 text-neutral-400">
            <span className="font-semibold text-white">{form.business_name}</span> has been sent to TechOps for review, along with the signed proposal.
          </p>
          <div className="mt-8 flex flex-col gap-3">
            <button
              onClick={() => { setDone(false); setForm(EMPTY); setStep(1); setReviewAcked(false); }}
              className="sales-primary"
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
      </div></main></div>
    );
  }

  return (
    <div className="sales-workspace sales-onboarding">
      <a className="sales-skip" href="#onboarding-main">Skip to form</a>
      <SalesSidebar active="new"/>
      <main id="onboarding-main" className="sales-main">
        <header className="sales-topbar"><span><Link href="/salesrep/dashboard">Workspace</Link><ArrowRight size={13}/><strong>New client</strong></span><Link className="sales-text-button" href="/salesrep/dashboard"><ArrowLeft size={15}/> Back to overview</Link></header>
        <div className="sales-heading"><div><span className="sales-eyebrow">CLIENT ONBOARDING</span><h1>Let’s get to know your client.</h1><p>A few details now. A smooth handoff to TechOps.</p></div><span className="sales-period">Step {step} of {STEPS.length}</span></div>
        <div className="sales-intake-layout">
          <aside className="sales-intake-guide" aria-label="Onboarding progress"><ol>{STEPS.map(s => {
            const active = step === s.id; const complete = step > s.id;
            return <li key={s.id} aria-current={active ? 'step' : undefined} className={complete ? 'is-complete' : ''}><span className="sales-step-number">{complete ? <CheckCircle2 size={17}/> : String(s.id).padStart(2, '0')}</span><span><strong>{s.label}</strong><small>{s.id === 1 ? 'The business and your contact' : s.id === 2 ? 'How they work today' : s.id === 3 ? 'The right fit for their business' : 'One final look, then sign'}</small></span></li>;
          })}</ol><div className="sales-guide-note"><FileText size={20}/><h3>A thoughtful first step.</h3><p>We’ll use these details to prepare the client’s setup. You can move back through the steps before submitting.</p></div></aside>
        {/* Form Card */}
        <div className="sales-panel sales-intake-card">

          <div className="sales-intake-body">
            {error && (
              <div role="alert" className="sales-error">
                {error}
              </div>
            )}

            {/* ── STEP 1: Business Information ── */}
            <AnimatePresence mode="wait" initial={false}><motion.div key={step} initial={{ opacity: 0, x: reduceMotion ? 0 : direction * 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduceMotion ? 0 : direction * -8 }} transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}>
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-medium text-white">Business Information</h2>
                  <p className="mt-1 text-sm text-[#a9a39a]">The business details and the person we’ll be working with.</p>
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
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#a9a39a]">Location (optional)</p>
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
                  <h2 className="text-xl font-medium text-white">Current Operations</h2>
                  <p className="mt-1 text-sm text-[#a9a39a]">Help us understand how they currently handle calls.</p>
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
                  <h2 className="text-xl font-medium text-white">Services & Deal Details</h2>
                  <p className="mt-1 text-sm text-[#a9a39a]">What are they interested in and what is the deal structure?</p>
                </div>
                <div>
                  <label className="mb-3 block text-sm font-medium text-neutral-300">
                    Services Interested In <span className="text-[#dbb28c]">*</span>
                  </label>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {SERVICES.map(svc => {
                      const checked = form.services_interested.includes(svc);
                      return (
                        <button
                          key={svc}
                          type="button"
                          aria-pressed={checked}
                          onClick={() => toggleService(svc)}
                          className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-all ${
                            checked
                              ? 'border-[#dbb28c]/40 bg-[#dbb28c]/10 text-[#ead8c4]'
                              : 'border-white/[0.07] bg-white/[0.02] text-neutral-400 hover:border-white/15 hover:bg-white/[0.04]'
                          }`}
                        >
                          <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                            checked ? 'border-[#dbb28c] bg-[#8d7255]' : 'border-white/15'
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
                  <h2 className="text-xl font-medium text-white">Review Proposal & Sign</h2>
                  <p className="mt-1 text-sm text-[#a9a39a]">
                    Review the MG&CO proposal with your client, then collect their e-signature below.
                  </p>
                </div>

                {/* PDF Viewer */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm font-medium text-neutral-300">
                      <FileText className="h-3.5 w-3.5 text-[#dbb28c]" />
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
                  <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#242320]">
                    <iframe
                      src="/mgco-proposal.pdf"
                      title="MG&CO Restaurant Proposal"
                      className="w-full"
                      style={{ height: '480px', border: 'none' }}
                    />
                  </div>
                  <p className="text-[11px] text-[#a9a39a]">
                    If the proposal does not display, select “Open in tab” to review it with your client.
                  </p>
                </div>

                {/* Acknowledgement */}
                <button
                  type="button"
                  aria-pressed={reviewAcked}
                  onClick={() => setReviewAcked(a => !a)}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-sm text-left transition-all ${
                    reviewAcked
                      ? 'border-[#dbb28c]/40 bg-[#dbb28c]/10 text-[#ead8c4]'
                      : 'border-white/[0.08] bg-white/[0.02] text-neutral-400 hover:border-white/15'
                  }`}
                >
                  <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                    reviewAcked ? 'border-[#dbb28c] bg-[#8d7255]' : 'border-white/15'
                  }`}>
                    {reviewAcked && <CheckSquare className="h-3 w-3 text-white" />}
                  </div>
                  I confirm that I have reviewed the MG&CO proposal with the client and they agree to the terms outlined.
                </button>

                {/* Signature Section */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <PenLine className="h-3.5 w-3.5 text-[#dbb28c]" />
                    <label className="text-sm font-medium text-neutral-300">
                      Client Signature <span className="text-[#dbb28c]">*</span>
                    </label>
                  </div>
                  <div className={`rounded-2xl border p-4 transition-all ${
                    reviewAcked
                      ? 'border-white/[0.08] bg-[#242320]/60'
                      : 'border-white/[0.04] bg-[#242320]/30 opacity-50 pointer-events-none'
                  }`}>
                    {!reviewAcked && (
                      <p className="mb-3 text-xs text-[#a9a39a]">
                        Please confirm you have reviewed the proposal above before signing.
                      </p>
                    )}
                    <SignaturePad
                      signed={!!form.signature_data_url}
                      onSigned={dataUrl => set('signature_data_url', dataUrl)}
                      onClear={() => set('signature_data_url', '')}
                    />
                  </div>
                  <p className="text-[11px] text-[#a9a39a]">
                    By signing, the client acknowledges they have reviewed and agree to the MG&CO service proposal and terms.
                  </p>
                </div>
              </div>
            )}
            </motion.div></AnimatePresence>
          </div>

          {/* Footer */}
          <div className="sales-intake-footer">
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
              <span className="text-xs text-[#a9a39a]">Step {step} of {STEPS.length}</span>
              {step < STEPS.length ? (
                <button
                  onClick={next}
                  className="sales-primary"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={submit}
                  disabled={submitting}
                  className="sales-primary"
                >
                  {submitting
                    ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</>
                    : <><CheckCircle2 className="h-4 w-4" /> Submit to TechOps</>}
                </button>
              )}
            </div>
          </div>
        </div></div>
      </main>
    </div>
  );
}

const inputCls = 'sales-input';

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
  const fieldId = useId();
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="mb-2 flex items-center gap-1.5 text-sm font-medium text-neutral-300">
        <Icon className="h-3.5 w-3.5 text-[#a9a39a]" />
        {label}
        {required && <span className="text-[#dbb28c]">*</span>}
      </label>
      <div id={fieldId + '-group'}>{isValidElement<{ id?: string; required?: boolean }>(children) ? cloneElement(children, { id: fieldId, required }) : children}</div>
    </div>
  );
}
