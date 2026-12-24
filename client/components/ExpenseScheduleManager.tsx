import { useEffect, useMemo, useState } from 'react';
import { useFinancial } from '../contexts/FinancialContext';
import { apiService } from '../services/apiService';
import { calculateNextDueDate, getOccurrencesForMonth } from '../lib/expense-schedules';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Textarea } from './ui/textarea';
import { Switch } from './ui/switch';
import { CalendarClock, ChevronLeft, ChevronRight, PlusCircle, Trash2, ChevronDown, ChevronUp, Clock, Settings2 } from 'lucide-react';

// ─── Work-time helpers ────────────────────────────────────────────────────────
function calcWorkTime(amount: number, monthlyIncome: number, hoursPerDay: number, workDaysPerMonth: number = 22) {
  if (!monthlyIncome || monthlyIncome <= 0) return null;
  
  const totalMonthSeconds = hoursPerDay * workDaysPerMonth * 3600;
  const secondsPerReal = totalMonthSeconds / monthlyIncome;
  const totalSeconds = amount * secondsPerReal;

  if (totalSeconds < 60) {
    return `${Math.round(totalSeconds)}s`;
  } else if (totalSeconds < 3600) {
    const m = Math.floor(totalSeconds / 60);
    const s = Math.round(totalSeconds % 60);
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  } else if (totalSeconds < 86400) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.round((totalSeconds % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  } else {
    const d = Math.floor(totalSeconds / 86400);
    const h = Math.round((totalSeconds % 86400) / 3600);
    return h > 0 ? `${d}d ${h}h` : `${d}d`;
  }
}

const WORK_CONFIG_KEY = 'capital_work_config';
const SCHEDULES_KEY = 'capital_expense_schedules';
function loadCachedSchedules(): ExpenseScheduleItem[] { try { const raw=localStorage.getItem(SCHEDULES_KEY); const parsed=raw?JSON.parse(raw):[]; return Array.isArray(parsed)?parsed:[]; } catch { return []; } }
function cacheSchedules(items: ExpenseScheduleItem[]) { try{localStorage.setItem(SCHEDULES_KEY,JSON.stringify(items));}catch{} }
function loadWorkConfig() {
  try {
    const raw = localStorage.getItem(WORK_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { 
        income: parsed.income || 0, 
        hoursPerDay: parsed.hoursPerDay || 8,
        workDaysPerMonth: parsed.workDaysPerMonth || 22
      };
    }
  } catch { /* ignore */ }
  return { income: 0, hoursPerDay: 8, workDaysPerMonth: 22 };
}

interface ExpenseScheduleItem {
  id: string;
  title: string;
  amount: number;
  category_id?: string;
  type: 'receita' | 'despesa';
  frequency: 'none' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';
  next_due_date: string;
  description?: string;
  is_active: boolean;
  source?: 'schedule' | 'pierre';
}

const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const defaultForm = {
  title: '',
  amount: '',
  category_id: '',
  type: 'despesa' as ExpenseScheduleItem['type'],
  frequency: 'none' as ExpenseScheduleItem['frequency'],
  next_due_date: new Date().toISOString().slice(0, 10),
  description: '',
  is_active: true,
};

export default function ExpenseScheduleManager() {
  const [items, setItems] = useState<ExpenseScheduleItem[]>(loadCachedSchedules);
  const [form, setForm] = useState(defaultForm);
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [viewDate, setViewDate] = useState(new Date());
  const [showForm, setShowForm] = useState(false);
  const [pierreItems, setPierreItems] = useState<ExpenseScheduleItem[]>([]);
  const { loadTransactions } = useFinancial();

  // Work-time config
  const [showWorkConfig, setShowWorkConfig] = useState(false);
  const [workConfig, setWorkConfig] = useState(loadWorkConfig);
  const [workIncomeInput, setWorkIncomeInput] = useState(workConfig.income > 0 ? String(workConfig.income) : '');
  const [workHoursInput, setWorkHoursInput] = useState(String(workConfig.hoursPerDay));
  const [workDaysInput, setWorkDaysInput] = useState(String(workConfig.workDaysPerMonth));

  const saveWorkConfig = () => {
    const cfg = { 
      income: parseFloat(workIncomeInput) || 0, 
      hoursPerDay: parseFloat(workHoursInput) || 8,
      workDaysPerMonth: parseInt(workDaysInput) || 22
    };
    setWorkConfig(cfg);
    localStorage.setItem(WORK_CONFIG_KEY, JSON.stringify(cfg));
    setShowWorkConfig(false);
  };

  const loadSchedules = async () => {
    try {
      setLoading(true);
      const data = await apiService.getExpenseSchedules();
      const apiItems = Array.isArray(data) ? data : [];
      const cached = loadCachedSchedules();
      const map = new Map(cached.map(i=>[i.id,i]));
      apiItems.forEach((i:any)=>map.set(i.id,i));
      const merged = Array.from(map.values());
      setItems(merged); cacheSchedules(merged);
    } catch (error) {
      console.error('Erro ao carregar agenda:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadPierreTransactions = async () => {
    try {
      // Busca 6 meses para trás e 6 meses para frente para cobrir qualquer mês visualizado
      const startDate = new Date();
      startDate.setMonth(startDate.getMonth() - 6);
      const endDate = new Date();
      endDate.setMonth(endDate.getMonth() + 6);

      const params = new URLSearchParams({
        startDate: startDate.toISOString().slice(0, 10),
        endDate: endDate.toISOString().slice(0, 10),
        format: 'raw',
      });

      const response = await fetch(`/api/pierre/transactions?${params.toString()}`);
      if (!response.ok) {
        console.warn('[Agenda] Pierre API respondeu com erro:', response.status);
        return;
      }

      const data = await response.json();
      console.log('[Agenda] Pierre API response:', { success: data?.success, count: data?.data?.length });

      if (data?.success) {
        const mapped: ExpenseScheduleItem[] = (data.data || []).map((transaction: any) => {
          // Normaliza data: aceita tanto "2026-07-01" quanto "2026-07-01T18:30:00Z"
          const rawDate: string = transaction.date || transaction.created_at || '';
          const normalizedDate = rawDate.length >= 10 ? rawDate.slice(0, 10) : rawDate;

          // Normaliza tipo: aceita CREDIT/DEBIT (maiúsc) e receita/despesa (minúsc)
          const rawType: string = (transaction.type || '').toString().toUpperCase();
          const type: 'receita' | 'despesa' = rawType === 'CREDIT' ? 'receita' : 'despesa';

          return {
            id: `pierre-${transaction.id}`,
            title: transaction.description || transaction.name || 'Transação Pierre',
            amount: Math.abs(Number(transaction.amount || 0)),
            type,
            frequency: 'none' as const,
            next_due_date: normalizedDate,
            description: `${transaction.account_name || transaction.bank || 'Pierre'} • ${transaction.category || transaction.categoryName || 'Sem categoria'}`,
            is_active: true,
            source: 'pierre' as const,
          };
        });
        console.log('[Agenda] Pierre items mapeados:', mapped.length, 'primeiro:', mapped[0]);
        setPierreItems(mapped);
      }
    } catch (error) {
      console.error('Erro ao carregar transações do Pierre para a agenda:', error);
    }
  };

  useEffect(() => {
    loadSchedules();
    loadPierreTransactions();
  }, []);

  const monthLabel = useMemo(() => {
    return viewDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }, [viewDate]);

  const daysInMonth = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startOffset = firstDay.getDay();
    const totalDays = lastDay.getDate();
    const cells: Array<{ date: Date; isCurrentMonth: boolean }> = [];

    for (let index = 0; index < startOffset; index += 1) {
      cells.push({ date: new Date(year, month, index - startOffset + 1), isCurrentMonth: false });
    }

    for (let day = 1; day <= totalDays; day += 1) {
      cells.push({ date: new Date(year, month, day), isCurrentMonth: true });
    }

    while (cells.length % 7 !== 0) {
      const nextDay = cells.length - totalDays - startOffset + 1;
      cells.push({ date: new Date(year, month + 1, nextDay), isCurrentMonth: false });
    }

    return cells;
  }, [viewDate]);

  const monthStart = useMemo(() => new Date(viewDate.getFullYear(), viewDate.getMonth(), 1), [viewDate]);
  const monthEnd = useMemo(() => new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0, 23, 59, 59), [viewDate]);

  const combinedItems = useMemo(() => [...items, ...pierreItems], [items, pierreItems]);

  const occurrencesByDate = useMemo(() => {
    const map: Record<string, ExpenseScheduleItem[]> = {};

    combinedItems.forEach((item) => {
      const dates = getOccurrencesForMonth(item.next_due_date, item.frequency, monthStart, monthEnd);
      dates.forEach((date) => {
        if (!map[date]) {
          map[date] = [];
        }
        map[date].push(item);
      });
    });

    return map;
  }, [combinedItems, monthStart, monthEnd]);

  const selectedDayItems = useMemo(() => {
    return occurrencesByDate[selectedDate] || [];
  }, [occurrencesByDate, selectedDate]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.title || !form.amount || !form.next_due_date) return;

    const localItem: ExpenseScheduleItem = { id: crypto.randomUUID(), title: form.title, amount: Number(form.amount), category_id: form.category_id || undefined, type: form.type, frequency: form.frequency, next_due_date: form.next_due_date, description: form.description || undefined, is_active: form.is_active };
    try {
      await apiService.createExpenseSchedule({
        title: form.title,
        amount: Number(form.amount),
        category_id: form.category_id || undefined,
        type: form.type,
        frequency: form.frequency,
        next_due_date: form.next_due_date,
        description: form.description || undefined,
        is_active: form.is_active,
      });
      setForm(defaultForm);
      setSelectedDate(form.next_due_date);
      await loadSchedules();
      await loadTransactions();
    } catch (error) {
      console.warn('API indisponível; salvando agenda neste aparelho:', error);
      setItems(current=>{ const next=[...current,localItem]; cacheSchedules(next); return next; });
      setForm(defaultForm); setSelectedDate(localItem.next_due_date);
    }
  };

  const handleDelete = async (item: ExpenseScheduleItem) => {
    if (item.source === 'pierre') {
      setPierreItems((current) => current.filter((currentItem) => currentItem.id !== item.id));
      return;
    }

    setItems(current=>{ const next=current.filter(i=>i.id!==item.id); cacheSchedules(next); return next; });
    try { await apiService.deleteExpenseSchedule(item.id); } catch (error) { console.warn('Removido localmente; API indisponível:', error); }
  };

  const handleAdvance = async (schedule: ExpenseScheduleItem) => {
    const nextDate = calculateNextDueDate(schedule.next_due_date, schedule.frequency);
    setItems(current=>{ const next=current.map(i=>i.id===schedule.id?{...i,next_due_date:nextDate}:i); cacheSchedules(next); return next; });
    try { await apiService.updateExpenseSchedule({ id: schedule.id, next_due_date: nextDate }); } catch (error) { console.warn('Avançado localmente; API indisponível:', error); }
  };

  const goToToday = () => {
    const today = new Date();
    setViewDate(today);
    setSelectedDate(today.toISOString().slice(0, 10));
  };

  const changeMonth = (direction: -1 | 1) => {
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + direction, 1));
  };

  return (
    <div className="min-w-0 space-y-4 pb-24 sm:space-y-6 sm:pb-0">
      <Card>
        <CardHeader className="px-4 pb-2 pt-4 sm:p-6 sm:pb-2">
          <CardTitle className="flex items-center gap-2 text-xl sm:text-2xl">
            <CalendarClock className="h-5 w-5" /> Agenda financeira
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-3 pb-4 sm:p-6 sm:pt-0">
          <div className="rounded-lg border p-2.5 sm:p-4">
            <button type="button" onClick={() => setShowForm((value) => !value)} className="flex w-full items-center justify-between rounded-lg bg-muted/30 px-3 py-3 text-left">
              <span className="font-medium">Adicionar novo item na agenda</span>
              {showForm ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showForm ? (
              <form onSubmit={handleSubmit} className="mt-3 space-y-4 rounded-lg border p-3 sm:mt-4 sm:p-4">
                <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Descrição</Label>
                <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Ex.: Salário, aluguel, freelancer" />
              </div>
              <div className="space-y-2">
                <Label>Valor</Label>
                <Input type="number" min="0" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder="0,00" />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={form.type} onValueChange={(value) => setForm({ ...form, type: value as ExpenseScheduleItem['type'] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="receita">Receita</SelectItem>
                    <SelectItem value="despesa">Despesa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Recorrência</Label>
                <Select value={form.frequency} onValueChange={(value) => setForm({ ...form, frequency: value as ExpenseScheduleItem['frequency'] })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Uma vez</SelectItem>
                    <SelectItem value="weekly">Semanal</SelectItem>
                    <SelectItem value="biweekly">Quinzenal</SelectItem>
                    <SelectItem value="monthly">Mensal</SelectItem>
                    <SelectItem value="yearly">Anual</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Data</Label>
                <Input type="date" className="block w-full min-w-0" value={form.next_due_date} onChange={(event) => setForm({ ...form, next_due_date: event.target.value })} />
              </div>
            </div>
                <div className="space-y-2">
                  <Label>Observação</Label>
                  <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Detalhes adicionais" />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">Ativo</p>
                    <p className="text-xs text-muted-foreground">Inclui na agenda</p>
                  </div>
                  <Switch checked={form.is_active} onCheckedChange={(value) => setForm({ ...form, is_active: value })} />
                </div>
                <Button type="submit" className="w-full gap-2 sm:w-auto"><PlusCircle className="h-4 w-4" />Adicionar na agenda</Button>
              </form>
            ) : null}
          </div>

          <div className="grid min-w-0 gap-4 xl:grid-cols-[1.6fr_0.9fr]">

            <div className="min-w-0 overflow-hidden rounded-xl border">
              <div className="flex items-center justify-between gap-1 border-b px-1.5 py-2 sm:px-4 sm:py-3">
                <div className="flex min-w-0 items-center gap-0.5 sm:gap-2">
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Mês anterior" onClick={() => changeMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
                  <h3 className="truncate whitespace-nowrap text-base font-semibold capitalize sm:text-lg">{monthLabel}</h3>
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Próximo mês" onClick={() => changeMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
                </div>
                <Button variant="outline" className="h-9 shrink-0 px-3" onClick={goToToday}>Hoje</Button>
              </div>
              <div className="grid grid-cols-7 gap-1 p-1.5 sm:gap-2 sm:p-3">
                {dayNames.map((day) => (
                  <div key={day} className="py-0.5 text-center text-[11px] font-semibold text-muted-foreground sm:text-sm">{day}</div>
                ))}
                {daysInMonth.map((cell, index) => {
                  const dateKey = cell.date.toISOString().slice(0, 10);
                  const dayItems = occurrencesByDate[dateKey] || [];
                  const isSelected = selectedDate === dateKey;
                  return (
                    <button
                      key={`${dateKey}-${index}`}
                      type="button"
                      onClick={() => setSelectedDate(dateKey)}
                      className={`min-h-[54px] min-w-0 overflow-hidden rounded-lg border p-1 text-left transition sm:min-h-[110px] sm:p-2 ${!cell.isCurrentMonth ? 'bg-muted/40 text-muted-foreground' : 'bg-background'} ${isSelected ? 'border-primary ring-2 ring-primary/20' : 'hover:border-primary/40'}`}
                    >
                      <div className="mb-1 text-center text-xs font-semibold sm:mb-2 sm:text-left sm:text-sm">{cell.date.getDate()}</div>
                      {dayItems.length > 0 ? (
                        <div className="flex flex-wrap items-center justify-center gap-1 sm:hidden" aria-label={`${dayItems.length} item(ns)`}>
                          {dayItems.slice(0, 3).map((item) => (
                            <span key={item.id} className={`h-1.5 w-1.5 rounded-full ${item.type === 'receita' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                          ))}
                          {dayItems.length > 3 ? <span className="text-[10px] leading-none text-muted-foreground">+{dayItems.length - 3}</span> : null}
                        </div>
                      ) : null}
                      <div className="hidden space-y-1 sm:block">
                        {dayItems.slice(0, 3).map((item) => {
                          const workTime = item.type === 'despesa' ? calcWorkTime(item.amount, workConfig.income, workConfig.hoursPerDay, workConfig.workDaysPerMonth) : null;
                          return (
                            <div key={item.id} className={`rounded px-1.5 py-1 text-[11px] ${item.type === 'receita' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}`}>
                              <div className="truncate font-medium">{item.title}</div>
                              <div className="truncate">R$ {item.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                              {workTime && <div className="truncate opacity-75">{workTime} de trabalho</div>}
                            </div>
                          );
                        })}
                        {dayItems.length > 3 ? <div className="text-[11px] text-muted-foreground">+{dayItems.length - 3} mais</div> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="min-w-0 rounded-xl border bg-background p-3 space-y-3 sm:p-4">
              {/* Work-time config panel */}
              <div className="rounded-lg border bg-muted/20 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowWorkConfig(v => !v)}
                  className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  <span className="flex items-center gap-1.5"><Settings2 className="h-3.5 w-3.5" /> Configurar tempo de trabalho</span>
                  {showWorkConfig ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
                {showWorkConfig && (
                  <div className="border-t px-3 py-3 space-y-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Renda mensal líquida (R$)</Label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="Ex: 5000"
                        value={workIncomeInput}
                        onChange={e => setWorkIncomeInput(e.target.value)}
                        className="h-8 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Horas trabalhadas por dia</Label>
                      <Input
                        type="number"
                        min="1"
                        max="24"
                        step="0.5"
                        placeholder="Ex: 8"
                        value={workHoursInput}
                        onChange={e => setWorkHoursInput(e.target.value)}
                        className="h-8 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Dias úteis no mês</Label>
                      <Input
                        type="number"
                        min="1"
                        max="31"
                        placeholder="Ex: 22"
                        value={workDaysInput}
                        onChange={e => setWorkDaysInput(e.target.value)}
                        className="h-8 text-sm"
                      />
                    </div>
                    <Button size="sm" onClick={saveWorkConfig} className="w-full">Salvar</Button>
                  </div>
                )}
              </div>

              <h3 className="text-base font-semibold sm:text-lg">{new Date(selectedDate).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
              <p className="text-sm text-muted-foreground">{selectedDayItems.length === 0 ? 'Sem itens para este dia.' : 'Itens da agenda'}</p>

              {/* Daily total + work-time summary */}
              {selectedDayItems.length > 0 && (() => {
                const totalDespesas = selectedDayItems.filter(i => i.type === 'despesa').reduce((s, i) => s + i.amount, 0);
                const totalReceitas = selectedDayItems.filter(i => i.type === 'receita').reduce((s, i) => s + i.amount, 0);
                const workTimeDay = totalDespesas > 0 ? calcWorkTime(totalDespesas, workConfig.income, workConfig.hoursPerDay, workConfig.workDaysPerMonth) : null;
                return (
                  <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Total despesas</span>
                      <span className="font-semibold text-rose-600">R$ {totalDespesas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    </div>
                    {totalReceitas > 0 && (
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Total receitas</span>
                        <span className="font-semibold text-emerald-600">R$ {totalReceitas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    {workTimeDay && (
                      <div className="mt-2 flex items-center gap-2 rounded-lg bg-amber-100 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5">
                        <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">Equivale a {workTimeDay}</span>
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="space-y-3">
                {selectedDayItems.length === 0 ? (
                  <p className="rounded-lg border p-3 text-sm text-muted-foreground">Nenhum registro para esta data.</p>
                ) : selectedDayItems.map((item) => {
                  const workTime = item.type === 'despesa' ? calcWorkTime(item.amount, workConfig.income, workConfig.hoursPerDay, workConfig.workDaysPerMonth) : null;
                  return (
                    <div key={item.id} className="rounded-lg border p-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="break-words font-medium">{item.title}</p>
                          <p className="break-words text-sm text-muted-foreground">{item.description || 'Sem observações'}</p>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className={`font-semibold ${item.type === 'receita' ? 'text-emerald-600' : 'text-rose-600'}`}>
                            R$ {item.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </p>
                          <p className="text-xs text-muted-foreground">{item.frequency === 'none' ? 'Uma vez' : item.frequency}</p>
                        </div>
                      </div>
                      {workTime && (
                        <div className="mt-2 flex items-center gap-1.5 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5">
                          <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span className="text-xs font-medium text-amber-700 dark:text-amber-300">{workTime}</span>
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => handleAdvance(item)}>Avançar</Button>
                        {!item.source || item.source === 'schedule' ? (
                          <Button size="sm" variant="ghost" onClick={() => handleDelete(item)}><Trash2 className="h-4 w-4" /></Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
