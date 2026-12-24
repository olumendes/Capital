import { useMemo } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Flame,
  Lightbulb,
  PlugZap,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFinancial } from '../contexts/FinancialContext';
import { usePierreOverviewData } from '../hooks/usePierreOverviewData';
import { usePersistentState } from '../hooks/usePersistentState';
import { mergeTransactionsForAnalytics } from '../lib/analytics';
import {
  buildCalendarHeatmap,
  buildCategoryRanking,
  buildMonthInsight,
  buildSpendingPace,
  currencyBRL,
  entityColor,
  type RankingKind,
  type RankingPeriod,
} from '../lib/overview-insights';
import {
  buildInstallmentOverview,
  buildUpcomingCommitments,
  detectRecurringCharges,
} from '../lib/financial-insights';
import { Badge } from './ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import EntityAvatar, { CardSkeleton, SectionTitle } from './EntityAvatar';
import { cn } from '../lib/utils';

function ChangeBadge({ percent, invert = false }: { percent: number | null; invert?: boolean }) {
  if (percent === null) return null;
  const up = percent > 0;
  const good = invert ? !up : up;
  return (
    <Badge
      variant="outline"
      className={cn(
        'gap-0.5 border-transparent font-semibold',
        Math.abs(percent) < 1
          ? 'bg-muted text-muted-foreground'
          : good
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : 'bg-red-500/15 text-red-700 dark:text-red-300',
      )}
    >
      {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
      {Math.abs(percent).toFixed(0)}%
    </Badge>
  );
}

function PaceChart({ points }: { points: ReturnType<typeof buildSpendingPace>['points'] }) {
  const width = 640;
  const height = 180;
  const pad = 8;
  const max = Math.max(1, ...points.map((p) => Math.max(p.previous, p.current ?? 0)));
  const x = (day: number) => pad + ((day - 1) / Math.max(1, points.length - 1)) * (width - pad * 2);
  const y = (value: number) => height - pad - (value / max) * (height - pad * 2);
  const line = (get: (p: (typeof points)[number]) => number | null) =>
    points
      .map((p) => {
        const v = get(p);
        return v === null ? null : `${x(p.day).toFixed(1)},${y(v).toFixed(1)}`;
      })
      .filter(Boolean)
      .join(' ');
  const currentPoints = points.filter((p) => p.current !== null);
  const area = currentPoints.length > 1
    ? `${x(currentPoints[0].day)},${height - pad} ${line((p) => p.current)} ${x(currentPoints[currentPoints.length - 1].day)},${height - pad}`
    : '';
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-36 w-full sm:h-44" role="img" aria-label="Ritmo de gastos acumulado do mês atual comparado ao anterior">
      {area && <polygon points={area} className="fill-primary/10" />}
      <polyline points={line((p) => p.previous)} fill="none" strokeWidth="2" strokeDasharray="5 4" className="stroke-muted-foreground/60" />
      <polyline points={line((p) => p.current)} fill="none" strokeWidth="2.5" strokeLinecap="round" className="stroke-primary" />
    </svg>
  );
}

const HEAT_CLASSES = [
  'bg-muted/60 text-muted-foreground',
  'bg-red-500/15 text-foreground',
  'bg-red-500/30 text-foreground',
  'bg-red-500/55 text-white',
  'bg-red-600 text-white',
];

