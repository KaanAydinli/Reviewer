'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Users,
  FlaskConical,
  LogOut,
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  Leaf,
  ChevronRight,
} from 'lucide-react';
import { DashboardBackground } from '@/components/dashboard/DashboardBackground';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8000';

// ─── API helper ───────────────────────────────────────────────────────────────
// All admin API calls go through here — credentials:include ensures the
// HttpOnly auth cookie is attached automatically.

async function adminFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
    ...opts,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const error = new Error(err.detail ?? 'Request failed') as any;
    error.status = res.status;
    throw error;
  }
  return res.json();
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface Host {
  id: string;
  email: string;
}

interface Lab {
  id: string;
  name: string;
  host_id: string;
  host_display_name: string;
  invite_code: string;
  member_count: number;
  created_at: string;
}

// ─── Inline feedback banner ───────────────────────────────────────────────────

function FeedbackBanner({ msg }: { msg: { type: 'ok' | 'err'; text: string } | null }) {
  if (!msg) return null;
  const isOk = msg.type === 'ok';
  return (
    <AnimatePresence>
      {msg && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className={`flex items-start gap-2 p-3 rounded-xl text-sm border ${
            isOk
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : 'bg-destructive/10 border-destructive/20 text-destructive'
          }`}
        >
          {isOk
            ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
          <span>{msg.text}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AdminDashboardPage() {
  const [isAuthChecked, setIsAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin]             = useState(false);

  // login form
  const [loginEmail,    setLoginEmail]    = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginSecret,   setLoginSecret]   = useState('');
  const [showPassword,  setShowPassword]  = useState(false);
  const [showSecret,    setShowSecret]    = useState(false);
  const [loginLoading,  setLoginLoading]  = useState(false);
  const [loginError,    setLoginError]    = useState('');

  // dashboard data
  const [activeTab,   setActiveTab]   = useState<'hosts' | 'labs'>('hosts');
  const [hosts,       setHosts]       = useState<Host[]>([]);
  const [labs,        setLabs]        = useState<Lab[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // create host form
  const [hostEmail,       setHostEmail]       = useState('');
  const [hostPassword,    setHostPassword]    = useState('');
  const [hostDisplayName, setHostDisplayName] = useState('');
  const [hostLoading,     setHostLoading]     = useState(false);
  const [hostMsg,         setHostMsg]         = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // create lab form
  const [labHostEmail,        setLabHostEmail]        = useState('');
  const [labName,             setLabName]             = useState('');
  const [labDefinition,       setLabDefinition]       = useState('');
  const [labHostDisplayName,  setLabHostDisplayName]  = useState('');
  const [labLoading,          setLabLoading]          = useState(false);
  const [labMsg,              setLabMsg]              = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // check if we already have a valid admin session on load
  // Any failure (401 not signed in, 403 not an admin, even DEBUG dev-bypass user)
  // simply falls through to the admin login form. This page is intentionally
  // self-contained: it does not consult /auth/me or AuthGuard, so anyone can
  // reach it and the form is the single gate to admin access.
  useEffect(() => {
    adminFetch<{ is_admin: boolean }>('/admin/me')
      .then(() => { setIsAdmin(true); loadData(); })
      .catch(() => {
        // Not an admin (or not signed in) — show the login form.
      })
      .finally(() => setIsAuthChecked(true));
  }, []);

  // ─── Data fetching ───────────────────────────────────────────────────────────

  const loadData = async () => {
    setLoadingData(true);
    try {
      const [hostsData, labsData] = await Promise.all([
        adminFetch<{ hosts: Host[] }>('/admin/hosts'),
        adminFetch<{ labs: Lab[] }>('/admin/labs'),
      ]);
      setHosts(hostsData.hosts);
      setLabs(labsData.labs);
    } catch {
      // silently ignore — data will just be empty
    } finally {
      setLoadingData(false);
    }
  };

  // ─── Login ───────────────────────────────────────────────────────────────────

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError('');
    try {
      await adminFetch('/admin/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          admin_secret: loginSecret,
        }),
      });
      setIsAdmin(true);
      setLoginEmail('');
      setLoginPassword('');
      setLoginSecret('');
      await loadData();
    } catch (err: any) {
      setLoginError(err.message ?? 'Login failed. Check your credentials and admin secret.');
    } finally {
      setLoginLoading(false);
    }
  };

  // ─── Logout ──────────────────────────────────────────────────────────────────

  const handleLogout = async () => {
    await fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' });
    setIsAdmin(false);
    setLoginEmail('');
    setLoginPassword('');
    setLoginSecret('');
    setHosts([]);
    setLabs([]);
  };

  // ─── Create host ─────────────────────────────────────────────────────────────

  const handleCreateHost = async (e: React.FormEvent) => {
    e.preventDefault();
    setHostLoading(true);
    setHostMsg(null);
    try {
      const res = await adminFetch<{ email: string }>('/admin/hosts', {
        method: 'POST',
        body: JSON.stringify({
          email: hostEmail,
          password: hostPassword,
          display_name: hostDisplayName || undefined,
        }),
      });
      setHostMsg({ type: 'ok', text: `Host account created: ${res.email}` });
      setHostEmail('');
      setHostPassword('');
      setHostDisplayName('');
      await loadData();
    } catch (err: any) {
      setHostMsg({ type: 'err', text: err.message ?? 'Failed to create host account.' });
    } finally {
      setHostLoading(false);
    }
  };

  // ─── Create lab ──────────────────────────────────────────────────────────────

  const handleCreateLab = async (e: React.FormEvent) => {
    e.preventDefault();
    setLabLoading(true);
    setLabMsg(null);
    try {
      const res = await adminFetch<{ lab_name: string; invite_code: string }>('/admin/labs', {
        method: 'POST',
        body: JSON.stringify({
          host_email:   labHostEmail,
          name:         labName,
          definition:   labDefinition  || undefined,
          display_name: labHostDisplayName || undefined,
        }),
      });
      setLabMsg({ type: 'ok', text: `Lab "${res.lab_name}" created. Invite code: ${res.invite_code}` });
      setLabHostEmail('');
      setLabName('');
      setLabDefinition('');
      setLabHostDisplayName('');
      await loadData();
    } catch (err: any) {
      setLabMsg({ type: 'err', text: err.message ?? 'Failed to create lab.' });
    } finally {
      setLabLoading(false);
    }
  };

  // ─── Loading skeleton while we check the session ─────────────────────────────

  if (!isAuthChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 text-primary animate-spin opacity-60" />
      </div>
    );
  }

  // ─── Login page ───────────────────────────────────────────────────────────────

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex flex-col relative overflow-hidden">
        <DashboardBackground />

        {/* Minimal nav — just the logo so the user knows where they are */}
        <nav className="h-16 bg-white/60 dark:bg-black/40 backdrop-blur-xl border-b border-neutral-200 dark:border-neutral-800/50 px-8 flex items-center relative z-10">
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
              <Leaf className="w-4 h-4 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">BilRev</span>
          </Link>
          <ChevronRight className="w-4 h-4 text-neutral-400 mx-1" />
          <span className="text-sm text-neutral-500 dark:text-neutral-400">Admin</span>
        </nav>

        <div className="flex-1 flex items-center justify-center p-6 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-md"
          >
            {/* Login card — uses the same glass-card style as the AuthCard on the landing page */}
            <div className="glass-card rounded-3xl p-8 border-[1.5px] border-border/60">
              {/* Shield icon matches the visual language of the app's icon system */}
              <div className="flex justify-center mb-6">
                <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center border border-border/50 shadow-inner">
                  <Shield className="w-8 h-8 text-primary" />
                </div>
              </div>

              <h1 className="text-2xl font-bold text-foreground text-center mb-1 tracking-tight">
                Admin Dashboard
              </h1>
              <p className="text-sm text-muted-foreground text-center mb-8">
                Restricted access — authorized personnel only
              </p>

              <form onSubmit={handleLogin} className="space-y-4" noValidate>
                {/* Email */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground ml-1">Admin Email</label>
                  <input
                    id="admin-email"
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="admin@example.com"
                    required
                    className="w-full px-4 py-3 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm text-sm"
                  />
                </div>

                {/* Password */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground ml-1">Password</label>
                  <div className="relative">
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full px-4 py-3 pr-12 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Admin secret — a shared key that adds a second layer on top of the password */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground ml-1">Admin Secret</label>
                  <div className="relative">
                    <input
                      id="admin-secret"
                      type={showSecret ? 'text' : 'password'}
                      value={loginSecret}
                      onChange={(e) => setLoginSecret(e.target.value)}
                      placeholder="Shared admin secret key"
                      required
                      className="w-full px-4 py-3 pr-12 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all placeholder:text-muted-foreground/50 shadow-sm text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret(!showSecret)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showSecret ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Error message */}
                <AnimatePresence>
                  {loginError && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20"
                    >
                      <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
                      <p className="text-sm text-destructive">{loginError}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={loginLoading}
                  className={`w-full py-3 rounded-xl font-semibold text-sm transition-all mt-2 flex items-center justify-center gap-2 ${
                    loginLoading
                      ? 'bg-secondary text-muted-foreground cursor-not-allowed'
                      : 'bg-gradient-to-r from-primary via-primary to-primary/90 text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/35 hover:-translate-y-0.5'
                  }`}
                >
                  {loginLoading
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Authenticating...</>
                    : <><Shield className="w-4 h-4" /> Access Admin Panel</>}
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // ─── Dashboard ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden">
      <DashboardBackground />

      {/* Nav — mirrors the main Navigation component's structure */}
      <nav className="h-16 bg-white/60 dark:bg-black/40 backdrop-blur-xl border-b border-neutral-200 dark:border-neutral-800/50 px-8 flex items-center justify-between sticky top-0 z-50 relative">
        <div className="flex items-center gap-1">
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
              <Leaf className="w-4 h-4 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-neutral-900 dark:text-white">BilRev</span>
          </Link>
          <ChevronRight className="w-4 h-4 text-neutral-400 dark:text-neutral-500 mx-1" />
          <span className="text-sm text-neutral-500 dark:text-neutral-400">Admin Panel</span>
          {/* Small badge to make it clear this is a restricted area */}
          <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold uppercase tracking-wider">
            Restricted
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadData}
            title="Refresh data"
            className="hover:bg-neutral-100 dark:hover:bg-neutral-800 p-2 rounded-xl transition text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white"
          >
            <RefreshCw className={`w-5 h-5 ${loadingData ? 'animate-spin' : ''}`} />
          </button>
          <div className="w-px h-6 bg-neutral-200 dark:bg-neutral-700" />
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-secondary border border-border transition-all font-medium"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </nav>

      {/* Page body */}
      <main className="flex-1 flex flex-col relative z-10">
        <section className="mx-auto w-full max-w-6xl px-6 py-8 flex-1">

          {/* Stats row — keeps proportions consistent with the rest of the dashboard */}
          <div className="grid grid-cols-2 gap-4 mb-8">
            {[
              { icon: Users,       label: 'Total Hosts', value: hosts.length, color: 'text-primary' },
              { icon: FlaskConical, label: 'Total Labs',  value: labs.length,  color: 'text-primary' },
            ].map(({ icon: Icon, label, value, color }) => (
              <div
                key={label}
                className="glass-card rounded-2xl p-5 border border-border/50"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Icon className={`w-5 h-5 ${color}`} />
                  <span className="text-sm text-muted-foreground font-medium">{label}</span>
                </div>
                <p className="text-3xl font-bold text-foreground">{value}</p>
              </div>
            ))}
          </div>

          {/* Tab bar — same pill style used elsewhere in the dashboard */}
          <div className="flex gap-1 mb-6 p-1 rounded-xl bg-secondary/40 border border-border/50 w-fit">
            {(['hosts', 'labs'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-all ${
                  activeTab === tab
                    ? 'bg-background text-foreground shadow-sm border border-border/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab === 'hosts'
                  ? <><Users      className="w-4 h-4" /> Hosts</>
                  : <><FlaskConical className="w-4 h-4" /> Labs</>}
              </button>
            ))}
          </div>

          {/* Two-column layout — form on the left, list on the right */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

            {/* ── HOSTS TAB ─────────────────────────────────────────── */}
            {activeTab === 'hosts' && (
              <>
                {/* Create host form */}
                <aside className="lg:col-span-2">
                  <div className="glass-card rounded-2xl p-6 border border-border/50 sticky top-24">
                    <h2 className="font-semibold text-foreground mb-1 flex items-center gap-2">
                      <Plus className="w-4 h-4 text-primary" />
                      Create Host Account
                    </h2>
                    <p className="text-xs text-muted-foreground mb-5 leading-relaxed">
                      Only admin-created accounts can hold the host role — users cannot self-promote.
                    </p>

                    <form onSubmit={handleCreateHost} className="space-y-3">
                      <input
                        type="email"
                        value={hostEmail}
                        onChange={(e) => setHostEmail(e.target.value)}
                        placeholder="Host email address"
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 text-sm transition-all placeholder:text-muted-foreground/50"
                      />
                      <input
                        type="password"
                        value={hostPassword}
                        onChange={(e) => setHostPassword(e.target.value)}
                        placeholder="Initial password"
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 text-sm transition-all placeholder:text-muted-foreground/50"
                      />
                      <input
                        type="text"
                        value={hostDisplayName}
                        onChange={(e) => setHostDisplayName(e.target.value)}
                        placeholder="Display name (optional)"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 text-sm transition-all placeholder:text-muted-foreground/50"
                      />

                      <FeedbackBanner msg={hostMsg} />

                      <button
                        type="submit"
                        disabled={hostLoading}
                        className={`w-full py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 ${
                          hostLoading
                            ? 'bg-secondary text-muted-foreground cursor-not-allowed'
                            : 'bg-gradient-to-r from-primary to-primary/90 text-primary-foreground shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 hover:-translate-y-0.5'
                        }`}
                      >
                        {hostLoading
                          ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating...</>
                          : <><Plus className="w-4 h-4" /> Create Host</>}
                      </button>
                    </form>
                  </div>
                </aside>

                {/* Host list */}
                <div className="lg:col-span-3">
                  <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                    <Users className="w-4 h-4 text-muted-foreground" />
                    Host Accounts
                    <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border">
                      {hosts.length}
                    </span>
                  </h2>

                  {loadingData ? (
                    <div className="flex items-center justify-center py-16">
                      <Loader2 className="w-6 h-6 text-primary animate-spin opacity-60" />
                    </div>
                  ) : hosts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border p-12 text-center">
                      <Users className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">No host accounts yet.</p>
                      <p className="text-xs text-muted-foreground/60 mt-1">Use the form to create the first one.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {hosts.map((host) => {
                        const hostLabs = labs.filter((l) => l.host_id === host.id);
                        return (
                          <div
                            key={host.id}
                            className="glass-card rounded-xl border border-border/50 hover:border-border px-5 py-4 flex items-center justify-between transition-all group"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-foreground truncate">{host.email}</p>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {hostLabs.length === 0
                                  ? 'No lab assigned yet'
                                  : hostLabs.map((l) => l.name).join(', ')}
                              </p>
                            </div>
                            <span className={`shrink-0 text-xs px-2.5 py-1 rounded-full font-medium border ml-4 ${
                              hostLabs.length > 0
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                                : 'bg-secondary text-muted-foreground border-border'
                            }`}>
                              {hostLabs.length > 0 ? `${hostLabs.length} lab` : 'No lab'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ── LABS TAB ──────────────────────────────────────────── */}
            {activeTab === 'labs' && (
              <>
                {/* Create lab form */}
                <aside className="lg:col-span-2">
                  <div className="glass-card rounded-2xl p-6 border border-border/50 sticky top-24">
                    <h2 className="font-semibold text-foreground mb-1 flex items-center gap-2">
                      <Plus className="w-4 h-4 text-primary" />
                      Create Lab
                    </h2>
                    <p className="text-xs text-muted-foreground mb-5 leading-relaxed">
                      Assign a lab to an existing host account. The host must be created first.
                    </p>

                    <form onSubmit={handleCreateLab} className="space-y-3">
                      <input
                        type="email"
                        value={labHostEmail}
                        onChange={(e) => setLabHostEmail(e.target.value)}
                        placeholder="Host email address"
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 text-sm transition-all placeholder:text-muted-foreground/50"
                      />
                      <input
                        type="text"
                        value={labName}
                        onChange={(e) => setLabName(e.target.value)}
                        placeholder="Lab name (must be unique)"
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 text-sm transition-all placeholder:text-muted-foreground/50"
                      />
                      <textarea
                        value={labDefinition}
                        onChange={(e) => setLabDefinition(e.target.value)}
                        placeholder="Lab description (optional)"
                        rows={2}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 text-sm transition-all placeholder:text-muted-foreground/50 resize-none"
                      />
                      <input
                        type="text"
                        value={labHostDisplayName}
                        onChange={(e) => setLabHostDisplayName(e.target.value)}
                        placeholder="Host display name in lab (optional)"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-background/50 border border-border focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 text-sm transition-all placeholder:text-muted-foreground/50"
                      />

                      <FeedbackBanner msg={labMsg} />

                      <button
                        type="submit"
                        disabled={labLoading}
                        className={`w-full py-2.5 rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 ${
                          labLoading
                            ? 'bg-secondary text-muted-foreground cursor-not-allowed'
                            : 'bg-gradient-to-r from-primary to-primary/90 text-primary-foreground shadow-md shadow-primary/20 hover:shadow-lg hover:shadow-primary/30 hover:-translate-y-0.5'
                        }`}
                      >
                        {labLoading
                          ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating...</>
                          : <><Plus className="w-4 h-4" /> Create Lab</>}
                      </button>
                    </form>
                  </div>
                </aside>

                {/* Labs list */}
                <div className="lg:col-span-3">
                  <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-muted-foreground" />
                    All Labs
                    <span className="text-xs px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border">
                      {labs.length}
                    </span>
                  </h2>

                  {loadingData ? (
                    <div className="flex items-center justify-center py-16">
                      <Loader2 className="w-6 h-6 text-primary animate-spin opacity-60" />
                    </div>
                  ) : labs.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border p-12 text-center">
                      <FlaskConical className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
                      <p className="text-sm text-muted-foreground">No labs yet.</p>
                      <p className="text-xs text-muted-foreground/60 mt-1">Assign a lab to a host using the form.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {labs.map((lab) => {
                        const host = hosts.find((h) => h.id === lab.host_id);
                        return (
                          <div
                            key={lab.id}
                            className="glass-card rounded-xl border border-border/50 hover:border-border px-5 py-4 transition-all"
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-foreground truncate">{lab.name}</p>
                                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                  Host: {host?.email ?? lab.host_display_name}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                {/* Invite code shown as a small monospace badge */}
                                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-mono font-semibold">
                                  {lab.invite_code}
                                </span>
                                <p className="text-xs text-muted-foreground mt-1">
                                  {lab.member_count} {lab.member_count === 1 ? 'member' : 'members'}
                                </p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

          </div>
        </section>
      </main>
    </div>
  );
}
