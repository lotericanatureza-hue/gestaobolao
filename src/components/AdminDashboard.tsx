import { Fragment, useEffect, useState, useCallback } from 'react';
import { ShoppingBag, DollarSign, Calendar, Users, Clock, ChevronDown, ChevronRight, Undo2, Store, Package, TrendingUp, Pencil, Save, X, Sparkles, Receipt, Info, ArrowLeft, Trophy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/AuthContext';
import { PageHeader } from './Layout';
import { Card, Spinner, EmptyState, Badge, Button } from './ui';
import { LotteryIcon } from '../lib/lotteryIcons';
import type { Bolao, Branch, Profile, BolaoOperatorAllocation, BolaoBranchAllocation, MonthlyGoal, Product } from '../lib/types';
import { computeBolaoKpis, computeAllocationKpis, pluralize, getStatusLabel, type BolaoKpis } from '../lib/bolaoKpis';
import { formatBRL, formatDateBR } from '../lib/format';
import { calculateTieredCommission, calculateSpecialCommission, getCommissionRate, GROUP_MONTHLY_GOAL as DEFAULT_GOAL } from '../lib/commission';

/* ───────────────────────── helpers ───────────────────────── */

const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const perShare = (b: Bolao) => Number(b.price) + Number(b.service_fee);

// Mantido 0-based por compatibilidade com as metas já gravadas em monthly_goals.
const monthKeyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`;
// Dia no fuso LOCAL (toISOString usa UTC e "vira o dia" às 21h no Brasil).
const dayKeyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

type Period = { kind: 'all' } | { kind: 'year'; year: number } | { kind: 'month'; year: number; month: number }; // month é 0-based

// Valores do seletor: 'all' | 'y:2026' | 'm:2026-11' (mês 0-based, igual à chave de monthly_goals)
const parsePeriod = (v: string): Period => {
  if (v.startsWith('y:')) return { kind: 'year', year: Number(v.slice(2)) };
  if (v.startsWith('m:')) { const [y, m] = v.slice(2).split('-').map(Number); return { kind: 'month', year: y, month: m }; }
  return { kind: 'all' };
};
const periodLabelOf = (p: Period) => p.kind === 'all' ? 'Todo o período' : p.kind === 'year' ? `Ano ${p.year}` : `${monthNames[p.month]} ${p.year}`;
const parseDateOnly = (str: string) => { const [y, m, d] = str.slice(0, 10).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };

interface DayGroup { key: string; label: string; boloes: Bolao[]; kpis: BolaoKpis; }

function groupByDay(boloes: Bolao[]): DayGroup[] {
  const map = new Map<string, DayGroup>();
  for (const b of boloes) {
    const d = new Date(b.created_at);
    const key = dayKeyOf(d);
    if (!map.has(key)) {
      const label = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
      map.set(key, { key, label: label.charAt(0).toUpperCase() + label.slice(1), boloes: [], kpis: computeBolaoKpis([]) });
    }
    map.get(key)!.boloes.push(b);
  }
  const groups = Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  for (const g of groups) g.kpis = computeBolaoKpis(g.boloes);
  return groups;
}

interface ProductSummary { productName: string; slug: string; count: number; totalShares: number; totalValue: number; soldShares: number; soldValue: number; }

function summarizeProducts(boloes: Bolao[]): ProductSummary[] {
  const map = new Map<string, ProductSummary>();
  for (const b of boloes) {
    if (!b.product) continue;
    const key = b.product.id;
    const s = map.get(key) ?? { productName: b.product.name, slug: b.product.slug ?? '', count: 0, totalShares: 0, totalValue: 0, soldShares: 0, soldValue: 0 };
    s.count += 1;
    s.totalShares += b.total_shares;
    s.totalValue += perShare(b) * b.total_shares;
    s.soldShares += b.sold_shares;
    s.soldValue += perShare(b) * b.sold_shares;
    map.set(key, s);
  }
  return Array.from(map.values()).sort((a, b) => b.totalValue - a.totalValue);
}

interface OperatorStats {
  operator: Profile; kpis: BolaoKpis; allocations: BolaoOperatorAllocation[];
  monthlySalesValue: number; commission: number;
}

type TabKey = 'operadores' | 'produtos' | 'filiais' | 'dias';
type Category = 'normal' | 'especial';

const DAY_PAGE_SIZE = 7;
const TOP_OPERATORS = 5;

const rankClass = (i: number) =>
  i === 0 ? 'bg-amber-100 text-amber-700' : i === 1 ? 'bg-slate-200 text-slate-600' : i === 2 ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-400';

/* ───────────────────────── componente ───────────────────────── */

export function AdminDashboard() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [allBoloes, setAllBoloes] = useState<Bolao[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [operators, setOperators] = useState<Profile[]>([]);
  const [allocations, setAllocations] = useState<BolaoOperatorAllocation[]>([]);
  const [branchAllocations, setBranchAllocations] = useState<BolaoBranchAllocation[]>([]);
  const [monthlyGoals, setMonthlyGoals] = useState<MonthlyGoal[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<TabKey>('operadores');
  const [periodValue, setPeriodValue] = useState<string>(() => { const n = new Date(); return `m:${n.getFullYear()}-${n.getMonth()}`; });
  const [category, setCategory] = useState<Category>('normal'); // normais x loterias especiais (ex.: Mega da Virada)
  const [specialProductId, setSpecialProductId] = useState<string | null>(null); // card especial aberto (null = grade de cards)
  const [branchFilter, setBranchFilter] = useState<string>('all'); // 'all' ou id da filial
  const [goalEditing, setGoalEditing] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [goalSaving, setGoalSaving] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [showAllOperators, setShowAllOperators] = useState(false);
  const [expandedOperatorId, setExpandedOperatorId] = useState<string | null>(null);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [dayPage, setDayPage] = useState(0);
  const [expandedDayKey, setExpandedDayKey] = useState<string | null>(null);

  const now = new Date();
  const currentMonthKey = monthKeyOf(now);
  const todayKey = dayKeyOf(now);
  const isSpecialView = category === 'especial';
  const isSpecialDetail = isSpecialView && !!specialProductId;
  // Meta própria por categoria, na mesma tabela monthly_goals (sufixo na chave). Especial começa sem meta (0).
  const period = parsePeriod(periodValue);
  const periodLabel = periodLabelOf(period);
  const selectedMonthKey = period.kind === 'month' ? `${period.year}-${String(period.month).padStart(2, '0')}` : currentMonthKey;
  const isCurrentMonth = period.kind === 'month' && period.year === now.getFullYear() && period.month === now.getMonth();
  const goalKey = isSpecialView ? `${selectedMonthKey}-especial` : selectedMonthKey;
  const inRange = (d: Date) => period.kind === 'all' || (d.getFullYear() === period.year && (period.kind === 'year' || d.getMonth() === period.month));

  // Regra de período:
  // - Loterias normais: o bolão pertence ao mês/ano em que foi criado.
  // - Loterias especiais: NÃO há corte por período — a especial é um evento único
  //   (agrupada por produto). O detalhe mostra todos os bolões daquele produto.
  const inPeriod = (b: Bolao) => {
    if (isSpecialView) return true;
    return inRange(new Date(b.created_at));
  };
  const inCategory = (b: Bolao) => (b.product?.special === true) === isSpecialView;

  const fetchData = useCallback(async () => {
    const [{ data: boloes }, { data: branchList }, { data: opList }, { data: allocList }, { data: baList }, { data: goalsData }, { data: prodList }] = await Promise.all([
      supabase.from('boloes').select('*, product:products(*), branch:branches(*), operator:profiles(*)').order('created_at', { ascending: false }),
      supabase.from('branches').select('*').order('name'),
      supabase.from('profiles').select('*').eq('role', 'operator').order('name'),
      supabase.from('bolao_operator_allocations').select('*, bolao:boloes(*, product:products(*), branch:branches(*))'),
      supabase.from('bolao_branch_allocations').select('*, bolao:boloes(*, product:products(*)), branch:branches(*)'),
      supabase.from('monthly_goals').select('*'),
      supabase.from('products').select('*').order('name'),
    ]);
    setAllBoloes((boloes ?? []) as Bolao[]);
    setBranches((branchList ?? []) as Branch[]);
    setOperators((opList ?? []) as Profile[]);
    setAllocations((allocList ?? []) as BolaoOperatorAllocation[]);
    setBranchAllocations((baList ?? []) as BolaoBranchAllocation[]);
    setMonthlyGoals((goalsData ?? []) as MonthlyGoal[]);
    setProducts((prodList ?? []) as Product[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
    const channel = supabase
      .channel('admin-dashboard-boloes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'boloes' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bolao_operator_allocations' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bolao_branch_allocations' }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'monthly_goals' }, () => fetchData())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchData]);

  const undoLastSale = async (allocation: BolaoOperatorAllocation) => {
    if (allocation.shares_sold <= 0) return;
    setUndoingId(allocation.id);
    setUndoError(null);
    const { error } = await supabase.rpc('sell_bolao_shares', {
      p_bolao_id: allocation.bolao_id, p_operator_id: allocation.operator_id, p_shares_sold: allocation.shares_sold - 1,
    });
    setUndoingId(null);
    if (error) { setUndoError(error.message); return; }
    fetchData();
  };

  const getMonthGoal = (monthKey: string): number => {
    const g = monthlyGoals.find((mg) => mg.month_key === monthKey);
    return g ? Number(g.goal_amount) : monthKey.endsWith('-especial') ? 0 : DEFAULT_GOAL;
  };

  const saveGoal = async () => {
    const amount = Number(goalInput.replace(/[.,\s]/g, ''));
    if (isNaN(amount) || amount < 0) { setGoalError('Informe um valor válido.'); return; }
    setGoalSaving(true);
    setGoalError(null);
    const { error } = await supabase
      .from('monthly_goals')
      .upsert({ month_key: goalKey, goal_amount: amount, updated_by: profile?.id ?? null }, { onConflict: 'month_key' });
    setGoalSaving(false);
    if (error) { setGoalError(error.message); return; }
    setGoalEditing(false);
    fetchData();
  };

  const startGoalEdit = () => {
    setGoalInput(String(getMonthGoal(goalKey)));
    setGoalError(null);
    setGoalEditing(true);
  };

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Spinner className="text-brand-500" /></div>;
  }

  /* ── dados derivados ── */

  const branchName = (id: string | null) => id ? (branches.find((br) => br.id === id)?.name ?? '—') : '—';

  // Filtro de filial: bolões pela filial do bolão; operadores pela filial do operador.
  const isFiltered = branchFilter !== 'all';
  const selectedBranchName = isFiltered ? branchName(branchFilter) : 'Todas as filiais';
  const scopedOperators = isFiltered ? operators.filter((o) => o.branch_id === branchFilter) : operators;

  const categoryBoloes = allBoloes.filter(inCategory);

  // ── Grade de cards (especiais): agrupa por produto especial ──
  const specialProducts = products.filter((p) => p.special);
  const specialCards = specialProducts.map((prod) => {
    const boloes = categoryBoloes.filter((b) => b.product_id === prod.id);
    const kpis = computeBolaoKpis(boloes);
    const drawDates = boloes.map((b) => b.draw_date).filter(Boolean).sort();
    const contests = new Set(boloes.map((b) => b.contest_number));
    return {
      product: prod,
      boloes,
      kpis,
      totalShares: boloes.reduce((s, b) => s + b.total_shares, 0),
      soldShares: boloes.reduce((s, b) => s + b.sold_shares, 0),
      nextDraw: drawDates[0] ?? null,
      lastDraw: drawDates[drawDates.length - 1] ?? null,
      contestCount: contests.size,
    };
  }).sort((a, b) => (b.lastDraw ?? '').localeCompare(a.lastDraw ?? ''));

  // Com uma filial selecionada, os números de bolão passam a refletir a PARTICIPAÇÃO da filial:
  // cotas = recebidas em estoque pela filial (ou alocadas aos seus operadores, o que for maior);
  // vendidas = vendidas pelos operadores da filial.
  const branchBoloes: Bolao[] = (() => {
    if (!isFiltered) return categoryBoloes;
    const opIds = new Set(operators.filter((o) => o.branch_id === branchFilter).map((o) => o.id));
    const map = new Map<string, Bolao>();
    const received = new Map<string, number>();
    const allocated = new Map<string, number>();
    const ensure = (bolao: Bolao) => {
      let m = map.get(bolao.id);
      if (!m) { m = { ...bolao, total_shares: 0, sold_shares: 0 }; map.set(bolao.id, m); }
      return m;
    };

    // 1) Bolões com alocação explícita de estoque para a filial
    for (const ba of branchAllocations) {
      if (ba.branch_id !== branchFilter || !ba.bolao || !inCategory(ba.bolao)) continue;
      ensure(ba.bolao);
      received.set(ba.bolao.id, (received.get(ba.bolao.id) ?? 0) + ba.shares_allocated);
    }

    // 2) Bolões alocados a operadores da filial (inclusive bolões com branch_id nulo)
    for (const a of allocations) {
      if (!opIds.has(a.operator_id) || !a.bolao || !inCategory(a.bolao)) continue;
      const m = ensure(a.bolao);
      m.sold_shares += a.shares_sold;
      allocated.set(a.bolao.id, (allocated.get(a.bolao.id) ?? 0) + a.shares_allocated);
    }

    // 3) Fallback: bolões criados diretamente com branch_id da filial (sem branch_allocation)
    for (const b of categoryBoloes) {
      if (map.has(b.id)) continue;
      if (b.branch_id === branchFilter) {
        map.set(b.id, { ...b });
      }
    }

    for (const [id, m] of map) {
      const r = received.get(id) ?? 0;
      const al = allocated.get(id) ?? 0;
      if (r === 0 && al === 0) {
        const orig = categoryBoloes.find((b) => b.id === id);
        if (orig) { m.total_shares = orig.total_shares; m.sold_shares = orig.sold_shares; }
      } else {
        m.total_shares = Math.max(r, al);
      }
    }
    return Array.from(map.values());
  })();

  // No modo especial aberto, filtra ainda pelo produto especial selecionado.
  const scopedBoloes = branchBoloes
    .filter((b) => !isSpecialDetail || b.product_id === specialProductId)
    .filter(inPeriod);

  const groupPeriodSales = computeBolaoKpis(categoryBoloes.filter((b) => !isSpecialDetail || b.product_id === specialProductId).filter(inPeriod)).vendido.value;
  const periodKpis = computeBolaoKpis(scopedBoloes);
  const periodSales = periodKpis.vendido.value;
  const showGoal = period.kind === 'month' && !isFiltered && !isSpecialView; // a meta é mensal e do grupo (apenas normais)
  const showToday = !isSpecialView; // "Hoje" só faz sentido no fluxo normal
  const goal = period.kind === 'month' ? getMonthGoal(goalKey) : 0;
  const goalProgress = goal > 0 ? Math.min(100, (periodSales / goal) * 100) : 0;
  const goalRemaining = Math.max(0, goal - periodSales);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate() + 1; // inclui hoje
  const neededPerDay = goalRemaining / Math.max(1, daysLeft);

  const monthSet = new Set<string>([`${now.getFullYear()}-${now.getMonth()}`]);
  for (const b of allBoloes) {
    if (b.product?.special) {
      if (b.draw_date) { const d = parseDateOnly(b.draw_date); monthSet.add(`${d.getFullYear()}-${d.getMonth()}`); }
    } else {
      const c = new Date(b.created_at); monthSet.add(`${c.getFullYear()}-${c.getMonth()}`);
    }
  }
  const monthOptions = Array.from(monthSet).map((k) => { const [y, m] = k.split('-').map(Number); return { y, m }; }).sort((a, b) => b.y - a.y || b.m - a.m);
  const yearOptions = Array.from(new Set(monthOptions.map((o) => o.y)));

  const todayBoloes = branchBoloes.filter((b) => dayKeyOf(new Date(b.created_at)) === todayKey);
  const todayValue = todayBoloes.reduce((s, b) => s + perShare(b) * b.total_shares, 0);
  const todayShares = todayBoloes.reduce((s, b) => s + b.total_shares, 0);

  const productSummary = summarizeProducts(scopedBoloes);

  const branchSummary = (isFiltered ? branches.filter((br) => br.id === branchFilter) : branches).map((br) => {
    const brAllocs = branchAllocations.filter((ba) => ba.branch_id === br.id && ba.bolao && inCategory(ba.bolao) && (!isSpecialDetail || ba.bolao.product_id === specialProductId) && inPeriod(ba.bolao));
    return {
      branch: br,
      bolaoCount: brAllocs.length,
      totalShares: brAllocs.reduce((s, ba) => s + ba.shares_allocated, 0),
      pickedShares: brAllocs.reduce((s, ba) => s + ba.shares_picked, 0),
      totalValue: brAllocs.reduce((s, ba) => ba.bolao ? s + perShare(ba.bolao) * ba.shares_allocated : s, 0),
    };
  }).sort((a, b) => b.totalValue - a.totalValue);

  const operatorStats: OperatorStats[] = scopedOperators.map((op) => {
    // Toda alocação do operador no recorte de filial/categoria/produto.
    const opAllocations = allocations.filter((a) =>
      a.operator_id === op.id &&
      a.bolao &&
      inCategory(a.bolao) &&
      (!isSpecialDetail || a.bolao.product_id === specialProductId) &&
      (!isFiltered || a.bolao.branch_id === branchFilter || !a.bolao.branch_id)
    );

    // Vendas, comissão e "Em aberto" respeitam o período selecionado.
    const periodAllocs = opAllocations.filter((a) => inPeriod(a.bolao!));
    const monthlySalesValue = periodAllocs.reduce((s, a) => s + perShare(a.bolao!) * a.shares_sold, 0);
    const monthlyFee = periodAllocs.reduce((s, a) => s + Number(a.bolao!.service_fee) * a.shares_sold, 0);

    // Tier mensal: para normais agrupa pelo mês de criação.
    // Para especiais, comissão é fixa (40%) sobre o total do produto — sem agrupamento mensal.
    const byMonth = new Map<string, { sales: number; fee: number }>();
    for (const a of periodAllocs) {
      const d = new Date(a.bolao!.created_at);
      const k = monthKeyOf(d);
      const m = byMonth.get(k) ?? { sales: 0, fee: 0 };
      m.sales += perShare(a.bolao!) * a.shares_sold;
      m.fee += Number(a.bolao!.service_fee) * a.shares_sold;
      byMonth.set(k, m);
    }
    const commission = isSpecialView
      ? calculateSpecialCommission(monthlyFee)
      : Array.from(byMonth.values()).reduce((acc, m) => acc + calculateTieredCommission(m.sales, m.fee), 0);

    return {
      operator: op,
      kpis: computeAllocationKpis(periodAllocs),
      allocations: opAllocations,
      monthlySalesValue,
      commission,
    };
  })
    .filter((s) => s.kpis.gerado.count > 0)
    .sort((a, b) => b.monthlySalesValue - a.monthlySalesValue);

  const visibleOperators = showAllOperators ? operatorStats : operatorStats.slice(0, TOP_OPERATORS);

  const dayGroups = groupByDay(scopedBoloes);
  const dayTotalPages = Math.max(1, Math.ceil(dayGroups.length / DAY_PAGE_SIZE));
  const pagedDayGroups = dayGroups.slice(dayPage * DAY_PAGE_SIZE, dayPage * DAY_PAGE_SIZE + DAY_PAGE_SIZE);

  const tabs: { key: TabKey; label: string; icon: React.ReactNode; count: number }[] = [
    { key: 'operadores', label: 'Operadores', icon: <Users size={16} />, count: operatorStats.length },
    { key: 'produtos', label: 'Produtos', icon: <Package size={16} />, count: productSummary.length },
    { key: 'filiais', label: 'Filiais', icon: <Store size={16} />, count: branchSummary.length },
    { key: 'dias', label: 'Histórico', icon: <Calendar size={16} />, count: dayGroups.length },
  ];

  const activeSpecialProduct = specialProductId ? products.find((p) => p.id === specialProductId) ?? null : null;
  const activeSpecialCard = specialProductId ? specialCards.find((c) => c.product.id === specialProductId) ?? null : null;

  /* ── render ── */

  return (
    <div>
      <PageHeader
        title={isSpecialDetail && activeSpecialProduct ? activeSpecialProduct.name : 'Dashboard'}
        subtitle={isSpecialDetail ? 'Loteria especial · todos os registros do evento' : `Mega Bolão Brasil · ${periodLabel}`}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg">
          {([['normal', 'Loterias normais'], ['especial', 'Loterias especiais']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => {
                setCategory(key);
                setSpecialProductId(null);
                setGoalEditing(false); setGoalError(null); setDayPage(0);
                setExpandedDayKey(null); setExpandedOperatorId(null); setShowAllOperators(false);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${category === key ? 'bg-white shadow-sm ' + (key === 'especial' ? 'text-amber-700' : 'text-brand-700') : 'text-slate-500 hover:text-slate-800'}`}
            >
              {key === 'especial' && <Sparkles size={14} />}{label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSpecialDetail && (
            <Button size="sm" variant="secondary" onClick={() => { setSpecialProductId(null); setBranchFilter('all'); setExpandedOperatorId(null); setShowAllOperators(false); }}>
              <ArrowLeft size={14} /> Voltar para especiais
            </Button>
          )}

          {!isSpecialView && (
            <>
              <label htmlFor="period-filter" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
                <Calendar size={14} /> Período
              </label>
              <select
                id="period-filter" value={periodValue}
                onChange={(e) => { setPeriodValue(e.target.value); setGoalEditing(false); setGoalError(null); setDayPage(0); setExpandedDayKey(null); setExpandedOperatorId(null); setShowAllOperators(false); }}
                className="px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-300"
              >
                <option value="all">Todo o período</option>
                <optgroup label="Ano">
                  {yearOptions.map((y) => <option key={y} value={`y:${y}`}>Ano {y}</option>)}
                </optgroup>
                <optgroup label="Mês">
                  {monthOptions.map((o) => <option key={`${o.y}-${o.m}`} value={`m:${o.y}-${o.m}`}>{monthNames[o.m]} {o.y}</option>)}
                </optgroup>
              </select>
            </>
          )}

          {/* Filial aparece na grade de especiais também, para filtrar os cards por filial */}
          {!(isSpecialView && !isSpecialDetail) && (
            <>
              <label htmlFor="branch-filter" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">
                <Store size={14} /> Filial
              </label>
              <select
                id="branch-filter" value={branchFilter}
                onChange={(e) => { setBranchFilter(e.target.value); setDayPage(0); setExpandedDayKey(null); setExpandedOperatorId(null); setShowAllOperators(false); }}
                className="px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-300"
              >
                <option value="all">Todas as filiais</option>
                {branches.map((br) => <option key={br.id} value={br.id}>{br.name}</option>)}
              </select>
            </>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          MODO GRADE: Loterias especiais (sem detalhe selecionado)
          ═══════════════════════════════════════════════════════════ */}
      {isSpecialView && !isSpecialDetail && (
        specialCards.length === 0 ? (
          <Card><EmptyState icon={<Sparkles size={48} />} title="Nenhuma loteria especial cadastrada" description="Cadastre um produto marcado como especial (ex.: Mega da Virada) para acompanhar o evento aqui." /></Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {specialCards.map((sc) => {
              const pct = sc.totalShares > 0 ? (sc.soldShares / sc.totalShares) * 100 : 0;
              const vendido = sc.kpis.vendido.value;
              const gerado = sc.kpis.gerado.value;
              return (
                <button
                  key={sc.product.id}
                  onClick={() => {
                    setSpecialProductId(sc.product.id);
                    setBranchFilter('all');
                    setExpandedOperatorId(null);
                    setShowAllOperators(false);
                    setDayPage(0);
                    setExpandedDayKey(null);
                  }}
                  className="text-left bg-white border border-slate-200 hover:border-amber-300 hover:shadow-md rounded-xl p-5 transition-all"
                >
                  <div className="flex items-start gap-3 mb-3">
                    <LotteryIcon slug={sc.product.slug} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-semibold text-slate-900 truncate">{sc.product.name}</h3>
                        <Badge color="amber"><span className="flex items-center gap-1"><Sparkles size={11} /> Especial</span></Badge>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {pluralize(sc.boloes.length, 'bolão', 'bolões')} · {pluralize(sc.contestCount, 'concurso', 'concursos')}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 text-xs uppercase tracking-wide">Vendido</span>
                      <span className="font-bold text-emerald-600">R$ {formatBRL(vendido)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 text-xs uppercase tracking-wide">Gerado</span>
                      <span className="font-semibold text-brand-700">R$ {formatBRL(gerado)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 text-xs uppercase tracking-wide">Cotas</span>
                      <span className="text-slate-600 tabular-nums">{sc.soldShares}/{sc.totalShares}</span>
                    </div>
                  </div>

                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-3">
                    <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-600" style={{ width: `${pct}%` }} />
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock size={12} />
                      {sc.lastDraw ? `Sorteio ${formatDateBR(sc.lastDraw)}` : 'Sem data de sorteio'}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-amber-700">
                      Ver evento <ChevronRight size={14} />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )
      )}

      {/* ═══════════════════════════════════════════════════════════
          DASHBOARD: normais OU detalhe de uma especial
          ═══════════════════════════════════════════════════════════ */}
      {(!isSpecialView || isSpecialDetail) && (
        <>
          {/* 1 ▸ Meta do mês + Hoje (normais) OU Resumo da especial */}
          {!isSpecialView ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
              <Card className="p-5 lg:col-span-2">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Vendido · {periodLabel}{isFiltered ? ` · ${selectedBranchName}` : ''}</p>
                    <p className="text-3xl font-bold text-brand-950 mt-1">R$ {formatBRL(periodSales)}</p>
                  </div>
                  <div className={`text-right ${!showGoal ? 'hidden' : ''}`}>
                    <div className="flex items-center gap-2 justify-end">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Meta</p>
                      {isAdmin && !goalEditing && (
                        <button onClick={startGoalEdit} className="text-slate-400 hover:text-brand-600 transition-colors" title="Editar meta">
                          <Pencil size={14} />
                        </button>
                      )}
                    </div>
                    {goalEditing ? (
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          type="text" inputMode="numeric" value={goalInput} onChange={(e) => setGoalInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') saveGoal(); if (e.key === 'Escape') setGoalEditing(false); }}
                          className="w-32 px-2 py-1 text-right text-lg font-semibold text-brand-700 border border-brand-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-200"
                          placeholder="Valor da meta" autoFocus
                        />
                        <button onClick={saveGoal} disabled={goalSaving} className="text-emerald-600 hover:text-emerald-700 disabled:opacity-50" title="Salvar"><Save size={18} /></button>
                        <button onClick={() => setGoalEditing(false)} className="text-slate-400 hover:text-red-500" title="Cancelar"><X size={18} /></button>
                      </div>
                    ) : (
                      <p className="text-xl font-semibold text-brand-700 mt-1">R$ {formatBRL(goal)}</p>
                    )}
                  </div>
                </div>

                <div className={`w-full h-3 bg-slate-100 rounded-full overflow-hidden ${!showGoal ? 'hidden' : ''}`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-accent-500 transition-all duration-500" style={{ width: `${goalProgress}%` }} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mt-2 text-xs">
                  {!showGoal ? (
                    <span className="text-slate-500">
                      {period.kind !== 'month' ? 'A meta é mensal — escolha um mês para acompanhá-la.' : groupPeriodSales > 0 ? ((periodSales / groupPeriodSales) * 100).toFixed(1) : '0.0'}% das vendas do grupo no período (R$ {formatBRL(groupPeriodSales)}) · a meta é do grupo todo
                    </span>
                  ) : (<>
                    <span className="font-semibold text-slate-700">{goal > 0 ? `${goalProgress.toFixed(1)}% da meta` : 'Meta não definida'}</span>
                    <span className="text-slate-500">
                      {goal === 0
                        ? (isAdmin ? 'Use o lápis para definir a meta' : '')
                        : goalRemaining === 0
                          ? 'Meta batida'
                          : (isCurrentMonth ? `Faltam R$ ${formatBRL(goalRemaining)} · ≈ R$ ${formatBRL(neededPerDay)}/dia nos ${pluralize(daysLeft, 'dia restante', 'dias restantes')}` : `Faltaram R$ ${formatBRL(goalRemaining)}`)}
                    </span>
                  </>)}
                </div>
                {goalError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2 mt-3">{goalError}</p>}
              </Card>

              <Card className="p-5">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center"><TrendingUp size={18} /></div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Hoje · {now.toLocaleDateString('pt-BR')}</p>
                </div>
                <p className="text-2xl font-bold text-brand-950">R$ {formatBRL(todayValue)}</p>
                <p className="text-sm text-slate-500 mt-1">
                  {pluralize(todayBoloes.length, 'bolão criado', 'bolões criados')} · {pluralize(todayShares, 'cota', 'cotas')}
                </p>
              </Card>
            </div>
          ) : (
            /* Cabeçalho do detalhe da especial: resumo do evento */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
              <Card className="p-5 lg:col-span-2">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      Vendido · {activeSpecialProduct?.name ?? 'Especial'}{isFiltered ? ` · ${selectedBranchName}` : ''}
                    </p>
                    <p className="text-3xl font-bold text-brand-950 mt-1">R$ {formatBRL(periodSales)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Gerado</p>
                    <p className="text-xl font-semibold text-brand-700 mt-1">R$ {formatBRL(periodKpis.gerado.value)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>
                    {groupPeriodSales > 0 ? ((periodSales / groupPeriodSales) * 100).toFixed(1) : '0.0'}% das vendas do grupo no evento (R$ {formatBRL(groupPeriodSales)})
                  </span>
                </div>
              </Card>

              <Card className="p-5">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center"><Trophy size={18} /></div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Evento</p>
                </div>
                <p className="text-lg font-bold text-brand-950">
                  {activeSpecialCard?.lastDraw ? `Sorteio ${formatDateBR(activeSpecialCard.lastDraw)}` : 'Sem sorteio cadastrado'}
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  {pluralize(activeSpecialCard?.boloes.length ?? 0, 'bolão', 'bolões')} · {pluralize(activeSpecialCard?.contestCount ?? 0, 'concurso', 'concursos')}
                </p>
              </Card>
            </div>
          )}

          {/* 2 ▸ KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <KpiCard icon={<ShoppingBag size={20} />} label="Gerado" color="brand"
              value={`R$ ${formatBRL(periodKpis.gerado.value)}`} hint={pluralize(periodKpis.gerado.count, 'bolão', 'bolões')} />
            <KpiCard icon={<DollarSign size={20} />} label="Vendido" color="emerald"
              value={`R$ ${formatBRL(periodKpis.vendido.value)}`} hint={pluralize(periodKpis.vendido.shares, 'cota vendida', 'cotas vendidas')} />
            <KpiCard icon={<Clock size={20} />} label="Em aberto" color="accent"
              value={`R$ ${formatBRL(periodKpis.emAberto.value)}`} hint={pluralize(periodKpis.emAberto.shares, 'cota', 'cotas')} />
            <KpiCard icon={<Receipt size={20} />} label="Taxa de serviço" color="amber"
              value={`R$ ${formatBRL(periodKpis.vendido.commission)}`} hint={pluralize(periodKpis.vendido.shares, 'cota vendida', 'cotas vendidas')} />
          </div>

          {/* 3 ▸ Detalhamento em abas */}
          <div className="flex gap-1 border-b border-slate-200 mb-4 overflow-x-auto">
            {tabs.map((t) => {
              const active = tab === t.key;
              return (
                <button
                  key={t.key} onClick={() => setTab(t.key)}
                  className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${active ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                >
                  {t.icon}{t.label}
                  <span className={`text-xs rounded-full px-1.5 py-0.5 ${active ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-400'}`}>{t.count}</span>
                </button>
              );
            })}
          </div>

          {/* ── Operadores ── */}
          {tab === 'operadores' && (
            operatorStats.length === 0 ? (
              <Card><EmptyState icon={<Users size={48} />} title="Nenhum operador com cotas alocadas" description="Quando o admin alocar cotas para os operadores, o desempenho de cada um aparecerá aqui." /></Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-100 bg-slate-50">
                        <th className="px-5 py-3 font-medium">Operador</th>
                        <th className="px-5 py-3 font-medium text-right">Vendas no período</th>
                        <th className="px-5 py-3 font-medium text-right">{isSpecialView ? 'Taxa' : 'Tier'}</th>
                        <th className="px-5 py-3 font-medium text-right">Comissão</th>
                        <th className="px-5 py-3 font-medium text-right">Em aberto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleOperators.map((s, i) => {
                        const op = s.operator;
                        const isExpanded = expandedOperatorId === op.id;
                        const rate = getCommissionRate(s.monthlySalesValue);
                        const tierLabel = rate === 0.10 ? '10%' : rate === 0.20 ? '20%' : '30%';
                        const tierColor = rate === 0.10 ? 'slate' : rate === 0.20 ? 'amber' : 'green';
                        return (
                          <Fragment key={op.id}>
                            <tr onClick={() => setExpandedOperatorId(isExpanded ? null : op.id)} className="border-b border-slate-50 hover:bg-slate-50 transition-colors cursor-pointer">
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-3">
                                  <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold shrink-0 ${rankClass(i)}`}>{i + 1}</span>
                                  <div className="min-w-0">
                                    <p className="font-medium text-slate-900 truncate">{op.name}</p>
                                    <p className="text-xs text-slate-400 truncate">{branchName(op.branch_id)}</p>
                                  </div>
                                  {isExpanded ? <ChevronDown size={16} className="text-slate-400 shrink-0" /> : <ChevronRight size={16} className="text-slate-400 shrink-0" />}
                                </div>
                              </td>
                              <td className="px-5 py-3 text-right font-semibold text-brand-700">R$ {formatBRL(s.monthlySalesValue)}</td>
                              <td className="px-5 py-3 text-right">
                                {isSpecialView ? <Badge color="amber">40% fixo</Badge> : period.kind === 'month' ? <Badge color={tierColor}>{tierLabel}</Badge> : <span className="text-slate-300">—</span>}
                              </td>
                              <td className="px-5 py-3 text-right font-semibold text-emerald-600">R$ {formatBRL(s.commission)}</td>
                              <td className="px-5 py-3 text-right font-semibold text-amber-600">R$ {formatBRL(s.kpis.emAberto.value)}</td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-slate-50/70">
                                <td colSpan={5} className="px-5 py-4">
                                  {undoError && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2 mb-2">{undoError}</p>}
                                  {s.allocations.length === 0 ? (
                                    <p className="text-xs text-slate-400">Nenhuma cota alocada.</p>
                                  ) : (
                                    <div className="space-y-2">
                                      {s.allocations.map((a) => {
                                        const b = a.bolao;
                                        if (!b) return null;
                                        const unit = perShare(b);
                                        const pending = a.shares_allocated - a.shares_sold;
                                        const statusInfo = getStatusLabel(b.status);
                                        return (
                                          <div key={a.id} className="flex flex-wrap items-center gap-3 bg-white border border-slate-200 rounded-lg px-4 py-2.5">
                                            <LotteryIcon slug={b.product?.slug ?? ''} size={24} />
                                            <div className="min-w-0 flex-1">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-sm font-medium text-slate-900">{b.product?.name ?? '—'}</span>
                                                <span className="text-xs text-slate-400">Concurso {b.contest_number}</span>
                                                {b.product?.special && <Badge color="amber"><span className="flex items-center gap-1"><Sparkles size={11} /> Especial</span></Badge>}
                                                <Badge color={statusInfo.color}>{statusInfo.label}</Badge>
                                              </div>
                                              <p className="text-xs text-slate-400">Sorteio {formatDateBR(b.draw_date)} às {b.draw_time?.slice(0, 5)}</p>
                                            </div>
                                            <div className="text-xs text-right">
                                              <p className="text-emerald-600 font-semibold">{a.shares_sold} vendida(s) · R$ {formatBRL(unit * a.shares_sold)}</p>
                                              <p className={pending > 0 ? 'text-amber-600' : 'text-slate-400'}>{pending} pendente(s) · R$ {formatBRL(unit * pending)}</p>
                                            </div>
                                            <button
                                              type="button" onClick={(e) => { e.stopPropagation(); undoLastSale(a); }}
                                              disabled={a.shares_sold <= 0 || undoingId === a.id} title="Desfazer a última venda desta cota"
                                              className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600 border border-slate-200 hover:border-red-200 rounded-lg px-2.5 py-1.5 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                                            >
                                              <Undo2 size={13} /> {undoingId === a.id ? 'Desfazendo...' : 'Desfazer venda'}
                                            </button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs">
                  {operatorStats.length > TOP_OPERATORS ? (
                    <button onClick={() => setShowAllOperators((v) => !v)} className="font-medium text-brand-700 hover:text-brand-800">
                      {showAllOperators ? `Mostrar só os ${TOP_OPERATORS} primeiros` : `Ver todos os ${operatorStats.length} operadores`}
                    </button>
                  ) : <span />}
                  <details className="text-slate-500 max-w-xl">
                    <summary className="cursor-pointer flex items-center gap-1.5 select-none"><Info size={13} /> Como a comissão é calculada</summary>
                    <p className="mt-2 text-slate-400 leading-relaxed">
                      {isSpecialView
                        ? 'Loterias especiais têm ranking próprio: 40% fixo sobre a taxa de serviço, sem escalonamento.'
                        : 'Calculada sobre a taxa de serviço, pelo percentual do tier atingido em cada mês (vendas normais): 10% até R$ 10 mil, 20% até R$ 20 mil, 30% acima.'}
                    </p>
                  </details>
                </div>
              </Card>
            )
          )}

          {/* ── Produtos ── */}
          {tab === 'produtos' && (
            productSummary.length === 0 ? (
              <Card><EmptyState icon={<Package size={48} />} title="Nenhum bolão neste período" description="Os bolões criados aparecerão aqui agrupados por produto." /></Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-100 bg-slate-50">
                        <th className="px-5 py-3 font-medium">Produto</th>
                        <th className="px-5 py-3 font-medium text-right">Bolões</th>
                        <th className="px-5 py-3 font-medium w-56">Cotas vendidas</th>
                        <th className="px-5 py-3 font-medium text-right">Vendido / Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productSummary.map((ps) => {
                        const pct = ps.totalShares > 0 ? (ps.soldShares / ps.totalShares) * 100 : 0;
                        return (
                          <tr key={ps.slug || ps.productName} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2">
                                <LotteryIcon slug={ps.slug} size={24} />
                                <span className="font-medium text-slate-900">{ps.productName}</span>
                              </div>
                            </td>
                            <td className="px-5 py-3 text-right text-slate-600">{ps.count}</td>
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-3">
                                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                                <span className="text-xs text-slate-500 tabular-nums w-20 text-right">{ps.soldShares}/{ps.totalShares}</span>
                              </div>
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums">
                              <span className="font-semibold text-emerald-600">R$ {formatBRL(ps.soldValue)}</span>
                              <span className="text-slate-400"> / R$ {formatBRL(ps.totalValue)}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            )
          )}

          {/* ── Filiais ── */}
          {tab === 'filiais' && (
            branchSummary.length === 0 ? (
              <Card><EmptyState icon={<Store size={48} />} title="Nenhuma filial cadastrada" description="Cadastre filiais para distribuir bolões." /></Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-slate-500 border-b border-slate-100 bg-slate-50">
                        <th className="px-5 py-3 font-medium">Filial</th>
                        <th className="px-5 py-3 font-medium text-right">Bolões recebidos</th>
                        <th className="px-5 py-3 font-medium text-right">Cotas em estoque</th>
                        <th className="px-5 py-3 font-medium text-right">Pegas por operadores</th>
                        <th className="px-5 py-3 font-medium text-right">Valor em estoque</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branchSummary.map((bs) => (
                        <tr key={bs.branch.id} className={`border-b border-slate-50 hover:bg-slate-50 transition-colors ${bs.bolaoCount === 0 ? 'opacity-50' : ''}`}>
                          <td className="px-5 py-3 font-medium text-slate-900">{bs.branch.name}</td>
                          <td className="px-5 py-3 text-right text-slate-600">{bs.bolaoCount}</td>
                          <td className="px-5 py-3 text-right text-slate-600">{bs.totalShares}</td>
                          <td className="px-5 py-3 text-right font-semibold text-amber-600">{bs.pickedShares}</td>
                          <td className="px-5 py-3 text-right font-semibold text-brand-700">R$ {formatBRL(bs.totalValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )
          )}

          {/* ── Histórico por dia ── */}
          {tab === 'dias' && (
            dayGroups.length === 0 ? (
              <Card><EmptyState icon={<ShoppingBag size={48} />} title="Nenhum bolão criado" description="Os bolões criados aparecerão aqui agrupados por dia." /></Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="divide-y divide-slate-100">
                  {pagedDayGroups.map((group) => {
                    const isToday = group.key === todayKey;
                    const isExpanded = expandedDayKey === group.key;
                    return (
                      <div key={group.key} className={isToday ? 'bg-brand-50/40' : ''}>
                        <button
                          onClick={() => setExpandedDayKey(isExpanded ? null : group.key)}
                          className="w-full px-5 py-3 flex items-center gap-3 text-left hover:bg-slate-50 transition-colors"
                        >
                          {isExpanded ? <ChevronDown size={16} className="text-slate-400 shrink-0" /> : <ChevronRight size={16} className="text-slate-400 shrink-0" />}
                          <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">{group.key.split('-').reverse().join('/')}</span>
                          <h3 className="font-semibold text-brand-900 flex-1 truncate">{group.label}</h3>
                          {isToday && <Badge color="brand">Hoje</Badge>}
                          <span className="text-xs text-slate-500 shrink-0 text-right">
                            {pluralize(group.boloes.length, 'bolão', 'bolões')} · <span className="text-emerald-600 font-medium">R$ {formatBRL(group.kpis.vendido.value)}</span> de R$ {formatBRL(group.kpis.gerado.value)}
                          </span>
                        </button>
                        {isExpanded && (
                          <div className="px-5 pb-4">
                            <div className="overflow-x-auto border border-slate-100 rounded-lg bg-white">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="text-left text-slate-500 border-b border-slate-100 bg-slate-50">
                                    <th className="px-4 py-2 font-medium">Produto</th>
                                    <th className="px-4 py-2 font-medium text-right">Concurso</th>
                                    <th className="px-4 py-2 font-medium text-right">Vendidas / Cotas</th>
                                    <th className="px-4 py-2 font-medium text-right">Valor gerado</th>
                                    <th className="px-4 py-2 font-medium text-right">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {group.boloes.map((b) => {
                                    const statusInfo = getStatusLabel(b.status);
                                    return (
                                      <tr key={b.id} className="border-b border-slate-50 last:border-0">
                                        <td className="px-4 py-2">
                                          <div className="flex items-center gap-2">
                                            <LotteryIcon slug={b.product?.slug ?? ''} size={20} />
                                            <span className="font-medium text-slate-900">{b.product?.name ?? '—'}</span>
                                          </div>
                                        </td>
                                        <td className="px-4 py-2 text-right text-slate-600">{b.contest_number}</td>
                                        <td className="px-4 py-2 text-right tabular-nums"><span className="font-semibold text-emerald-600">{b.sold_shares}</span><span className="text-slate-400"> / {b.total_shares}</span></td>
                                        <td className="px-4 py-2 text-right font-semibold text-brand-700">R$ {formatBRL(perShare(b) * b.total_shares)}</td>
                                        <td className="px-4 py-2 text-right"><Badge color={statusInfo.color}>{statusInfo.label}</Badge></td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {dayTotalPages > 1 && (
                  <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-sm">
                    <span className="text-slate-500">Página {dayPage + 1} de {dayTotalPages} · {dayGroups.length} dia(s)</span>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setDayPage((p) => Math.max(0, p - 1))} disabled={dayPage === 0}>
                        <ChevronRight size={14} className="rotate-180" /> Anterior
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setDayPage((p) => Math.min(dayTotalPages - 1, p + 1))} disabled={dayPage >= dayTotalPages - 1}>
                        Próxima <ChevronRight size={14} />
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            )
          )}
        </>
      )}
    </div>
  );
}

/* ───────────────────────── KPI ───────────────────────── */

function KpiCard({ icon, label, value, hint, color }: {
  icon: React.ReactNode; label: string; value: string; hint?: string; color: 'brand' | 'emerald' | 'amber' | 'accent';
}) {
  const colors: Record<string, string> = {
    brand: 'bg-brand-50 text-brand-600', emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600', accent: 'bg-accent-50 text-accent-600',
  };
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2.5 mb-2">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${colors[color]}`}>{icon}</div>
        <p className="text-slate-400 text-xs font-medium uppercase tracking-wide">{label}</p>
      </div>
      <p className="text-xl font-bold text-brand-950">{value}</p>
      {hint && <p className="text-xs text-slate-500 mt-0.5">{hint}</p>}
    </Card>
  );
}
