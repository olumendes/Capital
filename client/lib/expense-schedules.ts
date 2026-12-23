export type ExpenseScheduleFrequency = 'none' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';

function toDateInputString(date: Date): string {
  const offset = date.getTimezoneOffset();
  const adjusted = new Date(date.getTime() - offset * 60 * 1000);
  return adjusted.toISOString().split('T')[0];
}

function advanceDate(date: Date, frequency: ExpenseScheduleFrequency): Date {
  const next = new Date(date);

  switch (frequency) {
    case 'weekly':
      next.setDate(next.getDate() + 7);
      break;
    case 'biweekly':
      next.setDate(next.getDate() + 14);
      break;
    case 'yearly':
      next.setFullYear(next.getFullYear() + 1);
      break;
    case 'monthly':
    default:
      next.setMonth(next.getMonth() + 1);
      break;
  }

  return next;
}

export function calculateNextDueDate(startDate: string, frequency: ExpenseScheduleFrequency): string {
  const parsed = new Date(`${startDate}T12:00:00`);

  if (Number.isNaN(parsed.getTime()) || frequency === 'none') {
    return startDate;
  }

  return toDateInputString(advanceDate(parsed, frequency));
}

export function getOccurrencesForMonth(
  startDate: string,
  frequency: ExpenseScheduleFrequency,
  monthStart: Date,
  monthEnd: Date
): string[] {
  const parsed = new Date(`${startDate}T12:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return [];
  }

  if (frequency === 'none') {
    const value = toDateInputString(parsed);
    const occurrence = new Date(`${value}T12:00:00`);
    return occurrence >= monthStart && occurrence <= monthEnd ? [value] : [];
  }

  let current = new Date(parsed);

  while (current < monthStart) {
    current = advanceDate(current, frequency);
  }

  const occurrences: string[] = [];

  while (current <= monthEnd) {
    occurrences.push(toDateInputString(current));
    current = advanceDate(current, frequency);
  }

  return occurrences;
}
