import { describe, expect, it } from "vitest";
import {
  assuntoDoPrazo, assuntoDoResumo, emailAprovado, emailEntrar, emailLancamento, emailPrazo, emailResumo,
  hojeISO, linhasDoResumo, maisDiasISO, montarResumo, todosOsExemplos,
} from "../../supabase/functions/_shared/emails.js";

// Segunda, 14/12/2026, 13h em UTC = 10h em São Paulo.
const AGORA = new Date("2026-12-14T13:00:00Z");
const f = (o) => ({ status: "Em processo", prazo: null, prazo_ajuste: null, hora: null, pago: false, nf: "", ...o });

describe("datas no fuso de São Paulo", () => {
  it("usa o dia de São Paulo, não o de UTC", () => {
    expect(hojeISO(new Date("2026-12-15T01:30:00Z"))).toBe("2026-12-14"); // 22h30 do dia 14 em SP
    expect(maisDiasISO("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("montarResumo", () => {
  const freelas = [
    f({ prazo: "2026-12-14" }),
    f({ prazo: "2026-12-14" }),
    f({ prazo: "2026-12-15" }),
    f({ prazo: "2026-12-10" }), // atrasado
    f({ status: "Validação", prazo: "2026-12-01" }), // com o cliente: não conta
    f({ status: "Ajustes", prazo: "2026-12-01", prazo_ajuste: "2026-12-18" }), // vale o ajuste
    f({ status: "Finalizado", prazo: "2026-12-05" }), // a receber
    f({ status: "Finalizado", prazo: "2026-12-02", pago: true, nf: "A emitir" }), // sem nota
  ];
  it("conta hoje, amanhã, atrasos, semana, cobranças e notas", () => {
    const r = montarResumo(freelas, "freela", AGORA);
    expect(r).toMatchObject({ hojeTotal: 2, amanhaTotal: 1, atrasados: 1, semana: 4, aReceber: 1, semNota: 1, segunda: true });
  });
  it("escreve as frases e o assunto sem nomes nem valores", () => {
    const r = montarResumo(freelas, "freela", AGORA);
    expect(linhasDoResumo(r)).toEqual([
      "1 projeto com atraso.",
      "Hoje: 2 entregas.",
      "Amanhã: 1 entrega.",
      "Nesta semana: 4 entregas.",
      "1 projeto entregue esperando pagamento.",
      "1 projeto pago ainda sem nota fiscal.",
    ]);
    expect(assuntoDoResumo(r)).toBe("Seu resumo, 14/12: 1 projeto com atraso");
  });
  it("na agenda (saúde, aulas) mostra o primeiro horário", () => {
    const r = montarResumo([f({ prazo: "2026-12-14", hora: "14:00" }), f({ prazo: "2026-12-14", hora: "09:30" })], "aulas", AGORA);
    expect(linhasDoResumo(r)[0]).toBe("Hoje: 2 aulas, a primeira às 9h30.");
    expect(assuntoDoResumo(r)).toBe("Seu resumo, 14/12: 2 aulas hoje");
  });
  it("dia sem nada vira um e-mail curto", () => {
    const r = montarResumo([], "saude", AGORA);
    expect(linhasDoResumo(r)).toEqual([]);
    const e = emailResumo({ nome: "Ana Souza", resumo: r, linkApp: "https://x/app/", linkSair: "https://x/sair" });
    expect(e.assunto).toBe("Seu resumo, 14/12: tudo tranquilo");
    expect(e.texto).toContain("Oi, Ana!");
    expect(e.texto).toContain("https://x/sair");
  });
  it("escapa o nome no HTML", () => {
    const e = emailResumo({ nome: "<b>Zé</b>", resumo: montarResumo([], "freela", AGORA), linkApp: "a", linkSair: "b" });
    expect(e.html).not.toContain("<b>Zé");
    expect(e.html).toContain("&lt;b&gt;Zé");
  });
});

const links = { linkApp: "https://x/app/", linkSair: "https://x/sair" };

describe("aviso de prazo", () => {
  it("fala de hoje e de amanhã", () => {
    const r = montarResumo([f({ prazo: "2026-12-14" }), f({ prazo: "2026-12-15" }), f({ prazo: "2026-12-15" })], "freela", AGORA);
    expect(assuntoDoPrazo(r)).toBe("Prazos: 1 entrega hoje e 2 entregas amanhã");
    expect(emailPrazo({ nome: "Ana", resumo: r, ...links }).texto).toContain("• Amanhã: 2 entregas.");
  });
  it("na agenda fala como agenda", () => {
    const r = montarResumo([f({ prazo: "2026-12-15", hora: "10:00" })], "saude", AGORA);
    expect(assuntoDoPrazo(r)).toBe("Amanhã: 1 atendimento");
  });
});

describe("lembrete de lançar", () => {
  it("conta nova convida a lançar o primeiro", () => {
    expect(emailLancamento({ nome: "Bia", profissao: "aulas", contaNova: true, ...links }).assunto).toBe("Vamos lançar sua primeira aula?");
  });
  it("quem parou recebe um lembrete leve", () => {
    const e = emailLancamento({ nome: "Bia", profissao: "freela", contaNova: false, ...links });
    expect(e.assunto).toBe("Tem projeto novo por aí?");
    expect(e.texto).toContain("Algum já foi entregue ou pago?");
  });
});

describe("e-mails do beta", () => {
  it("acesso liberado traz o e-mail da pessoa e a assinatura", () => {
    const e = emailAprovado({ nome: "Caio Lima", email: "caio@x.com", assinatura: "Lucas", ...links });
    expect(e.texto).toContain("Oi, Caio!");
    expect(e.texto).toContain("caio@x.com");
    expect(e.texto).toContain("Lucas do AmigoFreela");
    // Como pôr na tela de início: logo depois de como entrar.
    const linha = "No celular, abra o link no Safari (iPhone) ou no Chrome (Android), entre na sua conta e siga o aviso para pôr o AmigoFreela na tela de início.";
    expect(e.texto).toContain(`direto com o Google.\n\n${linha}\n\n`);
    expect(e.html).toContain(linha);
  });
  it("o segundo lembrete avisa que é o último", () => {
    expect(emailEntrar({ nome: "Caio", email: "caio@x.com", vez: 1, ...links }).texto).not.toContain("último");
    expect(emailEntrar({ nome: "Caio", email: "caio@x.com", vez: 2, ...links }).texto).toContain("último lembrete");
  });
  it("todo e-mail tem o link de parar de receber", () => {
    for (const e of todosOsExemplos({ nome: "Lu", email: "lu@x.com", ...links, agora: AGORA })) {
      expect(e.texto).toContain("https://x/sair");
      expect(e.html).toContain("https://x/sair");
    }
  });
  it("exemplos numerados, um de cada tipo", () => {
    const ex = todosOsExemplos({ nome: "Lu", email: "lu@x.com", ...links, agora: AGORA });
    expect(ex).toHaveLength(9);
    expect(ex[0].assunto).toBe("[Exemplo 1/9] Seu acesso ao beta do AmigoFreela foi liberado");
  });
});

describe("e-mails para quem trabalha com agenda", () => {
  it("não falam em prazo para saúde e aulas", () => {
    const m = { montarResumo, emailPrazo, emailLancamento, emailResumo };
    const agora = new Date("2026-12-16T12:00:00Z");
    const resumo = m.montarResumo([{ status: "Em processo", prazo: "2026-12-16", hora: "14:00" }], "saude", agora);
    const aviso = m.emailPrazo({ nome: "Ana", resumo, linkApp: "https://x", linkSair: "https://y" });
    expect(aviso.texto).not.toMatch(/prazo/i);
    for (const contaNova of [true, false]) {
      const l = m.emailLancamento({ nome: "Ana", profissao: "aulas", contaNova, linkApp: "https://x", linkSair: "https://y" });
      expect(l.texto).not.toMatch(/prazo/i);
    }
    const vazio = m.emailResumo({ nome: "Ana", resumo: m.montarResumo([], "saude", agora), linkApp: "https://x", linkSair: "https://y" });
    expect(vazio.texto).not.toMatch(/prazo/i);
    const freela = m.emailLancamento({ nome: "Ana", profissao: "freela", contaNova: true, linkApp: "https://x", linkSair: "https://y" });
    expect(freela.texto).toMatch(/prazos/);
  });
});

describe("logo", () => {
  it("todos os e-mails abrem com o logo do AmigoFreela", () => {
    for (const e of todosOsExemplos({ nome: "Ana", agora: AGORA, linkApp: "https://x", linkSair: "https://y" })) {
      expect(e.html).toContain('src="https://amigofreela.com.br/logo.png"');
    }
  });
});

describe("e-mails editáveis no Painel", () => {
  it("troca {nome}, separa parágrafos e mantém o link de sair", async () => {
    const { emailAuto } = await import("../../supabase/functions/_shared/emails.js");
    const e = emailAuto({ nome: "Ana Souza", assunto: "Oi {nome}, tudo bem?", corpo: "Faz uns dias.\n\nUm abraço,\nLucas", botao: "Abrir", linkApp: "https://app", linkSair: "https://sair" });
    expect(e.assunto).toBe("Oi Ana, tudo bem?");
    expect(e.html).toContain("Faz uns dias.");
    expect(e.html).toContain("Um abraço,<br>Lucas");
    expect(e.texto).toContain("Parar de receber: https://sair");
  });
});
