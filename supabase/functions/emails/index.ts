// Função emails (Supabase Edge Function): manda todos os e-mails automáticos.
//
// - POST do relógio (pg_cron, a cada 15 minutos, com o cabeçalho x-agendador):
//   manda os e-mails do beta (acesso liberado, lembrete para criar a conta) e os de
//   quem usa o app (resumo, prazo, lembrete de lançar). Ver migracao-emails.sql.
//   Depois, as novidades que quem administra mandou pelo Painel (migracao-v22.sql) e os
//   e-mails editáveis no Painel (quem parou, feedback). Ver migracao-v15.sql.
// - POST do relógio com {"exemplos": true}: manda um exemplo de cada e-mail para
//   quem administra o app (tabela admins), para revisar os textos.
// - ?sair=<token>: link "Parar de receber". Abrir mostra um botão de confirmar
//   (assim o leitor de links do e-mail não desliga sozinho); o POST desliga.
//
// Segredos (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY    chave do Resend (a única obrigatória)
//   EMAIL_REMETENTE   opcional; padrão "AmigoFreela <avisos@amigofreela.com.br>"
//   EMAIL_ASSINATURA  opcional; quem assina os e-mails do beta (padrão "Lucas")
// A senha do relógio fica no cofre do banco (migracao-emails.sql); ninguém copia.
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase já fornece sozinho.
//
// Publicar com: supabase functions deploy emails --no-verify-jwt
// (sem JWT porque o link de sair é aberto direto do e-mail; o resto é protegido pela senha do relógio).
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  emailAprovado, emailAuto, emailEntrar, emailLancamento, emailPrazo, emailResumo, montarResumo, todosOsExemplos,
} from "../_shared/emails.js";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const REMETENTE = Deno.env.get("EMAIL_REMETENTE") ?? "AmigoFreela <avisos@amigofreela.com.br>";
const ASSINATURA = Deno.env.get("EMAIL_ASSINATURA") ?? "Lucas";
// Só serve enquanto o domínio não foi verificado no Resend, e só entrega para a dona da conta do Resend.
const REMETENTE_PROVISORIO = "AmigoFreela <onboarding@resend.dev>";
const APP = "https://www.amigofreela.com.br/app/";
const FUNCAO = `${SB_URL}/functions/v1/emails`;

const sb = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const linkSair = (token: string) => `${FUNCAO}?sair=${token}`;

const pagina = (titulo: string, miolo: string) => new Response(
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>
<body style="font-family:Arial,Helvetica,sans-serif;background:#f4ecdf;color:#2b2118;padding:40px 16px;text-align:center">
<h1 style="font-size:22px">${titulo}</h1>${miolo}<p><a href="${APP}" style="color:#D2601A">Abrir o AmigoFreela</a></p></body></html>`,
  { headers: { "Content-Type": "text/html; charset=utf-8" } },
);

async function sair(token: string, confirmar: boolean) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return pagina("Link inválido", "<p>Esse link não funciona mais.</p>");
  if (!confirmar) {
    return pagina("Parar de receber e-mails?",
      `<p>Você não vai mais receber os e-mails do AmigoFreela.</p>
<form method="post"><button type="submit" style="background:#D2601A;color:#fff;border:0;border-radius:10px;padding:12px 20px;font-size:16px;font-weight:bold">Parar de receber</button></form>`);
  }
  const { error } = await sb.rpc("sair_dos_emails", { p_token: token });
  if (error) return pagina("Não deu certo", "<p>Tente de novo mais tarde, ou desligue em Perfil → E-mails.</p>");
  return pagina("Pronto", "<p>Você não vai mais receber esses e-mails. Quem usa o app pode ligar de novo em Perfil → E-mails.</p>");
}

type Email = { assunto: string; html: string; texto: string };

async function enviar(para: string, e: Email, sairLink: string, de = REMETENTE) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: de, to: [para], subject: e.assunto, html: e.html, text: e.texto,
      headers: { "List-Unsubscribe": `<${sairLink}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
  await esperar(600); // o Resend aceita poucas mensagens por segundo
}

