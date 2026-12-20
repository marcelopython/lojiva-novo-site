import { useCallback, useEffect, useMemo, useState } from 'react';
import { SIGNUP_API_BASE } from '@/data/plans';

// LJV-331: painel do afiliado. Rotas públicas SEM o prefixo /api (contrato em RESULT-Lojiva-back.md):
// POST /public/affiliate/send-code, POST /public/affiliate/verify-code, GET /public/affiliate/{me,companies,commissions}.
const AFFILIATE_API_BASE = `${SIGNUP_API_BASE.replace(/\/api\/?$/, '')}/public/affiliate`;
const SESSION_KEY = 'lojiva_affiliate_session';

type Session = { token: string; expires_at: string };
type Affiliate = { id: number; name: string; affiliate_code: string; link: string; commission: number };
type Company = { name: string | null; linked_at: string | null; paying: boolean };
type Commission = { id: string; month: string; amount: number; status: 'waiting_payment' | 'paid' | 'canceled'; paid_at: string | null };
type Totals = { waiting_payment: number; paid: number };

class Unauthorized extends Error {}

const formatPhone = (value: string): string => {
  const numbers = value.replace(/\D/g, '').slice(0, 11);
  if (!numbers) return '';
  if (numbers.length <= 2) return `(${numbers}`;
  if (numbers.length <= 7) return `(${numbers.slice(0, 2)}) ${numbers.slice(2)}`;
  if (numbers.length <= 10) return `(${numbers.slice(0, 2)}) ${numbers.slice(2, 6)}-${numbers.slice(6)}`;
  return `(${numbers.slice(0, 2)}) ${numbers.slice(2, 7)}-${numbers.slice(7, 11)}`;
};

const brl = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);

const formatDate = (value: string | null) => {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
};

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const formatMonth = (month: string) => {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  return match ? `${MONTHS[Number(match[2]) - 1]} de ${match[1]}` : month || 'Sem competência';
};

const readSession = (): Session | null => {
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') as Session | null;
    if (!stored?.token || !stored.expires_at || new Date(stored.expires_at).getTime() <= Date.now()) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return stored;
  } catch {
    return null;
  }
};

const messageFrom = async (response: Response, fallback: string) => {
  if (response.status === 429) return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
  try {
    const data = await response.json();
    const firstError = data?.errors && Object.values(data.errors as Record<string, string[]>).find((value) => Array.isArray(value) && value[0]);
    return (firstError && firstError[0]) || data?.message || fallback;
  } catch {
    return fallback;
  }
};

