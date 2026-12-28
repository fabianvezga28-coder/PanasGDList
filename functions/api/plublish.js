export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Método no permitido."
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
        error: "Falta configurar las variables de Vercel."
      });
    }

    const body = req.body;

    if (!body || body.password !== ADMIN_PASSWORD) {
      return res.status(401).json({
        error: "Contraseña incorrecta."
      });
    }

    if (!Array.isArray(body.levels) || body.levels.length > 500) {
      return res.status(400).json({
        error: "Lista de niveles inválida."
      });
    }

    if (!/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPO)) {
      return res.status(400).json({
        error: "Repositorio inválido."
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

    const current = await fetch(
      `${url}?ref=${encodeURIComponent(branch)}`,
      { headers }
    );

    let sha;

    if (current.ok) {
      const file = await current.json();
      sha = file.sha;
    } else if (current.status !== 404) {
      return res.status(502).json({
        error: "No se pudo consultar GitHub."
      });
    }

    const content = JSON.stringify({
      levels: body.levels
    }, null, 2);

    const update = await fetch(url, {
      method: "PUT",
      headers: {
        ...headers,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: "Actualizar PanasGDList",
        content: Buffer.from(content).toString("base64"),
        branch,
        ...(sha ? { sha } : {})
      })
    });

    if (!update.ok) {
      return res.status(502).json({
        error: "GitHub no pudo guardar los cambios."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Completions publicadas correctamente."
    });

  } catch (error) {
    return res.status(500).json({
      error: "Error interno al publicar."
    });
  }
}
