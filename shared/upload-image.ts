import type { CloudflareEnv } from './database-types';

const IMGBB_UPLOAD_URL = 'https://api.imgbb.com/1/upload';
const MAX_IMAGE_SIZE_BYTES = 32 * 1024 * 1024;

function getImgbbApiKey(env?: CloudflareEnv): string | undefined {
  return env?.VITE_IMGBB_API_KEY ||
    env?.IMGBB_API_KEY ||
    process.env.VITE_IMGBB_API_KEY ||
    process.env.IMGBB_API_KEY;
}

function stripBase64Prefix(value: string): string {
  return value.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
}

async function uploadToImgbb(
  apiKey: string,
  image: string
): Promise<{ ok: true; url: string } | { ok: false; status: number; body: unknown }> {
  const body = new URLSearchParams();
  body.append('key', apiKey);
  body.append('image', stripBase64Prefix(image));

  const response = await fetch(IMGBB_UPLOAD_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok || !result?.data?.url) {
    return { ok: false, status: response.status, body: result };
  }

  return { ok: true, url: result.data.url as string };
}

export async function handleImageUploadRequest(
  request: Request,
  env?: CloudflareEnv
): Promise<Response> {
  const apiKey = getImgbbApiKey(env);

  if (!apiKey) {
    return new Response(JSON.stringify({
      success: false,
      error: 'ImgBB API key não configurada no servidor',
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let image = '';
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const body = await request.json().catch(() => null) as { image?: string } | null;
    image = typeof body?.image === 'string' ? body.image : '';
  } else if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const imageField = formData.get('image');

    if (imageField instanceof File) {
      if (imageField.size > MAX_IMAGE_SIZE_BYTES) {
        return new Response(JSON.stringify({
          success: false,
          error: 'Imagem muito grande. O limite é 32MB.',
        }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const bytes = new Uint8Array(await imageField.arrayBuffer());
      let binary = '';
      const chunkSize = 0x8000;
      for (let index = 0; index < bytes.length; index += chunkSize) {
        const chunk = bytes.subarray(index, index + chunkSize);
        binary += String.fromCharCode(...chunk);
      }
      image = btoa(binary);
    } else if (typeof imageField === 'string') {
      image = imageField;
    }
  }

  if (!image) {
    return new Response(JSON.stringify({
      success: false,
      error: 'Imagem é obrigatória',
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const estimatedBytes = Math.ceil((stripBase64Prefix(image).length * 3) / 4);
  if (estimatedBytes > MAX_IMAGE_SIZE_BYTES) {
    return new Response(JSON.stringify({
      success: false,
      error: 'Imagem muito grande. O limite é 32MB.',
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const uploadResult = await uploadToImgbb(apiKey, image);

  if (uploadResult.ok === false) {
    return new Response(JSON.stringify({
      success: false,
      error: 'Falha ao enviar imagem para o ImgBB',
      details: uploadResult.body,
    }), {
      status: uploadResult.status || 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({
    success: true,
    url: uploadResult.url,
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
