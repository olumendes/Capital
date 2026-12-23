import type { CloudflareEnv } from '../shared/database-types';
import { handleAuth } from '../server/routes/auth';
import { handleAPI } from '../server/routes/api';
import { handleImageUploadRequest } from '../shared/upload-image';
import { handlePierreAPI } from '../server/worker';
import { handleGeminiChat } from '../server/routes/gemini';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  Object.entries(corsHeaders).forEach(([key, value]) => headers.set(key, value));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function getDefaultQuote(type: string) {
  const defaults: Record<string, number> = {
    bitcoin: 420000,
    ethereum: 22000,
    dolar: 5.2,
    euro: 5.65,
    ouro: 350,
    prata: 4.5,
    tesouro_direto: 1.0,
    cdb: 1.0,
    lci_lca: 1.0,
  };

  return {
    symbol: type.toUpperCase(),
    price: defaults[type] ?? 1,
    change24h: 0,
    lastUpdate: new Date().toISOString(),
  };
}

export const onRequest = async ({ request, env }: { request: Request; env: CloudflareEnv }): Promise<Response> => {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    });
  }

  const url = new URL(request.url);
  const path = url.pathname;

  try {
    if (path === '/api/ping') {
      return withCors(new Response(JSON.stringify({ success: true, message: 'pong' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    }

    if (path === '/api/demo') {
      return withCors(new Response(JSON.stringify({ success: true, message: 'Hello from Express server' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    }

    if (path.startsWith('/api/quote/')) {
      const type = path.split('/').pop() || '';
      return withCors(new Response(JSON.stringify({ success: true, data: getDefaultQuote(type) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    }

    if (path.startsWith('/api/auth/')) {
      return withCors(await handleAuth(request, env));
    }

    if (path.startsWith('/api/pierre/')) {
      return withCors(await handlePierreAPI(request, env));
    }

    if (path === '/api/upload-image' && request.method === 'POST') {
      return withCors(await handleImageUploadRequest(request, env));
    }

    if (path === '/api/gemini-chat') {
      return withCors(await handleGeminiChat(request, env));
    }

    if (path.startsWith('/api/')) {
      return withCors(await handleAPI(request, env));
    }

    if (env?.ASSETS?.fetch) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status < 400) {
        return withCors(assetResponse);
      }
    }

    return withCors(new Response(JSON.stringify({ success: false, error: 'Rota não encontrada' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    }));
  } catch (error) {
    console.error('[pages-api] Erro:', error);
    return withCors(new Response(JSON.stringify({
      success: false,
      error: 'Erro interno do Pages Functions',
      message: error instanceof Error ? error.message : 'Erro desconhecido',
      stack: error instanceof Error ? error.stack : undefined,
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    }));
  }
};
