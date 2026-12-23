// Botões com resposta: apagado que explica, segurar para confirmar, interruptor.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { BotaoQueExplica, BotaoSegurar, Girando } from "./components/ui.jsx";
import CartaoLembretes from "./components/Lembretes.jsx";

afterEach(cleanup);

describe("botões com resposta", () => {
  it("botão apagado não envia, mas diz o que falta", () => {
    const enviar = vi.fn((e) => e.preventDefault());
    const explicar = vi.fn();
    const { rerender } = render(<form onSubmit={enviar}><BotaoQueExplica type="submit" pronto={false} motivo="Falta o nome." onExplicar={explicar}>Salvar</BotaoQueExplica></form>);
    const botao = screen.getByRole("button", { name: "Salvar" });
    expect(botao.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(botao);
    expect(enviar).not.toHaveBeenCalled();
    expect(explicar).toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Falta o nome.");
    rerender(<form onSubmit={enviar}><BotaoQueExplica type="submit" pronto motivo="Falta o nome." onExplicar={explicar}>Salvar</BotaoQueExplica></form>);
    expect(screen.getByRole("status").textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it("segurar: toque rápido não confirma; segurar até o fim confirma uma vez", async () => {
    vi.useFakeTimers();
    try {
      const ok = vi.fn();
      render(<BotaoSegurar rotulo="Apagar tudo" onConfirmar={ok} tempo={1000} />);
      const botao = screen.getByRole("button", { name: /Apagar tudo: segure/ });
      fireEvent.pointerDown(botao);
      vi.advanceTimersByTime(300);
      fireEvent.pointerUp(botao);
      vi.advanceTimersByTime(2000);
      expect(ok).not.toHaveBeenCalled();
      fireEvent.click(botao);
      expect(ok).not.toHaveBeenCalled();
      fireEvent.keyDown(botao, { key: "Enter" });
      vi.advanceTimersByTime(1000);
      expect(ok).toHaveBeenCalledTimes(1);
      fireEvent.keyUp(botao, { key: "Enter" });
      fireEvent.pointerDown(botao);
      vi.advanceTimersByTime(1500);
      expect(ok).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it("lembretes viram interruptores", () => {
    const mudar = vi.fn();
    render(<CartaoLembretes prefs={{ ativo: false, hora: 9 }} onMudar={mudar} regime="mei" />);
    const chave = screen.getByRole("switch", { name: /Receber lembretes/ });
    expect(chave.checked).toBe(false);
    fireEvent.click(chave);
  });

  it("rodinha não é lida por leitor de tela", () => {
    const { container } = render(<button type="button" disabled><Girando /> Salvando…</button>);
    expect(container.querySelector(".girando").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: "Salvando…" })).toBeTruthy();
  });
});
