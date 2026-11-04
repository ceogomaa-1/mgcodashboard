'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ArrowLeft, Building2, AlertCircle, Loader2, Link2, Github, Rocket } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

const industries = [
  'Healthcare',
  'Legal Services',
  'Real Estate',
  'Financial Services',
  'Automotive',
  'Home Services',
  'Retail',
  'Restaurant',
  'Hospitality',
  'Technology',
  'Other',
];

const industryOptions = [
  ...industries.map((i) => ({ value: i, label: i })),
  { value: 'trades_contractors', label: 'Trades/Contractors' },
];

const statuses = ['ACTIVE', 'ONBOARDING', 'PAUSED', 'CANCELED'];

export default function EditClient() {
  const router = useRouter();
  const params = useParams();
  const clientId = params.id as string;
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [formData, setFormData] = useState({
    business_name: '',
    owner_email: '',
    industry: '',
    phone_number: '',
    address: '',
    city: '',
    state: '',
    zip_code: '',
    status: 'ONBOARDING',
    restaurant_menu_url: '',
  });

  const [websiteConnection, setWebsiteConnection] = useState({
    website_url: '',
    github_repo: '',
    github_branch: 'main',
    vercel_project_id: '',
    vercel_team_id: '',
    notes: '',
    is_enabled: true,
  });
  const [connectionExists, setConnectionExists] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [savingConnection, setSavingConnection] = useState(false);
  const [rueRequests,setRueRequests]=useState<{id:string;user_message:string;status:string;phase:string;internal_error:string|null}[]>([]);
  const [rueStatus,setRueStatus]=useState('');
  async function refreshRueRequests() {
    try {
      const res=await fetch(`/api/techops/clients/${clientId}/website-connection`);
      const data=await res.json();
      if(!res.ok||data.requestsUnavailable)throw new Error('Unavailable');
      setRueRequests(data.requests||[]);setRueStatus('');
    }catch{setRueStatus('Could not load Rue requests. Please refresh to retry.');}
  }

  const [githubRepos, setGithubRepos] = useState<
    { fullName: string; defaultBranch: string }[]
  >([]);
  const [vercelProjects, setVercelProjects] = useState<
    { id: string; name: string; accountId: string; repo: string | null; websiteUrl: string | null; productionBranch: string | null }[]
  >([]);
  const [repoListError, setRepoListError] = useState('');

  const [loadingProjects, setLoadingProjects] = useState(false);
  const refreshProjects = async () => {
    setLoadingProjects(true);
    setRepoListError('');
    try {
      const [repoRes, projectRes] = await Promise.all([
        fetch('/api/techops/github/repos'),
        fetch('/api/techops/vercel/projects'),
      ]);
      const repoJson = await repoRes.json().catch(() => ({}));
      const projectJson = await projectRes.json().catch(() => ({}));
      if (repoRes.ok) setGithubRepos(repoJson.repos || []);
      if (projectRes.ok) {
        setVercelProjects(projectJson.projects || []);
        if (projectJson.warnings?.length) setRepoListError(projectJson.warnings.join(' '));
      }
      if (!repoRes.ok || !projectRes.ok) {
        setRepoListError(repoJson.error || projectJson.error || 'Could not load repositories or projects. Check account access and refresh.');
      }
    } catch (listErr) {
      console.error('Error fetching repos/projects:', listErr);
      setRepoListError('Could not load repositories or projects. Please refresh to retry.');
    }
    setLoadingProjects(false);
  };

  useEffect(() => {
    const fetchClient = async () => {
      try {
        const [{ data, error }, { data: intData }] = await Promise.all([
          supabase.from('clients').select('*').eq('id', clientId).single(),
          supabase.from('integrations').select('restaurant_menu_url').eq('client_id', clientId).maybeSingle(),
        ]);

        if (error) throw error;

        setFormData({
          business_name: data.business_name || '',
          owner_email: data.owner_email || '',
          industry: data.industry || '',
          phone_number: data.phone_number || '',
          address: data.address || '',
          city: data.city || '',
          state: data.state || '',
          zip_code: data.zip_code || '',
          status: data.status || 'ONBOARDING',
          restaurant_menu_url: intData?.restaurant_menu_url || '',
        });

        try {
          const res = await fetch(`/api/techops/clients/${clientId}/website-connection`);
          const json = await res.json().catch(() => ({}));
          if(res.ok)setRueRequests(json.requests||[]);
          if (res.ok && json.connection) {
            setConnectionExists(true);
            setWebsiteConnection({
              website_url: json.connection.website_url || '',
              github_repo: json.connection.github_repo || '',
              github_branch: json.connection.github_branch || 'main',
              vercel_project_id: json.connection.vercel_project_id || '',
              vercel_team_id: json.connection.vercel_team_id || '',
              notes: json.connection.notes || '',
              is_enabled: json.connection.is_enabled !== false,
            });
          }
        } catch (connErr) {
          console.error('Error fetching website connection:', connErr);
        }

        await refreshProjects();
      } catch (err: any) {
        console.error('Error fetching client:', err);
        setError('Failed to load client data');
      } finally {
        setLoading(false);
      }
    };

    fetchClient();
  }, [clientId]);

  const handleConnectionChange = (field: string, value: string | boolean) => {
    setWebsiteConnection((prev) => ({ ...prev, [field]: value }));
  };

  const handleRepoSelect = (fullName: string) => {
    const repo = githubRepos.find((r) => r.fullName === fullName);
    const matchingProject = vercelProjects.find((p) => p.repo === fullName);
    setWebsiteConnection((prev) => ({
      ...prev,
      github_repo: fullName,
      github_branch: matchingProject?.productionBranch || repo?.defaultBranch || 'main',
      vercel_project_id: matchingProject?.id || '',
      vercel_team_id: matchingProject?.accountId?.startsWith('team_') ? matchingProject.accountId : '',
      website_url: matchingProject?.websiteUrl || '',
    }));
  };

  const saveWebsiteConnection = async () => {
    setSavingConnection(true);
    setConnectionError('');

    try {
      if (!websiteConnection.github_repo.trim() && !websiteConnection.vercel_project_id.trim()) {
        if (connectionExists) {
          const res = await fetch(`/api/techops/clients/${clientId}/website-connection`, { method: 'DELETE' });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(json.error || 'Failed to disconnect website.');
          setConnectionExists(false);
        }
        return;
      }

      const res = await fetch(`/api/techops/clients/${clientId}/website-connection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(websiteConnection),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to save website connection.');
      setConnectionExists(true);
      return true;
    } catch (err: any) {
      console.error('Error saving website connection:', err);
      setConnectionError(err.message || 'Failed to save website connection.');
      return false;
    } finally {
      setSavingConnection(false);
    }
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const isRestaurant = formData.industry === 'Restaurant';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      const { error: clientError } = await supabase
        .from('clients')
        .update({
          business_name: formData.business_name,
          owner_email: formData.owner_email,
          industry: formData.industry,
          phone_number: formData.phone_number,
          address: formData.address,
          city: formData.city,
          state: formData.state,
          zip_code: formData.zip_code,
          status: formData.status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', clientId);

      if (clientError) throw clientError;

      // Update restaurant_menu_url in integrations
      await supabase
        .from('integrations')
        .update({ restaurant_menu_url: isRestaurant ? formData.restaurant_menu_url : null })
        .eq('client_id', clientId);

      if (await saveWebsiteConnection() === false) throw new Error('Website connection could not be saved. Check the connection fields.');

      router.push(`/techops/clients/${clientId}`);
    } catch (err: any) {
      console.error('Error updating client:', err);
      setError(err.message || 'Failed to update client');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      {/* Header */}
      <div className="border-b border-slate-700 bg-slate-800/50 backdrop-blur">
        <div className="container mx-auto px-6 py-4">
          <Link
            href={`/techops/clients/${clientId}`}
            className="inline-flex items-center text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Client Details
          </Link>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8 max-w-3xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Edit Client</h1>
          <p className="text-slate-400">Update client information and status</p>
        </div>

        <Card className="border-slate-700 bg-slate-800/50 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-blue-500" />
              Client Information
            </CardTitle>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
                <div>
                  <p className="text-red-500 font-medium">Error</p>
                  <p className="text-red-400 text-sm">{error}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Business Name */}
              <div className="space-y-2">
                <Label htmlFor="business_name" className="text-white">
                  Business Name *
                </Label>
                <Input
                  id="business_name"
                  value={formData.business_name}
                  onChange={(e) => handleChange('business_name', e.target.value)}
                  className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  required
                />
              </div>

              {/* Status */}
              <div className="space-y-2">
                <Label htmlFor="status" className="text-white">
                  Status *
                </Label>
                <Select
                  value={formData.status}
                  onValueChange={(value) => handleChange('status', value)}
                  required
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-700 border-slate-600">
                    {statuses.map((status) => (
                      <SelectItem
                        key={status}
                        value={status}
                        className="text-white hover:bg-slate-600"
                      >
                        {status}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Industry */}
              <div className="space-y-2">
                <Label htmlFor="industry" className="text-white">
                  Industry *
                </Label>
                <Select
                  value={formData.industry}
                  onValueChange={(value) => handleChange('industry', value)}
                  required
                >
                  <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-700 border-slate-600">
                    {industryOptions.map((opt) => (
                      <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="text-white hover:bg-slate-600"
                      >
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Restaurant Menu URL — shown only for Restaurant industry */}
              {isRestaurant && (
                <div className="space-y-2">
                  <Label htmlFor="restaurant_menu_url" className="text-white flex items-center gap-2">
                    <Link2 className="w-4 h-4" />
                    Restaurant Smart Menu Link
                  </Label>
                  <Input
                    id="restaurant_menu_url"
                    type="url"
                    value={formData.restaurant_menu_url}
                    onChange={(e) => handleChange('restaurant_menu_url', e.target.value)}
                    placeholder="https://menu.yourdomain.com"
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  />
                  <p className="text-xs text-slate-500">
                    The client will see a button on their dashboard that opens this link
                  </p>
                </div>
              )}

              {/* Rue Website Connection — available for every industry */}
              <div className="space-y-4 rounded-lg border border-slate-600 bg-slate-900/40 p-4">
                  <div className="flex items-center gap-2 text-white">
                    <Github className="w-4 h-4" />
                    <span className="font-medium">Rue Website Connection</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Connects this client&apos;s live website repo so Rue can make requested website changes
                    (copy, pricing, images, etc.) directly from the client portal. Pick from repos/projects already
                    in the mgco-business account — new ones show up here automatically.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" onClick={refreshRueRequests}>Refresh Rue activity</Button>
                    <Button type="button" variant="outline" disabled={loadingProjects} onClick={refreshProjects}>
                      {loadingProjects ? 'Refreshing…' : 'Refresh projects'}
                    </Button>
                    <span className="text-xs text-slate-400">{githubRepos.length} repositories · {vercelProjects.length} projects</span>
                  </div>
                  <p className="text-xs text-slate-400">Missing a project? The connected tokens must have access to its GitHub repository and Vercel team. Only accessible projects can be listed.</p>
                  {rueStatus && <p className="text-xs text-amber-300">{rueStatus}</p>}
                  {rueRequests.length>0 && <details className="rounded-lg border border-white/10 p-3 text-sm text-slate-200">
                    <summary className="cursor-pointer">Recent Rue requests · {rueRequests.filter(r=>r.status==='failed').length} need attention</summary>
                    <div className="mt-3 space-y-3">{rueRequests.map(request=><div key={request.id} className="border-t border-white/10 pt-3">
                      <p>{request.user_message}</p><p className="mt-1 text-xs text-slate-400">{request.status} · {request.phase.replaceAll('_',' ')}</p>
                      {request.internal_error && <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-amber-200">{request.internal_error}</pre>}
                    </div>)}</div>
                  </details>}
                  {connectionError && (
                    <p className="text-xs text-red-400">{connectionError}</p>
                  )}
                  {repoListError && (
                    <p className="text-xs text-amber-400">{repoListError}</p>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="github_repo" className="text-white">
                      GitHub Repo
                    </Label>
                    {githubRepos.length > 0 ? (
                      <Select value={websiteConnection.github_repo} onValueChange={handleRepoSelect}>
                        <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                          <SelectValue placeholder="Select a repo..." />
                        </SelectTrigger>
                        <SelectContent className="bg-slate-700 border-slate-600">
                          {githubRepos.map((repo) => (
                            <SelectItem
                              key={repo.fullName}
                              value={repo.fullName}
                              className="text-white hover:bg-slate-600"
                            >
                              {repo.fullName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        id="github_repo"
                        value={websiteConnection.github_repo}
                        onChange={(e) => handleConnectionChange('github_repo', e.target.value)}
                        placeholder="mgco-business/client-site"
                        className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="github_branch" className="text-white">
                        Deploy Branch
                      </Label>
                      <Input
                        id="github_branch"
                        value={websiteConnection.github_branch}
                        onChange={(e) => handleConnectionChange('github_branch', e.target.value)}
                        placeholder="main"
                        className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="vercel_project_id" className="text-white flex items-center gap-1.5">
                        <Rocket className="w-3.5 h-3.5" />
                        Vercel Project
                      </Label>
                      {vercelProjects.length > 0 ? (
                        <Select
                          value={websiteConnection.vercel_project_id}
                          onValueChange={(value) => {
                            const project = vercelProjects.find((p) => p.id === value);
                            setWebsiteConnection((prev) => ({
                              ...prev,
                              vercel_project_id: value,
                              vercel_team_id: project?.accountId?.startsWith('team_') ? project.accountId : '',
                              github_repo: project?.repo || '',
                              github_branch: project?.productionBranch || githubRepos.find(r => r.fullName === project?.repo)?.defaultBranch || 'main',
                              website_url: project?.websiteUrl || '',
                            }));
                          }}
                        >
                          <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                            <SelectValue placeholder="Select a project..." />
                          </SelectTrigger>
                          <SelectContent className="bg-slate-700 border-slate-600">
                            {vercelProjects.map((project) => (
                              <SelectItem
                                key={project.id}
                                value={project.id}
                                className="text-white hover:bg-slate-600"
                              >
                                {project.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          id="vercel_project_id"
                          value={websiteConnection.vercel_project_id}
                          onChange={(e) => handleConnectionChange('vercel_project_id', e.target.value)}
                          placeholder="prj_..."
                          className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                        />
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="vercel_team_id" className="text-white">
                      Vercel Team ID (auto-filled from project selection)
                    </Label>
                    <Input
                      id="vercel_team_id"
                      value={websiteConnection.vercel_team_id}
                      onChange={(e) => handleConnectionChange('vercel_team_id', e.target.value)}
                      placeholder="team_..."
                      className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="website_url" className="text-white">Client website URL</Label>
                    <Input id="website_url" type="url" value={websiteConnection.website_url}
                      onChange={(e) => handleConnectionChange('website_url', e.target.value)}
                      placeholder="https://www.clientwebsite.com" className="bg-slate-700 border-slate-600 text-white" />
                    <p className="text-xs text-slate-400">Opens from the client's Access your website panel. Use their public domain.</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="connection_notes" className="text-white">
                      Notes
                    </Label>
                    <Input
                      id="connection_notes"
                      value={websiteConnection.notes}
                      onChange={(e) => handleConnectionChange('notes', e.target.value)}
                      placeholder="e.g. menu data lives in data/menu.json"
                      className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-md border border-slate-700 px-3 py-2">
                    <div>
                      <p className="text-sm text-white">Automation Enabled</p>
                      <p className="text-xs text-slate-500">Turn off to pause Rue automation for this client only</p>
                    </div>
                    <Button
                      type="button"
                      variant={websiteConnection.is_enabled ? 'default' : 'outline'}
                      className={websiteConnection.is_enabled ? 'bg-emerald-600 hover:bg-emerald-700' : 'border-slate-600 text-slate-300'}
                      onClick={() => handleConnectionChange('is_enabled', !websiteConnection.is_enabled)}
                    >
                      {websiteConnection.is_enabled ? 'Enabled' : 'Disabled'}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between">
                    <p className="text-xs text-slate-500">
                      {connectionExists ? 'Connected — saved with the form below.' : 'Not connected yet.'}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={savingConnection}
                      onClick={saveWebsiteConnection}
                      className="border-slate-600 text-slate-300 hover:text-white hover:bg-slate-700"
                    >
                      {savingConnection ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        'Save Connection Now'
                      )}
                    </Button>
                  </div>
              </div>

              {/* Owner Email */}
              <div className="space-y-2">
                <Label htmlFor="owner_email" className="text-white">
                  Owner Email *
                </Label>
                <Input
                  id="owner_email"
                  type="email"
                  value={formData.owner_email}
                  onChange={(e) => handleChange('owner_email', e.target.value)}
                  className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  required
                />
              </div>

              {/* Phone Number */}
              <div className="space-y-2">
                <Label htmlFor="phone_number" className="text-white">
                  Phone Number *
                </Label>
                <Input
                  id="phone_number"
                  type="tel"
                  value={formData.phone_number}
                  onChange={(e) => handleChange('phone_number', e.target.value)}
                  className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  required
                />
              </div>

              {/* Address */}
              <div className="space-y-2">
                <Label htmlFor="address" className="text-white">
                  Street Address
                </Label>
                <Input
                  id="address"
                  value={formData.address}
                  onChange={(e) => handleChange('address', e.target.value)}
                  className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                />
              </div>

              {/* City, State, ZIP */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="city" className="text-white">City</Label>
                  <Input
                    id="city"
                    value={formData.city}
                    onChange={(e) => handleChange('city', e.target.value)}
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="state" className="text-white">State</Label>
                  <Input
                    id="state"
                    value={formData.state}
                    onChange={(e) => handleChange('state', e.target.value)}
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="zip_code" className="text-white">ZIP Code</Label>
                  <Input
                    id="zip_code"
                    value={formData.zip_code}
                    onChange={(e) => handleChange('zip_code', e.target.value)}
                    className="bg-slate-700 border-slate-600 text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-4 pt-4">
                <Link href={`/techops/clients/${clientId}`} className="flex-1">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full border-slate-600 text-slate-300 hover:text-white hover:bg-slate-700"
                  >
                    Cancel
                  </Button>
                </Link>
                <Button
                  type="submit"
                  disabled={saving}
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
