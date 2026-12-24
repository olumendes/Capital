import { useMemo } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CreditCard, Landmark, Layers, PlugZap, Repeat2 } from 'lucide-react';
import type { PierreAccount, PierreInstallmentPurchase } from '@shared/pierre-types';
import { useFinancial } from '../contexts/FinancialContext';
import { usePierreOverviewData } from '../hooks/usePierreOverviewData';
import { usePersistentState } from '../hooks/usePersistentState';
import { mergeTransactionsForAnalytics } from '../lib/analytics';
import { currencyBRL, entityColor } from '../lib/overview-insights';
import { detectRecurringCharges } from '../lib/financial-insights';
import { Badge } from './ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import EntityAvatar, { CardSkeleton, SectionTitle } from './EntityAvatar';
import { cn } from '../lib/utils';

function shortDate(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : format(date, "dd 'de' MMM", { locale: ptBR });
}

function isCreditCard(account: PierreAccount) {
  return account.accountSubtype?.toUpperCase() === 'CREDIT_CARD' || account.accountType?.toLowerCase() === 'credit_card';
}

function accountLabel(account: PierreAccount) {
  return account.accountMarketingName || account.accountName || 'Conta';
}

interface BillLike {
  id?: string;
  dueDate?: string;
  billClosingDate?: string;
  totalAmount?: number;
  status?: string;
  isPaid?: boolean;
}

function parseBills(payload: unknown): BillLike[] {
  const root = (payload || {}) as Record<string, any>;
  const list = Array.isArray(root.data) ? root.data : Array.isArray(root) ? root : [];
  return list as BillLike[];
}

function parsePurchases(payload: unknown): PierreInstallmentPurchase[] {
  const root = (payload || {}) as Record<string, any>;
  const data = (root.data || root) as Record<string, any>;
  const purchases = Array.isArray(data.purchases) ? data.purchases : Array.isArray(root.purchases) ? root.purchases : [];
  return purchases as PierreInstallmentPurchase[];
}

type InstallmentFilter = 'ativas' | 'todas' | 'concluidas';

