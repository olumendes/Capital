import { useEffect, useState } from 'react';
import { format, subMonths } from 'date-fns';
import type { PierreAccount, PierreTransaction, PierreTransactionsResponse } from '@shared/pierre-types';

export interface PierreOverviewData {
  loading: boolean;
  /** false quando a chave do Pierre não está configurada no servidor. */
  pierreConfigured: boolean | null;
  transactions: PierreTransaction[];
  accounts: PierreAccount[];
  installmentsPayload: unknown;
  billsPayload: unknown;
}

const EMPTY: PierreOverviewData = {
  loading: true,
  pierreConfigured: null,
  transactions: [],
  accounts: [],
  installmentsPayload: null,
  billsPayload: null,
};

// Cache de módulo: vários cards da visão geral compartilham uma única carga.
let cache: PierreOverviewData | null = null;
let inflight: Promise<PierreOverviewData> | null = null;

async function fetchJson(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function load(): Promise<PierreOverviewData> {
  if (cache && !cache.loading) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = (async () => {
    const now = new Date();
    const params = new URLSearchParams({
      startDate: format(subMonths(now, 6), 'yyyy-MM-dd'),
      endDate: format(now, 'yyyy-MM-dd'),
      format: 'raw',
      includeStatus: 'POSTED',
    });
    const [txResult, accountsResult, installmentsResult, billsResult] = await Promise.allSettled([
      fetchJson(`/api/pierre/transactions?${params.toString()}`) as Promise<PierreTransactionsResponse & { configured?: boolean }>,
      fetchJson('/api/pierre/accounts'),
      fetchJson('/api/pierre/installments'),
      fetchJson('/api/pierre/bills'),
    ]);
    const txPayload = txResult.status === 'fulfilled' ? txResult.value : null;
    const accountsPayload = accountsResult.status === 'fulfilled' ? accountsResult.value : null;
    const accounts = Array.isArray(accountsPayload?.data)
      ? accountsPayload.data
      : Array.isArray(accountsPayload)
        ? accountsPayload
        : [];
    cache = {
      loading: false,
      pierreConfigured: txPayload ? txPayload.configured !== false : false,
      transactions: txPayload && Array.isArray(txPayload.data) ? txPayload.data : [],
      accounts,
      installmentsPayload: installmentsResult.status === 'fulfilled' ? installmentsResult.value : null,
      billsPayload: billsResult.status === 'fulfilled' ? billsResult.value : null,
    };
    inflight = null;
    return cache;
  })();
  return inflight;
}

export function usePierreOverviewData(): PierreOverviewData {
  const [data, setData] = useState<PierreOverviewData>(cache && !cache.loading ? cache : EMPTY);
  useEffect(() => {
    let cancelled = false;
    load().then((result) => {
      if (!cancelled) setData(result);
    });
    return () => { cancelled = true; };
  }, []);
  return data;
}
