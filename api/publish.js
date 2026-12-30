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

    // Comprobar configuración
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

    const { password, levels } = req.body || {};

    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({
        error: "Contraseña incorrecta"
      });
    }

    if (!Array.isArray(levels) || levels.length > 500) {
      return res.status(400).json({
        error: "Lista de niveles inválida"
      });
    }

    const branch = GITHUB_BRANCH || "main";

    const url =
      `https://api.github.com/repos/${GITHUB_REPO}/contents/levels.json`;

    const headers = {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };

    // Consultar archivo actual para obtener su SHA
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
        `Error consultando levels.json (${current.status}): ${details}`
      );
    }

    // Preparar los niveles
    const content = JSON.stringify({
      levels
    }, null, 2);

    // Guardar en GitHub
    const update = await fetch(url, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: "Actualizar niveles de PanasGDList",
        content: Buffer.from(content).toString("base64"),
        branch,
        ...(sha ? { sha } : {})
      })
    });

    if (!update.ok) {
      const details = await update.text();

      throw new Error(
        `GitHub rechazó levels.json (${update.status}): ${details}`
      );
    }

    return res.status(200).json({
      success: true,
      message: "Niveles publicados correctamente",
      total: levels.length
    });

  } catch (error) {
    console.error("Error publicando niveles:", error);

    return res.status(500).json({
      error: error.message || "Error interno al publicar"
    });
  }
}
