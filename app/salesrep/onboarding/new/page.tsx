'use client';

import { useState } from 'react';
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
} from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Business Info',    icon: Building2 },
  { id: 2, label: 'Operations',       icon: Wrench },
  { id: 3, label: 'Services & Deal',  icon: DollarSign },
];

const INDUSTRIES = [
  'Restaurant', 'Healthcare / Medical', 'Real Estate', 'Retail',
  'Law Firm', 'Dental / Orthodontics', 'Auto Dealership',
  'Fitness / Gym', 'Home Services', 'Other',
];

const CALL_VOLUMES = ['Less than 50', '50 – 100', '100 – 250', '250 – 500', '500+', 'Not sure'];

const SETUPS = [
  'In-house receptionist',
  'Answering / call service',
  'Voicemail only',
  'No current coverage',
  'Other',
];

const SERVICES = [
  'AI Voice Receptionist',
  'Appointment Booking',
  'Call Analytics & Reporting',
  'SMS Follow-up',
  'After-Hours Answering',
  'Full Automation Package',
];

const BUDGETS = ['$200 – $500 / mo', '$500 – $1,000 / mo', '$1,000 – $2,000 / mo', '$2,000+ / mo', 'Not sure yet'];
const CONTRACT_LENGTHS = ['Month-to-month', '3 months', '6 months', '12 months'];
const REFERRAL_SOURCES = ['LinkedIn', 'Referral from client', 'Cold outreach', 'Social media', 'Google / Website', 'Event / Conference', 'Other'];
const BUSINESS_HOURS = ['Monday – Friday (9am – 5pm)', 'Monday – Friday (8am – 6pm)', 'Monday – Saturday', '7 Days a Week', '24 / 7', 'Custom hours'];

type FormData = {
  business_name: string;
  owner_name: string;
  owner_email: string;
  phone: string;
  industry: string;
  website: string;
  address: string;
  city: string;
  state: string;
  zip_code: string;
  business_hours: string;
  monthly_call_volume: string;
  current_setup: string;
  pain_points: string;
  services_interested: string[];
  monthly_budget: string;
  contract_length: string;
  referral_source: string;
  notes: string;
};

const EMPTY: FormData = {
  business_name: '', owner_name: '', owner_email: '', phone: '',
  industry: '', website: '', address: '', city: '', state: '', zip_code: '',
  business_hours: '', monthly_call_volume: '', current_setup: '', pain_points: '',
  services_interested: [], monthly_budget: '', contract_length: '',
  referral_source: '', notes: '',
};