function Donut({ items, total }: { items: { name: string; amount: number }[]; total: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const top = items.slice(0, 6);
  const rest = items.slice(6).reduce((sum, i) => sum + i.amount, 0);
  const slices = rest > 0 ? [...top, { name: 'Outras', amount: rest }] : top;
  return (
    <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0 -rotate-90" role="img" aria-label="Distribuição por categoria">
      <circle cx="70" cy="70" r={radius} fill="none" strokeWidth="18" className="stroke-muted/50" />
      {total > 0 && slices.map((slice) => {
        const fraction = slice.amount / total;
        const dash = fraction * circumference;
        const el = (
          <circle
            key={slice.name}
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={entityColor(slice.name)}
            strokeWidth="18"
            strokeDasharray={`${Math.max(0, dash - 2)} ${circumference - dash + 2}`}
            strokeDashoffset={-offset}
          />
        );
        offset += dash;
        return el;
      })}
    </svg>
  );
}

export default function OverviewInsight({ onOpenAI }: { onOpenAI?: () => void }) {
  const { transactions: manualTransactions, categories } = useFinancial();
  const pierre = usePierreOverviewData();
  const [period, setPeriod] = usePersistentState<RankingPeriod>('capital_ranking_period', 'mes');
  const [kind, setKind] = usePersistentState<RankingKind>('capital_ranking_kind', 'despesas');

  const merged = useMemo(
    () => mergeTransactionsForAnalytics(pierre.transactions, manualTransactions, categories),
    [pierre.transactions, manualTransactions, categories],
  );

  const upcomingTotal = useMemo(() => {
    const recurring = detectRecurringCharges(merged);
    const installments = buildInstallmentOverview(pierre.installmentsPayload);
    return buildUpcomingCommitments(installments, recurring, pierre.billsPayload)
      .reduce((sum, item) => sum + item.amount, 0);
  }, [merged, pierre.installmentsPayload, pierre.billsPayload]);

  const insight = useMemo(() => buildMonthInsight(merged, new Date(), upcomingTotal), [merged, upcomingTotal]);
  const pace = useMemo(() => buildSpendingPace(merged), [merged]);
  const heatmap = useMemo(() => buildCalendarHeatmap(merged), [merged]);
  const ranking = useMemo(() => buildCategoryRanking(merged, period, kind), [merged, period, kind]);
  const monthLabel = format(new Date(), "MMMM 'de' yyyy", { locale: ptBR });

  const pill = (active: boolean) =>
    cn(
      'rounded-full px-3 py-1 text-xs font-medium transition-colors',
      active ? 'bg-primary text-primary-foreground' : 'bg-muted/70 text-muted-foreground hover:text-foreground',
    );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Insight primeiro */}
      <Card className="overflow-hidden border-primary/25">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="h-4 w-4" />
              </span>
              Resumo do mês
            </CardTitle>
            <Badge variant="secondary" className="first-letter:uppercase">{monthLabel}</Badge>
          </div>
          <CardDescription>Gerado dos seus dados, direto no aparelho.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {pierre.loading ? (
            <CardSkeleton lines={2} />
          ) : (
            <>
              <p className="text-sm leading-relaxed sm:text-base">{insight.summary}</p>
              <div className="flex gap-3 rounded-xl bg-primary/5 p-3 dark:bg-primary/10">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <p className="text-sm leading-relaxed">{insight.recommendation}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl bg-muted/50 p-3">
                  <SectionTitle>Gasto no mês</SectionTitle>
                  <p className="mt-1 text-base font-bold sm:text-lg">{currencyBRL(insight.currentSpent)}</p>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ChangeBadge percent={insight.changePercent} invert />
                    <span>vs. mesmo período</span>
                  </div>
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <SectionTitle>Projeção de fechamento</SectionTitle>
                  <p className="mt-1 text-base font-bold sm:text-lg">{currencyBRL(insight.projectedSpent)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">mantendo o ritmo atual</p>
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <SectionTitle>Maior categoria</SectionTitle>
                  <p className="mt-1 truncate text-lg font-bold">{insight.topCategory?.name ?? '—'}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {insight.topCategory ? `${currencyBRL(insight.topCategory.amount)} · ${insight.topCategory.sharePercent.toFixed(0)}%` : 'sem gastos'}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/50 p-3">
                  <SectionTitle>Maior gasto</SectionTitle>
                  <p className="mt-1 text-base font-bold sm:text-lg">
                    {insight.biggestExpense ? currencyBRL(insight.biggestExpense.amount) : '—'}
                  </p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{insight.biggestExpense?.description ?? 'sem gastos'}</p>
                </div>
              </div>
              {pierre.pierreConfigured === false && (
                <div className="flex gap-3 rounded-xl border border-amber-300/50 bg-amber-500/10 p-3">
                  <PlugZap className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                  <p className="text-sm text-muted-foreground">
                    O Pierre ainda não está conectado nesta publicação, então este resumo usa só transações
                    manuais e importadas. Assim que a chave for configurada, contas e cartões entram aqui.
                  </p>
                </div>
              )}
              {onOpenAI && (
                <button type="button" onClick={onOpenAI} className="text-sm font-medium text-primary hover:underline">
                  Perguntar sobre isso para a IA Financeira
                </button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
        {/* Ritmo de gastos */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                {(pace.changePercent ?? 0) > 0
                  ? <TrendingUp className="h-4 w-4 text-red-600 dark:text-red-400" />
                  : <TrendingDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
                Ritmo de gastos
              </CardTitle>
              <ChangeBadge percent={pace.changePercent} invert />
            </div>
            <CardDescription>Acumulado do mês atual (linha cheia) contra o anterior (tracejada).</CardDescription>
          </CardHeader>
          <CardContent>
            {pierre.loading ? <CardSkeleton lines={2} /> : insight.hasData ? (
              <>
                <PaceChart points={pace.points} />
                <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                  <span>dia 1</span>
                  <span>hoje: {currencyBRL(insight.currentSpent)}</span>
                  <span>fim do mês</span>
                </div>
              </>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Sem gastos neste mês ainda. Adicione uma transação para ver o ritmo.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Mapa de calor */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-primary" />
              Mapa de calor do mês
            </CardTitle>
            <CardDescription>
              Gasto por dia · média de {currencyBRL(heatmap.averagePerDay)}/dia
              {heatmap.biggestDay ? ` · maior dia: ${heatmap.biggestDay.day} (${currencyBRL(heatmap.biggestDay.amount)})` : ''}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {pierre.loading ? <CardSkeleton lines={3} /> : (
              <>
                <div className="grid grid-cols-7 gap-1.5" role="img" aria-label="Calendário de gastos do mês">
                  {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, i) => (
                    <span key={i} className="pb-1 text-center text-[10px] font-semibold uppercase text-muted-foreground">{d}</span>
                  ))}
                  {Array.from({ length: heatmap.firstWeekday }).map((_, i) => <span key={`blank-${i}`} />)}
                  {heatmap.days.map((day) => (
                    <span
                      key={day.day}
                      title={`Dia ${day.day}: ${currencyBRL(day.amount)}`}
                      className={cn(
                        'flex aspect-square items-center justify-center rounded-md text-[11px] font-medium',
                        day.isFuture ? 'bg-transparent text-muted-foreground/40' : HEAT_CLASSES[day.intensity],
                      )}
                    >
                      {day.day}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Flame className="h-3.5 w-3.5" /> menos
                  {HEAT_CLASSES.map((cls, i) => (
                    <span key={i} className={cn('h-3 w-3 rounded', cls.split(' ')[0])} />
                  ))}
                  mais gasto
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Categorias: donut + ranking */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Categorias</CardTitle>
              <CardDescription>
                {kind === 'despesas' ? 'Para onde o dinheiro foi' : 'De onde o dinheiro veio'} · total {currencyBRL(ranking.total)}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={pill(kind === 'despesas')} onClick={() => setKind('despesas')}>Despesas</button>
              <button type="button" className={pill(kind === 'receitas')} onClick={() => setKind('receitas')}>Receitas</button>
              <span className="mx-1 hidden h-6 w-px bg-border sm:block" />
              <button type="button" className={pill(period === 'mes')} onClick={() => setPeriod('mes')}>Este mês</button>
              <button type="button" className={pill(period === 'mes-anterior')} onClick={() => setPeriod('mes-anterior')}>Mês anterior</button>
              <button type="button" className={pill(period === '3-meses')} onClick={() => setPeriod('3-meses')}>3 meses</button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {pierre.loading ? <CardSkeleton lines={4} /> : ranking.items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma {kind === 'despesas' ? 'despesa' : 'receita'} no período. Troque o período ou adicione transações.
            </p>
          ) : (
            <div className="flex flex-col items-center gap-6 md:flex-row md:items-start">
              <div className="relative shrink-0">
                <Donut items={ranking.items} total={ranking.total} />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Total</span>
                  <span className="max-w-24 break-all text-sm font-bold">{currencyBRL(ranking.total)}</span>
                </div>
              </div>
              <ul className="w-full min-w-0 flex-1 space-y-3">
                {ranking.items.slice(0, 8).map((item) => (
                  <li key={item.name} className="flex items-center gap-3">
                    <EntityAvatar name={item.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{item.name}</span>
                        <span className="shrink-0 text-sm font-semibold">{currencyBRL(item.amount)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.min(100, item.percent)}%`, backgroundColor: entityColor(item.name) }}
                          />
                        </div>
                        <span className="shrink-0 text-xs text-muted-foreground">{item.percent.toFixed(0)}%</span>
                        <ChangeBadge percent={item.changePercent} invert={kind === 'despesas'} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