async function rodada() {
  let enviados = 0;
  let falhas = 0;

  // Beta: acesso liberado e lembrete para quem ainda não criou a conta.
  const { data: beta, error: e1 } = await sb.rpc("pegar_avisos_beta", { p_limite: 20 });
  if (e1) throw e1;
  for (const b of beta ?? []) {
    try {
      const base = { nome: b.nome, email: b.email, assinatura: ASSINATURA, linkApp: APP, linkSair: linkSair(b.token_sair) };
      const e = b.tipo === "aprovado" ? emailAprovado(base) : emailEntrar({ ...base, vez: b.vez });
      await enviar(b.email, e, base.linkSair);
      enviados++;
    } catch (err) {
      falhas++;
      console.error("emails beta", b.pedido, String(err)); // sem o e-mail da pessoa no log
    }
  }

  // Quem usa o app: resumo, prazo ou lembrete de lançar (no máximo um por dia).
  const { data: lote, error: e2 } = await sb.rpc("pegar_emails_do_momento", { p_limite: 50 });
  if (e2) throw e2;
  for (const p of lote ?? []) {
    try {
      const base = { nome: p.nome, linkApp: APP, linkSair: linkSair(p.token_sair) };
      let e: Email;
      if (p.tipo === "lancamento") {
        e = emailLancamento({ ...base, profissao: p.profissao, contaNova: p.conta_nova });
      } else {
        // Só colunas que o servidor consegue ler: nomes e valores vêm cifrados.
        // De 1000 em 1000, o máximo que o banco devolve por consulta.
        const freelas: Record<string, unknown>[] = [];
        for (let i = 0; ; i += 1000) {
          const { data, error } = await sb.from("freelances")
            .select("status, prazo, prazo_ajuste, hora, pago, nf, serie_regra")
            .eq("user_id", p.user_id)
            .or(`profissao.is.null,profissao.eq.${p.profissao === "psicologia" ? "saude" : p.profissao}`)
            .order("id").range(i, i + 999);
          if (error) throw error;
          freelas.push(...(data ?? []));
          if ((data ?? []).length < 1000) break;
        }
        const resumo = montarResumo(freelas, p.profissao);
        e = p.tipo === "prazo" ? emailPrazo({ ...base, resumo }) : emailResumo({ ...base, resumo });
      }
      await enviar(p.email, e, base.linkSair);
      enviados++;
    } catch (err) {
      falhas++;
      console.error("emails", p.user_id, String(err));
    }
  }

  // Novidades por profissão: só o que quem administra pôs na fila pelo Painel.
  const { data: novidades, error: e4 } = await sb.rpc("pegar_novidades", { p_limite: 30 });
  if (e4) console.error("emails novidades", e4.message);
  for (const a of novidades ?? []) {
    try {
      const e = emailAuto({ nome: a.nome, assunto: a.assunto, corpo: a.corpo, botao: a.botao, linkApp: APP, linkSair: linkSair(a.token_sair) });
      await enviar(a.email, e, linkSair(a.token_sair));
      enviados++;
    } catch (err) {
      falhas++;
      console.error("emails novidades", a.user_id, String(err));
      await sb.rpc("novidade_falhou", { p_envio: a.envio }); // aparece no Painel e dá para mandar de novo
    }
  }

  // Por último, os e-mails do Painel (quem parou de usar, pedido de feedback).
  // Se der erro aqui, os de cima já foram e seguem iguais.
  const { data: autos, error: e3 } = await sb.rpc("pegar_emails_auto", { p_limite: 30 });
  if (e3) console.error("emails auto", e3.message);
  for (const a of autos ?? []) {
    try {
      const e = emailAuto({ nome: a.nome, assunto: a.assunto, corpo: a.corpo, botao: a.botao, linkApp: APP, linkSair: linkSair(a.token_sair) });
      await enviar(a.email, e, linkSair(a.token_sair));
      enviados++;
    } catch (err) {
      falhas++;
      console.error("emails auto", a.user_id, String(err));
    }
  }
  return { enviados, falhas };
}

async function exemplos() {
  const { data: admins, error } = await sb.rpc("emails_dos_admins");
  if (error) throw error;
  let enviados = 0;
  for (const a of admins ?? []) {
    const sairLink = `${FUNCAO}?sair=00000000-0000-0000-0000-000000000000`; // exemplo: não desliga nada
    let de = REMETENTE;
    for (const e of todosOsExemplos({ nome: a.nome, email: a.email, linkApp: APP, linkSair: sairLink })) {
      try {
        await enviar(a.email, e, sairLink, de);
      } catch (err) {
        // Domínio ainda não verificado no Resend: tenta pelo remetente provisório.
        if (de === REMETENTE && /Resend 403/.test(String(err))) {
          de = REMETENTE_PROVISORIO;
          await enviar(a.email, e, sairLink, de);
        } else throw err;
      }
      enviados++;
    }
  }
  return { exemplos: enviados };
}

let senha = "";
async function senhaDoRelogio() {
  if (!senha) {
    const { data } = await sb.rpc("token_dos_emails");
    senha = typeof data === "string" ? data : "";
  }
  return senha;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const tokenSair = url.searchParams.get("sair");
  if (tokenSair) return sair(tokenSair, req.method === "POST");

  const certa = await senhaDoRelogio();
  if (req.method !== "POST" || !certa || req.headers.get("x-agendador") !== certa) {
    return new Response("não autorizado", { status: 401 });
  }
  if (!RESEND) return new Response("falta RESEND_API_KEY", { status: 500 });
  try {
    const corpo = await req.json().catch(() => ({}));
    return Response.json(corpo?.exemplos ? await exemplos() : await rodada());
  } catch (err) {
    console.error("emails", String(err));
    return new Response("erro", { status: 500 });
  }
});
