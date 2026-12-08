
module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      ok: false,
      error: "Método no permitido"
    });
  }

  const token = process.env.GITHUB_TOKEN;

  if (!token) {
    return res.status(500).json({
      ok: false,
      error: "Falta configurar GITHUB_TOKEN en Vercel"
    });
  }

  const repos = [
    "danihh97/AhorraFuel-oficina-",
    "danihh97/Gasolinera-ia"
  ];

  try {
    const results = [];

    for (const repo of repos) {
      const response = await fetch(
        `https://api.github.com/repos/${repo}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"
          }
        }
      );

      results.push({
        repository: repo,
        connected: response.ok,
        status: response.status
      });
    }

    return res.status(200).json({
      ok: results.every(item => item.connected),
      message: "Prueba de conexión con GitHub",
      repositories: results
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "No se pudo contactar con GitHub"
    });
  }
};
