import { useEffect, useMemo, useState } from 'react';
import { format, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertTriangle,
  CalendarClock,
  CreditCard,
  EyeOff,
  Layers,
  Loader2,
  Repeat2,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { PierreTransaction, PierreTransactionsResponse } from '@shared/pierre-types';
import { useFinancial } from '../contexts/FinancialContext';
import { mergeTransactionsForAnalytics } from '../lib/analytics';
import {
  buildInstallmentOverview,
  buildUpcomingCommitments,
  detectPossibleDuplicates,
  detectRecurringCharges,
  findLargestCategoryChange,
} from '../lib/financial-insights';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Progress } from './ui/progress';
import { Switch } from './ui/switch';
import { CardSkeleton, SectionTitle } from './EntityAvatar';

const HIDDEN_INSIGHTS_KEY = 'capital_hidden_insights';
const AGENTS_KEY = 'capital_attention_agents';

interface AttentionAgent {
  id: 'compromissos' | 'recorrentes' | 'duplicidades';
  name: string;
  description: string;
  frequency: string;
}

const ATTENTION_AGENTS: AttentionAgent[] = [
  { id: 'compromissos', name: 'Guardião de compromissos', description: 'Avisa parcelas, faturas e recorrentes dos próximos 30 dias.', frequency: 'A cada abertura' },
  { id: 'recorrentes', name: 'Caçador de assinaturas', description: 'Detecta cobranças mensais repetidas e estima a próxima.', frequency: 'A cada abertura' },
  { id: 'duplicidades', name: 'Detector de duplicidades', description: 'Sinaliza cobranças iguais em poucos dias e categorias acelerando.', frequency: 'A cada abertura' },
];

