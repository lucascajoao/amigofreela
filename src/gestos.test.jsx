import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CartaoProjeto, Esqueleto, GestosContext, proximaEtapa } from "./components/ui.jsx";
import { TermosProvider, termos } from "./lib/profissoes.js";
import { recebidoNoMes } from "./telas/Dinheiro.jsx";
import { hojeISO } from "./lib/prazos.js";

afterEach(cleanup);

const T = termos("freela");
const f = { id: "f1", projeto: "Cap. 1", valor: 100, status: "Em processo", prazo: "2099-01-01", pago: false, nf: "" };

function montar(gestos, onAbrir = vi.fn()) {
  render(
    <TermosProvider value={T}>
      <GestosContext.Provider value={gestos}>
        <CartaoProjeto f={f} onAbrir={onAbrir} />
      </GestosContext.Provider>
    </TermosProvider>,
  );
  return screen.getByRole("button", { name: /Cap. 1/ });
}

function deslizar(el, dx, dy = 0) {
  fireEvent.touchStart(el, { touches: [{ clientX: 200, clientY: 100 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: 200 + dx / 2, clientY: 100 + dy / 2 }] });
  fireEvent.touchMove(el, { touches: [{ clientX: 200 + dx, clientY: 100 + dy }] });
  fireEvent.touchEnd(el);
}

describe("gestos no cartão", () => {
  it("próxima etapa segue a ordem da profissão e não pula para ajustes", () => {
    expect(proximaEtapa({ status: "Em processo" }, T)).toBe("Validação");
    expect(proximaEtapa({ status: "Finalizado" }, T)).toBeNull();
    expect(proximaEtapa({ status: "Em processo" }, termos("saude"))).toBe("Finalizado");
  });

  it("arrastar para a esquerda marca pago; para a direita avança a etapa", () => {
    const g = { onPago: vi.fn(), onAvancar: vi.fn() };
    const cartao = montar(g);
    deslizar(cartao, -120);
    expect(g.onPago).toHaveBeenCalledWith(f);
    deslizar(cartao, 120);
    expect(g.onAvancar).toHaveBeenCalledWith(f, "Validação");
  });

  it("arrasto curto ou na vertical não faz nada", () => {
    const g = { onPago: vi.fn(), onAvancar: vi.fn() };
    const cartao = montar(g);
    deslizar(cartao, -40);
    deslizar(cartao, -120, 300);
    expect(g.onPago).not.toHaveBeenCalled();
    expect(g.onAvancar).not.toHaveBeenCalled();
  });

  it("sem gestos, o cartão continua abrindo no toque", () => {
    const abrir = vi.fn();
    fireEvent.click(montar(null, abrir));
    expect(abrir).toHaveBeenCalled();
  });

  it("o esqueleto avisa leitores de tela que está carregando", () => {
    render(<Esqueleto />);
    expect(screen.getByRole("status", { name: "Carregando seus dados" })).toBeTruthy();
  });

  it("recebido no mês conta só o que foi pago neste mês", () => {
    const mes = hojeISO().slice(0, 7);
    expect(recebidoNoMes([
      { pago: true, valor: 100, pago_em: `${mes}-02` },
      { pago: true, valor: 50, pago_em: "2001-01-01" },
      { pago: false, valor: 70, prazo: `${mes}-03` },
    ])).toBe(100);
  });
});
