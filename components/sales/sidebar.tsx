'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LayoutGrid, Users, Package, ChartNoAxesCombined, Plus, FileText, Wallet, LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export type SalesView = 'overview' | 'clients' | 'products' | 'sales';
const nav = [{ id: 'overview', label: 'Overview', icon: LayoutGrid }, { id: 'clients', label: 'Clients', icon: Users }, { id: 'products', label: 'Products', icon: Package }, { id: 'sales', label: 'Total sales', icon: ChartNoAxesCombined }] as const;

export function SalesSidebar({ active, name, initials = 'MG', onNavigate, onSignOut }: {
  active: SalesView | 'new'; name?: string; initials?: string;
  onNavigate?: (view: SalesView) => void; onSignOut?: () => void;
}) {
  const router = useRouter();
  async function signOut() {
    const { error } = await createClient('salesrep').auth.signOut({ scope: 'local' });
    if (!error) router.push('/salesrep/login');
  }
  return <aside className="sales-sidebar"><Link href="/salesrep/dashboard" className="sales-brand">MG<span>&</span>CO<span className="sales-brand-dot"/></Link><div className="sales-workspace-label">SALES WORKSPACE</div><nav aria-label="Sales navigation">{nav.map(n => <Link key={n.id} href={`/salesrep/dashboard#${n.id}`} onClick={e => { if (onNavigate) { e.preventDefault(); onNavigate(n.id); } }} aria-current={active === n.id ? 'page' : undefined}><n.icon size={18}/><span>{n.label}</span>{active === n.id && <span className="sales-nav-dot"/>}</Link>)}</nav><Link className="sales-sidebar-new" aria-current={active === 'new' ? 'page' : undefined} href="/salesrep/onboarding/new"><Plus size={17}/> New client</Link><div className="sales-sidebar-bottom"><span className="sales-workspace-label">YOUR WORKSPACE</span><Link href="/salesrep/submissions"><FileText size={17}/> Submissions</Link><Link href="/salesrep/commissions"><Wallet size={17}/> Commissions</Link><div className="sales-account"><span className="sales-avatar">{initials}</span><div><strong>{name || 'Sales team'}</strong><small>MG&CO Technologies</small></div><button aria-label="Sign out" onClick={onSignOut || signOut}><LogOut size={16}/></button></div></div></aside>;
}
