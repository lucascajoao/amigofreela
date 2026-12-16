import { beforeEach, describe, expect, it } from "vitest";
import { marcarNovidades, mostrarNovidades } from "./novidades.js";

describe("janela de novidades", () => {
  beforeEach(() => localStorage.clear());
  const agora = new Date("2026-12-17T15:00:00Z").getTime();

  it("aparece para conta antiga, uma vez", () => {
    const perfil = { nome: "Ana", created_at: "2026-12-12T10:00:00Z" };
    expect(mostrarNovidades(perfil, agora)).toBe(true);
    marcarNovidades();
    expect(mostrarNovidades(perfil, agora)).toBe(false);
  });

  it("não aparece para conta recém-criada, depois da versão ou sem cadastro", () => {
    expect(mostrarNovidades({ nome: "Ana", created_at: "2026-12-17T10:00:00Z" }, agora)).toBe(false);
    expect(mostrarNovidades({ nome: "Ana", created_at: "2027-01-05T10:00:00Z" }, new Date("2027-01-10").getTime())).toBe(false);
    expect(mostrarNovidades({ nome: "", created_at: "2026-12-01T10:00:00Z" }, agora)).toBe(false);
    expect(mostrarNovidades({ nome: "Ana" }, agora)).toBe(false);
  });
});
