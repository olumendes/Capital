import { useState, useRef, useEffect, useMemo } from 'react';
import { useFinancial } from '../contexts/FinancialContext';
import { format, subMonths } from 'date-fns';
import type { PierreTransaction, PierreTransactionsResponse } from '@shared/pierre-types';
import { isExcludedFromMonthlyExpenses, mergeTransactionsForAnalytics } from '../lib/analytics';
import {
  buildInstallmentOverview,
  buildUpcomingCommitments,
  detectPossibleDuplicates,
  detectRecurringCharges,
  findLargestCategoryChange,
} from '../lib/financial-insights';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import {
  Sparkles,
  XCircle,
  Send,
  Bot,
  User,
  Loader2,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Calendar,
  PieChart,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface FinancialSummaryPayload {
  monthlyData: Array<{ month: string; receitas: number; despesas: number; saldo: number }>;
  weeklyData: Array<{ week: string; receitas: number; despesas: number; label: string }>;
  categories: Array<{ name: string; total: number; type: string }>;
  currentMonth: { receitas: number; despesas: number; saldo: number };
  totalTransactions: number;
  pierreTransactions: number;
  manualTransactions: number;
  pierreConfigured: boolean;
  recentTransactions: Array<{ date: string; description: string; category: string; amount: number; type: string; account: string }>;
  topDescriptions: Array<{ description: string; total: number; count: number }>;
  accounts: Array<{ name: string; transactions: number; receitas: number; despesas: number }>;
  recurringCharges: Array<{ description: string; category: string; amount: number; nextExpectedDate: string; occurrences: number }>;
  upcomingCommitments: Array<{ description: string; amount: number; dueDate: string; kind: string; detail: string }>;
  installments: { totalRemaining: number; installmentsRemaining: number; purchases: number; next30Days: number };
  possibleDuplicates: Array<{ description: string; amount: number; count: number; dates: string[] }>;
  largestCategoryChange: { category: string; current: number; previous: number; changePercent: number } | null;
}

// ─── Helper: build compact financial summary from context ─────────────────────

export function buildFinancialSummary(transactions: ReturnType<typeof useFinancial>['transactions'], pierreTransactions: PierreTransaction[] = [], installmentsPayload: unknown = null, billsPayload: unknown = null, pierreConfigured = true): FinancialSummaryPayload {
  const analyticsTransactions = mergeTransactionsForAnalytics(pierreTransactions, transactions);
  // Monthly aggregation
  const monthMap = new Map<string, { receitas: number; despesas: number }>();
  const weekMap = new Map<string, { receitas: number; despesas: number; label: string }>();
  const categoryMap = new Map<string, { total: number; type: string }>();

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  analyticsTransactions.forEach(tx => {
    const date = new Date(tx.date);
    if (isNaN(date.getTime())) return;

    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

    // Monthly
    if (!monthMap.has(month)) monthMap.set(month, { receitas: 0, despesas: 0 });
    const mEntry = monthMap.get(month)!;
    if (tx.type === 'CREDIT') mEntry.receitas += Math.abs(tx.amount);
    else if (!isExcludedFromMonthlyExpenses(tx)) mEntry.despesas += Math.abs(tx.amount);

    // Weekly (ISO week key YYYY-Www)
    const weekStart = new Date(date);
    weekStart.setDate(date.getDate() - date.getDay()); // Sunday
    const weekKey = weekStart.toISOString().slice(0, 10);
    const weekLabel = `${weekStart.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
    if (!weekMap.has(weekKey)) weekMap.set(weekKey, { receitas: 0, despesas: 0, label: weekLabel });
    const wEntry = weekMap.get(weekKey)!;
    if (tx.type === 'CREDIT') wEntry.receitas += Math.abs(tx.amount);
    else if (!isExcludedFromMonthlyExpenses(tx)) wEntry.despesas += Math.abs(tx.amount);

    // Category
    const catName = tx.category || 'Sem categoria';
    const catType = tx.type === 'CREDIT' ? 'receita' : 'despesa';
    if (!categoryMap.has(catName)) categoryMap.set(catName, { total: 0, type: catType });
    if (tx.type === 'CREDIT' || !isExcludedFromMonthlyExpenses(tx)) categoryMap.get(catName)!.total += Math.abs(tx.amount);
  });

  // Sort and limit to 12 months
  const monthlyData = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, v]) => ({ month, receitas: v.receitas, despesas: v.despesas, saldo: v.receitas - v.despesas }));

  // Sort and limit to 24 weeks
  const weeklyData = Array.from(weekMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-24)
    .map(([week, v]) => ({ week, receitas: v.receitas, despesas: v.despesas, label: v.label }));

  // Categories sorted by total desc, limit 15
  const categories = Array.from(categoryMap.entries())
    .map(([name, v]) => ({ name, total: v.total, type: v.type }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 15);

  const cm = monthMap.get(currentMonth) || { receitas: 0, despesas: 0 };
  const recurringCharges = detectRecurringCharges(analyticsTransactions);
  const installmentOverview = buildInstallmentOverview(installmentsPayload);
  const upcomingCommitments = buildUpcomingCommitments(installmentOverview, recurringCharges, billsPayload);

  const descriptionMap = new Map<string, { total: number; count: number }>();
  const accountMap = new Map<string, { transactions: number; receitas: number; despesas: number }>();
  analyticsTransactions.forEach((tx) => {
    if (tx.type === 'DEBIT' && !isExcludedFromMonthlyExpenses(tx)) {
      const current = descriptionMap.get(tx.description) || { total: 0, count: 0 };
      current.total += Math.abs(tx.amount); current.count += 1;
      descriptionMap.set(tx.description, current);
    }
    const account = tx.account_name || tx.account_marketing_name || 'Sem conta';
    const current = accountMap.get(account) || { transactions: 0, receitas: 0, despesas: 0 };
    current.transactions += 1;
    if (tx.type === 'CREDIT') current.receitas += Math.abs(tx.amount);
    else if (!isExcludedFromMonthlyExpenses(tx)) current.despesas += Math.abs(tx.amount);
    accountMap.set(account, current);
  });
  return {
    monthlyData,
    weeklyData,
    categories,
    currentMonth: { receitas: cm.receitas, despesas: cm.despesas, saldo: cm.receitas - cm.despesas },
    totalTransactions: analyticsTransactions.length,
    pierreTransactions: pierreTransactions.length,
    manualTransactions: transactions.length,
    pierreConfigured,
    recentTransactions: [...analyticsTransactions].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30).map(tx=>({date:tx.date.slice(0,10),description:tx.description,category:tx.category||'Sem categoria',amount:Math.abs(tx.amount),type:tx.type==='CREDIT'?'receita':'despesa',account:tx.account_name||tx.account_marketing_name||'Sem conta'})),
    topDescriptions: Array.from(descriptionMap.entries()).map(([description,v])=>({description,...v})).sort((a,b)=>b.total-a.total).slice(0,15),
    accounts: Array.from(accountMap.entries()).map(([name,v])=>({name,...v})).sort((a,b)=>b.transactions-a.transactions).slice(0,10),
    recurringCharges: recurringCharges.slice(0, 15).map((item) => ({
      description: item.description,
      category: item.category,
      amount: item.amount,
      nextExpectedDate: item.nextExpectedDate,
      occurrences: item.occurrences,
    })),
    upcomingCommitments: upcomingCommitments.slice(0, 20).map((item) => ({
      description: item.description,
      amount: item.amount,
      dueDate: item.dueDate,
      kind: item.kind,
      detail: item.detail,
    })),
    installments: {
      totalRemaining: installmentOverview.totalRemaining,
      installmentsRemaining: installmentOverview.installmentsRemaining,
      purchases: installmentOverview.purchases,
      next30Days: installmentOverview.next30Days,
    },
    possibleDuplicates: detectPossibleDuplicates(analyticsTransactions).slice(0, 10).map((item) => ({
      description: item.description,
      amount: item.amount,
      count: item.count,
      dates: item.dates,
    })),
    largestCategoryChange: findLargestCategoryChange(analyticsTransactions),
  };
}

// ─── Suggested questions ──────────────────────────────────────────────────────

const SUGGESTIONS = [
  { icon: <Calendar className="h-3.5 w-3.5" />, text: 'Qual foi o final de semana do ano que gastei mais?' },
  { icon: <TrendingDown className="h-3.5 w-3.5" />, text: 'Em qual mês gastei mais dinheiro?' },
  { icon: <TrendingUp className="h-3.5 w-3.5" />, text: 'Em qual mês tive o melhor saldo?' },
  { icon: <PieChart className="h-3.5 w-3.5" />, text: 'Qual categoria consome mais do meu orçamento?' },
  { icon: <Calendar className="h-3.5 w-3.5" />, text: 'Como estão meus gastos comparados ao mês passado?' },
  { icon: <TrendingDown className="h-3.5 w-3.5" />, text: 'Onde posso economizar mais?' },
  { icon: <Calendar className="h-3.5 w-3.5" />, text: 'O que vai sair da minha conta nos próximos 30 dias?' },
  { icon: <PieChart className="h-3.5 w-3.5" />, text: 'Quais assinaturas e cobranças recorrentes eu tenho?' },
  { icon: <TrendingDown className="h-3.5 w-3.5" />, text: 'Existe alguma cobrança duplicada ou fora do padrão?' },
  { icon: <Calendar className="h-3.5 w-3.5" />, text: 'Quanto ainda falta pagar dos meus parcelamentos?' },
];

// ─── Typing indicator ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-4 py-2.5">
      <span className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:0ms]" />
      <span className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:150ms]" />
      <span className="h-2 w-2 rounded-full bg-primary animate-bounce [animation-delay:300ms]" />
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function AIChat() {
  const { transactions } = useFinancial();
  const [messages, setMessages] = useState<ChatMessage[]>(() => { try { const raw=localStorage.getItem('capital_ai_chat'); return raw ? JSON.parse(raw).map((m:any)=>({...m,timestamp:new Date(m.timestamp)})) : []; } catch { return []; } });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pierreTransactions, setPierreTransactions] = useState<PierreTransaction[]>([]);
  const [installmentsPayload, setInstallmentsPayload] = useState<unknown>(null);
  const [billsPayload, setBillsPayload] = useState<unknown>(null);
  const [pierreLoading, setPierreLoading] = useState(true);
  const [pierreConfigured, setPierreConfigured] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let cancelled = false;
    const loadPierreContext = async () => {
      const now = new Date();
      const params = new URLSearchParams({
        startDate: format(subMonths(now, 6), 'yyyy-MM-dd'),
        endDate: format(now, 'yyyy-MM-dd'),
        format: 'raw',
        includeStatus: 'POSTED',
      });
      const results = await Promise.allSettled([
        fetch(`/api/pierre/transactions?${params.toString()}`).then((response) => response.ok ? response.json() : Promise.reject(new Error('Pierre transactions'))),
        fetch('/api/pierre/installments').then((response) => response.ok ? response.json() : Promise.reject(new Error('Pierre installments'))),
        fetch('/api/pierre/bills').then((response) => response.ok ? response.json() : Promise.reject(new Error('Pierre bills'))),
      ]);
      if (cancelled) return;
      if (results[0].status === 'fulfilled') {
        const data = results[0].value as PierreTransactionsResponse;
        if (Array.isArray(data.data)) setPierreTransactions(data.data);
        setPierreConfigured((data as any).configured !== false);
      }
      if (results[1].status === 'fulfilled') setInstallmentsPayload(results[1].value);
      if (results[2].status === 'fulfilled') setBillsPayload(results[2].value);
      if (results[0].status === 'rejected') setPierreConfigured(false);
      setPierreLoading(false);
    };
    loadPierreContext();
    return () => { cancelled = true; };
  }, []);

  const financialSummary = useMemo(
    () => buildFinancialSummary(transactions, pierreTransactions, installmentsPayload, billsPayload, pierreConfigured),
    [transactions, pierreTransactions, installmentsPayload, billsPayload, pierreConfigured],
  );

  useEffect(()=>{ try{localStorage.setItem('capital_ai_chat',JSON.stringify(messages.slice(-50)));}catch{} },[messages]);
  // Auto-scroll to bottom on new message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const sendMessage = async (question: string) => {
    if (!question.trim() || isLoading || pierreLoading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: question.trim(),
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/gemini-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          financialSummary,
        }),
      });

      const data = await res.json() as { success: boolean; answer?: string; error?: string };

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Erro desconhecido');
      }

      const aiMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data.answer ?? 'Sem resposta.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao conectar à IA';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const clearChat = () => {
    setMessages([]);
    setError(null);
    inputRef.current?.focus();
  };

  const hasData = transactions.length + pierreTransactions.length > 0;

  return (
    <div className="space-y-4">
      {/* Header card */}
      <Card className="border border-primary/20 bg-gradient-to-br from-primary/5 via-background to-purple-500/5">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 ring-1 ring-primary/30">
              <Sparkles className="h-4 w-4 text-primary" />
            </div>
            IA Financeira
            <span className="ml-auto text-xs font-normal text-muted-foreground">Powered by Gemini</span>
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Faça perguntas sobre seus dados financeiros. A IA analisa seu histórico e responde com insights personalizados.
          </p>
        </CardHeader>
      </Card>

      {/* Data status */}
      {pierreLoading && (<Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Carregando transações do Pierre para a IA…</p></CardContent></Card>)}
      {!pierreLoading && !pierreConfigured && (<Card className="border-amber-200/60 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800/40"><CardContent className="p-4"><p className="text-sm text-amber-700 dark:text-amber-400">A chave do Pierre ainda não está configurada no servidor do Capital. A IA está vendo apenas transações manuais/importadas salvas na ferramenta.</p></CardContent></Card>)}
      {!pierreLoading && !hasData && (
        <Card className="border-amber-200/60 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800/40">
          <CardContent className="p-4">
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Nenhuma transação encontrada. Adicione transações para obter respostas mais precisas da IA.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Chat area */}
      <Card className="flex flex-col overflow-hidden" style={{ height: '520px' }}>
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth">
          {messages.length === 0 && !isLoading && (
            <div className="flex flex-col items-center justify-center h-full gap-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 ring-2 ring-primary/20">
                <Bot className="h-8 w-8 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-foreground">Olá! Sou sua IA financeira.</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {hasData
                    ? `Analisei ${transactions.length + pierreTransactions.length} transações. Pergunte o que quiser!`
                    : 'Adicione transações para começar a análise.'}
                </p>
              </div>
              {hasData && (
                <div className="w-full max-w-lg space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">Sugestões de perguntas</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {SUGGESTIONS.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => sendMessage(s.text)}
                        className="flex items-start gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2.5 text-left text-xs hover:border-primary/40 hover:bg-primary/5 transition-all duration-200 group"
                      >
                        <span className="mt-0.5 text-primary/70 group-hover:text-primary transition-colors shrink-0">{s.icon}</span>
                        <span className="text-muted-foreground group-hover:text-foreground transition-colors">{s.text}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {messages.map(msg => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
            >
              {/* Avatar */}
              <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted border border-border'
              }`}>
                {msg.role === 'user'
                  ? <User className="h-3.5 w-3.5" />
                  : <Bot className="h-3.5 w-3.5 text-primary" />}
              </div>

              {/* Bubble */}
              <div className={`max-w-[85%] sm:max-w-[80%] break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground rounded-tr-sm'
                  : 'bg-muted border border-border/50 text-foreground rounded-tl-sm'
              }`}>
                <p className="whitespace-pre-wrap">{msg.content}</p>
                <p className={`mt-1 text-[10px] ${msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>
                  {msg.timestamp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex gap-3">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted border border-border">
                <Bot className="h-3.5 w-3.5 text-primary" />
              </div>
              <div className="rounded-2xl rounded-tl-sm border border-border/50 bg-muted shadow-sm">
                <TypingIndicator />
              </div>
            </div>
          )}

          {error && (
            <div className="mx-auto max-w-sm rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-center">
              <p className="text-sm text-destructive flex items-center gap-1.5"><XCircle className="h-4 w-4 shrink-0" /> {error}</p>
              <button
                onClick={() => setError(null)}
                className="mt-1 text-xs text-destructive/70 hover:text-destructive underline"
              >
                Fechar
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="border-t bg-background/80 backdrop-blur-sm p-3">
          {messages.length > 0 && (
            <div className="mb-2 flex justify-end">
              <button
                onClick={clearChat}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Limpar conversa
              </button>
            </div>
          )}
          <form onSubmit={handleSubmit} className="flex gap-2 items-end">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Pergunte algo sobre suas finanças... (Enter para enviar)"
              rows={1}
              className="flex-1 resize-none rounded-xl border border-border bg-background px-4 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition-all"
              style={{ maxHeight: '120px', minHeight: '42px' }}
              onInput={e => {
                const t = e.currentTarget;
                t.style.height = 'auto';
                t.style.height = Math.min(t.scrollHeight, 120) + 'px';
              }}
              disabled={isLoading}
            />
            <Button
              type="submit"
              size="icon"
              disabled={!input.trim() || isLoading}
              className="h-[42px] w-[42px] shrink-0 rounded-xl"
            >
              {isLoading
                ? <Loader2 className="h-4 w-4 animate-spin" />
                : <Send className="h-4 w-4" />}
            </Button>
          </form>
          <p className="mt-1.5 text-center text-[10px] text-muted-foreground">
            {hasData
              ? `${transactions.length + pierreTransactions.length} transações analisadas · Shift+Enter para nova linha`
              : 'Shift+Enter para nova linha'}
          </p>
        </div>
      </Card>
    </div>
  );
}
