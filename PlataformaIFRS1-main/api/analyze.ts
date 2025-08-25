// api/analyze.ts — Vercel Function (Edge Runtime, Web APIs)
export const config = {
  runtime: 'edge',
  maxDuration: 60,      // dá mais fôlego p/ PDF maior
  regions: ['iad1']     // mesma região do seu deploy (logs mostram iad1)
};


function abToBase64(buf: ArrayBuffer) {
  let binary = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export default async function handler(req: Request) {
  try {
    if (req.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const form = await req.formData();
    const file = form.get('file') as File | null;
    const prompt = (form.get('prompt') as string) ?? 'Faça um resumo estruturado do documento.';

    if (!file) {
      return new Response(JSON.stringify({ error: 'Arquivo ausente' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const apiKey = process.env.GOOGLE_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'GOOGLE_API_KEY não configurada' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const bytesB64 = abToBase64(await file.arrayBuffer());
    const mime = file.type || 'application/pdf';

    const body = {
      contents: [
        { parts: [{ text: prompt }, { inlineData: { mimeType: mime, data: bytesB64 } }] }
      ]
    };

    const url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=' +
      apiKey;

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!resp.ok) {
      const text = await resp.text();
      return new Response(JSON.stringify({ error: `Gemini falhou: ${resp.status} - ${text}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const data = await resp.json();
    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message ?? 'Erro inesperado' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}