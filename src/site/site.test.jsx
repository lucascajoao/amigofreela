import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Site from "./Site.jsx";

afterEach(cleanup);
const preenche = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

describe("site: formulário do beta", () => {
  it("valida, envia os dados certos e agradece", async () => {
    const enviar = vi.fn().mockResolvedValue(true);
    render(<Site enviar={enviar} />);
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    expect(screen.getByRole("alert").textContent).toBe("Diga seu nome.");
    preenche("Seu nome", "Maria Souza");
    preenche("Email", "maria@exemplo.com");
    preenche(/WhatsApp/, "11912345678");
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    expect(screen.getByRole("alert").textContent).toBe("Escolha o que você faz.");
    fireEvent.click(screen.getByRole("radio", { name: /Psicologia/ }));
    fireEvent.click(screen.getByRole("button", { name: "Planilha" }));
    fireEvent.click(screen.getByRole("button", { name: "De cabeça" }));
    preenche("Qual a sua maior dificuldade hoje?", "Esqueço de cobrar");
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    expect(screen.getByRole("alert").textContent).toMatch(/marque que concorda/);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    await screen.findByText("Pedido recebido, Maria!");
    expect(screen.getByText(/liberada, avisamos pelo WhatsApp/)).toBeTruthy();
    expect(enviar).toHaveBeenCalledWith(expect.objectContaining({
      nome: "Maria Souza", email: "maria@exemplo.com", whatsapp: "11912345678", profissao: "psicologia",
      como_organiza: "Planilha, De cabeça", maior_dor: "Esqueço de cobrar", aceite: true,
    }));
  });

  it("robô que preenche o campo escondido não chega ao banco", async () => {
    const enviar = vi.fn();
    const { container } = render(<Site enviar={enviar} />);
    fireEvent.change(container.querySelector(".site-escondido input"), { target: { value: "spam" } });
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    await screen.findByText(/Pedido recebido/);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("erro de conexão vira mensagem clara", async () => {
    render(<Site enviar={vi.fn().mockRejectedValue(new Error("Failed to fetch"))} />);
    preenche("Seu nome", "Jo Lima"); preenche("Email", "jo@ex.com");
    fireEvent.click(screen.getByRole("radio", { name: /Freelancer/ }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Sem conexão/);
  });
});
