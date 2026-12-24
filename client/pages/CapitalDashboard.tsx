import { useState, useEffect } from 'react';
import { usePersistentState } from '../hooks/usePersistentState';
import { useFinancial } from '../contexts/FinancialContext';
import { useFinancialSummary } from '../hooks/useFinancialSummary';
import { useAuth } from '../contexts/AuthContext';
import { useChartData } from '../hooks/useChartData';
import { useOpenFinance } from '../hooks/useOpenFinance';
import { useProductionMode } from '../hooks/useProductionMode';
import { useGoals } from '../contexts/GoalsContext';
import { useImport } from '../hooks/useImport';
import { PierreTransactionsResponse } from '@shared/pierre-types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Label } from '../components/ui/label';
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import TransactionModal from '../components/TransactionModal';
import TransactionList from '../components/TransactionList';
import ExportModal from '../components/ExportModal';
import ImportModal from '../components/ImportModal';
import OpenFinanceManager from '../components/OpenFinanceManager';
import InvestmentsTab from '../components/InvestmentsTab';
import GoalsTab from '../components/GoalsTab';
import GoalAllocationModal from '../components/GoalAllocationModal';
import CategoryModal from '../components/CategoryModal';
import BudgetDivision from '../components/BudgetDivision';
import FinancialInsightsPanel from '../components/FinancialInsightsPanel';
import OverviewInsight from '../components/OverviewInsight';
import AccountsCards from '../components/AccountsCards';
import EntityAvatar, { SectionTitle } from '../components/EntityAvatar';
import { groupByDay } from '../lib/overview-insights';
import DataBackupCard from '../components/DataBackupCard';
import ExpenseScheduleManager from '../components/ExpenseScheduleManager';
import ExpensePieChart from '../components/charts/ExpensePieChart';
import MonthlyBarChart from '../components/charts/MonthlyBarChart';
import TrendLineChart from '../components/charts/TrendLineChart';
import { PierreDebug } from '../components/PierreDebug';
import AIChat from '../components/AIChat';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  PlusCircle,
  Download,
  Filter,
  CreditCard,
  Building2,
  Target,
  AlertTriangle,
  CalendarIcon,
  CalendarDays as CalendarDaysIcon,
  CalendarClock,
  CalendarRange,
  RotateCcw,
  CircleX,
  Sparkles as SparklesIcon,
  User as UserIcon,
  Settings,
  Globe,
  Shield,
  ArrowRight,
  Trash2,
  BarChart3,
  Bot,
  LayoutGrid,
  ArrowLeftRight,
  PieChart,
  CalendarRange as CalendarRangeIcon,
  LineChart,
  Sparkles
} from 'lucide-react';

interface DashboardCardProps {
  title: string;
  value: string;
  change?: number;
  icon: React.ReactNode;
  trend?: 'up' | 'down' | 'neutral';
}

