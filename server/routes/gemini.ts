import { CloudflareEnv } from '@shared/database-types';

interface FinancialSummaryPayload {
  monthlyData?: Array<{ month: string; receitas: number; despesas: number; saldo: number }>;
  weeklyData?: Array<{ week: string; receitas: number; despesas: number }>;
  categories?: Array<{ name: string; total: number; type: string }>;
  currentMonth?: { receitas: number; despesas: number; saldo: number };
  totalTransactions?: number;
}

interface GeminiChatRequest {
  question: string;
  financialSummary: FinancialSummaryPayload;
}

function buildCompactContext(summary: FinancialSummaryPayload): string {
  const lines: string[] = [];

  if (summary.currentMonth) {
    const m = summary.currentMonth;
    lines.push(`Mês atual: receitas R$${m.receitas.toFixed(2)}, despesas R$${m.despesas.toFixed(2)}, saldo R$${m.saldo.toFixed(2)}`);
  }

  if (summary.monthlyData && summary.monthlyData.length > 0) {
    lines.push('\nHistórico mensal:');
    summary.monthlyData.forEach(m => {
      lines.push(`  ${m.month}: receitas R$${m.receitas.toFixed(2)}, despesas R$${m.despesas.toFixed(2)}, saldo R$${m.saldo.toFixed(2)}`);
    });
  }

  if (summary.weeklyData && summary.weeklyData.length > 0) {
    lines.push('\nHistórico semanal:');
    summary.weeklyData.forEach(w => {
      lines.push(`  ${w.week}: receitas R$${w.receitas.toFixed(2)}, despesas R$${w.despesas.toFixed(2)}`);
    });
  }

  if (summary.categories && summary.categories.length > 0) {
    const despesas = summary.categories.filter(c => c.type === 'despesa').slice(0, 10);
    if (despesas.length > 0) {
      lines.push('\nMaiores categorias de despesa:');
      despesas.forEach(c => {
        lines.push(`  ${c.name}: R$${c.total.toFixed(2)}`);
      });
    }
  }

  if (summary.totalTransactions !== undefined) {
    lines.push(`\nTotal de transações registradas: ${summary.totalTransactions}`);
  }

  return lines.join('\n');
}

export async function handleGeminiChat(request: Request, env: CloudflareEnv): Promise<Response> {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ success: false, error: 'Método não permitido' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ success: false, error: 'API Gemini não configurada' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: GeminiChatRequest;
  try {
    body = await request.json() as GeminiChatRequest;
  } catch {
    return new Response(JSON.stringify({ success: false, error: 'Corpo da requisição inválido' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!body.question || typeof body.question !== 'string') {
    return new Response(JSON.stringify({ success: false, error: 'Pergunta é obrigatória' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const context = buildCompactContext(body.financialSummary || {});

  const systemInstruction = `Você é um assistente financeiro pessoal brasileiro. Responda sempre em português, de forma direta e objetiva. Use dados numéricos quando possível. Seja conciso — máximo 3 parágrafos.`;

  const userPrompt = context
    ? `Dados financeiros do usuário:\n${context}\n\nPergunta: ${body.question}`
    : body.question;

  const geminiPayload = {
    system_instruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      maxOutputTokens: 1024,
    },
  };

  const model = (env as any).GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  try {
    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(geminiPayload),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error('[gemini] API error:', geminiRes.status, errText);
      return new Response(JSON.stringify({ success: false, error: `Erro na API Gemini (${geminiRes.status})` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const geminiData = await geminiRes.json() as any;
    const text: string = (geminiData?.candidates?.[0]?.content?.parts ?? []).map((part: any) => part?.text ?? '').join('').trim() || 'Sem resposta da IA.';

    return new Response(JSON.stringify({ success: true, answer: text }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[gemini] fetch error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erro ao conectar à API Gemini' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