async function authGet<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${AFFILIATE_API_BASE}${path}`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) throw new Unauthorized();
  if (!response.ok) throw new Error(await messageFrom(response, 'Não foi possível carregar seus dados.'));
  return response.json() as Promise<T>;
}

export default function AffiliatePanel() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [affiliate, setAffiliate] = useState<Affiliate | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [totals, setTotals] = useState<Totals>({ waiting_payment: 0, paid: 0 });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSession(readSession());
    setReady(true);
  }, []);

  const logout = useCallback((message = '') => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setAffiliate(null);
    setCompanies([]);
    setCommissions([]);
    setStep('phone');
    setCode('');
    setInfo(message);
  }, []);

  const load = useCallback(async (token: string) => {
    setLoading(true);
    setLoadError('');
    try {
      const [me, linked, earned] = await Promise.all([
        authGet<{ data: Affiliate }>('/me', token),
        authGet<{ data: Company[] }>('/companies', token),
        authGet<{ data: Commission[]; totals: Totals }>('/commissions', token),
      ]);
      setAffiliate(me.data);
      setCompanies(Array.isArray(linked.data) ? linked.data : []);
      setCommissions(Array.isArray(earned.data) ? earned.data : []);
      setTotals({ waiting_payment: Number(earned.totals?.waiting_payment) || 0, paid: Number(earned.totals?.paid) || 0 });
    } catch (err) {
      if (err instanceof Unauthorized) {
        logout('Sua sessão expirou. Entre de novo.');
        return;
      }
      setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar seus dados.');
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    if (session) load(session.token);
  }, [session, load]);

  const sendCode = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (busy) return;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 11) {
      setError('Informe o WhatsApp com DDD.');
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const response = await fetch(`${AFFILIATE_API_BASE}/send-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone: digits }),
      });
      if (!response.ok) throw new Error(await messageFrom(response, 'Não foi possível enviar o código. Tente novamente.'));
      setStep('code');
      setInfo('Se este WhatsApp for de um afiliado Lojiva, o código chega em instantes. Ele vale por 5 minutos.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o código. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (busy) return;
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) {
      setError('O código tem 6 dígitos.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`${AFFILIATE_API_BASE}/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ phone: phone.replace(/\D/g, ''), code: digits }),
      });
      if (!response.ok) throw new Error(await messageFrom(response, 'Código inválido ou expirado.'));
      const data = (await response.json()) as Session & { affiliate: Affiliate };
      const next = { token: data.token, expires_at: data.expires_at };
      localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      setAffiliate(data.affiliate);
      setInfo('');
      setCode('');
      setSession(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código inválido ou expirado.');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!affiliate) return;
    try {
      await navigator.clipboard.writeText(affiliate.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setLoadError('Não foi possível copiar. Selecione o link e copie manualmente.');
    }
  };

  const months = useMemo(() => {
    const byMonth = new Map<string, { waiting: number; paid: number; canceled: number; count: number }>();
    for (const item of commissions) {
      const entry = byMonth.get(item.month) ?? { waiting: 0, paid: 0, canceled: 0, count: 0 };
      if (item.status === 'waiting_payment') entry.waiting += Number(item.amount) || 0;
      else if (item.status === 'paid') entry.paid += Number(item.amount) || 0;
      else entry.canceled += 1;
      entry.count += 1;
      byMonth.set(item.month, entry);
    }
    return [...byMonth.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [commissions]);

  const payingCount = companies.filter((company) => company.paying).length;

  if (!ready) {
    return <div className="rounded-2xl border border-border bg-card p-8 text-sm text-muted-foreground shadow-elegant">Carregando...</div>;
  }

  if (!session) {
    return (
      <div className="mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-elegant">
        <h2 className="font-display text-xl font-bold text-foreground">{step === 'phone' ? 'Entrar no painel' : 'Digite o código'}</h2>
        {step === 'phone' ? (
          <form onSubmit={sendCode} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="affiliate-phone" className="mb-1.5 block text-sm font-medium text-foreground">WhatsApp cadastrado</label>
              <input
                id="affiliate-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(formatPhone(event.target.value))}
                placeholder="(00) 00000-0000"
                className="w-full rounded-lg border border-border px-4 py-2.5 text-sm outline-none focus:border-primary"
              />
            </div>
            {info && <p className="text-sm text-muted-foreground" role="status">{info}</p>}
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">
              {busy ? 'Enviando...' : 'Receber código no WhatsApp'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} noValidate className="mt-6 space-y-4">
            {info && <p className="text-sm text-muted-foreground" role="status">{info}</p>}
            <div>
              <label htmlFor="affiliate-code" className="mb-1.5 block text-sm font-medium text-foreground">Código de 6 dígitos</label>
              <input
                id="affiliate-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-lg border border-border px-4 py-2.5 text-center text-lg tracking-[0.4em] outline-none focus:border-primary"
              />
            </div>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60">
              {busy ? 'Conferindo...' : 'Entrar'}
            </button>
            <button type="button" onClick={() => { setStep('phone'); setError(''); setCode(''); }} className="w-full text-center text-sm text-muted-foreground hover:text-foreground">
              Trocar número ou reenviar código
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Olá, {affiliate?.name || 'afiliado'}</h2>
          {affiliate && <p className="mt-1 text-sm text-muted-foreground">Sua comissão: {affiliate.commission}% de cada mensalidade paga pelas empresas que você indicou.</p>}
        </div>
        <button type="button" onClick={() => logout()} className="self-start rounded-full border border-border px-4 py-2 text-sm text-muted-foreground hover:text-foreground">Sair</button>
      </div>

      {loadError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
          {loadError}{' '}
          <button type="button" onClick={() => session && load(session.token)} className="font-semibold underline">Tentar novamente</button>
        </div>
      )}

      {affiliate && (
        <section className="rounded-2xl border border-border bg-card p-6 shadow-elegant" aria-labelledby="affiliate-link-title">
          <h3 id="affiliate-link-title" className="text-sm font-semibold text-foreground">Seu link de indicação</h3>
          <p className="mt-1 text-sm text-muted-foreground">Quem se cadastrar em até 90 dias depois de clicar no seu link fica vinculado a você.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input readOnly value={affiliate.link} onFocus={(event) => event.currentTarget.select()} aria-label="Seu link de indicação" className="w-full rounded-lg border border-border bg-muted px-4 py-2.5 text-sm text-foreground" />
            <button type="button" onClick={copyLink} className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-deep">
              {copied ? 'Link copiado!' : 'Copiar link'}
            </button>
          </div>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Resumo">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">A receber</p>
          <p className="mt-2 text-2xl font-bold text-foreground">{brl(totals.waiting_payment)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recebido</p>
          <p className="mt-2 text-2xl font-bold text-foreground">{brl(totals.paid)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Indicados</p>
          <p className="mt-2 text-2xl font-bold text-foreground">{companies.length}</p>
          <p className="mt-1 text-sm text-muted-foreground">{payingCount} pagante{payingCount === 1 ? '' : 's'}</p>
        </div>
      </section>

      {loading && <p className="text-sm text-muted-foreground" role="status">Carregando seus dados...</p>}

      <section aria-labelledby="affiliate-months-title">
        <h3 id="affiliate-months-title" className="font-display text-lg font-bold text-foreground">Comissões por mês</h3>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="border-b border-border bg-muted text-xs uppercase text-muted-foreground">
              <tr><th className="px-4 py-3">Mês</th><th className="px-4 py-3">A receber</th><th className="px-4 py-3">Recebido</th><th className="px-4 py-3">Lançamentos</th></tr>
            </thead>
            <tbody>
              {months.map(([month, entry]) => (
                <tr key={month} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium capitalize text-foreground">{formatMonth(month)}</td>
                  <td className="px-4 py-3 text-foreground">{brl(entry.waiting)}</td>
                  <td className="px-4 py-3 text-foreground">{brl(entry.paid)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{entry.count}{entry.canceled ? ` (${entry.canceled} cancelada${entry.canceled === 1 ? '' : 's'})` : ''}</td>
                </tr>
              ))}
              {!months.length && !loading && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">Nenhuma comissão ainda. Ela aparece quando uma empresa indicada paga a mensalidade.</td></tr>
              )}
            </tbody>
            {months.length > 0 && (
              <tfoot className="border-t border-border bg-muted font-semibold text-foreground">
                <tr><td className="px-4 py-3">Total</td><td className="px-4 py-3">{brl(totals.waiting_payment)}</td><td className="px-4 py-3">{brl(totals.paid)}</td><td className="px-4 py-3">{commissions.length}</td></tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      <section aria-labelledby="affiliate-companies-title">
        <h3 id="affiliate-companies-title" className="font-display text-lg font-bold text-foreground">Indicados</h3>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead className="border-b border-border bg-muted text-xs uppercase text-muted-foreground">
              <tr><th className="px-4 py-3">Empresa</th><th className="px-4 py-3">Desde</th><th className="px-4 py-3">Pagante</th></tr>
            </thead>
            <tbody>
              {companies.map((company, index) => (
                <tr key={`${company.name}-${company.linked_at}-${index}`} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium text-foreground">{company.name || 'Empresa'}</td>
                  <td className="px-4 py-3 text-foreground">{formatDate(company.linked_at)}</td>
                  <td className="px-4 py-3">{company.paying ? <span className="text-success">Sim</span> : <span className="text-muted-foreground">Não</span>}</td>
                </tr>
              ))}
              {!companies.length && !loading && (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">Ninguém se cadastrou pelo seu link ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
