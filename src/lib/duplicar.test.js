import { describe, expect, it } from "vitest";
import { copiaDe, nomesDasCopias, proximoNome } from "./duplicar.js";

describe("próximo nome", () => {
  it("soma um, mantendo os zeros à esquerda", () => {
    expect(proximoNome("Material 01")).toBe("Material 02");
    expect(proximoNome("Material 09")).toBe("Material 10");
    expect(proximoNome("Apostila nº 99 (capa)")).toBe("Apostila nº 100 (capa)");
    expect(proximoNome("OS 98765432109876543210")).toBe("OS 98765432109876543211");
  });
  it("não confunde o ano com o número, e numera quem não tem número", () => {
    expect(proximoNome("Cap. 3 - 2026")).toBe("Cap. 4 - 2026");
    expect(proximoNome("Pedido 2026")).toBe("Pedido 2027");
    expect(proximoNome("Folder")).toBe("Folder 2");
  });
});

describe("nomes das cópias", () => {
  it("segue a contagem e pula os que já existem", () => {
    expect(nomesDasCopias("Material 1", 3, {}, ["material 2"])).toEqual(["Material 3", "Material 4", "Material 5"]);
    expect(nomesDasCopias("Folder", 2)).toEqual(["Folder 2", "Folder 3"]);
  });
  it("continua a partir do número que a pessoa escreveu", () => {
    expect(nomesDasCopias("Material 1", 3, { 0: "Material 210" })).toEqual(["Material 210", "Material 211", "Material 212"]);
    expect(nomesDasCopias("Unidade 1 aula 5", 3, { 0: "Unidade 2 aula 5" })).toEqual(["Unidade 2 aula 5", "Unidade 3 aula 5", "Unidade 4 aula 5"]);
  });
  it("campo apagado enquanto a pessoa digita não estraga os seguintes", () => {
    expect(nomesDasCopias("Material 1", 2, { 0: "" })).toEqual(["", "Material 2"]);
  });
});

it("a cópia não leva pagamento, nota, ajuste nem horas", () => {
  const f = { id: "x", client_id: "c", projeto: "A 1", valor: 90, obs: "o", hora: "09:00", pago: true, pago_em: "2026-01-01", nf: "Emitida", nota_id: "n", prazo_ajuste: "2026-01-02", horas: 4, status: "Finalizado" };
  const c = copiaDe(f, { projeto: "A 2", prazo: "2026-02-01", hoje: "2026-01-20" });
  expect(c).toEqual({ projeto: "A 2", prazo: "2026-02-01", status: "Em processo", inicio: "2026-01-20", status_desde: "2026-01-20", client_id: "c", valor: 90, hora: "09:00", obs: "o", nf: "", prazo_ajuste: "", pago: false, pago_em: "" });
  expect(copiaDe({ ...f, nf: "Não se aplica" }, {}).nf).toBe("Não se aplica");
});
