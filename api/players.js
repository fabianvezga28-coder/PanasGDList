export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Método no permitido"
    });
  }

  try {
    const {
      GITHUB_TOKEN,
      GITHUB_REPO,
      GITHUB_BRANCH,
      ADMIN_PASSWORD
    } = process.env;

    if (!GITHUB_TOKEN || !GITHUB_REPO || !ADMIN_PASSWORD) {
      return res.status(500).json({
        error: "Faltan variables de entorno en Vercel"
      });
    }

    if (!/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPO)) {
      return res.status(400).json({
        error: "GITHUB_REPO tiene un formato incorrecto"
      });
    }

    const { password, players } = req.body || {};

    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({
        error: "Contraseña incorrecta"
      });
    }

    if (!Array.isArray(players) || players.length > 1000) {
      return res.status(400).json({
        error: "Lista de jugadores inválida"
      });
    }

    const branch = GITHUB_BRANCH || "main";

    const url =
      `https://api.github.com/repos/${GITHUB_REPO}/contents/players.json`;

    const headers = {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };

    const current = await fetch(
      `${url}?ref=${encodeURIComponent(branch)}`,
      { headers }
    );

    let sha;

    if (current.ok) {
      sha = (await current.json()).sha;
    } else if (current.status !== 404) {
      const details = await current.text();

      throw new Error(
        `Error consultando players.json (${current.status}): ${details}`
      );
    }

    const content = JSON.stringify({
      players
    }, null, 2);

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
      const details = await update.text();

      throw new Error(
        `GitHub rechazó players.json (${update.status}): ${details}`
      );
    }

    return res.status(200).json({
      success: true,
      message: "Jugadores guardados correctamente",
      total: players.length
    });

  } catch (error) {
    console.error("Error publicando jugadores:", error);

    return res.status(500).json({
      error: error.message || "Error interno"
    });
  }
}
