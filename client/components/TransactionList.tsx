import { useState, useMemo, useEffect } from 'react';
import { usePersistentState } from '../hooks/usePersistentState';
import { useFinancial } from '../contexts/FinancialContext';
import { useContextSync } from '../hooks/useContextSync';
import { Transaction, TransactionType } from '@shared/financial-types';
import { PierreTransaction, PierreTransactionsResponse } from '@shared/pierre-types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import ExportModal from './ExportModal';
import TransactionModal from './TransactionModal';
import {
  Search,
  Filter,
  CalendarIcon,
  Edit,
  Trash2,
  ChevronDown,
  Download,
  ArrowUpDown,
  AlertCircle,
  Loader2,
  RefreshCw,
  CircleDollarSign,
  TrendingUp,
  TrendingDown,
  Wallet,
  Check,
} from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';
import { format, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '../lib/utils';
import Icon from './ui/Icon';
import EntityAvatar, { CardSkeleton, SectionTitle } from './EntityAvatar';
import { groupByDay } from '../lib/overview-insights';

const PAGE_SIZE = 30;

interface TransactionListProps {
  showFilters?: boolean;
}

type SortField = 'date' | 'amount' | 'category' | 'description' | 'source';
type SortDirection = 'asc' | 'desc';

interface CombinedTransaction {
  id: string;
  type: 'receita' | 'despesa' | 'DEBIT' | 'CREDIT';
  amount: number;
  date: string;
  description: string;
  category?: string;
  categoryName?: string;
  source: 'manual' | 'import' | 'pierre';
  status?: 'POSTED' | 'PENDING';
  account_name?: string;
}

function isReceitaType(type: CombinedTransaction['type']) {
  return type === 'receita' || type === 'CREDIT';
}

function isDespesaType(type: CombinedTransaction['type']) {
  return type === 'despesa' || type === 'DEBIT';
}

function matchesTypeFilter(type: CombinedTransaction['type'], filterType?: TransactionType) {
  if (!filterType) return true;
  if (filterType === 'receita') return isReceitaType(type);
  if (filterType === 'despesa') return isDespesaType(type);
  return type === filterType;
}

export default function TransactionList({ showFilters = true }: TransactionListProps) {
  const {
    transactions,
    categories,
    deleteTransaction,
    filters,
    setFilters,
    getFilteredTransactions
  } = useFinancial();

  const { onTransactionDeleted } = useContextSync();

  const [searchTerm, setSearchTerm] = useState(filters.search || '');
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [sortField, setSortField] = usePersistentState<SortField>('capital_tx_sort_field','date');
  const [sortDirection, setSortDirection] = usePersistentState<SortDirection>('capital_tx_sort_direction','desc');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [transactionToEdit, setTransactionToEdit] = useState<Transaction | null>(null);
  const [selectedMonth, setSelectedMonth] = usePersistentState('capital_tx_selected_month','all');

  // Pierre transactions
  const [pierreTransactions, setPierreTransactions] = useState<PierreTransaction[]>([]);
  const [pierreLoading, setPierreLoading] = useState(false);
  const [pierreError, setPierreError] = useState<string | null>(null);
  const [showPierreTransactions, setShowPierreTransactions] = usePersistentState('capital_tx_show_pierre',true);
  const [page, setPage] = useState(0);
  const [pierreConfigured, setPierreConfigured] = useState<boolean | null>(null);

  // Fetch Pierre transactions on mount
  useEffect(() => {
    const fetchPierreTransactions = async () => {
      setPierreLoading(true);
      setPierreError(null);
      try {
        const startDate = subMonths(new Date(), 3);
        const params = new URLSearchParams();
        params.append('startDate', format(startDate, 'yyyy-MM-dd'));
        params.append('endDate', format(new Date(), 'yyyy-MM-dd'));
        params.append('format', 'raw');

        const response = await fetch(`/api/pierre/transactions?${params.toString()}`);
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error || `API error: ${response.statusText}`);
        }

        const data: PierreTransactionsResponse & { configured?: boolean } = await response.json();
        if (data.success) {
          setPierreTransactions(data.data || []);
          setPierreConfigured(data.configured !== false);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro ao buscar transações do Pierre';
        setPierreError(message);
        console.error('Error fetching Pierre transactions:', err);
      } finally {
        setPierreLoading(false);
      }
    };

    if (showPierreTransactions) {
      fetchPierreTransactions();
    }
  }, [showPierreTransactions]);

  // Combine regular and Pierre transactions
  const combinedTransactions = useMemo((): CombinedTransaction[] => {
    const regular = transactions.map(t => ({
      ...t,
      source: (t.source || 'manual') as 'manual' | 'import' | 'pierre'
    })) as CombinedTransaction[];

    const pierre = pierreTransactions.map(t => ({
      id: t.id,
      type: t.type as 'DEBIT' | 'CREDIT',
      amount: t.amount,
      date: t.date,
      description: t.description,
      category: t.category,
      categoryName: t.category,
      source: 'pierre' as const,
      status: t.status,
      account_name: t.account_name
    })) as CombinedTransaction[];

    return showPierreTransactions ? [...regular, ...pierre] : regular;
  }, [transactions, pierreTransactions, showPierreTransactions]);

  // Gerar lista de meses disponíveis
  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    combinedTransactions.forEach(transaction => {
      const date = new Date(transaction.date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      months.add(monthKey);
    });

    return Array.from(months).sort().reverse().map(monthKey => {
      const [year, month] = monthKey.split('-');
      const date = new Date(parseInt(year), parseInt(month) - 1);
      return {
        key: monthKey,
        label: format(date, 'MMMM yyyy', { locale: ptBR }),
        year: parseInt(year),
        month: parseInt(month)
      };
    });
  }, [combinedTransactions]);

  // Aplicar filtro de mês
  const handleMonthFilter = (monthKey: string) => {
    setSelectedMonth(monthKey);
    if (monthKey && monthKey !== 'all') {
      const [year, month] = monthKey.split('-');
      const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
      const endDate = new Date(parseInt(year), parseInt(month), 0);

      setFilters({
        ...filters,
        startDate: startDate.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0]
      });
    } else {
      setFilters({
        ...filters,
        startDate: undefined,
        endDate: undefined
      });
    }
  };

  // Aplicar filtros e buscas
  const filteredTransactions = useMemo(() => {
    let filtered = [...combinedTransactions];

    // Aplicar filtro de data
    if (filters.startDate) {
      filtered = filtered.filter(t => new Date(t.date) >= new Date(filters.startDate!));
    }
    if (filters.endDate) {
      filtered = filtered.filter(t => new Date(t.date) <= new Date(filters.endDate!));
    }

    if (filters.type) {
      filtered = filtered.filter(t => matchesTypeFilter(t.type, filters.type));
    }

    if (filters.categories && filters.categories.length > 0) {
      filtered = filtered.filter(t => filters.categories!.includes(t.category || ''));
    }

    if (filters.source) {
      filtered = filtered.filter(t => t.source === filters.source);
    }

    if (filters.minAmount !== undefined) {
      filtered = filtered.filter(t => Math.abs(t.amount) >= filters.minAmount!);
    }

    if (filters.maxAmount !== undefined) {
      filtered = filtered.filter(t => Math.abs(t.amount) <= filters.maxAmount!);
    }

    // Aplicar busca local
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(t =>
        t.description.toLowerCase().includes(search) ||
        t.categoryName?.toLowerCase().includes(search) ||
        t.amount.toString().includes(search)
      );
    }

    // Aplicar ordenação
    filtered.sort((a, b) => {
      let aValue: any, bValue: any;

      switch (sortField) {
        case 'date':
          aValue = new Date(a.date);
          bValue = new Date(b.date);
          break;
        case 'amount':
          aValue = a.amount;
          bValue = b.amount;
          break;
        case 'category':
          aValue = a.categoryName || a.category;
          bValue = b.categoryName || b.category;
          break;
        case 'description':
          aValue = a.description;
          bValue = b.description;
          break;
        case 'source':
          aValue = a.source;
          bValue = b.source;
          break;
        default:
          return 0;
      }

      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return filtered;
  }, [
    combinedTransactions,
    searchTerm,
    sortField,
    sortDirection,
    filters.startDate,
    filters.endDate,
    filters.type,
    filters.categories,
    filters.source,
    filters.minAmount,
    filters.maxAmount,
  ]);

  const filteredTotals = useMemo(() => {
    const receitas = filteredTransactions
      .filter((transaction) => isReceitaType(transaction.type))
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);

    const despesas = filteredTransactions
      .filter((transaction) => isDespesaType(transaction.type))
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);

    const maiorGasto = filteredTransactions
      .filter((transaction) => isDespesaType(transaction.type))
      .reduce((max, transaction) => Math.max(max, Math.abs(transaction.amount)), 0);
    return {
      receitas,
      despesas,
      saldo: receitas - despesas,
      maiorGasto,
    };
  }, [filteredTransactions]);

  useEffect(() => { setPage(0); }, [searchTerm, filters.type, filters.startDate, filters.endDate, selectedMonth, sortField, sortDirection]);

  const handleSearch = () => {
    setFilters({ ...filters, search: searchTerm });
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const handleDelete = (id: string) => {
    if (confirm('Tem certeza que deseja excluir esta transação?')) {
      deleteTransaction(id);
      onTransactionDeleted(id);
    }
  };

  const handleEdit = (transaction: Transaction) => {
    setTransactionToEdit(transaction);
    setEditModalOpen(true);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    }).format(value);
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), 'dd/MM/yyyy', { locale: ptBR });
  };

  const getCategoryInfo = (categoryId: string) => {
    return categories.find(cat => cat.id === categoryId);
  };

  const clearFilters = () => {
    setFilters({});
    setSearchTerm('');
    setSelectedMonth('all');
  };

  const getTransactionColor = (type: string) => {
    if (type === 'receita' || type === 'CREDIT') return 'text-green-600';
    if (type === 'despesa' || type === 'DEBIT') return 'text-red-600';
    return 'text-muted-foreground';
  };

  const getSourceBadge = (source: string) => {
    if (source === 'pierre') return <Badge variant="outline" className="bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:bg-purple-500/10 dark:text-purple-200 border-purple-200 dark:border-purple-400/40">Pierre</Badge>;
    if (source === 'import') return <Badge variant="outline">Importado</Badge>;
    return null;
  };

  const getStatusBadge = (status?: string) => {
    if (status === 'PENDING') return <Badge variant="secondary">Pendente</Badge>;
    if (status === 'POSTED') return <Badge variant="default">Finalizado</Badge>;
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Pierre Error Alert */}
      {pierreError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {pierreError}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPierreError(null)}
              className="ml-2"
            >
              Descartar
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {pierreConfigured === false && showPierreTransactions && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            O Pierre ainda não está conectado nesta publicação. A lista mostra só transações manuais e importadas.
          </AlertDescription>
        </Alert>
      )}

      {/* Barra de Busca e Filtros */}
      {showFilters && (
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle>Filtros e Busca</CardTitle>
                <CardDescription>
                  Encontre e organize suas transações
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowFilterPanel(!showFilterPanel)}
                className="w-full sm:w-auto"
              >
                <Filter className="h-4 w-4 mr-2" />
                <span className="hidden sm:inline">Filtros Avançados</span>
                <span className="sm:hidden">Filtros</span>
                <ChevronDown className={cn(
                  "h-4 w-4 ml-2 transition-transform",
                  showFilterPanel && "rotate-180"
                )} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Busca */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground/70" />
                <Input
                  placeholder="Buscar por descrição, categoria..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="pl-10"
                />
              </div>
              <Button onClick={handleSearch} className="w-full sm:w-auto">
                Buscar
              </Button>
            </div>

            {/* Filtros rápidos em pílulas */}
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtro rápido por tipo">
              {([
                { label: 'Todas', value: undefined },
                { label: 'Receitas', value: 'receita' as TransactionType },
                { label: 'Despesas', value: 'despesa' as TransactionType },
              ]).map((option) => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => setFilters({ ...filters, type: option.value })}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                    filters.type === option.value
                      ? 'bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/40 dark:text-emerald-300'
                      : 'bg-muted/70 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {option.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowPierreTransactions(!showPierreTransactions)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                  showPierreTransactions
                    ? 'bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/40 dark:text-emerald-300'
                    : 'bg-muted/70 text-muted-foreground hover:text-foreground',
                )}
              >
                Pierre
              </button>
            </div>

            {/* Filtro Rápido por Mês */}
            <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
              <Label className="text-sm font-medium text-muted-foreground min-w-fit">Filtrar por mês:</Label>
              <div className="flex-1 flex gap-2">
                <Select value={selectedMonth} onValueChange={handleMonthFilter}>
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue placeholder="Todos os meses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os meses</SelectItem>
                    {availableMonths.map((month) => (
                      <SelectItem key={month.key} value={month.key}>
                        {month.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedMonth && selectedMonth !== 'all' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleMonthFilter('all')}
                    className="px-3"
                  >
                    Limpar
                  </Button>
                )}
              </div>
            </div>

            {/* Filtros Avançados */}
            {showFilterPanel && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t">
                {/* Tipo */}
                <div className="space-y-2">
                  <Label>Tipo</Label>
                  <Select
                    value={filters.type || 'all'}
                    onValueChange={(value) => 
                      setFilters({ 
                        ...filters, 
                        type: value === 'all' ? undefined : value as TransactionType 
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      <SelectItem value="receita">Receitas</SelectItem>
                      <SelectItem value="despesa">Despesas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Categoria */}
                <div className="space-y-2">
                  <Label>Categoria</Label>
                  <Select
                    value={filters.categories?.[0] || 'all'}
                    onValueChange={(value) => 
                      setFilters({ 
                        ...filters, 
                        categories: value === 'all' ? undefined : [value] 
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          <span className="inline-flex items-center gap-1.5"><Icon name={category.icon} size={14} /> {category.name}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Data Início */}
                <div className="space-y-2">
                  <Label>Data Início</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left">
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {filters.startDate ? 
                          format(new Date(filters.startDate), 'dd/MM/yyyy', { locale: ptBR }) : 
                          'Selecionar'
                        }
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={filters.startDate ? new Date(filters.startDate) : undefined}
                        onSelect={(date) => 
                          setFilters({ 
                            ...filters, 
                            startDate: date ? date.toISOString().split('T')[0] : undefined 
                          })
                        }
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Data Fim */}
                <div className="space-y-2">
                  <Label>Data Fim</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left">
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {filters.endDate ? 
                          format(new Date(filters.endDate), 'dd/MM/yyyy', { locale: ptBR }) : 
                          'Selecionar'
                        }
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={filters.endDate ? new Date(filters.endDate) : undefined}
                        onSelect={(date) => 
                          setFilters({ 
                            ...filters, 
                            endDate: date ? date.toISOString().split('T')[0] : undefined 
                          })
                        }
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            )}

            {/* Botões de Ação */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <Button variant="outline" onClick={clearFilters} className="w-full sm:w-auto">
                Limpar Filtros
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPierreTransactions(!showPierreTransactions)}
              >
                {showPierreTransactions ? <Check className="h-4 w-4" /> : null} Incluir Pierre
              </Button>
              {pierreLoading && (
                <Button variant="outline" disabled>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Carregando Pierre...
                </Button>
              )}
              <ExportModal
                open={exportModalOpen}
                onOpenChange={setExportModalOpen}
              >
                <Button variant="outline" className="w-full sm:w-auto">
                  <Download className="h-4 w-4 mr-2" />
                  <span className="hidden sm:inline">Exportar Lista</span>
                  <span className="sm:hidden">Exportar</span>
                </Button>
              </ExportModal>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Totais das transações filtradas */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total de Receitas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-green-600" />
              <span className="break-all text-lg font-bold text-emerald-600 dark:text-emerald-400 sm:text-2xl">
                {formatCurrency(filteredTotals.receitas)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total de Despesas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-red-600" />
              <span className="break-all text-lg font-bold text-red-600 dark:text-red-400 sm:text-2xl">
                {formatCurrency(filteredTotals.despesas)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Maior Gasto</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <TrendingDown className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span className="break-all text-xl font-bold sm:text-2xl">
                {formatCurrency(filteredTotals.maiorGasto)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Saldo do Período</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Wallet className={`h-4 w-4 ${filteredTotals.saldo >= 0 ? 'text-green-600' : 'text-red-600'}`} />
              <span className={`break-all text-lg font-bold sm:text-2xl ${filteredTotals.saldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatCurrency(filteredTotals.saldo)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Lista de Transações */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Transações</CardTitle>
              <CardDescription>
                {filteredTransactions.length} transação(ões) encontrada(s)
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Select value={`${sortField}-${sortDirection}`} onValueChange={(value) => {
                const [field, direction] = value.split('-') as [SortField, SortDirection];
                setSortField(field);
                setSortDirection(direction);
              }}>
                <SelectTrigger className="w-full sm:w-40">
                  <ArrowUpDown className="h-4 w-4 mr-2" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date-desc">Data (Recente)</SelectItem>
                  <SelectItem value="date-asc">Data (Antiga)</SelectItem>
                  <SelectItem value="amount-desc">Valor (Maior)</SelectItem>
                  <SelectItem value="amount-asc">Valor (Menor)</SelectItem>
                  <SelectItem value="category-asc">Categoria (A-Z)</SelectItem>
                  <SelectItem value="description-asc">Descrição (A-Z)</SelectItem>
                  <SelectItem value="source-asc">Origem (A-Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {pierreLoading && filteredTransactions.length === 0 ? (
            <CardSkeleton lines={5} />
          ) : filteredTransactions.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground/80">
              <Search className="h-12 w-12 mx-auto mb-4 text-muted-foreground/40" />
              <p className="text-lg">Nenhuma transação encontrada</p>
              <p className="text-sm">Tente ajustar os filtros ou adicionar novas transações</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
                Limpar filtros
              </Button>
            </div>
          ) : (
            <div className="space-y-5">
              {groupByDay(
                filteredTransactions
                  .slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
                  .map((t) => ({ ...t, isIncome: isReceitaType(t.type) })),
              ).map((group) => (
                <div key={group.key}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <SectionTitle>{format(group.date, "EEEE, dd 'de' MMMM", { locale: ptBR })}</SectionTitle>
                    <span className="shrink-0 text-xs font-medium">
                      {group.expenseTotal > 0 && <span className="text-red-600 dark:text-red-400">-{formatCurrency(group.expenseTotal)}</span>}
                      {group.incomeTotal > 0 && <span className="ml-2 text-emerald-600 dark:text-emerald-400">+{formatCurrency(group.incomeTotal)}</span>}
                    </span>
                  </div>
                  <div className="divide-y divide-border/50">
                    {group.items.map((transaction) => {
                      const category = transaction.source === 'pierre' ? null : getCategoryInfo(transaction.category);
                      const isRegular = transaction.source === 'manual' || transaction.source === 'import';
                      return (
                        <div key={transaction.id} className="flex items-center gap-3 py-3">
                          <EntityAvatar name={category?.name || transaction.categoryName || transaction.description} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{transaction.description}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {category?.name || transaction.categoryName || transaction.category || 'Sem categoria'}
                              {transaction.account_name ? ` · ${transaction.account_name}` : ''}
                              {transaction.source === 'pierre' ? ' · Pierre' : transaction.source === 'import' ? ' · Importado' : ''}
                              {transaction.status === 'PENDING' ? ' · Pendente' : ''}
                            </p>
                          </div>
                          <span className={cn('shrink-0 text-sm font-semibold', getTransactionColor(transaction.type))}>
                            {isReceitaType(transaction.type) ? '+' : '-'}{formatCurrency(Math.abs(transaction.amount))}
                          </span>
                          {isRegular && (
                            <div className="flex shrink-0 gap-0.5">
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Editar transação" onClick={() => handleEdit(transaction as unknown as Transaction)}>
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Excluir transação" onClick={() => handleDelete(transaction.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
                <p className="text-xs text-muted-foreground">
                  Mostrando {filteredTransactions.length === 0 ? 0 : page * PAGE_SIZE + 1}–{Math.min(filteredTransactions.length, page * PAGE_SIZE + PAGE_SIZE)} de {filteredTransactions.length}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
                  <Button variant="outline" size="sm" disabled={(page + 1) * PAGE_SIZE >= filteredTransactions.length} onClick={() => setPage(page + 1)}>Próxima</Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Edição */}
      <TransactionModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        transactionToEdit={transactionToEdit}
      />
    </div>
  );
}
