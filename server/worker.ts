import { CloudflareEnv } from '@shared/database-types';
import { handleAuth } from './routes/auth';
import { handleAPI } from './routes/api';
import { handleImageUploadRequest } from '../shared/upload-image';
import { fallbackPierreTransactions } from './pierre-fallback-data';

const PIERRE_API_BASE = 'https://www.pierre.finance';

export async function handlePierreAPI(request: Request, env: CloudflareEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const apiKey = env.VITE_PIERRE_API_KEY;

  const fallbackTransactions = fallbackPierreTransactions;

  if (!apiKey) {
    if (path === '/api/pierre/transactions' && request.method === 'GET') {
      const transactions = fallbackTransactions.filter((transaction: any) => {
        const params = new URLSearchParams(url.search);
        const startDate = params.get('startDate');
        const endDate = params.get('endDate');
        const date = transaction.date ? transaction.date.slice(0, 10) : '';
        if (startDate && date < startDate) return false;
        if (endDate && date > endDate) return false;
        return true;
      });

      return new Response(JSON.stringify({
        success: true,
        data: transactions,
        count: transactions.length,
        configured: false,
        source: 'fallback',
        filters: {}
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    return new Response(JSON.stringify({
      success: false,
      error: 'Pierre API key not configured'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    // GET /api/pierre/transactions
    if (path === '/api/pierre/transactions' && request.method === 'GET') {
      const params = new URLSearchParams(url.search);
      const pierreUrl = new URL(`${PIERRE_API_BASE}/tools/api/get-transactions?${params.toString()}`);

      const response = await fetch(pierreUrl.toString(), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        let errorBody: any;

        if (contentType.includes('application/json')) {
          errorBody = await response.json().catch(() => ({}));
        } else {
          errorBody = await response.text();
        }

        console.error('[Pierre] API error:', response.status, response.statusText, errorBody);
        return new Response(JSON.stringify({
          success: false,
          error: 'Failed to fetch transactions',
          details: errorBody
        }), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const data = await response.json();

      return new Response(JSON.stringify({
        success: data.success || true,
        data: data.data || [],
        count: data.count || data.data?.length || 0,
        configured: true,
        source: 'pierre',
        filters: data.filters || {},
        timestamp: data.timestamp || new Date().toISOString()
      }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // GET /api/pierre/accounts
    if (path === '/api/pierre/accounts' && request.method === 'GET') {
      const response = await fetch(`${PIERRE_API_BASE}/tools/api/get-accounts`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        let errorBody: any;

        if (contentType.includes('application/json')) {
          errorBody = await response.json().catch(() => ({}));
        } else {
          errorBody = await response.text();
        }

        return new Response(JSON.stringify({
          error: 'Failed to fetch accounts',
          details: errorBody
        }), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const data = await response.json();
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // GET /api/pierre/balance
    if (path === '/api/pierre/balance' && request.method === 'GET') {
      const response = await fetch(`${PIERRE_API_BASE}/tools/api/get-balance`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        let errorBody: any;

        if (contentType.includes('application/json')) {
          errorBody = await response.json().catch(() => ({}));
        } else {
          errorBody = await response.text();
        }

        return new Response(JSON.stringify({
          success: false,
          error: 'Failed to fetch balance',
          details: errorBody
        }), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const data = await response.json();
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // GET /api/pierre/bills
    if (path === '/api/pierre/bills' && request.method === 'GET') {
      const params = new URLSearchParams(url.search);
      const pierreUrl = new URL(`${PIERRE_API_BASE}/tools/api/get-bills?${params.toString()}`);

      const response = await fetch(pierreUrl.toString(), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        let errorBody: any;

        if (contentType.includes('application/json')) {
          errorBody = await response.json().catch(() => ({}));
        } else {
          errorBody = await response.text();
        }

        return new Response(JSON.stringify({
          error: 'Failed to fetch bills',
          details: errorBody
        }), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const data = await response.json();
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // GET /api/pierre/bill-summary
    if (path === '/api/pierre/bill-summary' && request.method === 'GET') {
      const params = new URLSearchParams(url.search);
      const pierreUrl = new URL(`${PIERRE_API_BASE}/tools/api/get-bill-summary?${params.toString()}`);

      const response = await fetch(pierreUrl.toString(), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        let errorBody: any;

        if (contentType.includes('application/json')) {
          errorBody = await response.json().catch(() => ({}));
        } else {
          errorBody = await response.text();
        }

        return new Response(JSON.stringify({
          error: 'Failed to fetch bill summary',
          details: errorBody
        }), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const data = await response.json();
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // GET /api/pierre/installments
    if (path === '/api/pierre/installments' && request.method === 'GET') {
      const response = await fetch(`${PIERRE_API_BASE}/tools/api/get-installments`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        let errorBody: any;

        if (contentType.includes('application/json')) {
          errorBody = await response.json().catch(() => ({}));
        } else {
          errorBody = await response.text();
        }

        return new Response(JSON.stringify({
          error: 'Failed to fetch installments',
          details: errorBody
        }), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const data = await response.json();
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // GET /api/pierre/expensive-categories
    if (path === '/api/pierre/expensive-categories' && request.method === 'GET') {
      const params = new URLSearchParams(url.search);
      const pierreUrl = new URL(`${PIERRE_API_BASE}/tools/api/get-expensive-categories?${params.toString()}`);

      const response = await fetch(pierreUrl.toString(), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const contentType = response.headers.get('content-type') || '';
        let errorBody: any;

        if (contentType.includes('application/json')) {
          errorBody = await response.json().catch(() => ({}));
        } else {
          errorBody = await response.text();
        }

        return new Response(JSON.stringify({
          success: false,
          error: 'Failed to fetch expensive categories',
          details: errorBody
        }), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const data = await response.json();
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // Rota Pierre não encontrada
    return new Response(JSON.stringify({ error: 'Pierre API endpoint not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('[Pierre] Error:', error);
    return new Response(JSON.stringify({
      success: false,
      error: 'Failed to fetch from Pierre API',
      message: error instanceof Error ? error.message : 'Unknown error'
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}

// Função principal para Cloudflare Workers
export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // Headers CORS
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    // Responder a requisições OPTIONS (CORS preflight)
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 200,
        headers: corsHeaders,
      });
    }

    try {
      let response: Response;

      // Rotas de autenticação
      if (path.startsWith('/api/auth/')) {
        response = await handleAuth(request, env);
      }
      // Rotas do Pierre Finance
      else if (path.startsWith('/api/pierre/')) {
        response = await handlePierreAPI(request, env);
      }
      // Upload de imagens (proxy ImgBB)
      else if (path === '/api/upload-image' && request.method === 'POST') {
        response = await handleImageUploadRequest(request, env);
      }
      // Rotas da API principal
      else if (path.startsWith('/api/')) {
        response = await handleAPI(request, env);
      }
      // Servir arquivos estáticos (SPA)
      else {
        if (!env.ASSETS) {
          return new Response(JSON.stringify({ error: 'Assets binding not configured' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        // Try to serve static files from the SPA build
        try {
          const assetPath = path === '/' ? '/index.html' : path;
          const assetRequest = new Request(assetPath, request);
          const asset = await env.ASSETS.fetch(assetRequest);

          if (asset && asset.status === 200) {
            return asset;
          }
        } catch (e) {
          // Asset not found or fetch failed, fall through to serve index.html for SPA routing
        }

        // Fallback to index.html for SPA routing
        try {
          const indexRequest = new Request('/index.html', request);
          const indexResponse = await env.ASSETS.fetch(indexRequest);
          return indexResponse;
        } catch (e) {
          // If assets binding is not available, serve a basic fallback
          const htmlContent = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Capital - Controle Financeiro</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background: white; padding: 40px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .status { color: #059669; font-weight: 600; }
    </style>
</head>
<body>
    <div class="container">
        <h1>💰 Capital</h1>
        <p class="status">✅ Backend online no Cloudflare Workers</p>
        <p>⏳ Carregando interface...</p>
    </div>
</body>
</html>`;

          response = new Response(htmlContent, {
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              ...corsHeaders,
            },
          });
        }
      }

      // Adicionar headers CORS a todas as respostas
      if (response) {
        Object.entries(corsHeaders).forEach(([key, value]) => {
          response.headers.set(key, value);
        });
      }

      return response;

    } catch (error) {
      console.error('Erro no servidor:', error);

      return new Response(
        JSON.stringify({
          success: false,
          error: 'Erro interno do servidor',
          message: error instanceof Error ? error.message : 'Erro desconhecido'
        }),
        {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders,
          },
        }
      );
    }
  },
};
