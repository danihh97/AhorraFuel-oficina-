// AhorraFuel HQ — agentes de redacción con IA (Marketing y Contenido).
// Genera propuestas SIEMPRE en estado "pending". Nunca publica ni programa nada.
// Variables necesarias en Vercel: GITHUB_TOKEN (con permiso de escritura en Contents),
// ANTHROPIC_API_KEY y HQ_ADMIN_KEY (la contraseña que tú elijas para usar este endpoint).
const crypto = require('crypto');

const OWNER = 'danihh97';
const REPO = 'AhorraFuel-oficina-';
const QUEUE = 'data/marketing-queue.json';
const SEO = 'data/seo-report.json';
const GH = `https://api.github.com/repos/${OWNER}/${REPO}/contents/`;
const FORMATS = {
  TikTok: { agent: 'mkt', format: 'Vídeo vertical 9:16', kind: 'video' },
  Instagram: { agent: 'mkt', format: 'Reel 9:16', kind: 'video' },
  Blog: { agent: 'con', format: 'Artículo SEO', kind: 'article' }
};

const ghHeaders = (t) => ({
  Authorization: `Bearer ${t}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28'
});

async function ghGet(path, token) {
  const r = await fetch(GH + path, { headers: ghHeaders(token) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status} leyendo ${path}`);
  const f = await r.json();
  return { sha: f.sha, data: JSON.parse(Buffer.from(f.content || '', 'base64').toString('utf8')) };
}

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const slug = (s) =>
  String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);

