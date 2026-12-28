export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido" });
  }

  try {
    const {
      GITHUB_TOKEN,
      GITHUB_REPO,
      GITHUB_BRANCH,
      ADMIN_PASSWORD
    } = process.env;

    const { password, players } = req.body || {};

    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({ error: "Contraseña incorrecta" });
    }

    if (!Array.isArray(players)) {
      return res.status(400).json({ error: "Lista inválida" });
    }

    const branch = GITHUB_BRANCH || "main";
    const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/players.json`;

    const headers = {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };

    const current = await fetch(`${url}?ref=${branch}`, { headers });
    let sha;

    if (current.ok) {
      sha = (await current.json()).sha;
    } else if (current.status !== 404) {
      return res.status(502).json({ error: "Error consultando GitHub" });
    }

    const content = JSON.stringify({ players }, null, 2);

    const update = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: "Actualizar jugadores PanasGDList",
        content: Buffer.from(content).toString("base64"),
        branch,
        ...(sha ? { sha } : {})
      })
    });

    if (!update.ok) {
      return res.status(502).json({ error: "No se pudieron guardar los jugadores" });
    }

    return res.status(200).json({ success: true });

  } catch {
    return res.status(500).json({ error: "Error interno" });
  }
}
