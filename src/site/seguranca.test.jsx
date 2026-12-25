import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Seguranca } from "./seguranca.jsx";

describe("página de segurança", () => {
  it("explica a criptografia sem prometer o impossível", () => {
    render(<Seguranca />);
    expect(screen.getByRole("heading", { name: "Como protegemos seus dados" })).toBeTruthy();
    const texto = document.body.textContent;
    expect(texto).toMatch(/AES-256-GCM/);
    expect(texto).toMatch(/Supabase Vault/);
    expect(texto).toMatch(/não é prontuário/);
    expect(texto).toMatch(/quem tiver o endereço, sem precisar de login/);
    expect(texto).not.toMatch(/nem nós conseguimos ler/i);
  });
});
