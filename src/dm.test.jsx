import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import PainelDM, { situacaoDM } from "./telas/PainelDM.jsx";

const base = () => ({ ligado: false, valendo: false, desde: null, palavra: "BETA", dm: "Oi", respostas: ["Na DM"], ate: "2027-01-31", conta: "amigofreela", conferido_em: new Date().toISOString(), erro: "", token_vence: null, cliques: 0, pedidos_beta: 0, posts: [], falhas: [] });
function abrir(dados) {
  const chamadas = [];
  const sb = { rpc: async (n, a) => { chamadas.push([n, a]); return { data: null, error: null }; } };
  render(<PainelDM sb={sb} dados={dados} agir={async (fn) => { await fn(); }} />);
  return chamadas;
}
beforeEach(() => { window.confirm = vi.fn(() => true); });
afterEach(cleanup);

describe("Painel → DM do beta", () => {
  it("só liga depois de confirmar", async () => {
    const chamadas = abrir(base());
    window.confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Ligar" }));
    expect(chamadas).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Ligar" }));
    await waitFor(() => expect(chamadas).toEqual([["dm_ligar", { p_ligado: true }]]));
  });
  it("não deixa ligar sem o Instagram conectado", () => {
    abrir({ ...base(), conferido_em: null });
    expect(screen.getByRole("button", { name: "Ligar" }).disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toMatch(/ainda não foi conectado/);
  });
  it("edita os textos e segura DM grande demais", async () => {
    const chamadas = abrir(base());
    fireEvent.click(screen.getByRole("button", { name: "Editar textos" }));
    fireEvent.change(screen.getByLabelText("DM"), { target: { value: "ã".repeat(501) } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByRole("alert").textContent).toMatch(/tamanho/);
    fireEvent.change(screen.getByLabelText("DM"), { target: { value: "Novo texto" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(chamadas[0]).toEqual(["dm_salvar", { p_palavra: "BETA", p_dm: "Novo texto", p_respostas: ["Na DM"], p_ate: "2027-01-31" }]));
  });
  it("avisa quando o servidor parou ou o acesso deu erro", () => {
    expect(situacaoDM({ ...base(), conferido_em: "2027-01-01T00:00:00Z" }, Date.parse("2027-01-01T01:00:00Z"))).toMatchObject({ ok: false });
    expect(situacaoDM({ ...base(), erro: "token vencido" }).texto).toContain("token vencido");
    expect(situacaoDM(base()).ok).toBe(true);
  });
});