function DashboardCard({ title, value, change, icon, trend = 'neutral' }: DashboardCardProps) {
  const getTrendColor = () => {
    if (trend === 'up') return 'text-green-600';
    if (trend === 'down') return 'text-red-600';
    return 'text-muted-foreground';
  };

  const getTrendIcon = () => {
    if (trend === 'up') return <TrendingUp className="h-3 w-3 sm:h-4 sm:w-4" />;
    if (trend === 'down') return <TrendingDown className="h-3 w-3 sm:h-4 sm:w-4" />;
    return null;
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-3 sm:px-6 pt-3 sm:pt-6">
        <CardTitle className="min-w-0 break-words text-xs sm:text-sm font-medium leading-tight">{title}</CardTitle>
        <div className="h-4 w-4 text-muted-foreground shrink-0">
          {icon}
        </div>
      </CardHeader>
      <CardContent className="px-3 sm:px-6 pb-3 sm:pb-6">
        <div className="text-lg sm:text-2xl font-bold break-all">{value}</div>
        {change !== undefined && (
          <div className={`flex items-center text-xs ${getTrendColor()} mt-1`}>
            {getTrendIcon()}
            <span className="ml-1 truncate">
              <span className="hidden sm:inline">
                {change > 0 ? '+' : ''}{change.toFixed(1)}% vs mês anterior
              </span>
              <span className="sm:hidden">
                {change > 0 ? '+' : ''}{change.toFixed(1)}%
              </span>
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface RecentTransactionProps {
  description: string;
  amount: number;
  category: string;
  date: string;
  type: 'receita' | 'despesa';
}

function RecentTransaction({ description, amount, category, date, type }: RecentTransactionProps) {
  const formattedAmount = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(amount);

  const formattedDate = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit'
  }).format(new Date(date));

  return (
    <div className="flex items-center gap-3 py-2.5">
      <EntityAvatar name={category || description} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{description}</p>
        <div className="flex items-center gap-2 mt-1">
          <Badge variant="secondary" className="text-xs">
            {category}
          </Badge>
          <span className="text-xs text-muted-foreground">{formattedDate}</span>
        </div>
      </div>
      <div className={`text-sm font-medium ${
        type === 'receita' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
      }`}>
        {type === 'receita' ? '+' : '-'}{formattedAmount}
      </div>
    </div>
  );
}

export default function CapitalDashboard() {
  const { transactions, categories, getFilteredTransactions, addTransaction, deleteCategory, filters, setFilters, fgtsBalance, setFGTSBalance } = useFinancial();
  const summary = useFinancialSummary();
  const { expenseDistribution, monthlyEvolution, expenseTrend, revenueTrend } = useChartData();
  const { importFile } = useImport();
  const { getEnvironmentInfo } = useOpenFinance();
  const environmentInfo = getEnvironmentInfo();
  const { isProductionMode, toggleProductionMode, isLoading: isLoadingProductionMode } = useProductionMode();
  const { summary: goalsSummary } = useGoals();
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = usePersistentState('capital_active_tab','overview');
  const [transactionModalOpen, setTransactionModalOpen] = useState(false);
  const [receitaModalOpen, setReceitaModalOpen] = useState(false);
  const [despesaModalOpen, setDespesaModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [openFinanceModalOpen, setOpenFinanceModalOpen] = useState(false);
  const [goalAllocationModalOpen, setGoalAllocationModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [showCustomPeriod, setShowCustomPeriod] = usePersistentState('capital_show_custom_period',false);
  const [customStartIso, setCustomStartIso] = usePersistentState<string>('capital_custom_start',''); const customStartDate = customStartIso ? new Date(customStartIso) : undefined; const setCustomStartDate = (d?: Date) => setCustomStartIso(d ? d.toISOString() : '');
  const [customEndIso, setCustomEndIso] = usePersistentState<string>('capital_custom_end',''); const customEndDate = customEndIso ? new Date(customEndIso) : undefined; const setCustomEndDate = (d?: Date) => setCustomEndIso(d ? d.toISOString() : '');
  const [selectedMonth, setSelectedMonth] = usePersistentState<string>('capital_selected_month',''); // Para filtro de mês na visão geral
  const [pierreTransactionCount, setPierreTransactionCount] = useState(0);

  // Fetch Pierre transactions count for current month
  useEffect(() => {
    const fetchPierreCount = async () => {
      try {
        const now = new Date();
        const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

        const params = new URLSearchParams();
        params.append('startDate', format(firstDay, 'yyyy-MM-dd'));
        params.append('endDate', format(lastDay, 'yyyy-MM-dd'));
        params.append('format', 'raw');
        params.append('includeStatus', 'POSTED');

        const response = await fetch(`/api/pierre/transactions?${params.toString()}`);
        if (response.ok) {
          const data: PierreTransactionsResponse = await response.json();
          if (data.success) {
            const transactions = data.data || [];
            // Pierre API should already filter by dates, but double-check to ensure only current month
            const currentMonthTransactions = transactions.filter(t => {
              try {
                const tDate = new Date(t.date);
                const tMonth = tDate.getMonth();
                const tYear = tDate.getFullYear();
                const currentMonth = now.getMonth();
                const currentYear = now.getFullYear();
                return tMonth === currentMonth && tYear === currentYear;
              } catch {
                return false;
              }
            });
            setPierreTransactionCount(currentMonthTransactions.length);
          }
        }
      } catch (error) {
        console.error('Error fetching Pierre transaction count:', error);
      }
    };

    fetchPierreCount();
  }, []);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(value);
  };

  const handleDeleteCategory = (categoryId: string, categoryName: string) => {
    // Verificar se pode deletar antes de pedir confirmação
    const isUsed = transactions.some(t => t.category === categoryId);
    const isDefault = ['salario', 'freelance', 'investimentos', 'outros-receitas', 'alimentacao', 'transporte', 'moradia', 'saude', 'educacao', 'entretenimento', 'compras', 'servicos', 'outros-despesas'].includes(categoryId);

    if (isUsed) {
      alert(`Não é possível deletar a categoria "${categoryName}" pois ela está sendo usada em uma ou mais transações.`);
      return;
    }

    if (isDefault) {
      alert(`Não é possível deletar a categoria "${categoryName}" pois é uma categoria padrão do sistema.`);
      return;
    }

    if (confirm(`Tem certeza que deseja deletar a categoria "${categoryName}"?`)) {
      const deleted = deleteCategory(categoryId);
      if (deleted) {
        alert(`Categoria "${categoryName}" deletada com sucesso!`);
      }
    }
  };

  const recentTransactions = getFilteredTransactions().slice(0, 8);
  const recentGroups = groupByDay(recentTransactions.map((t) => ({ ...t, isIncome: t.type === 'receita' })));

  const getSaldoTrend = () => {
    const pierreSaldo = summary.saldoMes;
    if (pierreSaldo > 0) return 'up';
    if (pierreSaldo < 0) return 'down';
    return 'neutral';
  };

  const getVariacaoTrend = () => {
    if (summary.variacaoMensal > 0) return 'down'; // Aumento nos gastos é ruim
    if (summary.variacaoMensal < 0) return 'up'; // Diminuição nos gastos é bom
    return 'neutral';
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="bg-card border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="h-7 w-7 sm:h-8 sm:w-8 bg-blue-600 rounded-lg flex items-center justify-center">
                  <Wallet className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-foreground">Capital</h1>
                <Badge variant="secondary" className="hidden text-xs min-[420px]:inline-flex">Beta</Badge>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-3">
              <Button
                variant={showCustomPeriod ? "default" : "outline"}
                size="sm"
                className="hidden sm:flex"
                onClick={() => setShowCustomPeriod(!showCustomPeriod)}
              >
                <Filter className="h-4 w-4 mr-2" />
                Filtros
              </Button>
              <ExportModal
                open={exportModalOpen}
                onOpenChange={setExportModalOpen}
              >
                <Button variant="outline" size="sm">
                  <Download className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Exportar</span>
                </Button>
              </ExportModal>
              <TransactionModal
                open={transactionModalOpen}
                onOpenChange={setTransactionModalOpen}
              >
                <Button size="sm">
                  <PlusCircle className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Nova Transação</span>
                </Button>
              </TransactionModal>
              <Button
                variant="ghost"
                size="sm"
                onClick={logout}
                title={`Sair (${user?.email})`}
              >
                <UserIcon className="h-4 w-4" /> <span className="hidden max-w-32 truncate lg:inline">{user?.name || 'Sair'}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4 sm:space-y-6">
          <TabsList className="flex w-full h-auto justify-start gap-1.5 overflow-x-auto rounded-2xl bg-transparent p-0 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {([
              { value: 'overview', label: 'Visão Geral', short: 'Geral', icon: LayoutGrid },
              { value: 'transactions', label: 'Transações', short: 'Trans.', icon: ArrowLeftRight },
              { value: 'budget', label: 'Divisão Financeira', short: 'Divisão', icon: PieChart },
              { value: 'schedules', label: 'Agenda', short: 'Agenda', icon: CalendarRangeIcon },
              { value: 'investments', label: 'Investimentos', short: 'Invest.', icon: LineChart },
              { value: 'goals', label: 'Objetivos', short: 'Metas', icon: Target },
              { value: 'analytics', label: 'Análises', short: 'Análises', icon: BarChart3 },
              { value: 'ia', label: 'IA Financeira', short: 'IA', icon: Bot },
            ] as const).map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="shrink-0 gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-3.5 py-2 text-xs text-muted-foreground shadow-none transition-colors data-[state=active]:border-emerald-500/40 data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-700 data-[state=active]:shadow-none dark:data-[state=active]:text-emerald-300 sm:text-sm"
              >
                <tab.icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.short}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <OverviewInsight onOpenAI={() => setActiveTab('ia')} />
            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-2 sm:gap-4">
              <DashboardCard
                title="Saldo Mês Atual"
                value={formatCurrency(summary.saldoMes)}
                icon={<Wallet />}
                trend={getSaldoTrend()}
              />
              <DashboardCard
                title="Saldo Total"
                value={formatCurrency(summary.availableBalanceTotal)}
                icon={<Building2 />}
                trend={summary.availableBalanceTotal > 0 ? 'up' : summary.availableBalanceTotal < 0 ? 'down' : 'neutral'}
              />
              <DashboardCard
                title="Receitas do Mês"
                value={formatCurrency(summary.pierreReceitas || 0)}
                icon={<TrendingUp />}
                trend="up"
              />
              <DashboardCard
                title="Despesas do Mês"
                value={formatCurrency(summary.pierreDespesas || 0)}
                change={summary.variacaoMensal}
                icon={<TrendingDown />}
                trend={getVariacaoTrend()}
              />
              <DashboardCard
                title="Investimentos"
                value={formatCurrency(summary.investmentValue || 0)}
                icon={<Target />}
              />
              <DashboardCard
                title="Objetivos"
                value={`${goalsSummary.completedGoals}/${goalsSummary.totalGoals}`}
                icon={<Target />}
              />
              <DashboardCard
                title="Transações"
                value={(summary.pierreTransactionCount || pierreTransactionCount).toString()}
                icon={<CreditCard />}
              />
              <DashboardCard
                title="Saldo FGTS"
                value={formatCurrency(fgtsBalance)}
                icon={<Building2 />}
              />
              <DashboardCard
                title="Total c/ FGTS"
                value={formatCurrency(summary.totalWithFGTS)}
                icon={<Wallet />}
                trend={summary.totalWithFGTS > 0 ? 'up' : summary.totalWithFGTS < 0 ? 'down' : 'neutral'}
              />
            </div>

            <FinancialInsightsPanel />
            <AccountsCards />
            <DataBackupCard />

            {/* Indicador de Filtros Ativos */}
            {(filters.startDate || filters.endDate) && (
              <Card className="border-border bg-secondary/70">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Filter className="h-4 w-4 text-blue-600" />
                      <span className="text-sm font-medium text-blue-800 dark:text-blue-200">
                        Filtros aplicados:
                        {filters.startDate && ` De ${format(new Date(filters.startDate), 'dd/MM/yyyy', { locale: ptBR })}`}
                        {filters.endDate && ` até ${format(new Date(filters.endDate), 'dd/MM/yyyy', { locale: ptBR })}`}
                        <span className="text-xs text-blue-600 ml-2">
                          ({getFilteredTransactions().length} transações)
                        </span>
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setFilters({ ...filters, startDate: undefined, endDate: undefined })}
                    >
                      Limpar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Filtros Rápidos */}
            {showCustomPeriod && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Filtros Rápidos</CardTitle>
                  <CardDescription>
                    Filtre as transações por período específico
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => {
                        const now = new Date();
                        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                        setFilters({
                          ...filters,
                          startDate: startOfMonth.toISOString().split('T')[0],
                          endDate: now.toISOString().split('T')[0]
                        });
                      }}
                    >
                      <CalendarDaysIcon className="h-4 w-4 mr-2" /> Mês Atual
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => {
                        const now = new Date();
                        const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                        setFilters({
                          ...filters,
                          startDate: last30Days.toISOString().split('T')[0],
                          endDate: now.toISOString().split('T')[0]
                        });
                      }}
                    >
                      <CalendarRange className="h-4 w-4 mr-2" /> Últimos 30 Dias
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => {
                        setFilters({
                          ...filters,
                          startDate: undefined,
                          endDate: undefined
                        });
                      }}
                    >
                      <RotateCcw className="h-4 w-4 mr-2" /> Limpar Filtros
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => {
                        const now = new Date();
                        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                        const endLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
                        setFilters({
                          ...filters,
                          startDate: lastMonth.toISOString().split('T')[0],
                          endDate: endLastMonth.toISOString().split('T')[0]
                        });
                      }}
                    >
                      <CalendarClock className="h-4 w-4 mr-2" /> Mês Anterior
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => {
                        const now = new Date();
                        const startOfYear = new Date(now.getFullYear(), 0, 1);
                        setFilters({
                          ...filters,
                          startDate: startOfYear.toISOString().split('T')[0],
                          endDate: now.toISOString().split('T')[0]
                        });
                      }}
                    >
                      <CalendarDaysIcon className="h-4 w-4 mr-2" /> Ano Atual
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="justify-start"
                      onClick={() => setShowCustomPeriod(false)}
                    >
                      <CircleX className="h-4 w-4 mr-2" /> Fechar
                    </Button>
                  </div>

                  {/* Período Personalizado */}
                  <div className="mt-4 pt-4 border-t">
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <CalendarDaysIcon className="h-4 w-4" /> Período Personalizado
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Data Início</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" className="w-full justify-start text-left">
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {customStartDate ?
                                format(customStartDate, 'dd/MM/yyyy', { locale: ptBR }) :
                                'Selecionar data inicial'
                              }
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={customStartDate}
                              onSelect={setCustomStartDate}
                              locale={ptBR}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>

                      <div className="space-y-2">
                        <Label>Data Fim</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" className="w-full justify-start text-left">
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {customEndDate ?
                                format(customEndDate, 'dd/MM/yyyy', { locale: ptBR }) :
                                'Selecionar data final'
                              }
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0" align="start">
                            <Calendar
                              mode="single"
                              selected={customEndDate}
                              onSelect={setCustomEndDate}
                              locale={ptBR}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    <div className="flex gap-2 mt-4">
                      <Button
                        onClick={() => {
                          if (customStartDate && customEndDate) {
                            setFilters({
                              ...filters,
                              startDate: customStartDate.toISOString().split('T')[0],
                              endDate: customEndDate.toISOString().split('T')[0]
                            });
                          }
                        }}
                        disabled={!customStartDate || !customEndDate}
                        className="flex-1"
                      >
                        Aplicar Período
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setCustomStartDate(undefined);
                          setCustomEndDate(undefined);
                        }}
                      >
                        <RotateCcw className="mr-2 h-4 w-4" /> Limpar Datas
                      </Button>
                    </div>

                    {/* Preview do período */}
                    {customStartDate && customEndDate && (
                      <div className="mt-3 p-3 bg-secondary/70 border border-secondary/50 rounded-lg">
                        <p className="text-sm text-foreground flex items-center gap-2">
                          <CalendarRange className="h-4 w-4" /> <strong>Período selecionado:</strong>
                          {format(customStartDate, 'dd/MM/yyyy', { locale: ptBR })} até {format(customEndDate, 'dd/MM/yyyy', { locale: ptBR })}
                          <br />
                          <span className="text-xs text-blue-600">
                            ({Math.ceil((customEndDate.getTime() - customStartDate.getTime()) / (1000 * 60 * 60 * 24))} dias)
                          </span>
                        </p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Main Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Recent Transactions */}
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Transações Recentes</CardTitle>
                  <CardDescription>
                    Suas últimas movimentações financeiras
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {recentGroups.length > 0 ? (
                    recentGroups.map((group) => (
                      <div key={group.key}>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <SectionTitle>
                            {format(group.date, "EEEE, dd 'de' MMMM", { locale: ptBR })}
                          </SectionTitle>
                          <span className="shrink-0 text-xs font-medium text-muted-foreground">
                            {group.expenseTotal > 0 && <span className="text-red-600 dark:text-red-400">-{formatCurrency(group.expenseTotal)}</span>}
                            {group.incomeTotal > 0 && <span className="ml-2 text-emerald-600 dark:text-emerald-400">+{formatCurrency(group.incomeTotal)}</span>}
                          </span>
                        </div>
                        <div className="divide-y divide-border/50">
                          {group.items.map((transaction) => (
                            <RecentTransaction
                              key={transaction.id}
                              description={transaction.description}
                              amount={transaction.amount}
                              category={transaction.categoryName || transaction.category}
                              date={transaction.date}
                              type={transaction.type}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-muted-foreground/70">
                      <CreditCard className="h-12 w-12 mx-auto mb-4 text-muted-foreground/40" />
                      <p>Nenhuma transação encontrada</p>
                      <p className="text-sm">Adicione sua primeira transação para começar</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Quick Actions & Summary */}
              <div className="space-y-6">
                {/* Quick Actions */}
                <Card>
                  <CardHeader>
                    <CardTitle>Ações Rápidas</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <TransactionModal
                      initialType="receita"
                      open={receitaModalOpen}
                      onOpenChange={setReceitaModalOpen}
                    >
                      <Button className="w-full justify-start" variant="outline">
                        <PlusCircle className="h-4 w-4 mr-2" />
                        Adicionar Receita
                      </Button>
                    </TransactionModal>
                    <TransactionModal
                      initialType="despesa"
                      open={despesaModalOpen}
                      onOpenChange={setDespesaModalOpen}
                    >
                      <Button className="w-full justify-start" variant="outline">
                        <PlusCircle className="h-4 w-4 mr-2" />
                        Adicionar Despesa
                      </Button>
                    </TransactionModal>

                    <GoalAllocationModal
                      open={goalAllocationModalOpen}
                      onOpenChange={setGoalAllocationModalOpen}
                    >
                      <Button className="w-full justify-start" variant="outline">
                        <TrendingDown className="h-4 w-4 mr-2" />
                        Lançar para Objetivo
                      </Button>
                    </GoalAllocationModal>
                    <OpenFinanceManager
                      open={openFinanceModalOpen}
                      onOpenChange={setOpenFinanceModalOpen}
                    >
                      <Button className="w-full justify-start" variant="outline">
                        <Building2 className="h-4 w-4 mr-2" />
                        Open Finance
                      </Button>
                    </OpenFinanceManager>
                    <ImportModal
                      open={importModalOpen}
                      onOpenChange={setImportModalOpen}
                    >
                      <Button className="w-full justify-start" variant="outline">
                        <Download className="h-4 w-4 mr-2" />
                        Importar Dados
                      </Button>
                    </ImportModal>
                    </CardContent>
                </Card>

                {/* Top Categories */}
                <Card>
                  <CardHeader>
                    <CardTitle>Maiores Gastos</CardTitle>
                    <CardDescription>Por categoria este mês</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {summary.maioresGastos.length > 0 ? (
                      summary.maioresGastos.map((gasto, index) => (
                        <div key={index} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
                            <span className="text-sm">{gasto.category}</span>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-medium">
                              {formatCurrency(gasto.amount)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {gasto.percentage.toFixed(1)}%
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-4 text-muted-foreground/70">
                        <Target className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
                        <p className="text-sm">Nenhum gasto registrado</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Alerts */}
                {summary.variacaoMensal > 20 && (
                  <Card className="border-orange-300/40 bg-orange-500/10">
                    <CardHeader>
                      <CardTitle className="text-orange-300 flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4" />
                        Alerta de Gastos
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-orange-700 dark:text-orange-300">
                        Seus gastos aumentaram {summary.variacaoMensal.toFixed(1)}% 
                        em relação ao mês passado. Considere revisar seu orçamento.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="transactions">
            <TransactionList />
          </TabsContent>

          <TabsContent value="budget">
            <BudgetDivision />
          </TabsContent>

          <TabsContent value="schedules">
            <ExpenseScheduleManager />
          </TabsContent>

          <TabsContent value="investments">
            <InvestmentsTab />
          </TabsContent>

          <TabsContent value="goals">
            <GoalsTab />
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6">
            {/* Filtros de Período */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Filtros de Análise</CardTitle>
                <CardDescription>
                  Personalize o período para suas análises financeiras
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <Button
                    variant="outline"
                    className="justify-start"
                    onClick={() => {
                      const now = new Date();
                      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                      setFilters({
                        ...filters,
                        startDate: startOfMonth.toISOString().split('T')[0],
                        endDate: now.toISOString().split('T')[0]
                      });
                    }}
                  >
                    <CalendarDaysIcon className="h-4 w-4 mr-2" /> Mês Atual
                  </Button>
                  <Button
                    variant="outline"
                    className="justify-start"
                    onClick={() => {
                      const now = new Date();
                      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                      const endLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
                      setFilters({
                        ...filters,
                        startDate: lastMonth.toISOString().split('T')[0],
                        endDate: endLastMonth.toISOString().split('T')[0]
                      });
                    }}
                  >
                    <CalendarClock className="h-4 w-4 mr-2" /> Mês Anterior
                  </Button>
                  <Button
                    variant="outline"
                    className="justify-start"
                    onClick={() => {
                      const now = new Date();
                      const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1);
                      setFilters({
                        ...filters,
                        startDate: threeMonthsAgo.toISOString().split('T')[0],
                        endDate: now.toISOString().split('T')[0]
                      });
                    }}
                  >
                    <CalendarRange className="h-4 w-4 mr-2" /> Últimos 3 Meses
                  </Button>
                  <Button
                    variant="outline"
                    className="justify-start"
                    onClick={() => setShowCustomPeriod(!showCustomPeriod)}
                  >
                    <CalendarDaysIcon className="h-4 w-4 mr-2" /> Período Personalizado
                  </Button>
                </div>

                {/* Período Personalizado */}
                {showCustomPeriod && (
                  <div className="mt-4 p-4 border rounded-lg bg-muted/10">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Data Início</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" className="w-full justify-start text-left">
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {customStartDate ?
                                format(customStartDate, 'dd/MM/yyyy', { locale: ptBR }) :
                                'Selecionar data inicial'
                              }
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={customStartDate}
                              onSelect={setCustomStartDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>

                      <div className="space-y-2">
                        <Label>Data Fim</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="outline" className="w-full justify-start text-left">
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {customEndDate ?
                                format(customEndDate, 'dd/MM/yyyy', { locale: ptBR }) :
                                'Selecionar data final'
                              }
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={customEndDate}
                              onSelect={setCustomEndDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>

                    <div className="flex gap-2 mt-4">
                      <Button
                        onClick={() => {
                          if (customStartDate && customEndDate) {
                            setFilters({
                              ...filters,
                              startDate: customStartDate.toISOString().split('T')[0],
                              endDate: customEndDate.toISOString().split('T')[0]
                            });
                          }
                        }}
                        disabled={!customStartDate || !customEndDate}
                      >
                        Aplicar Período
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setCustomStartDate(undefined);
                          setCustomEndDate(undefined);
                          setShowCustomPeriod(false);
                        }}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}
                {(filters.startDate || filters.endDate) && (
                  <div className="mt-4 p-3 bg-secondary/70 border border-border rounded-lg">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-foreground">
                        Período ativo: {filters.startDate ? new Date(filters.startDate).toLocaleDateString('pt-BR') : 'Início'} até {filters.endDate ? new Date(filters.endDate).toLocaleDateString('pt-BR') : 'Hoje'}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setFilters({ ...filters, startDate: undefined, endDate: undefined })}
                      >
                        Limpar
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Resumo de Análises */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Maior Categoria</CardTitle>
                </CardHeader>
                <CardContent>
                  {expenseDistribution.length > 0 ? (
                    <div>
                      <p className="text-2xl font-bold text-red-600">
                        {expenseDistribution[0].name}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL'
                        }).format(expenseDistribution[0].value)}
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">Sem dados</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Média Mensal</CardTitle>
                </CardHeader>
                <CardContent>
                  {monthlyEvolution.length > 0 ? (
                    <div>
                      <p className="text-2xl font-bold">
                        {new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL'
                        }).format(
                          monthlyEvolution.reduce((sum, month) => sum + month.despesas, 0) / monthlyEvolution.length
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">Despesas por mês</p>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">Sem dados</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg">Transações</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{transactions.length}</p>
                  <p className="text-sm text-muted-foreground">Total registradas</p>
                </CardContent>
              </Card>
            </div>

            {/* Gráficos Principais */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ExpensePieChart data={expenseDistribution} />
              <MonthlyBarChart data={monthlyEvolution} />
            </div>

            {/* Gráficos de Tendência */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <TrendLineChart
                data={expenseTrend}
                title="Tendência de Despesas"
                description="Evolução diária dos gastos"
                type="despesas"
              />
              <TrendLineChart
                data={revenueTrend}
                title="Tendência de Receitas"
                description="Evolução diária das receitas"
                type="receitas"
              />
            </div>

            {/* Insights e Alertas */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Target className="h-5 w-5" />
                    Insights Financeiros
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {expenseDistribution.length > 0 && (
                    <div className="p-3 bg-secondary/70 rounded-lg">
                      <p className="text-sm">
                        <strong>{expenseDistribution[0].name}</strong> representa{' '}
                        <strong>{expenseDistribution[0].percentage.toFixed(1)}%</strong> dos seus gastos
                      </p>
                    </div>
                  )}

                  {monthlyEvolution.length > 1 && (
                    <div className="p-3 bg-secondary/70 rounded-lg">
                      <p className="text-sm">
                        {monthlyEvolution[monthlyEvolution.length - 1].saldo >
                         monthlyEvolution[monthlyEvolution.length - 2].saldo ? (
                          <>Seu saldo melhorou em relação ao mês anterior! <SparklesIcon className="inline h-4 w-4" /></>
                        ) : (
                          <>Seu saldo diminuiu em relação ao mês anterior.</>
                        )}
                      </p>
                    </div>
                  )}

                  {transactions.length < 10 && (
                    <div className="p-3 bg-secondary/70 rounded-lg">
                      <p className="text-sm">
                        Adicione mais transações para obter insights mais precisos
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5" />
                    Recomendações
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="p-3 bg-secondary/70 rounded-lg">
                    <p className="text-sm font-medium flex items-center gap-2"><SparklesIcon className="h-4 w-4" /> Dica de Economia</p>
                    <p className="text-sm">
                      Considere definir metas de gastos para suas principais categorias
                    </p>
                  </div>

                  <div className="p-3 bg-secondary/70 rounded-lg">
                    <p className="text-sm font-medium flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Análise de Padrões</p>
                    <p className="text-sm">
                      Exporte seus dados para análises mais detalhadas
                    </p>
                  </div>

                  <div className="p-3 bg-secondary/70 rounded-lg">
                    <p className="text-sm font-medium flex items-center gap-2"><Building2 className="h-4 w-4" /> Integração</p>
                    <p className="text-sm">
                      Conecte suas contas bancárias para automatizar o controle
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="ia">
            <AIChat />
          </TabsContent>

        </Tabs>
      </div>

      {activeTab !== 'ia' && (
        <button
          type="button"
          onClick={() => setActiveTab('ia')}
          aria-label="Abrir IA Financeira"
          className="fixed bottom-20 right-4 z-40 sm:bottom-6 sm:right-6 flex h-14 w-14 items-center justify-center rounded-full bg-card text-primary shadow-lg ring-2 ring-transparent transition-transform hover:scale-105 [background:linear-gradient(hsl(var(--card)),hsl(var(--card)))_padding-box,linear-gradient(135deg,#38bdf8,#a78bfa,#34d399)_border-box] border-2 border-transparent"
        >
          <Sparkles className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
