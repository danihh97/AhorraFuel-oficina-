
export default async function handler(req, res) {
  const token = process.env.GITHUB_TOKEN;

  if (!token) {
    return res.status(500).json({
      error: "Falta GITHUB_TOKEN en Vercel"
    });
  }

  const url =
    "https://api.github.com/repos/danihh97/AhorraFuel-oficina-/contents/data/seo-report.json";

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28"
      }
    });

    if (!response.ok) {
      const detail = await response.text();

      return res.status(response.status).json({
        error: "No se pudo leer el informe SEO de GitHub",
        detail
      });
    }

    const file = await response.json();

    const report = JSON.parse(
      Buffer.from(file.content, "base64").toString("utf8")
    );

    return res.status(200).json(report);

  } catch (error) {
    return res.status(500).json({
      error: "Error leyendo el informe SEO",
      detail: error.message
    });
  }
}
