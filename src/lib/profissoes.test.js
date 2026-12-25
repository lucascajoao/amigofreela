import { describe, expect, it } from "vitest";
import { daProfissao, trocaLiberadaEm } from "./profissoes.js";
import { dentroDeApp } from "./instalar.js";

describe("dados por profissão", () => {
  const linhas = [{ id: 1, profissao: "freela" }, { id: 2, profissao: "saude" }, { id: 3, profissao: "" }, { id: 4, profissao: "psicologia" }];
  it("mostra só a profissão atual, mais o que ainda não tem profissão", () => {
    expect(linhas.filter(daProfissao("freela")).map((r) => r.id)).toEqual([1, 3]);
    expect(linhas.filter(daProfissao("saude")).map((r) => r.id)).toEqual([2, 3, 4]);
    expect(linhas.filter(daProfissao(undefined)).map((r) => r.id)).toEqual([1, 3]);
  });
});

describe("limite de trocas de profissão", () => {
  const agora = new Date("2026-12-16T12:00:00Z").getTime();
  it("as duas primeiras trocas são livres", () => {
    expect(trocaLiberadaEm({ trocas_profissao: 0 }, agora)).toBeNull();
    expect(trocaLiberadaEm({ trocas_profissao: 1, profissao_trocada_em: "2026-12-16T11:00:00Z" }, agora)).toBeNull();
  });
  it("depois, uma a cada 15 dias", () => {
    const libera = trocaLiberadaEm({ trocas_profissao: 2, profissao_trocada_em: "2026-12-10T12:00:00Z" }, agora);
    expect(libera?.toISOString()).toBe("2026-12-25T12:00:00.000Z");
    expect(trocaLiberadaEm({ trocas_profissao: 3, profissao_trocada_em: "2026-11-30T12:00:00Z" }, agora)).toBeNull();
  });
  it("quem administra troca sem limite, e só quem administra", () => {
    const perfil = { trocas_profissao: 5, profissao_trocada_em: "2026-12-16T11:00:00Z" };
    expect(trocaLiberadaEm(perfil, agora, true)).toBeNull();
    expect(trocaLiberadaEm(perfil, agora, false)?.toISOString()).toBe("2026-12-31T11:00:00.000Z");
  });
});

describe("instalar", () => {
  it("reconhece o navegador de dentro do WhatsApp e do Instagram", () => {
    expect(dentroDeApp("Mozilla/5.0 (Linux; Android 14; SM-A146M Build/UP1A; wv) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36 WhatsApp/2.24")).toBe(true);
    expect(dentroDeApp("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Instagram 300.0")).toBe(true);
    expect(dentroDeApp("Mozilla/5.0 (Linux; Android 14; SM-A146M) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36")).toBe(false);
  });
});
