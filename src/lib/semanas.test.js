import { beforeEach, describe, expect, it } from "vitest";
import { calcularSequencia, registrarSemana, semanaDe } from "./semanas.js";

const seg = (d) => semanaDe(d);
const AGORA = new Date(2025, 11, 10, 10); // quarta

describe("semanas seguidas", () => {
  beforeEach(() => localStorage.clear());
  it("a semana começa na segunda", () => {
    expect(semanaDe(new Date(2025, 11, 10))).toBe(semanaDe(new Date(2025, 11, 8)));
    expect(semanaDe(new Date(2025, 11, 14))).toBe(semanaDe(new Date(2025, 11, 8)));
    expect(semanaDe(new Date(2025, 11, 15))).not.toBe(semanaDe(new Date(2025, 11, 14)));
  });
  it("conta semanas seguidas e zera quando falta uma sem folga", () => {
    const tres = [0, 7, 14].map((d) => seg(new Date(2025, 10, 26 + d)));
    expect(calcularSequencia(tres, AGORA).seguidas).toBe(3);
    const comBuraco = [seg(new Date(2025, 10, 12)), seg(new Date(2025, 11, 3)), seg(AGORA)];
    expect(calcularSequencia(comBuraco, AGORA).seguidas).toBe(2);
  });
  it("a cada 4 semanas ganha uma folga que segura uma semana perdida", () => {
    const visitas = [0, 7, 14, 21, 35].map((d) => seg(new Date(2025, 10, 5 + d)));
    const r = calcularSequencia(visitas, new Date(2025, 11, 10));
    expect(r.seguidas).toBe(5);
    expect(r.ultimas.some((s) => s.estado === "folga")).toBe(true);
  });
  it("registra uma vez por semana e comemora o marco só uma vez", () => {
    for (const d of [0, 7, 14]) registrarSemana("u1", new Date(2025, 10, 19 + d));
    const r = registrarSemana("u1", AGORA);
    expect(r.seguidas).toBe(4);
    expect(r.marco).toBe(4);
    expect(registrarSemana("u1", AGORA).marco).toBeNull();
  });
});
