import { describe, expect, it } from "vitest";
import { formatarWhatsapp, problemaSenha, soDigitos, whatsappValido } from "./validacao.js";

describe("senha", () => {
  it("pede 8 caracteres com letra e número", () => {
    expect(problemaSenha("abc123")).toMatch(/8 caracteres/);
    expect(problemaSenha("abcdefgh")).toMatch(/letras e números/);
    expect(problemaSenha("12345678")).toMatch(/letras e números/);
    expect(problemaSenha("segredo12")).toBe("");
  });
});

describe("WhatsApp", () => {
  it("aceita celular e fixo brasileiros, com ou sem 55, e vazio", () => {
    expect(whatsappValido("(13) 99999-8888")).toBe(true);
    expect(whatsappValido("+55 13 99999-8888")).toBe(true);
    expect(whatsappValido("1333334444")).toBe(true);
    expect(whatsappValido("")).toBe(true);
    expect(whatsappValido("12345")).toBe(false);
    expect(whatsappValido("(00) 99999-8888")).toBe(false);
  });
  it("guarda só dígitos e mostra formatado", () => {
    expect(soDigitos("(13) 99999-8888")).toBe("13999998888");
    expect(formatarWhatsapp("5513999998888")).toBe("(13) 99999-8888");
  });
});
