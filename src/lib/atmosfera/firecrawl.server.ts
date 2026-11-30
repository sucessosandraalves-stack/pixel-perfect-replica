const GATEWAY = "https://connector-gateway.lovable.dev/firecrawl/v2";
const FIRECRAWL_V2 = "https://api.firecrawl.dev/v2";

export interface ExtracaoReal {
  ok: boolean;
  url: string;
  titulo?: string;
  trecho?: string;
  status?: number;
  erro?: string;
}

/**
 * Chave preferencial: FIRECRAWL_CUSTOM_KEY, se existir e não estiver em branco.
 * Caso contrário, usa a chave do conector (FIRECRAWL_API_KEY).
 */
function chaveCustom(): string | undefined {
  const valor = process.env["FIRECRAWL_CUSTOM_KEY"];
  if (valor && valor.trim()) return valor.trim();
  return undefined;
}

function chaveConector(): string | undefined {
  const valor = process.env["FIRECRAWL_API_KEY"];
  if (valor && valor.trim()) return valor.trim();
  return undefined;
}

async function buscarPagina(url: string, token: string, headers: Record<string, string>): Promise<ExtracaoReal> {
  const res = await fetch(token, {
    method: "POST",
    headers,
    body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true, timeout: 30000 }),
  });
  if (!res.ok) {
    const corpo = await res.text();
    console.error(`Firecrawl [${res.status}]: ${corpo}`);
    return { ok: false, url, status: res.status, erro: `Falha na extração (HTTP ${res.status})` };
  }
  const j = (await res.json()) as {
    data?: { markdown?: string; metadata?: { title?: string; statusCode?: number } };
  };
  const md = j.data?.markdown ?? "";
  const trecho = md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#*_>`|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);
  return {
    ok: true,
    url,
    titulo: j.data?.metadata?.title || "(sem título)",
    trecho,
    status: j.data?.metadata?.statusCode ?? 200,
  };
}

export async function raspar(url: string): Promise<ExtracaoReal> {
  const custom = chaveCustom();
  const conector = chaveConector();
  const lovable = process.env["LOVABLE_API_KEY"];

  try {
    // Chave própria da Firecrawl (começa com "fc-"): fala direto com a API da Firecrawl.
    if (custom && custom.startsWith("fc-")) {
      return await buscarPagina(url, `${FIRECRAWL_V2}/scrape`, {
        "Content-Type": "application/json",
        Authorization: `Bearer ${custom}`,
      });
    }

    // Chave de conexão Lovable (ou a do conector): passa pelo gateway.
    const chave = custom ?? conector;
    if (!chave || !lovable) {
      return { ok: false, url, erro: "Integração Firecrawl não configurada" };
    }
    return await buscarPagina(url, `${GATEWAY}/scrape`, {
      "Content-Type": "application/json",
      Authorization: `Bearer ${lovable}`,
      "X-Connection-Api-Key": chave,
    });
  } catch (e) {
    console.error("Firecrawl erro", e);
    return { ok: false, url, erro: "Não foi possível contatar o extrator" };
  }
}