export default function NewOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormData>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const set = (key: keyof FormData, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const toggleService = (s: string) =>
    setForm((prev) => ({
      ...prev,
      services_interested: prev.services_interested.includes(s)
        ? prev.services_interested.filter((x) => x !== s)
        : [...prev.services_interested, s],
    }));

  const validateStep = () => {
    if (step === 1) {
      if (!form.business_name.trim()) return 'Business name is required.';
      if (!form.owner_name.trim()) return 'Owner name is required.';
      if (!form.owner_email.trim()) return 'Email is required.';
      if (!form.phone.trim()) return 'Phone number is required.';
      if (!form.industry) return 'Please select an industry.';
    }
    if (step === 2) {
      if (!form.business_hours) return 'Please select business hours.';
      if (!form.monthly_call_volume) return 'Please select monthly call volume.';
      if (!form.current_setup) return 'Please select current setup.';
    }
    if (step === 3) {
      if (form.services_interested.length === 0) return 'Please select at least one service.';
      if (!form.monthly_budget) return 'Please select a monthly budget.';
      if (!form.referral_source) return 'Please select how they heard about us.';
    }
    return '';
  };

  const next = () => {
    const err = validateStep();
    if (err) { setError(err); return; }
    setError('');
    setStep((s) => s + 1);
  };

  const back = () => { setError(''); setStep((s) => s - 1); };

  const submit = async () => {
    const err = validateStep();
    if (err) { setError(err); return; }
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/salesrep/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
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

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#030303] p-4">
        <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(139,92,246,0.12),transparent_55%)]" />
        <div className="relative z-10 max-w-md w-full text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full border border-violet-500/20 bg-violet-500/10 shadow-[0_0_40px_rgba(139,92,246,0.25)]">
            <CheckCircle2 className="h-10 w-10 text-violet-400" />
          </div>
          <h2 className="text-3xl font-extrabold text-white">Submitted!</h2>
          <p className="mt-3 text-neutral-400">
            <span className="font-semibold text-white">{form.business_name}</span> has been sent to TechOps for review. You'll see the status update in your submissions.
          </p>
          <div className="mt-8 flex flex-col gap-3">
            <button
              onClick={() => { setDone(false); setForm(EMPTY); setStep(1); }}
              className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-[0_0_20px_rgba(139,92,246,0.3)]"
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
    <div className="min-h-screen bg-[#030303] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(139,92,246,0.08),transparent_50%),radial-gradient(circle_at_70%_80%,rgba(245,158,11,0.05),transparent_50%)]" />

      {/* Nav */}
      <nav className="sticky top-0 z-30 border-b border-white/5 bg-zinc-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-6 py-4">
          <Link href="/salesrep/dashboard" className="flex items-center gap-2 text-sm text-neutral-500 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <div className="flex items-center gap-1.5 text-sm">
            <TrendingUp className="h-4 w-4 text-violet-400" />
            <span className="font-semibold text-white">New Client Onboarding</span>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-3xl px-6 py-10">
        {/* Step indicator */}
        <div className="mb-10">
          <div className="flex items-center justify-between">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const active = step === s.id;
              const done = step > s.id;
              return (
                <div key={s.id} className="flex flex-1 items-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-all duration-300 ${
                      done  ? 'border-violet-500/50 bg-violet-600 text-white shadow-[0_0_15px_rgba(139,92,246,0.3)]'
                      : active ? 'border-violet-500/50 bg-violet-500/15 text-violet-300'
                      : 'border-white/10 bg-zinc-900/60 text-neutral-600'
                    }`}>
                      {done ? <CheckCircle2 className="h-4.5 w-4.5" /> : <Icon className="h-4.5 w-4.5" />}
                    </div>
                    <span className={`text-xs font-medium ${active ? 'text-violet-300' : done ? 'text-neutral-400' : 'text-neutral-600'}`}>
                      {s.label}
                    </span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className={`mx-2 mb-4 h-px flex-1 transition-all duration-500 ${step > s.id ? 'bg-violet-500/40' : 'bg-white/8'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Form card */}
        <div className="rounded-3xl border border-white/8 bg-zinc-900/50 backdrop-blur-sm overflow-hidden">
          <div className="h-0.5 bg-gradient-to-r from-transparent via-violet-500/50 to-transparent" />

          <div className="p-8">
            {/* Error */}
            {error && (
              <div className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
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
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">Location (optional)</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field icon={MapPin} label="Street Address">
                      <input value={form.address} onChange={e => set('address', e.target.value)} placeholder="123 Main St" className={inputCls} />
                    </Field>
                    <Field icon={MapPin} label="City">
                      <input value={form.city} onChange={e => set('city', e.target.value)} placeholder="New York" className={inputCls} />
                    </Field>
                    <Field icon={MapPin} label="State">
                      <input value={form.state} onChange={e => set('state', e.target.value)} placeholder="NY" className={inputCls} />
                    </Field>
                    <Field icon={MapPin} label="Zip Code">
                      <input value={form.zip_code} onChange={e => set('zip_code', e.target.value)} placeholder="10001" className={inputCls} />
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

                {/* Services checkboxes */}
                <div>
                  <label className="mb-3 block text-sm font-medium text-neutral-300">
                    Services Interested In <span className="text-violet-400">*</span>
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
                              ? 'border-violet-500/40 bg-violet-500/10 text-violet-200'
                              : 'border-white/8 bg-zinc-800/40 text-neutral-400 hover:border-white/15'
                          }`}
                        >
                          <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                            checked ? 'border-violet-500 bg-violet-600' : 'border-white/15'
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
          </div>

          {/* Footer navigation */}
          <div className="flex items-center justify-between border-t border-white/5 bg-zinc-950/40 px-8 py-5">
            <div>
              {step > 1 && (
                <button
                  onClick={back}
                  className="flex items-center gap-2 rounded-xl border border-white/10 px-5 py-2.5 text-sm font-medium text-neutral-400 transition-colors hover:text-white"
                >
                  <ArrowLeft className="h-4 w-4" /> Back
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-neutral-600">Step {step} of {STEPS.length}</span>
              {step < STEPS.length ? (
                <button
                  onClick={next}
                  className="flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-[0_0_20px_rgba(139,92,246,0.3)] active:scale-[0.98]"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={submit}
                  disabled={submitting}
                  className="flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition-all hover:bg-violet-500 hover:shadow-[0_0_20px_rgba(139,92,246,0.3)] disabled:opacity-60 active:scale-[0.98]"
                >
                  {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Submitting…</> : <>Submit to TechOps <CheckCircle2 className="h-4 w-4" /></>}
                </button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-white/10 bg-zinc-800/60 px-4 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none transition-all focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/30 [&>option]:bg-zinc-800';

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
        <Icon className="h-3.5 w-3.5 text-neutral-500" />
        {label}
        {required && <span className="text-violet-400">*</span>}
      </label>
      {children}
    </div>
  );
}
