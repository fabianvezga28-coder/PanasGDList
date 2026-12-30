export default async function handler(req, res) {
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

    const { password, completions } = req.body || {};

    if (!GITHUB_TOKEN || !GITHUB_REPO || !ADMIN_PASSWORD) {
      return res.status(500).json({
        error: "Faltan variables de entorno"
      });
    }

    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({
        error: "Contraseña incorrecta"
      });
    }

    if (!Array.isArray(completions)) {
      return res.status(400).json({
        error: "Lista de completions inválida"
      });
    }

    const branch = GITHUB_BRANCH || "main";
    const base = `https://api.github.com/repos/${GITHUB_REPO}/contents`;

    const headers = {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };

    async function getFile(path) {
      const response = await fetch(
        `${base}/${path}?ref=${branch}`,
        { headers }
      );

      if (!response.ok) {
        throw new Error(`No se pudo leer ${path}`);
      }

      const data = await response.json();

      return {
        sha: data.sha,
        content: JSON.parse(
          Buffer.from(data.content, "base64").toString("utf8")
        )
      };
    }

    const levelsFile = await getFile("levels.json");
    const levels = levelsFile.content.levels || [];

    function calcularPuntos(position) {
      if (position === 1) return 50;
      if (position >= 2 && position <= 5) return 35;
      if (position >= 6 && position <= 10) return 25;
      if (position >= 11 && position <= 25) return 20;
      if (position >= 26) return 10;
      return 0;
    }

    const processed = [];

    for (const completion of completions) {
      const level = levels.find(
        item => item.name === completion.level
      );

      if (!level) {
        return res.status(400).json({
          error: `No se encontró el nivel: ${completion.level}`
        });
      }

      const position = Number(level.position);

      if (!Number.isInteger(position) || position < 1) {
        return res.status(400).json({
          error: `Posición inválida para ${level.name}`
        });
      }

      processed.push({
        id: completion.id || `completion_${Date.now()}_${processed.length}`,
        player: completion.player,
        level: level.name,
        position,
        points: calcularPuntos(position),
        video: completion.video || "",
        evidenceImage: completion.evidenceImage || "",
        date: completion.date || new Date().toISOString().slice(0, 10)
      });
    }

    const currentResponse = await fetch(
      `${base}/completions.json?ref=${branch}`,
      { headers }
    );

    let sha;

    if (currentResponse.ok) {
      sha = (await currentResponse.json()).sha;
    } else if (currentResponse.status !== 404) {
      throw new Error("No se pudo consultar completions.json");
    }

    const content = JSON.stringify({
      completions: processed
    }, null, 2);

    const update = await fetch(`${base}/completions.json`, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: "Actualizar completions PanasGDList",
        content: Buffer.from(content).toString("base64"),
        branch,
        ...(sha ? { sha } : {})
      })
    });

    if (!update.ok) {
      throw new Error("GitHub no pudo guardar las completions");
    }

    return res.status(200).json({
      success: true,
      message: "Completions guardadas",
      total: processed.length
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message || "Error interno"
    });
  }
}
