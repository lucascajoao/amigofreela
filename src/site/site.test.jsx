import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import SiteReal from "./Site.jsx";
import { situacaoLeva } from "../lib/api.js";

// Nos testes o site não fala com o banco: a leva vem de fora.
const semLeva = async () => null;
const Site = (props) => <SiteReal carregarLeva={semLeva} registrar={() => {}} {...props} />;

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
    fireEvent.click(screen.getByRole("radio", { name: /Profissional da saúde/ }));
    fireEvent.click(screen.getByRole("button", { name: "Planilha" }));
    fireEvent.click(screen.getByRole("button", { name: "De cabeça" }));
    preenche("Qual a sua maior dificuldade hoje?", "Esqueço de cobrar");
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    expect(screen.getByRole("alert").textContent).toMatch(/leu e aceita a política/);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Quero meu convite" }));
    await screen.findByText("Pedido recebido, Maria!");
    expect(screen.getByText(/liberada, avisamos pelo WhatsApp/)).toBeTruthy();
    expect(enviar).toHaveBeenCalledWith(expect.objectContaining({
      nome: "Maria Souza", email: "maria@exemplo.com", whatsapp: "11912345678", profissao: "saude",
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

describe("site: vagas por leva", () => {
  it("mostra quantas vagas restam (número real vindo do banco)", async () => {
    const leva = situacaoLeva({ nome: "dezembro", vagas: 30, aprovados: 18 });
    render(<SiteReal enviar={vi.fn()} carregarLeva={async () => leva} />);
    expect((await screen.findAllByText("12 vagas disponíveis")).length).toBe(2);
    expect(screen.getByRole("meter").getAttribute("aria-valuenow")).toBe("18");
    expect(screen.getByRole("button", { name: "Quero meu convite" })).toBeTruthy();
  });

  it("leva lotada convida para a próxima e continua recebendo pedidos", async () => {
    const enviar = vi.fn().mockResolvedValue(true);
    render(<SiteReal enviar={enviar} carregarLeva={async () => situacaoLeva({ nome: "dezembro", vagas: 30, aprovados: 31 })} />);
    expect(await screen.findByText(/vagas esgotadas por enquanto/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Entre na lista da próxima leva" })).toBeTruthy();
    preenche("Seu nome", "Jo Lima"); preenche("Email", "jo@ex.com");
    fireEvent.click(screen.getByRole("radio", { name: /Freelancer/ }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Entrar na lista da próxima leva" }));
    expect(await screen.findByText(/lista da próxima leva. Quando ela abrir/)).toBeTruthy();
    expect(enviar).toHaveBeenCalled();
  });

  it("sem leva (ou banco fora do ar) o site continua normal", async () => {
    render(<SiteReal enviar={vi.fn()} carregarLeva={async () => { throw new Error("fora"); }} />);
    expect(screen.getByText("Beta fechado · vagas limitadas")).toBeTruthy();
    expect(screen.queryByRole("meter")).toBeNull();
  });

  it("uma vaga só fica no singular", () => {
    expect(situacaoLeva({ nome: "x", vagas: 5, aprovados: 4 })).toMatchObject({ restantes: 1, cheia: false });
    expect(situacaoLeva(null)).toBe(null);
  });
});
