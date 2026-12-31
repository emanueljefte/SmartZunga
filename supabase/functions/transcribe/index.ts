// Edge Function: proxy para Groq Whisper. A chave fica só no servidor.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const MAX_BYTES = 10 * 1024 * 1024;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405);

  const apiKey = Deno.env.get('GROQ_API_KEY');
  if (!apiKey) return json({ error: 'GROQ_API_KEY não configurada' }, 500);

  let incoming: FormData;
  try {
    incoming = await req.formData();
  } catch {
    return json({ error: 'Body inválido (esperado multipart/form-data)' }, 400);
  }

  const file = incoming.get('file');
  if (!(file instanceof File)) return json({ error: 'Campo "file" em falta' }, 400);
  if (file.size > MAX_BYTES) return json({ error: 'Áudio demasiado grande' }, 413);

  const body = new FormData();
  body.append('file', file, file.name || 'audio.m4a');
  body.append('model', 'whisper-large-v3');
  body.append('language', 'pt');

  // Vocabulário opcional (nomes dos produtos) para o Whisper reconhecer melhor.
  const hint = incoming.get('prompt');
  if (typeof hint === 'string' && hint.trim()) {
    body.append('prompt', hint.trim().slice(0, 800));
  }

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body,
  });

  const text = await res.text();
  if (!res.ok) return json({ error: `Groq ${res.status}: ${text}` }, 502);

  const data = JSON.parse(text);
  return json({ text: (data.text ?? '').trim() });
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}
