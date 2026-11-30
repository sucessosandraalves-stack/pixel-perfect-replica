import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { raspar } from "./firecrawl.server";

type Chamada = { url: string; headers: Record<string, string> };

const chamadas: Chamada[] = [];
const original = { ...process.env };

function stubFetch() {
  chamadas.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
      chamadas.push({ url, headers: init.headers });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: { markdown: "# Título real", metadata: { title: "Título real", statusCode: 200 } },
        }),
        text: async () => "",
      };
    }),
  );
}

beforeEach(() => {
  stubFetch();
  process.env["LOVABLE_API_KEY"] = "lovc_lovable";
  process.env["FIRECRAWL_API_KEY"] = "lovc_do_conector";
  delete process.env["FIRECRAWL_CUSTOM_KEY"];
});

afterEach(() => {
  vi.unstubAllGlobals();
  process.env["LOVABLE_API_KEY"] = original["LOVABLE_API_KEY"];
  process.env["FIRECRAWL_API_KEY"] = original["FIRECRAWL_API_KEY"];
  delete process.env["FIRECRAWL_CUSTOM_KEY"];
});

describe("Prioridade da chave Firecrawl", () => {
  it("usa FIRECRAWL_CUSTOM_KEY quando ela existe", async () => {
    process.env["FIRECRAWL_CUSTOM_KEY"] = "lovc_custom";
    const r = await raspar("https://verra.org");
    expect(r.ok).toBe(true);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]?.headers["X-Connection-Api-Key"]).toBe("lovc_custom");
  });

  it("cai para FIRECRAWL_API_KEY quando a custom não existe", async () => {
    const r = await raspar("https://verra.org");
    expect(r.ok).toBe(true);
    expect(chamadas[0]?.headers["X-Connection-Api-Key"]).toBe("lovc_do_conector");
  });

  it("ignora a custom em branco e usa a do conector", async () => {
    process.env["FIRECRAWL_CUSTOM_KEY"] = "   ";
    const r = await raspar("https://verra.org");
    expect(r.ok).toBe(true);
    expect(chamadas[0]?.headers["X-Connection-Api-Key"]).toBe("lovc_do_conector");
  });

  it("chave própria fc- fala direto com a API da Firecrawl", async () => {
    process.env["FIRECRAWL_CUSTOM_KEY"] = "fc-propria";
    const r = await raspar("https://verra.org");
    expect(r.ok).toBe(true);
    expect(chamadas[0]?.url).toBe("https://api.firecrawl.dev/v2/scrape");
    expect(chamadas[0]?.headers["Authorization"]).toBe("Bearer fc-propria");
    expect(chamadas[0]?.headers["X-Connection-Api-Key"]).toBeUndefined();
  });

  it("sem nenhuma chave avisa que a integração não está configurada", async () => {
    delete process.env["FIRECRAWL_API_KEY"];
    const r = await raspar("https://verra.org");
    expect(r.ok).toBe(false);
    expect(r.erro).toBe("Integração Firecrawl não configurada");
    expect(chamadas).toHaveLength(0);
  });
});