function sameKey(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function seoQueries(seo) {
  try {
    const rep = seo.data.reports.find((r) => r.name === 'consultas-oportunidad.json');
    const rows = Array.isArray(rep.data) ? rep.data : Object.values(rep.data).find(Array.isArray) || [];
    return rows.slice(0, 10).map((o) => {
      const k = Object.keys(o).find((y) => /query|consulta|keyword/i.test(y));
      return k ? str(o[k], 80) : '';
    }).filter(Boolean);
  } catch (e) {
    return [];
  }
}

function buildPrompt(kind, city, topic, titles, queries) {
  const schema = kind === 'video'
    ? '{"title":"","caption":"","hashtags":["#..."],"reason":"","script":[{"time":"0-3 s","voice":""},{"time":"3-9 s","voice":""},{"time":"9-14 s","voice":""},{"time":"14-18 s","voice":""}],"visualDirection":""}'
    : '{"title":"","caption":"meta descripción de máximo 155 caracteres","hashtags":["palabras clave"],"reason":"","script":[{"time":"Introducción","voice":"2-3 frases"},{"time":"H2: título de sección","voice":"3-4 frases"}]}';
  return [
    `Crea UNA propuesta de ${kind === 'video' ? 'vídeo corto vertical' : 'artículo SEO (4 a 6 secciones)'} para la ciudad: ${city || 'España en general'}.`,
    topic ? `Tema pedido: ${topic}.` : 'Elige tú un tema útil para quien reposta.',
    queries.length ? `Búsquedas reales con oportunidad SEO (úsalas si encajan): ${queries.join('; ')}.` : '',
    titles.length ? `No repitas estos títulos ya propuestos: ${titles.join(' | ')}.` : '',
    `En "reason" explica en una frase por qué la propuesta tiene sentido y qué datos habría que verificar antes de producirla.`,
    `Devuelve únicamente este JSON rellenado: ${schema}`
  ].filter(Boolean).join('\n');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido' });
  }
  const { GITHUB_TOKEN: gh, ANTHROPIC_API_KEY: ak, HQ_ADMIN_KEY: admin } = process.env;
  if (!gh || !ak || !admin) {
    return res.status(503).json({ error: 'Faltan variables en Vercel: GITHUB_TOKEN, ANTHROPIC_API_KEY y HQ_ADMIN_KEY' });
  }
  if (!sameKey(req.headers['x-hq-key'], admin)) return res.status(401).json({ error: 'Clave HQ incorrecta' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const platform = FORMATS[body.platform] ? body.platform : null;
    if (!platform) return res.status(400).json({ error: 'Formato no válido' });
    const city = str(body.city, 40), topic = str(body.topic, 120), cfg = FORMATS[platform];

    const queue0 = (await ghGet(QUEUE, gh))?.data || { proposals: [] };
    const seo = await ghGet(SEO, gh).catch(() => null);
    const titles = (queue0.proposals || []).slice(-12).map((p) => str(p.title, 80));

    const system =
      `Eres el agente de ${cfg.agent === 'con' ? 'Contenido' : 'Marketing'} de AhorraFuel.es, una web gratuita que compara precios de gasolina y diésel en España. ` +
      'Escribes en español de España, con tono cercano, claro y útil. REGLAS: no inventes precios, cifras, rankings, ofertas ni datos; ' +
      'no prometas ahorros concretos; no digas que una gasolinera concreta es barata o cara; invita a comparar en AhorraFuel.es. ' +
      'Responde SOLO con un objeto JSON válido, sin texto adicional ni markdown.';

    const ai = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': ak, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
        max_tokens: 1800,
        system,
        messages: [{ role: 'user', content: buildPrompt(cfg.kind, city, topic, titles, seoQueries(seo)) }]
      })
    });
    if (!ai.ok) return res.status(502).json({ error: `La IA no respondió (${ai.status})` });
    const out = await ai.json();
    const text = (out.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
    const g = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

    const script = (Array.isArray(g.script) ? g.script : []).slice(0, 8).map((s) => ({ time: str(s.time, 60), voice: str(s.voice, 700) }));
    if (!str(g.title, 120) || !script.length) throw new Error('La IA devolvió un formato inesperado');

    const now = new Date();
    const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = await ghGet(QUEUE, gh);
      const queue = cur?.data || { project: 'AhorraFuel', agent: 'Marketing Agent', proposals: [] };
      queue.proposals = Array.isArray(queue.proposals) ? queue.proposals : [];
      const n = String(queue.proposals.filter((p) => String(p.id).startsWith(`mkt-${ymd}`)).length + 1).padStart(2, '0');
      const proposal = {
        id: `mkt-${ymd}-${slug(city) || 'general'}-${slug(platform)}-${n}`,
        platform,
        format: cfg.format,
        status: 'pending',
        title: str(g.title, 120),
        city,
        createdAt: now.toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' }),
        generatedBy: 'IA',
        caption: str(g.caption, 600),
        hashtags: (Array.isArray(g.hashtags) ? g.hashtags : []).slice(0, 12).map((h) => str(h, 40)),
        reason: str(g.reason, 600),
        script,
        ...(g.visualDirection ? { visualDirection: str(g.visualDirection, 600) } : {}),
        publicationNote: 'Generada por IA. Pendiente de revisión humana: verificar los datos antes de producir. No publicar ni programar automáticamente.'
      };
      queue.proposals.push(proposal);
      queue.status = 'proposals_ready_for_review';
      queue.lastUpdate = now.toISOString();
      queue.approvalRequired = true;
      queue.automaticPublishing = false;

      const put = await fetch(GH + QUEUE, {
        method: 'PUT',
        headers: ghHeaders(gh),
        body: JSON.stringify({
          message: `HQ: propuesta de IA (${platform}) pendiente de aprobación`,
          content: Buffer.from(JSON.stringify(queue, null, 2), 'utf8').toString('base64'),
          ...(cur ? { sha: cur.sha } : {})
        })
      });
      if (put.ok) return res.status(200).json({ ok: true, proposal });
      if (put.status !== 409 && put.status !== 422) {
        return res.status(502).json({ error: `GitHub no dejó guardar (${put.status}). ¿El token tiene permiso de escritura en Contents?` });
      }
    }
    return res.status(409).json({ error: 'La cola cambió mientras se guardaba. Inténtalo de nuevo.' });
  } catch (error) {
    return res.status(500).json({ error: 'Error generando el contenido', detail: error.message });
  }
};
