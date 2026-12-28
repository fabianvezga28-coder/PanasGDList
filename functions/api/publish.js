
export async function onRequestPost({ request, env }) {
  try {
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || !env.ADMIN_PASSWORD) {
      return json({ error: "Falta configurar Cloudflare." }, 500);
    }

    const body = await request.json();

    if (body.password !== env.ADMIN_PASSWORD) {
      return json({ error: "Contraseña incorrecta." }, 401);
    }

    if (!Array.isArray(body.levels)) {
      return json({ error: "Datos de niveles inválidos." }, 400);
    }

    const repo = env.GITHUB_REPO;
    const branch = env.GITHUB_BRANCH || "main";

    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
      return json({ error: "Repositorio inválido." }, 400);
    }

    const apiUrl =
      `https://api.github.com/repos/${repo}/contents/levels.json`;

    const headers = {
      "Authorization": `Bearer ${env.GITHUB_TOKEN}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json"
    };

    let sha;

    const current = await fetch(
      `${apiUrl}?ref=${encodeURIComponent(branch)}`,
      { headers }
    );

    if (current.ok) {
      const file = await current.json();
      sha = file.sha;
    } else if (current.status !== 404) {
      return json({ error: "No se pudo consultar GitHub." }, 502);
    }

    const content = JSON.stringify({
      levels: body.levels
    }, null, 2);

    const bytes = new TextEncoder().encode(content);
    let binary = "";

    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }

    const encoded = btoa(binary);

    const update = await fetch(apiUrl, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: "Actualizar completions de PanasGDList",
        content: encoded,
        branch,
        ...(sha ? { sha } : {})
      })
    });

    if (!update.ok) {
      return json({
        error: "GitHub no pudo guardar los cambios."
      }, 502);
    }

    return json({
      success: true,
      message: "Completions publicadas correctamente."
    });

  } catch (error) {
    return json({ error: "Error interno al publicar." }, 500);
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json"
    }
  });
}
