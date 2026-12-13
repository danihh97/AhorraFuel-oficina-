// AhorraFuel HQ — lectura de la cola de propuestas de Marketing.
// Solo lectura: este endpoint nunca programa ni publica contenido.
const OWNER = 'danihh97';
const REPO = 'AhorraFuel-oficina-';
const FILE_PATH = 'data/marketing-queue.json';

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método no permitido' });
  }
  const token = process.env.GITHUB_TOKEN;
  if (!token) return res.status(503).json({ error: 'Falta configurar GITHUB_TOKEN en Vercel' });

  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${FILE_PATH}`;
  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
    if (response.status === 404) return res.status(200).json({ proposals: [], status: 'empty' });
    if (!response.ok) {
      const detail = await response.text();
      return res.status(502).json({ error: 'No se pudo leer la cola en GitHub', detail });
    }
    const file = await response.json();
    const decoded = Buffer.from(file.content || '', 'base64').toString('utf8');
    const data = JSON.parse(decoded);
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Error leyendo la cola de Marketing', detail: error.message });
  }
};