export default function AccountsCards() {
  const { transactions: manualTransactions, categories } = useFinancial();
  const pierre = usePierreOverviewData();
  const [installmentFilter, setInstallmentFilter] = usePersistentState<InstallmentFilter>('capital_installment_filter', 'ativas');

  const merged = useMemo(
    () => mergeTransactionsForAnalytics(pierre.transactions, manualTransactions, categories),
    [pierre.transactions, manualTransactions, categories],
  );
  const recurring = useMemo(() => detectRecurringCharges(merged), [merged]);
  const purchases = useMemo(() => parsePurchases(pierre.installmentsPayload), [pierre.installmentsPayload]);
  const bills = useMemo(() => parseBills(pierre.billsPayload), [pierre.billsPayload]);

  const bankAccounts = pierre.accounts.filter((a) => !isCreditCard(a));
  const cards = pierre.accounts.filter(isCreditCard);
  const notConfigured = pierre.pierreConfigured === false;

  const filteredPurchases = purchases.filter((purchase) => {
    const remaining = purchase.installmentsRemaining
      ?? purchase.installments.filter((i) => !i.isPaid && i.status !== 'POSTED').length;
    if (installmentFilter === 'ativas') return remaining > 0;
    if (installmentFilter === 'concluidas') return remaining === 0;
    return true;
  });
  const installmentsRemainingTotal = purchases.reduce((sum, p) => sum + (p.amountRemaining || 0), 0);
  const installmentsCount = purchases.reduce((sum, p) => sum + (p.installmentsRemaining || 0), 0);
  const recurringMonthly = recurring.reduce((sum, item) => sum + item.amount, 0);

  const pill = (active: boolean) =>
    cn(
      'rounded-full px-3 py-1 text-xs font-medium transition-colors',
      active ? 'bg-primary text-primary-foreground' : 'bg-muted/70 text-muted-foreground hover:text-foreground',
    );

  const summaryCard = (label: string, value: string, detail: string) => (
    <div className="rounded-xl bg-muted/50 p-3">
      <SectionTitle>{label}</SectionTitle>
      <p className="mt-1 text-base font-bold sm:text-lg">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Contas e cartões */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Landmark className="h-4 w-4 text-primary" />
            Contas e cartões
          </CardTitle>
          <CardDescription>Saldos e limite disponível por instituição.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {pierre.loading ? <CardSkeleton lines={3} /> : notConfigured ? (
            <div className="flex gap-3 rounded-xl border border-amber-300/50 bg-amber-500/10 p-3">
              <PlugZap className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <p className="text-sm text-muted-foreground">
                O Pierre ainda não está conectado nesta publicação. Quando a chave for configurada,
                suas contas e cartões aparecem aqui com saldo e limite. Enquanto isso, o restante do
                Capital funciona com transações manuais e importadas.
              </p>
            </div>
          ) : pierre.accounts.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhuma conta retornada pelo Pierre ainda. Conecte uma instituição no Pierre para ver saldos aqui.
            </p>
          ) : (
            <>
              {bankAccounts.length > 0 && (
                <ul className="divide-y divide-border/60">
                  {bankAccounts.map((account) => (
                    <li key={account.accountId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <EntityAvatar name={accountLabel(account)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{accountLabel(account)}</p>
                        <p className="truncate text-xs capitalize text-muted-foreground">
                          {(account.accountSubtype || account.accountType || 'conta').replace(/_/g, ' ').toLowerCase()}
                        </p>
                      </div>
                      <span className={cn('shrink-0 text-sm font-semibold', account.accountBalance < 0 && 'text-red-600 dark:text-red-400')}>
                        {currencyBRL(account.accountBalance)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {cards.length > 0 && (
                <div className="grid gap-4 lg:grid-cols-2">
                  {cards.map((account) => {
                    const credit = account.creditData || {};
                    const limit = credit.creditLimit || 0;
                    const available = credit.availableCreditLimit ?? Math.max(0, limit - Math.abs(account.accountBalance));
                    const used = Math.max(0, limit - available);
                    const usedPercent = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
                    const color = entityColor(accountLabel(account));
                    return (
                      <div key={account.accountId} className="grid gap-3 sm:grid-cols-2">
                        {/* Cartão como objeto visual */}
                        <div
                          className="relative flex aspect-[8/5] flex-col justify-between overflow-hidden rounded-2xl p-4 text-white shadow-sm"
                          style={{ background: `linear-gradient(135deg, ${color}, ${color}b3 55%, #111827)` }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="truncate text-sm font-semibold">{accountLabel(account)}</span>
                            <CreditCard className="h-5 w-5 shrink-0 opacity-80" />
                          </div>
                          <div>
                            <p className="text-[11px] uppercase tracking-wider opacity-75">Limite disponível</p>
                            <p className="text-lg font-bold sm:text-xl">{currencyBRL(available)}</p>
                            <div className="mt-2 flex items-center justify-between text-xs opacity-85">
                              <span className="capitalize">{credit.brand || 'cartão'}</span>
                              <span>···· {String(account.accountId).slice(-4)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col justify-center gap-2 rounded-2xl bg-muted/40 p-4">
                          <div className="flex items-baseline justify-between gap-2">
                            <SectionTitle>Fatura atual</SectionTitle>
                            <span className="text-base font-bold">{currencyBRL(Math.abs(account.accountBalance))}</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                              className={cn('h-full rounded-full', usedPercent > 80 ? 'bg-red-500' : 'bg-primary')}
                              style={{ width: `${usedPercent}%` }}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {currencyBRL(used)} de {currencyBRL(limit)} do limite ({usedPercent.toFixed(0)}%)
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Fecha em {shortDate(credit.balanceCloseDate)} · vence em {shortDate(credit.balanceDueDate)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {bills.length > 0 && (
                <div>
                  <SectionTitle className="mb-2">Faturas</SectionTitle>
                  <ul className="divide-y divide-border/60">
                    {bills.slice(0, 6).map((bill, index) => {
                      const paid = bill.isPaid || bill.status === 'PAID' || bill.status === 'POSTED';
                      const overdue = !paid && bill.dueDate && new Date(bill.dueDate) < new Date();
                      return (
                        <li key={bill.id || index} className="flex items-center gap-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">Fatura com vencimento em {shortDate(bill.dueDate)}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {bill.billClosingDate ? `Fechamento em ${shortDate(bill.billClosingDate)}` : 'Cartão de crédito'}
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className={cn(
                              'border-transparent',
                              paid
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : overdue
                                  ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                                  : 'bg-muted text-muted-foreground',
                            )}
                          >
                            {paid ? 'Paga' : overdue ? 'Vencida' : 'Aberta'}
                          </Badge>
                          <span className="shrink-0 text-sm font-semibold">{currencyBRL(Math.abs(bill.totalAmount || 0))}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Parcelamentos */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Layers className="h-4 w-4 text-primary" />
                Parcelamentos
              </CardTitle>
              <CardDescription>Compras parceladas e o que ainda falta pagar.</CardDescription>
            </div>
            <div className="flex gap-1.5">
              <button type="button" className={pill(installmentFilter === 'ativas')} onClick={() => setInstallmentFilter('ativas')}>Ativas</button>
              <button type="button" className={pill(installmentFilter === 'concluidas')} onClick={() => setInstallmentFilter('concluidas')}>Concluídas</button>
              <button type="button" className={pill(installmentFilter === 'todas')} onClick={() => setInstallmentFilter('todas')}>Todas</button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {pierre.loading ? <CardSkeleton lines={3} /> : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {summaryCard('Restante a pagar', currencyBRL(installmentsRemainingTotal), `${installmentsCount} parcela(s) em aberto`)}
                {summaryCard('Compras parceladas', String(purchases.length), `${purchases.filter((p) => (p.installmentsRemaining || 0) > 0).length} ativa(s)`)}
                {summaryCard('Próxima parcela', (() => {
                  const next = purchases
                    .flatMap((p) => p.installments.filter((i) => !i.isPaid && i.status !== 'POSTED'))
                    .sort((a, b) => +new Date(a.dueDate) - +new Date(b.dueDate))[0];
                  return next ? currencyBRL(Math.abs(next.amount)) : '—';
                })(), 'vencimento mais próximo')}
                {summaryCard('Compromisso mensal', currencyBRL(purchases.reduce((sum, p) => sum + ((p.installmentsRemaining || 0) > 0 ? (p.installmentValue || 0) : 0), 0)), 'soma das parcelas ativas')}
              </div>
              {filteredPurchases.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {notConfigured
                    ? 'Parcelamentos aparecem aqui quando o Pierre estiver conectado.'
                    : 'Nenhum parcelamento neste filtro.'}
                </p>
              ) : (
                <ul className="space-y-3">
                  {filteredPurchases.slice(0, 12).map((purchase, index) => {
                    const total = purchase.totalInstallments || purchase.installments.length;
                    const paidCount = purchase.installmentsPaid
                      ?? purchase.installments.filter((i) => i.isPaid || i.status === 'POSTED').length;
                    const current = Math.min(total, paidCount + ((purchase.installmentsRemaining || 0) > 0 ? 1 : 0));
                    return (
                      <li key={`${purchase.description}-${index}`} className="rounded-xl border border-border/70 p-3">
                        <div className="flex items-center gap-3">
                          <EntityAvatar name={purchase.description || 'Compra parcelada'} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{purchase.description || 'Compra parcelada'}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {purchase.accountName ? `${purchase.accountName} · ` : ''}parcela {current} de {total}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-semibold">
                              {purchase.installmentValue ? `${currencyBRL(purchase.installmentValue)}/mês` : currencyBRL(purchase.totalAmount)}
                            </p>
                            <p className="text-xs text-muted-foreground">restam {currencyBRL(purchase.amountRemaining || 0)}</p>
                          </div>
                        </div>
                        <div className="mt-3 flex gap-1" aria-label={`${paidCount} de ${total} parcelas pagas`}>
                          {Array.from({ length: Math.min(total, 36) }).map((_, segment) => (
                            <span
                              key={segment}
                              className={cn(
                                'h-1.5 flex-1 rounded-full',
                                segment < paidCount ? 'bg-emerald-500' : segment === paidCount && (purchase.installmentsRemaining || 0) > 0 ? 'bg-primary' : 'bg-muted',
                              )}
                            />
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Assinaturas / recorrentes */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Repeat2 className="h-4 w-4 text-primary" />
            Assinaturas e recorrentes
          </CardTitle>
          <CardDescription>Cobranças que se repetem todo mês, detectadas das suas movimentações.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {pierre.loading ? <CardSkeleton lines={3} /> : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {summaryCard('Por mês', currencyBRL(recurringMonthly), `${recurring.length} cobrança(s) ativa(s)`)}
                {summaryCard('Por ano', currencyBRL(recurringMonthly * 12), 'se nada mudar')}
                {summaryCard('Maior cobrança', recurring[0] ? currencyBRL(recurring[0].amount) : '—', recurring[0]?.description ?? 'nenhuma detectada')}
                {summaryCard('Próxima cobrança', (() => {
                  const next = [...recurring].sort((a, b) => +new Date(a.nextExpectedDate) - +new Date(b.nextExpectedDate))[0];
                  return next ? shortDate(next.nextExpectedDate) : '—';
                })(), 'data esperada')}
              </div>
              {recurring.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Ainda não há padrão mensal suficiente para detectar assinaturas. Com mais histórico, elas aparecem aqui.
                </p>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {recurring.slice(0, 9).map((item) => (
                    <li key={item.id} className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
                      <EntityAvatar name={item.description} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{item.description}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.category} · próxima em {shortDate(item.nextExpectedDate)}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold">{currencyBRL(item.amount)}/mês</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