function currency(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function shortDate(value: string) {
  return format(new Date(value), "dd 'de' MMM", { locale: ptBR });
}

async function fetchJson(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export default function FinancialInsightsPanel() {
  const { transactions: manualTransactions, categories } = useFinancial();
  const [pierreTransactions, setPierreTransactions] = useState<PierreTransaction[]>([]);
  const [installmentsPayload, setInstallmentsPayload] = useState<unknown>(null);
  const [billsPayload, setBillsPayload] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [agentsOn, setAgentsOn] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(AGENTS_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const agentEnabled = (id: string) => agentsOn[id] !== false;
  const toggleAgent = (id: string, on: boolean) => {
    setAgentsOn((current) => {
      const next = { ...current, [id]: on };
      localStorage.setItem(AGENTS_KEY, JSON.stringify(next));
      return next;
    });
  };
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(HIDDEN_INSIGHTS_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const now = new Date();
      const params = new URLSearchParams({
        startDate: format(subMonths(now, 6), 'yyyy-MM-dd'),
        endDate: format(now, 'yyyy-MM-dd'),
        format: 'raw',
        includeStatus: 'POSTED',
      });
      const [transactionsResult, installmentsResult, billsResult] = await Promise.allSettled([
        fetchJson(`/api/pierre/transactions?${params.toString()}`) as Promise<PierreTransactionsResponse>,
        fetchJson('/api/pierre/installments'),
        fetchJson('/api/pierre/bills'),
      ]);
      if (cancelled) return;
      if (transactionsResult.status === 'fulfilled' && Array.isArray(transactionsResult.value.data)) {
        setPierreTransactions(transactionsResult.value.data);
      }
      if (installmentsResult.status === 'fulfilled') setInstallmentsPayload(installmentsResult.value);
      if (billsResult.status === 'fulfilled') setBillsPayload(billsResult.value);
      setLoading(false);
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const insights = useMemo(() => {
    const allTransactions = mergeTransactionsForAnalytics(pierreTransactions, manualTransactions, categories);
    const recurring = detectRecurringCharges(allTransactions);
    const duplicates = detectPossibleDuplicates(allTransactions);
    const installments = buildInstallmentOverview(installmentsPayload);
    const upcoming = buildUpcomingCommitments(installments, recurring, billsPayload);
    const categoryChange = findLargestCategoryChange(allTransactions);
    return { recurring, duplicates, installments, upcoming, categoryChange };
  }, [pierreTransactions, manualTransactions, categories, installmentsPayload, billsPayload]);

  const visibleUpcoming = agentEnabled('compromissos') ? insights.upcoming.filter((item) => !hidden.includes(item.id)) : [];
  const visibleRecurring = agentEnabled('recorrentes') ? insights.recurring.filter((item) => !hidden.includes(item.id)) : [];
  const visibleDuplicates = agentEnabled('duplicidades') ? insights.duplicates.filter((item) => !hidden.includes(item.id)) : [];
  const upcomingTotal = visibleUpcoming.reduce((sum, item) => sum + item.amount, 0);
  const recurringTotal = visibleRecurring.reduce((sum, item) => sum + item.amount, 0);

  const hideInsight = (id: string) => {
    setHidden((current) => {
      const next = Array.from(new Set([...current, id]));
      localStorage.setItem(HIDDEN_INSIGHTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const restoreInsights = () => {
    localStorage.removeItem(HIDDEN_INSIGHTS_KEY);
    setHidden([]);
  };

  return (
    <Card className="overflow-hidden border-primary/20">
      <CardHeader className="space-y-1 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="h-4 w-4" />
              </span>
              O que merece atenção
            </CardTitle>
            <CardDescription className="mt-1">
              Compromissos, parcelamentos e padrões detectados nas suas movimentações.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">Próximos 30 dias</Badge>
            {hidden.length > 0 && (
              <Button variant="ghost" size="sm" onClick={restoreInsights} className="h-8 gap-1.5 px-2 text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                Restaurar ocultos
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading ? (
          <CardSkeleton lines={4} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <div className="rounded-xl bg-muted/50 p-3 sm:p-4">
                <CalendarClock className="mb-2 h-4 w-4 text-primary" />
                <p className="text-xs text-muted-foreground">A sair em 30 dias</p>
                <p className="mt-1 break-all text-lg font-bold sm:text-xl">{currency(upcomingTotal)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{visibleUpcoming.length} compromisso(s)</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3 sm:p-4">
                <Layers className="mb-2 h-4 w-4 text-primary" />
                <p className="text-xs text-muted-foreground">Parcelamentos restantes</p>
                <p className="mt-1 break-all text-lg font-bold sm:text-xl">{currency(insights.installments.totalRemaining)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {insights.installments.installmentsRemaining} parcela(s) em {insights.installments.purchases} compra(s)
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3 sm:p-4">
                <Repeat2 className="mb-2 h-4 w-4 text-primary" />
                <p className="text-xs text-muted-foreground">Recorrentes por mês</p>
                <p className="mt-1 break-all text-lg font-bold sm:text-xl">{currency(recurringTotal)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{visibleRecurring.length} padrão(ões) detectado(s)</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3 sm:p-4">
                <AlertTriangle className="mb-2 h-4 w-4 text-amber-600 dark:text-amber-400" />
                <p className="text-xs text-muted-foreground">Possíveis duplicidades</p>
                <p className="mt-1 text-lg font-bold sm:text-xl">{visibleDuplicates.length}</p>
                <p className="mt-1 text-xs text-muted-foreground">Mesmo valor em até 3 dias</p>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <section aria-label="Próximos compromissos" className="min-w-0">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <CreditCard className="h-4 w-4 text-primary" />
                  Próximos compromissos
                </h3>
                {visibleUpcoming.length > 0 ? (
                  <div className="space-y-2">
                    {visibleUpcoming.slice(0, 6).map((item) => (
                      <div key={item.id} className="flex items-center gap-3 rounded-lg border border-border/70 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{item.description}</p>
                          <p className="truncate text-xs text-muted-foreground">{item.detail} · {shortDate(item.dueDate)}</p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold">{currency(item.amount)}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 text-muted-foreground"
                          title="Ocultar este compromisso"
                          aria-label={`Ocultar ${item.description}`}
                          onClick={() => hideInsight(item.id)}
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg bg-muted/40 px-3 py-4 text-sm text-muted-foreground">
                    Nenhum compromisso identificado para os próximos 30 dias.
                  </p>
                )}
              </section>

              <section aria-label="Cobranças recorrentes" className="min-w-0">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Repeat2 className="h-4 w-4 text-primary" />
                  Recorrentes detectados
                </h3>
                {visibleRecurring.length > 0 ? (
                  <div className="space-y-2">
                    {visibleRecurring.slice(0, 5).map((item) => (
                      <div key={item.id} className="rounded-lg border border-border/70 px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{item.description}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {item.category} · {item.occurrences} ocorrência(s) · próxima em {shortDate(item.nextExpectedDate)}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold">{currency(item.amount)}/mês</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 text-muted-foreground"
                            title="Não é recorrente"
                            aria-label={`Ocultar recorrente ${item.description}`}
                            onClick={() => hideInsight(item.id)}
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                        <Progress value={item.confidence === 'alta' ? 90 : 60} className="mt-2 h-1" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg bg-muted/40 px-3 py-4 text-sm text-muted-foreground">
                    Ainda não há padrão mensal suficiente para detectar recorrentes.
                  </p>
                )}
              </section>
            </div>

            {agentEnabled('duplicidades') && (visibleDuplicates.length > 0 || insights.categoryChange) && (
              <div className="grid gap-3 md:grid-cols-2">
                {visibleDuplicates.slice(0, 1).map((duplicate) => (
                  <div key={duplicate.id} className="flex gap-3 rounded-xl border border-amber-300/50 bg-amber-500/10 p-3">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium">Confira uma possível cobrança duplicada</p>
                      <p className="mt-1 break-words text-muted-foreground">
                        {duplicate.description}: {duplicate.count} cobranças de {currency(duplicate.amount)} em poucos dias.
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => hideInsight(duplicate.id)} aria-label="Ocultar alerta de duplicidade">
                      <EyeOff className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
                {insights.categoryChange && (
                  <div className="flex gap-3 rounded-xl border border-border bg-muted/40 p-3">
                    <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="text-sm">
                      <p className="font-medium">{insights.categoryChange.category} acelerou neste mês</p>
                      <p className="mt-1 text-muted-foreground">
                        {currency(insights.categoryChange.current)} até agora, {insights.categoryChange.changePercent.toFixed(0)}% acima do mês passado.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div>
              <SectionTitle className="mb-2">Agentes de atenção</SectionTitle>
              <div className="grid gap-3 md:grid-cols-3">
                {ATTENTION_AGENTS.map((agent) => (
                  <div key={agent.id} className="rounded-xl border border-border/70 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold">{agent.name}</p>
                      <Switch
                        checked={agentEnabled(agent.id)}
                        onCheckedChange={(on) => toggleAgent(agent.id, on)}
                        aria-label={`Ativar ${agent.name}`}
                      />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{agent.description}</p>
                    <p className="mt-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {agentEnabled(agent.id) ? 'Ativo' : 'Pausado'} · {agent.frequency}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
