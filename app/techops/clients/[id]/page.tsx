'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { REPORT_BUCKET, REPORT_SIZE_LIMIT, reportAccept, reportMimeType } from '@/lib/client-report-files';
import { ClientDashboardControls } from '@/components/techops/client-dashboard-controls';
import { useParams, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

import {
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  MapPin,
  Settings,
  PhoneCall,
  Calendar,
  CheckCircle,
  XCircle,
  KeyRound,
  Shield,
  Wand2,
  MailCheck,
  Eye,
  EyeOff,
  FileUp,
  Mic,
  Copy,
  RefreshCw,
  Activity,
} from 'lucide-react';

type WeeklyReport = {
  id: string;
  client_id: string;
  week_start: string;
  week_end: string;
  report_file_name: string;
  status: string;
  analysis_json: {
    kpis?: unknown[];
    charts?: unknown[];
  } | null;
  created_at: string;
};

type ClientReport = {
  id: string;
  client_id: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
};

type IntegrationView = {
  retell_connected?: boolean;
  retell_agent_id?: string | null;
  retell_phone_number?: string | null;
  google_calendar_connected?: boolean;
  google_calendar_id?: string | null;
  google_calendar_email?: string | null;
  retell_account_email?: string | null;
  retell_account_password?: string | null;
  automation_tools_email?: string | null;
  automation_tools_password?: string | null;
  google_credentials_email?: string | null;
  google_credentials_password?: string | null;
  site_visit_token?: string | null;
  elevenlabs_agent_id?: string | null;
  elevenlabs_agent_name?: string | null;
  elevenlabs_connected?: boolean | null;
};

type ElevenLabsAgent = { agent_id: string; name: string; last_call_time_unix_secs?: number | null };

type ClientView = {
  id: string;
  business_name: string | null;
  owner_email: string | null;
  industry: string | null;
  phone_number: string | null;
  address?: string | null;
  status: string;
  integrations?: IntegrationView | null;
};

function normalizeClient(c: Record<string, unknown>) {
  const integ = Array.isArray(c?.integrations) ? (c.integrations[0] ?? null) : (c.integrations ?? null);
  return { ...c, integrations: integ } as unknown as ClientView;
}

function mask(value?: string | null) {
  if (!value) return '—';
  if (value.length <= 4) return '••••';
  return '••••••••••';
}

function SecretRow({
  label,
  value,
  reveal,
  onToggle,
}: {
  label: string;
  value: string;
  reveal: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2">
      <div className="text-sm text-white/70">{label}</div>
      <div className="flex items-center gap-2">
        <div className="text-sm font-mono text-white/90">{reveal ? value || '—' : mask(value)}</div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onToggle}
          className="border-white/15 bg-transparent text-white hover:bg-white/10"
        >
          {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

export default function TechOpsClientDetails() {
  const supabase = createClient();
  const router = useRouter();
  const params = useParams();
  const clientId = Array.isArray(params.id) ? params.id[0] : (params.id as string);

  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<ClientView | null>(null);

  // Credentials modal state
  const [showCredsModal, setShowCredsModal] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [credsMsg, setCredsMsg] = useState<string | null>(null);

  const [creds, setCreds] = useState({
    retell_account_email: '',
    retell_account_password: '',
    automation_tools_email: '',
    automation_tools_password: '',
    google_credentials_email: '',
    google_credentials_password: '',
  });

  const [reveal, setReveal] = useState({
    retell_account_password: false,
    automation_tools_password: false,
    google_credentials_password: false,
  });
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([]);
  const [weeklyMsg, setWeeklyMsg] = useState<string | null>(null);
  const [uploadingWeekly, setUploadingWeekly] = useState(false);
  const [weekStart, setWeekStart] = useState('');
  const [weekEnd, setWeekEnd] = useState('');
  const [weeklyFile, setWeeklyFile] = useState<File | null>(null);
  const [clientReports, setClientReports] = useState<ClientReport[]>([]);
  const [reportFiles, setReportFiles] = useState<File[]>([]);
  const reportInput = useRef<HTMLInputElement>(null);
  const storedUploads = useRef(new WeakMap<File, string>());
  const [reportsMsg, setReportsMsg] = useState<string | null>(null);
  const [uploadingReports, setUploadingReports] = useState(false);

  // Smart Menu tracking beacon
  const [siteToken, setSiteToken] = useState<string | null>(null);
  const [siteTokenMsg, setSiteTokenMsg] = useState<string | null>(null);
  const [regenningToken, setRegenningToken] = useState(false);
  const [copied, setCopied] = useState(false);

  // Support login link (test/support as this client, no email needed)
  const [generatingLoginLink, setGeneratingLoginLink] = useState(false);
  const [loginLinkMsg, setLoginLinkMsg] = useState<string | null>(null);

  const generateLoginLink = async () => {
    setGeneratingLoginLink(true);
    setLoginLinkMsg(null);
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/login-link`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to generate login link.');
      window.open(json.link, '_blank', 'noopener,noreferrer');
      setLoginLinkMsg('Opened in a new tab — valid 24h, one-time use.');
    } catch (err: any) {
      setLoginLinkMsg(err.message || 'Failed to generate login link.');
    } finally {
      setGeneratingLoginLink(false);
      setTimeout(() => setLoginLinkMsg(null), 5000);
    }
  };

  // ElevenLabs voice agent assignment
  const [showElevenAssign, setShowElevenAssign] = useState(false);
  const [elevenAgents, setElevenAgents] = useState<ElevenLabsAgent[]>([]);
  const [elevenLoading, setElevenLoading] = useState(false);
  const [elevenError, setElevenError] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [savingEleven, setSavingEleven] = useState(false);
  const [elevenMsg, setElevenMsg] = useState<string | null>(null);

  useEffect(() => {
    const fetchClient = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push('/techops/login');
        return;
      }

      const { data, error } = await supabase.from('clients').select('*, integrations(*)').eq('id', clientId).single();

      if (error || !data) {
        router.push('/techops/dashboard');
        return;
      }

      setClient(normalizeClient(data));
      setLoading(false);
    };

    fetchClient();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  const integration = useMemo<IntegrationView | null>(() => client?.integrations ?? null, [client]);

  // Prefill creds from integrations row
  useEffect(() => {
    if (!integration) return;

    setCreds({
      retell_account_email: integration.retell_account_email ?? '',
      retell_account_password: integration.retell_account_password ?? '',
      automation_tools_email: integration.automation_tools_email ?? '',
      automation_tools_password: integration.automation_tools_password ?? '',
      google_credentials_email: integration.google_credentials_email ?? '',
      google_credentials_password: integration.google_credentials_password ?? '',
    });
  }, [integration]);

  const loadWeeklyReports = async () => {
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/weekly-analysis`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setWeeklyMsg(json?.error || 'Failed to load weekly reports.');
        return;
      }
      setWeeklyReports(Array.isArray(json?.reports) ? json.reports : []);
	    } catch (e: unknown) {
	      setWeeklyMsg(e instanceof Error ? e.message : 'Failed to load weekly reports.');
	    }
	  };

  useEffect(() => {
    if (!clientId) return;
    loadWeeklyReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  const loadClientReports = async () => {
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/reports`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) {
        setReportsMsg(json?.error || 'Failed to load reports.');
        return;
      }
      setClientReports(Array.isArray(json?.reports) ? json.reports : []);
    } catch (e: unknown) {
      setReportsMsg(e instanceof Error ? e.message : 'Failed to load reports.');
    }
  };

  useEffect(() => {
    if (!clientId) return;
    loadClientReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  const saveCredentials = async () => {
    setSavingCreds(true);
    setCredsMsg(null);

    try {
      const res = await fetch(`/api/techops/clients/${clientId}/credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creds),
      });

      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setCredsMsg(json?.error || 'Failed to save.');
        setSavingCreds(false);
        return;
      }

      // Refresh client + integrations
      const { data, error } = await supabase.from('clients').select('*, integrations(*)').eq('id', clientId).single();
      if (!error && data) setClient(normalizeClient(data));

      setCredsMsg('Saved ✅');
      setSavingCreds(false);
    } catch (e: unknown) {
      setCredsMsg(e instanceof Error ? e.message : 'Failed to save.');
      setSavingCreds(false);
    }
  };

  const uploadWeeklyAnalysis = async () => {
    if (!weeklyFile) {
      setWeeklyMsg('Please select a PDF file.');
      return;
    }
    if (!weekStart || !weekEnd) {
      setWeeklyMsg('Please select week start and week end dates.');
      return;
    }

    setUploadingWeekly(true);
    setWeeklyMsg(null);

    try {
      const body = new FormData();
      body.append('file', weeklyFile);
      body.append('weekStart', weekStart);
      body.append('weekEnd', weekEnd);

      const res = await fetch(`/api/techops/clients/${clientId}/weekly-analysis`, {
        method: 'POST',
        body,
      });
      const json = await res.json();
      if (!res.ok) {
        setWeeklyMsg(json?.error || 'Upload failed.');
        setUploadingWeekly(false);
        return;
      }

      setWeeklyMsg('Weekly analysis uploaded and extracted successfully.');
      setWeeklyFile(null);
      await loadWeeklyReports();
    } catch (e: unknown) {
      setWeeklyMsg(e instanceof Error ? e.message : 'Upload failed.');
    }

    setUploadingWeekly(false);
  };

  const uploadClientReports = async () => {
    const invalid = reportFiles.find(file => !reportMimeType(file.name, file.type) || file.size < 1 || file.size > REPORT_SIZE_LIMIT);
    if (!reportFiles.length || invalid) {
      setReportsMsg(invalid ? `Check the format and size of ${invalid.name}. Files must be nonempty and at most 25 MB.` : 'Choose at least one file.');
      return;
    }
    setUploadingReports(true);
    setReportsMsg(null);
    let shared = 0;
    try {
      for (const file of reportFiles) {
        const request = async (action: 'prepare' | 'complete', id?: string) => {
          const res = await fetch(`/api/techops/clients/${clientId}/reports/upload`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, id, name: file.name, size: file.size, type: file.type }),
          });
          const result = await res.json();
          if (!res.ok) throw new Error(result.error || 'Could not share file.');
          return result;
        };
        let id = storedUploads.current.get(file);
        if (!id) {
          const ticket = await request('prepare');
          const blob = file.slice(0, file.size, reportMimeType(file.name, file.type)!);
          const upload = await supabase.storage.from(REPORT_BUCKET).uploadToSignedUrl(ticket.path, ticket.token, blob);
          if (upload.error) throw new Error(upload.error.message);
          id = ticket.id as string;
          storedUploads.current.set(file, id);
        }
        await request('complete', id);
        shared++;
      }
      setReportsMsg(`Shared ${shared} file${shared === 1 ? '' : 's'} with this client.`);
    } catch (error) {
      setReportsMsg(`${shared} of ${reportFiles.length} files shared. ${error instanceof Error ? error.message : 'Upload failed.'} Retry the remaining files.`);
    } finally {
      setReportFiles(reportFiles.slice(shared));
      if (shared === reportFiles.length && reportInput.current) reportInput.current.value = '';
      if (shared) await loadClientReports();
      setUploadingReports(false);
    }
  };

  // Overlay the ElevenLabs assignment onto the client.integrations object.
  const applyElevenAssignment = (a: {
    elevenlabs_agent_id?: string | null;
    elevenlabs_agent_name?: string | null;
    elevenlabs_connected?: boolean | null;
  }) => {
    setClient((prev) =>
      prev
        ? {
            ...prev,
            integrations: {
              ...(prev.integrations ?? {}),
              elevenlabs_agent_id: a.elevenlabs_agent_id ?? null,
              elevenlabs_agent_name: a.elevenlabs_agent_name ?? null,
              elevenlabs_connected: !!a.elevenlabs_connected,
            },
          }
        : prev
    );
  };

  // Read the assignment through the server route (service role) — no dependency
  // on anon-key RLS for this admin read.
  const loadElevenAssignment = async () => {
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/elevenlabs`, { cache: 'no-store' });
      const json = await res.json();
      if (res.ok) applyElevenAssignment(json);
    } catch {
      /* non-fatal: falls back to the browser-loaded integration row */
    }
  };

  useEffect(() => {
    if (!clientId) return;
    loadElevenAssignment();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  // ── Smart Menu tracking beacon ──
  const loadSiteToken = async () => {
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/site-token`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) { setSiteTokenMsg(json?.error || 'Failed to load token.'); return; }
      setSiteToken(json?.token || null);
    } catch (e: unknown) {
      setSiteTokenMsg(e instanceof Error ? e.message : 'Failed to load token.');
    }
  };

  useEffect(() => {
    if (!clientId) return;
    loadSiteToken();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  const regenerateSiteToken = async () => {
    if (!confirm('Regenerate the beacon token? This invalidates the old snippet — any site still using it will stop reporting visits until updated.')) return;
    setRegenningToken(true);
    setSiteTokenMsg(null);
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/site-token`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) { setSiteTokenMsg(json?.error || 'Failed to regenerate.'); return; }
      setSiteToken(json?.token || null);
      setSiteTokenMsg('New token generated — re-install the snippet on the Smart Menu site.');
    } catch (e: unknown) {
      setSiteTokenMsg(e instanceof Error ? e.message : 'Failed to regenerate.');
    } finally {
      setRegenningToken(false);
    }
  };

  const beaconSnippet = siteToken
    ? `<script src="https://www.mgcodashboard.com/smart-menu-beacon.js" data-token="${siteToken}"></script>`
    : '';

  const copyBeacon = async () => {
    if (!beaconSnippet) return;
    try {
      await navigator.clipboard.writeText(beaconSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setSiteTokenMsg('Copy failed — select and copy manually.');
    }
  };

  // ── ElevenLabs assignment ──
  const loadElevenAgents = async () => {
    setElevenLoading(true);
    setElevenError(null);
    try {
      const res = await fetch('/api/techops/elevenlabs/agents', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) { setElevenError(json?.error || 'Failed to load agents.'); setElevenAgents([]); return; }
      setElevenAgents(Array.isArray(json?.agents) ? json.agents : []);
    } catch (e: unknown) {
      setElevenError(e instanceof Error ? e.message : 'Failed to load agents.');
    } finally {
      setElevenLoading(false);
    }
  };

  const openElevenAssign = () => {
    setShowElevenAssign(true);
    setElevenMsg(null);
    setSelectedAgentId(integration?.elevenlabs_agent_id || '');
    if (elevenAgents.length === 0) loadElevenAgents();
  };

  const saveElevenAgent = async () => {
    if (!selectedAgentId) { setElevenMsg('Pick an agent first.'); return; }
    const agent = elevenAgents.find((a) => a.agent_id === selectedAgentId);
    setSavingEleven(true);
    setElevenMsg(null);
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/elevenlabs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent_id: selectedAgentId, agent_name: agent?.name || null }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) { setElevenMsg(json?.error || 'Failed to save.'); return; }
      setElevenMsg('Agent assigned ✅');
      applyElevenAssignment(json);
      setShowElevenAssign(false);
    } catch (e: unknown) {
      setElevenMsg(e instanceof Error ? e.message : 'Failed to save.');
    } finally {
      setSavingEleven(false);
    }
  };

  const unassignElevenAgent = async () => {
    if (!confirm('Unassign this voice agent from the client?')) return;
    setSavingEleven(true);
    setElevenMsg(null);
    try {
      const res = await fetch(`/api/techops/clients/${clientId}/elevenlabs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent_id: null }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) { setElevenMsg(json?.error || 'Failed to unassign.'); return; }
      setSelectedAgentId('');
      applyElevenAssignment(json);
    } catch (e: unknown) {
      setElevenMsg(e instanceof Error ? e.message : 'Failed to unassign.');
    } finally {
      setSavingEleven(false);
    }
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      ACTIVE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      ONBOARDING: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
      PAUSED: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
      CANCELED: 'bg-red-500/10 text-red-400 border-red-500/20',
    };
    return map[status] || map.PAUSED;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  if (!client) return null;

  // IMPORTANT: use the real flags from your original project
  const retellConnected = !!client.integrations?.retell_connected;
  const calendarConnected = !!client.integrations?.google_calendar_connected;

  return (
    <div className="min-h-screen bg-[#0A0A0A]">
      <div className="border-b border-white/5 bg-black/40 backdrop-blur-xl sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/techops/dashboard" className="text-gray-400 hover:text-white">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl font-semibold text-white break-words">{client.business_name}</h1>
                <Badge className={statusBadge(client.status)}>{client.status}</Badge>
              </div>
              <p className="text-gray-500 text-sm">{client.owner_email}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {loginLinkMsg ? <span className="text-xs text-gray-400">{loginLinkMsg}</span> : null}
            <Button
              variant="outline"
              disabled={generatingLoginLink}
              onClick={generateLoginLink}
              className="border-white/15 bg-transparent text-white hover:bg-white/10"
            >
              <KeyRound className="w-4 h-4 mr-2" />
              {generatingLoginLink ? 'Generating...' : 'Support Login Link'}
            </Button>
            <Link href={`/techops/clients/${client.id}/edit`}>
              <Button className="bg-emerald-500 hover:bg-emerald-600 text-white">
                <Settings className="w-4 h-4 mr-2" />
                Edit Client
              </Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 space-y-6">
        <ClientDashboardControls clientId={client.id} industry={client.industry} ownerEmail={client.owner_email} />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Business info */}
          <Card className="border-white/5 bg-white/[0.02]">
            <CardHeader>
              <CardTitle className="text-white text-lg flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-400" />
                Business Info
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-start gap-3">
                <Building2 className="w-4 h-4 text-gray-500 mt-1" />
                <div>
                  <p className="text-xs text-gray-500">Industry</p>
                  <p className="text-gray-300">{client.industry || '—'}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-gray-500 mt-1" />
                <div>
                  <p className="text-xs text-gray-500">Email</p>
                  <p className="text-gray-300">{client.owner_email || '—'}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-gray-500 mt-1" />
                <div>
                  <p className="text-xs text-gray-500">Phone</p>
                  <p className="text-gray-300">{client.phone_number || '—'}</p>
                </div>
              </div>

              {client.address && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-gray-500 mt-1" />
                  <div>
                    <p className="text-xs text-gray-500">Address</p>
                    <p className="text-gray-300">{client.address}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right: Integrations */}
          <div className="lg:col-span-2 space-y-6">
            {/* Retell */}
            <Card className="border-white/5 bg-white/[0.02]">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-white text-lg flex items-center gap-2">
                  <PhoneCall className="w-5 h-5 text-emerald-400" />
                  Retell AI
                </CardTitle>

                {retellConnected ? (
                  <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                    <CheckCircle className="w-3 h-3 mr-1" />
                    Connected
                  </Badge>
                ) : (
                  <Badge className="bg-red-500/10 text-red-400 border-red-500/20">
                    <XCircle className="w-3 h-3 mr-1" />
                    Not Connected
                  </Badge>
                )}
              </CardHeader>

              <CardContent className="flex items-center justify-between gap-4">
                <div className="text-sm text-gray-400">
                  {retellConnected ? (
                    <>
                      <div>
                        Agent ID:{' '}
                        <span className="text-gray-200 font-mono">{client.integrations?.retell_agent_id || '—'}</span>
                      </div>
                      <div>
                        Phone:{' '}
                        <span className="text-gray-200 font-mono">{client.integrations?.retell_phone_number || '—'}</span>
                      </div>
                    </>
                  ) : (
                    <div>Connect Retell so the client can see analytics + call performance.</div>
                  )}
                </div>

                {/* IMPORTANT: original working route (no 404) */}
                <Link href={`/techops/clients/${client.id}/integrations/retell`}>
                  <Button
                    className={
                      retellConnected
                        ? 'bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    }
                  >
                    {retellConnected ? 'Manage' : 'Connect'}
                  </Button>
                </Link>
              </CardContent>
            </Card>

            {/* Calendar */}
            <Card className="border-white/5 bg-white/[0.02]">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-white text-lg flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-emerald-400" />
                  Google Calendar
                </CardTitle>

                {calendarConnected ? (
                  <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                    <CheckCircle className="w-3 h-3 mr-1" />
                    Connected
                  </Badge>
                ) : (
                  <Badge className="bg-red-500/10 text-red-400 border-red-500/20">
                    <XCircle className="w-3 h-3 mr-1" />
                    Not Connected
                  </Badge>
                )}
              </CardHeader>

              <CardContent className="flex items-center justify-between gap-4">
                <div className="text-sm text-gray-400">
                  {calendarConnected ? (
                    <>
                      <div>
                        Calendar ID:{' '}
                        <span className="text-gray-200 font-mono">{client.integrations?.google_calendar_id || '—'}</span>
                      </div>
                      <div>
                        Email:{' '}
                        <span className="text-gray-200 font-mono">{client.integrations?.google_calendar_email || '—'}</span>
                      </div>
                    </>
                  ) : (
                    <div>Connect Calendar so the client can see bookings inside the dashboard.</div>
                  )}
                </div>

                {/* IMPORTANT: original working route (no 404) */}
                <Link href={`/techops/clients/${client.id}/integrations/calendar`}>
                  <Button
                    className={
                      calendarConnected
                        ? 'bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    }
                  >
                    {calendarConnected ? 'Manage' : 'Connect'}
                  </Button>
                </Link>
              </CardContent>
            </Card>

            {/* ── Voice AI Agent (ElevenLabs) ── */}
            <Card className="border-white/5 bg-white/[0.02]">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-white text-lg flex items-center gap-2">
                  <Mic className="w-5 h-5 text-emerald-400" />
                  Voice AI Agent (ElevenLabs)
                </CardTitle>

                {client.integrations?.elevenlabs_connected ? (
                  <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                    <CheckCircle className="w-3 h-3 mr-1" />
                    Connected
                  </Badge>
                ) : (
                  <Badge className="bg-red-500/10 text-red-400 border-red-500/20">
                    <XCircle className="w-3 h-3 mr-1" />
                    Not Connected
                  </Badge>
                )}
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="text-sm text-gray-400">
                    {client.integrations?.elevenlabs_connected ? (
                      <>
                        <div>
                          Agent:{' '}
                          <span className="text-gray-200">{client.integrations?.elevenlabs_agent_name || '—'}</span>
                        </div>
                        <div>
                          ID:{' '}
                          <span className="text-gray-200 font-mono">{client.integrations?.elevenlabs_agent_id || '—'}</span>
                        </div>
                      </>
                    ) : (
                      <div>Assign an ElevenLabs agent so the client can see their voice analytics.</div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {client.integrations?.elevenlabs_connected && (
                      <Button
                        className="bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10"
                        disabled={savingEleven}
                        onClick={unassignElevenAgent}
                      >
                        Unassign
                      </Button>
                    )}
                    <Button
                      className={client.integrations?.elevenlabs_connected
                        ? 'bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white'}
                      onClick={openElevenAssign}
                    >
                      <Activity className="w-4 h-4 mr-2" />
                      {client.integrations?.elevenlabs_connected ? 'Reassign' : 'Assign voice agent'}
                    </Button>
                  </div>
                </div>

                {showElevenAssign && (
                  <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
                    {elevenLoading ? (
                      <div className="text-sm text-white/60">Loading agents…</div>
                    ) : elevenError ? (
                      <div className="text-sm text-red-300">{elevenError}</div>
                    ) : elevenAgents.length === 0 ? (
                      <div className="text-sm text-white/60">No agents found in the ElevenLabs account.</div>
                    ) : (
                      <>
                        <div className="text-xs text-white/60">Select an agent</div>
                        <select
                          value={selectedAgentId}
                          onChange={(e) => setSelectedAgentId(e.target.value)}
                          className="w-full rounded-lg border border-white/10 bg-zinc-900/60 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500/40 [&>option]:bg-zinc-800"
                        >
                          <option value="">— choose an agent —</option>
                          {elevenAgents.map((a) => (
                            <option key={a.agent_id} value={a.agent_id}>{a.name} — {a.agent_id}</option>
                          ))}
                        </select>
                      </>
                    )}
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm text-white/60">{elevenMsg || ''}</div>
                      <div className="flex items-center gap-2">
                        <Button
                          className="bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10"
                          onClick={() => setShowElevenAssign(false)}
                        >
                          Cancel
                        </Button>
                        <Button
                          className="bg-emerald-500 hover:bg-emerald-600 text-white"
                          disabled={savingEleven || !selectedAgentId}
                          onClick={saveElevenAgent}
                        >
                          {savingEleven ? 'Saving…' : 'Save'}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
                {!showElevenAssign && elevenMsg && <div className="text-sm text-white/60">{elevenMsg}</div>}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* ── Smart Menu Tracking (beacon) ── */}
        <Card className="border-white/5 bg-white/[0.02]">
          <CardHeader>
            <CardTitle className="text-white text-lg flex items-center gap-2">
              <Activity className="h-5 w-5 text-emerald-400" />
              Smart Menu Tracking
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-sm text-white/70">
              Install this one-line beacon in the Smart Menu site&apos;s <span className="font-mono">&lt;head&gt;</span> to track real visitor analytics. The token below identifies this client.
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <pre className="overflow-x-auto whitespace-pre-wrap break-all text-xs font-mono text-emerald-200">{beaconSnippet || 'Loading token…'}</pre>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button className="bg-emerald-500 hover:bg-emerald-600 text-white" disabled={!beaconSnippet} onClick={copyBeacon}>
                <Copy className="h-4 w-4 mr-2" />
                {copied ? 'Copied ✅' : 'Copy beacon'}
              </Button>
              <Button
                className="bg-white/5 border border-white/10 text-gray-200 hover:bg-white/10"
                disabled={regenningToken}
                onClick={regenerateSiteToken}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                {regenningToken ? 'Regenerating…' : 'Regenerate token'}
              </Button>
            </div>

            <div className="text-xs text-amber-300/80">
              Regenerating invalidates the old snippet — any site still using it will stop reporting visits until you re-install the new one.
            </div>
            {siteTokenMsg ? <div className="text-sm text-white/70">{siteTokenMsg}</div> : null}
          </CardContent>
        </Card>

        <Card className="border-white/5 bg-white/[0.02]">
          <CardHeader>
            <CardTitle className="text-white text-lg flex items-center gap-2">
              <FileUp className="h-5 w-5 text-emerald-400" />
              Upload Weekly Analysis
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <div className="text-xs text-white/60 mb-1">Week start</div>
                <input
                  type="date"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
                  value={weekStart}
                  onChange={(e) => setWeekStart(e.target.value)}
                />
              </div>
              <div>
                <div className="text-xs text-white/60 mb-1">Week end</div>
                <input
                  type="date"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none"
                  value={weekEnd}
                  onChange={(e) => setWeekEnd(e.target.value)}
                />
              </div>
              <div>
                <div className="text-xs text-white/60 mb-1">Weekly PDF</div>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white file:mr-3 file:rounded-md file:border-0 file:bg-emerald-500 file:px-3 file:py-1 file:text-white"
                  onChange={(e) => setWeeklyFile(e.target.files?.[0] || null)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="text-sm text-white/70">
                The PDF is parsed and stored as structured analytics for the client dashboard.
              </div>
              <Button className="bg-emerald-500 hover:bg-emerald-600 text-white" disabled={uploadingWeekly} onClick={uploadWeeklyAnalysis}>
                {uploadingWeekly ? 'Uploading...' : 'Upload weekly analysis'}
              </Button>
            </div>

            {weeklyMsg ? <div className="text-sm text-white/70">{weeklyMsg}</div> : null}

            <div className="rounded-xl border border-white/10 bg-black/20">
              <div className="grid grid-cols-12 px-3 py-2 text-xs uppercase tracking-wide text-white/50">
                <div className="col-span-3">Week</div>
                <div className="col-span-4">File</div>
                <div className="col-span-2">Status</div>
                <div className="col-span-3 text-right">Created</div>
              </div>
              {weeklyReports.length ? (
                weeklyReports.map((report) => (
                  <div key={report.id} className="grid grid-cols-12 items-center border-t border-white/5 px-3 py-2 text-sm text-white/80">
                    <div className="col-span-3">
                      {report.week_start} to {report.week_end}
                    </div>
                    <div className="col-span-4 truncate">{report.report_file_name}</div>
                    <div className="col-span-2">{report.status}</div>
                    <div className="col-span-3 text-right">{new Date(report.created_at).toLocaleDateString()}</div>
                  </div>
                ))
              ) : (
                <div className="border-t border-white/5 px-3 py-3 text-sm text-white/60">No weekly reports uploaded yet.</div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-white/5 bg-white/[0.02]">
          <CardHeader>
            <CardTitle className="text-white text-lg flex items-center gap-2">
              <FileUp className="h-5 w-5 text-emerald-400" />
              Upload Client Reports
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="client-report-files" className="block text-xs text-white/60 mb-1">CSV, PDF or images (PNG, JPEG, WebP, GIF)</label>
                <input
                  type="file"
                  id="client-report-files"
                  ref={reportInput}
                  accept={reportAccept}
                  disabled={uploadingReports}
                  multiple
                  className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white file:mr-3 file:rounded-md file:border-0 file:bg-emerald-500 file:px-3 file:py-1 file:text-white"
                  onChange={(e) => setReportFiles(Array.from(e.target.files || []))}
                />
              </div>
              <div className="flex items-end justify-end">
                <Button className="bg-emerald-500 hover:bg-emerald-600 text-white" disabled={uploadingReports} onClick={uploadClientReports}>
                  {uploadingReports ? 'Uploading...' : 'Upload files'}
                </Button>
              </div>
            </div>

            <div className="text-sm text-white/70">
              Up to 25 MB per file. Shared files appear in this client’s Reports &amp; files and notification inbox when reports are enabled.
            </div>
            {reportsMsg ? <div role="status" className="text-sm text-white/70">{reportsMsg}</div> : null}

            <div className="rounded-xl border border-white/10 bg-black/20">
              <div className="grid grid-cols-12 px-3 py-2 text-xs uppercase tracking-wide text-white/50">
                <div className="col-span-6">File</div>
                <div className="col-span-2">Type</div>
                <div className="col-span-2">Size</div>
                <div className="col-span-2 text-right">Uploaded</div>
              </div>
              {clientReports.length ? (
                clientReports.map((report) => (
                  <div key={report.id} className="grid grid-cols-12 items-center border-t border-white/5 px-3 py-2 text-sm text-white/80">
                    <div className="col-span-6 truncate">{report.file_name}</div>
                    <div className="col-span-2">{report.mime_type || '—'}</div>
                    <div className="col-span-2">{report.size_bytes ? `${Math.ceil(report.size_bytes / 1024)} KB` : '—'}</div>
                    <div className="col-span-2 text-right">{new Date(report.created_at).toLocaleDateString()}</div>
                  </div>
                ))
              ) : (
                <div className="border-t border-white/5 px-3 py-3 text-sm text-white/60">No reports uploaded yet.</div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* TechOps-only Credentials (internal) */}
        <Card className="border-white/5 bg-white/[0.02]">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <div className="text-white text-lg flex items-center gap-2">
                <Shield className="h-5 w-5 text-emerald-400" />
                TechOps Credentials (internal)
              </div>

              <Button
                className="bg-emerald-500 hover:bg-emerald-600 text-white"
                onClick={() => {
                  setCredsMsg(null);
                  setShowCredsModal(true);
                }}
              >
                <KeyRound className="h-4 w-4 mr-2" />
                Manage Credentials
              </Button>
            </CardTitle>
          </CardHeader>

          <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 font-medium text-white">
                <MailCheck className="h-4 w-4 text-emerald-400" />
                Retell Account
              </div>
              <div className="mt-2 text-sm text-white/70">Email: {integration?.retell_account_email || '—'}</div>
              <div className="text-sm text-white/70">Pass: {integration?.retell_account_password ? 'Saved' : '—'}</div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 font-medium text-white">
                <Wand2 className="h-4 w-4 text-emerald-400" />
                Automation Tools (n8n/Make/Zapier)
              </div>
              <div className="mt-2 text-sm text-white/70">Email: {integration?.automation_tools_email || '—'}</div>
              <div className="text-sm text-white/70">Pass: {integration?.automation_tools_password ? 'Saved' : '—'}</div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center gap-2 font-medium text-white">
                <MailCheck className="h-4 w-4 text-emerald-400" />
                Google Credentials
              </div>
              <div className="mt-2 text-sm text-white/70">Email: {integration?.google_credentials_email || '—'}</div>
              <div className="text-sm text-white/70">Pass: {integration?.google_credentials_password ? 'Saved' : '—'}</div>
            </div>
          </CardContent>
        </Card>

        {/* Modal */}
        {showCredsModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-zinc-950 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="text-lg font-semibold text-white">Manage TechOps Credentials</div>
                <Button
                  variant="outline"
                  className="border-white/15 bg-transparent text-white hover:bg-white/10"
                  onClick={() => setShowCredsModal(false)}
                >
                  Close
                </Button>
              </div>

              <div className="space-y-5">
                {/* Retell */}
                <div className="space-y-2">
                  <div className="text-sm font-medium text-white/80">Retell AI account</div>
                  <input
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="Retell email"
                    value={creds.retell_account_email}
                    onChange={(e) => setCreds((p) => ({ ...p, retell_account_email: e.target.value }))}
                  />
                  <SecretRow
                    label="Password"
                    value={creds.retell_account_password}
                    reveal={reveal.retell_account_password}
                    onToggle={() => setReveal((p) => ({ ...p, retell_account_password: !p.retell_account_password }))}
                  />
                  <input
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="Retell password"
                    type={reveal.retell_account_password ? 'text' : 'password'}
                    value={creds.retell_account_password}
                    onChange={(e) => setCreds((p) => ({ ...p, retell_account_password: e.target.value }))}
                  />
                </div>

                {/* Automation */}
                <div className="space-y-2">
                  <div className="text-sm font-medium text-white/80">Automation tools (n8n/Make/Zapier)</div>
                  <input
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="Automation tools email"
                    value={creds.automation_tools_email}
                    onChange={(e) => setCreds((p) => ({ ...p, automation_tools_email: e.target.value }))}
                  />
                  <SecretRow
                    label="Password"
                    value={creds.automation_tools_password}
                    reveal={reveal.automation_tools_password}
                    onToggle={() =>
                      setReveal((p) => ({ ...p, automation_tools_password: !p.automation_tools_password }))
                    }
                  />
                  <input
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="Automation tools password"
                    type={reveal.automation_tools_password ? 'text' : 'password'}
                    value={creds.automation_tools_password}
                    onChange={(e) => setCreds((p) => ({ ...p, automation_tools_password: e.target.value }))}
                  />
                </div>

                {/* Google */}
                <div className="space-y-2">
                  <div className="text-sm font-medium text-white/80">Google credentials</div>
                  <input
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="Google email"
                    value={creds.google_credentials_email}
                    onChange={(e) => setCreds((p) => ({ ...p, google_credentials_email: e.target.value }))}
                  />
                  <SecretRow
                    label="Password"
                    value={creds.google_credentials_password}
                    reveal={reveal.google_credentials_password}
                    onToggle={() =>
                      setReveal((p) => ({ ...p, google_credentials_password: !p.google_credentials_password }))
                    }
                  />
                  <input
                    className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30"
                    placeholder="Google password"
                    type={reveal.google_credentials_password ? 'text' : 'password'}
                    value={creds.google_credentials_password}
                    onChange={(e) => setCreds((p) => ({ ...p, google_credentials_password: e.target.value }))}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <div className="text-sm text-white/60">{credsMsg || ''}</div>
                  <Button className="bg-emerald-500 hover:bg-emerald-600 text-white" disabled={savingCreds} onClick={saveCredentials}>
                    {savingCreds ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
