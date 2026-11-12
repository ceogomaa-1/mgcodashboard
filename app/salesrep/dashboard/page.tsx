'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, ArrowRight, Plus, Users, Package, LayoutGrid, ChartNoAxesCombined, Search, RefreshCw, LogOut, ChevronRight, FileText, Wallet, Square, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { SalesCustomer, SalesProduct, summarizePayments } from '@/lib/billing/sales';
import './sales.css';

type Section<T> = { data: T | null; error: string | null };
type Workspace = { rep: { name: string; email: string }; customers: Section<SalesCustomer[]>; products: Section<SalesProduct[]>; sales: Section<ReturnType<typeof summarizePayments>>; checkedAt: string; sandbox: boolean };
type Tab = 'overview' | 'clients' | 'products' | 'sales';
const nav = [{ id: 'overview', label: 'Overview', icon: LayoutGrid }, { id: 'clients', label: 'Clients', icon: Users }, { id: 'products', label: 'Products', icon: Package }, { id: 'sales', label: 'Total sales', icon: ChartNoAxesCombined }] as const;
const money = (amount: number, currency: string) => new Intl.NumberFormat('en-CA', { style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 2 }).format(amount / 100);

export default function SalesRepDashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(24);
  const [currency, setCurrency] = useState('');

  async function signOut() {
    const result = await createClient('salesrep').auth.signOut({scope:'local'});
    if (result.error) setError('Sign out failed. Please retry.');
    else router.push('/salesrep/login');
  }
  async function refresh() {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/salesrep/workspace', { cache: 'no-store' });
      if (response.status === 401) { router.replace('/salesrep/login'); return; }
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to load your workspace.');
      setData(body);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to connect. Please retry.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); /* initial load only */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const sync = () => { const value = location.hash.slice(1); if (nav.some(n => n.id === value)) setTab(value as Tab); };
    sync(); window.addEventListener('hashchange', sync); return () => window.removeEventListener('hashchange', sync);
  }, []);
  function navigate(next: Tab) { setTab(next); setQuery(''); setLimit(24); window.history.replaceState(null, '', `#${next}`); }
  const customers = data?.customers.data || [];
  const products = data?.products.data || [];
  const sales = data?.sales.data;
  const total = sales?.totals.find(t => t.currency === currency) || sales?.totals[0];
  const search = query.trim().toLowerCase();
  const filteredCustomers = customers.filter(c => [c.name,c.contact,c.email,c.phone].join(' ').toLowerCase().includes(search));
  const filteredProducts = products.filter(p => [p.name,p.variation,p.kind].join(' ').toLowerCase().includes(search));
  const healthy = data && !error && !data.customers.error && !data.products.error && !data.sales.error;
  const name = data?.rep.name.split(' ')[0] || 'there';
  const initials = data?.rep.name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase() || 'MG';
  const unavailable = (message?: string | null) => <div className="sales-empty"><AlertCircle size={22}/><p>{message || (loading ? 'Connecting to Square…' : 'Data unavailable. Refresh to try again.')}</p></div>;

  const clientsPanel = (full = false) => <section className="sales-panel sales-clients" aria-labelledby="clients-title">
    <div className="sales-panel-heading"><div><span className="sales-eyebrow">YOUR RELATIONSHIPS</span><h2 id="clients-title">Clients <span>{data?.customers.data ? customers.length : '—'}</span></h2></div>{!full && <button onClick={() => navigate('clients')} className="sales-text-button">View all <ArrowUpRight size={16}/></button>}</div>
    {full && <SearchField value={query} onChange={v => { setQuery(v); setLimit(24); }} placeholder="Search name, email, or phone"/>}
    {data?.customers.data ? <><div className="sales-client-list">{(full ? filteredCustomers.slice(0,limit) : customers.slice(0,5)).map(c => <details className="sales-client-row" key={c.id}><summary><span className="sales-monogram">{c.name.slice(0,2).toUpperCase()}</span><span className="sales-client-name"><strong>{c.name}</strong><small>{c.email || c.contact || 'Square customer'}</small></span><span className="sales-row-tag">Client</span><ChevronRight size={16}/></summary><div className="sales-contact"><span>{c.contact || c.name}</span>{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}{c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>}{!c.email && !c.phone && <span>No contact details in Square.</span>}</div></details>)}</div>{!(full ? filteredCustomers : customers).length && <div className="sales-empty"><Users size={24}/><p>{query ? 'No clients match your search.' : 'Your Square customers will appear here.'}</p></div>}{full && filteredCustomers.length > limit && <button className="sales-load" onClick={() => setLimit(limit + 24)}>Show more clients</button>}</> : unavailable(data?.customers.error)}
    <div className="sales-panel-footer"><Square size={12}/> Customer directory from Square</div>
  </section>;
  const productsPanel = (full = false) => <section className="sales-panel sales-products" aria-labelledby="products-title"><div className="sales-panel-heading"><div><span className="sales-eyebrow">WHAT YOU SELL</span><h2 id="products-title">Products <span>{data?.products.data ? products.length : '—'}</span></h2></div>{!full && <button className="sales-text-button" onClick={() => navigate('products')}>Explore <ArrowUpRight size={16}/></button>}</div>
    {full && <SearchField value={query} onChange={v => { setQuery(v); setLimit(24); }} placeholder="Search products and subscriptions"/>}
    {data?.products.data ? <><div className={full ? 'sales-product-grid' : 'sales-product-list'}>{(full ? filteredProducts.slice(0,limit) : products.slice(0,4)).map(p => <article className="sales-product" key={p.id}><div className="sales-product-icon"><Package size={21}/></div><div><small>{p.kind}</small><h3>{p.name}</h3><p>{p.variation}</p></div><strong>{p.amount === null ? 'Variable price' : money(p.amount,p.currency)}</strong></article>)}</div>{!(full ? filteredProducts : products).length && <div className="sales-empty"><Package size={24}/><p>{query ? 'No products match your search.' : 'Your Square catalog will appear here.'}</p></div>}{full && filteredProducts.length > limit && <button className="sales-load" onClick={() => setLimit(limit + 24)}>Show more products</button>}</> : unavailable(data?.products.error)}
    <div className="sales-panel-footer"><Square size={12}/> Live catalog · connected location</div></section>;

  const salesPanel = <section className="sales-panel sales-revenue" aria-labelledby="revenue-title"><div className="sales-panel-heading"><div><span className="sales-eyebrow">THE BIG PICTURE</span><h2 id="revenue-title">Total sales</h2></div><span className="sales-period">Last 30 days</span></div>
    {sales ? <><div className="sales-revenue-number">{total ? money(total.net,total.currency) : 'No sales yet'}</div><div className="sales-revenue-caption">Completed payments, net of refunds</div>{sales.totals.length > 1 && <select aria-label="Sales currency" value={total?.currency} onChange={e => setCurrency(e.target.value)}>{sales.totals.map(t => <option key={t.currency}>{t.currency}</option>)}</select>}
    <div className="sales-chart" role="img" aria-label={total ? `Daily net payments in ${total.currency}, last 30 days` : 'No completed payments in the last 30 days'}>{(total?.days || Array.from({length:30},() => ({date:'',amount:0}))).map((d,i) => <div key={i} className={d.amount > 0 ? 'has-sales' : ''} style={{ height: `${Math.max(3, d.amount / Math.max(1,...(total?.days.map(day => day.amount) || [1])) * 100)}%` }} title={d.date ? `${d.date}: ${money(d.amount,total!.currency)}` : 'No payments'}/>)}</div>
    <div className="sales-chart-labels"><span>{new Date(sales.start).toLocaleDateString('en-CA',{month:'short',day:'numeric',timeZone:'UTC'})}</span><span>Daily net payments · UTC</span><span>{new Date(sales.end).toLocaleDateString('en-CA',{month:'short',day:'numeric',timeZone:'UTC'})}</span></div>
    <div className="sales-revenue-stats"><div><span>Payments</span><strong>{total?.count || 0}</strong></div><div><span>Collected</span><strong>{total ? money(total.gross,total.currency) : '—'}</strong></div><div><span>Refunded</span><strong>{total ? money(total.refunds,total.currency) : '—'}</strong></div></div></> : unavailable(data?.sales.error)}
    <div className="sales-panel-footer"><Square size={12}/> Square location total · includes tax & tips</div></section>;

  return <div className="sales-workspace"><a className="sales-skip" href="#sales-main">Skip to content</a><aside className="sales-sidebar"><Link href="/salesrep/dashboard" className="sales-brand">MG<span>&</span>CO<span className="sales-brand-dot"/></Link><div className="sales-workspace-label">SALES WORKSPACE</div><nav aria-label="Sales navigation">{nav.map(n => <button key={n.id} onClick={() => navigate(n.id)} aria-current={tab === n.id ? 'page' : undefined}><n.icon size={18}/><span>{n.label}</span>{tab === n.id && <span className="sales-nav-dot"/>}</button>)}</nav><Link className="sales-sidebar-new" href="/salesrep/onboarding/new"><Plus size={17}/> New client</Link><div className="sales-sidebar-bottom"><span className="sales-workspace-label">YOUR WORKSPACE</span><Link href="/salesrep/submissions"><FileText size={17}/> Submissions</Link><Link href="/salesrep/commissions"><Wallet size={17}/> Commissions</Link><div className="sales-account"><span className="sales-avatar">{initials}</span><div><strong>{data?.rep.name || 'Sales team'}</strong><small>MG&CO Technologies</small></div><button aria-label="Sign out" onClick={signOut}><LogOut size={16}/></button></div></div></aside>
    <main id="sales-main" className="sales-main"><header className="sales-topbar"><span>Workspace <ChevronRight size={13}/> <strong>{nav.find(n => n.id === tab)?.label}</strong></span><div><span className={`sales-connection ${healthy ? 'is-connected' : ''}`}><i/>{loading ? 'Syncing Square' : data?.sandbox ? 'Square sandbox' : healthy ? 'Square connected' : 'Connection needs attention'}</span><button className="sales-icon-button" aria-label="Refresh Square data" disabled={loading} onClick={refresh}><RefreshCw size={16} className={loading ? 'sales-spin' : ''}/></button><details className="sales-mobile-menu"><summary aria-label="Account and more tools">{initials}</summary><div><strong>{data?.rep.name || 'Sales team'}</strong><Link href="/salesrep/submissions">Submissions</Link><Link href="/salesrep/commissions">Commissions</Link><button onClick={signOut}>Sign out</button></div></details></div></header>
    <div className="sales-heading"><div><span className="sales-eyebrow">MG&CO / SALES</span><h1>{tab === 'overview' ? 'A clear view. A strong start.' : tab === 'clients' ? 'Good business starts here.' : tab === 'products' ? 'Everything you have to offer.' : 'Every sale. In perspective.'}</h1><p>{tab === 'overview' ? `Welcome back, ${name}. Your next opportunity is one click away.` : tab === 'clients' ? 'Your existing clients, straight from Square.' : tab === 'products' ? 'Products, services, and subscriptions from your Square catalog.' : 'A live view of payments for your connected Square location.'}</p></div><Link className="sales-primary" href="/salesrep/onboarding/new"><Plus size={17}/> New client</Link></div>
    {error && <div role="alert" className="sales-error"><AlertCircle size={18}/><span>{error}{data && ' Previously loaded data is shown below.'}</span><button onClick={refresh}>Retry</button></div>}
    {tab === 'overview' && <><div className="sales-quick-grid"><Link className="sales-quick sales-quick-new" href="/salesrep/onboarding/new"><span className="sales-quick-top"><Plus size={20}/><ArrowUpRight size={17}/></span><strong>New client</strong><span>Start a new relationship</span></Link><button className="sales-quick" onClick={() => navigate('clients')}><span className="sales-quick-top"><Users size={20}/><ArrowUpRight size={17}/></span><strong>{data?.customers.data ? customers.length.toLocaleString() : '—'} <small>Clients</small></strong><span>Your existing client directory</span></button><button className="sales-quick" onClick={() => navigate('products')}><span className="sales-quick-top"><Package size={20}/><ArrowUpRight size={17}/></span><strong>{data?.products.data ? products.length.toLocaleString() : '—'} <small>Products</small></strong><span>Explore your Square catalog</span></button><button className="sales-quick" onClick={() => navigate('sales')}><span className="sales-quick-top"><ChartNoAxesCombined size={20}/><ArrowUpRight size={17}/></span><strong className="sales-quick-total">{sales ? total ? money(total.net,total.currency) : 'No sales yet' : '—'}</strong><span>Total sales · last 30 days</span></button></div><div className="sales-overview-grid">{salesPanel}<section className="sales-start"><div className="sales-start-top"><span className="sales-eyebrow">MAKE YOUR NEXT MOVE</span><ArrowUpRight size={20}/></div><div className="sales-orbit" aria-hidden="true"><div/><div/><span><Plus size={34}/></span></div><h2>From first hello.<br/>To what’s next.</h2><p>Bring a new client on board.<br/>We’ll take it from there.</p><Link href="/salesrep/onboarding/new">Add a new client <ArrowRight size={17}/></Link></section>{clientsPanel()}{productsPanel()}</div></>}
    {tab === 'clients' && clientsPanel(true)}{tab === 'products' && productsPanel(true)}{tab === 'sales' && <div className="sales-full-revenue">{salesPanel}<p className="sales-method">This is the connected location’s total, not individual rep revenue. Completed payments include tax and tips; refunds against those payments are deducted. The period covers today and the previous 29 calendar days in UTC. Different currencies are shown separately.</p></div>}
    <footer className="sales-footer"><span>MG&CO TECHNOLOGIES</span><span aria-live="polite">{data ? `Last synced ${new Date(data.checkedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}` : 'Your sales workspace'} · Powered by Square</span></footer></main></div>;
}
function SearchField({value,onChange,placeholder}:{value:string;onChange:(value:string)=>void;placeholder:string}) { return <label className="sales-search"><Search size={18}/><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)}/>{value && <button aria-label="Clear search" onClick={() => onChange('')}>Clear</button>}</label>; }
