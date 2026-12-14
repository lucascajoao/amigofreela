// Função email-diario (Supabase Edge Function).
//
// - POST do agendador (pg_cron, a cada 15 minutos, com o cabeçalho x-agendador):
//   manda o resumo do dia para quem já passou do horário sorteado.
// - GET ou POST com ?sair=<token>: link "Parar de receber" do e-mail.
//
// Segredos (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY      chave do Resend
//   EMAIL_DIARIO_TOKEN  a mesma senha guardada em agendar-email-diario.sql
//   EMAIL_REMETENTE     opcional; padrão "AmigoFreela <avisos@amigofreela.com.br>"
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase já fornece sozinho.
//
// Publicar com: supabase functions deploy email-diario --no-verify-jwt
// (sem JWT porque o link de sair é aberto direto do e-mail; o envio é protegido pelo token).
import { createClient } from "npm:@supabase/supabase-js@2";
import { montarEmail, montarResumo } from "../_shared/resumoDiario.js";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const TOKEN = Deno.env.get("EMAIL_DIARIO_TOKEN") ?? "";
const REMETENTE = Deno.env.get("EMAIL_REMETENTE") ?? "AmigoFreela <avisos@amigofreela.com.br>";
const APP = "https://www.amigofreela.com.br/app/";
const FUNCAO = `${SB_URL}/functions/v1/email-diario`;

const sb = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });

const pagina = (titulo: string, texto: string) => new Response(
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title>
<body style="font-family:Arial,Helvetica,sans-serif;background:#f4ecdf;color:#2b2118;padding:40px 16px;text-align:center">
<h1 style="font-size:22px">${titulo}</h1><p>${texto}</p><p><a href="${APP}" style="color:#D2601A">Abrir o AmigoFreela</a></p></body></html>`,
  { headers: { "Content-Type": "text/html; charset=utf-8" } },
);

async function sair(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return pagina("Link inválido", "Esse link não funciona mais.");
  const { error } = await sb.rpc("sair_do_email_diario", { p_token: token });
  if (error) return pagina("Não deu certo", "Tente de novo mais tarde, ou desligue em Perfil → E-mail diário.");
  return pagina("Pronto", "Você não vai mais receber o resumo diário. Dá para ligar de novo em Perfil → E-mail diário.");
}

async function enviar(para: string, assunto: string, html: string, texto: string, linkSair: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: REMETENTE, to: [para], subject: assunto, html, text: texto,
      headers: { "List-Unsubscribe": `<${linkSair}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function rodada() {
  const { data: lote, error } = await sb.rpc("pegar_emails_do_momento", { p_limite: 50 });
  if (error) throw error;
  let enviados = 0;
  const falhas: string[] = [];
  for (const p of lote ?? []) {
    try {
      // Só colunas que o servidor consegue ler: nomes e valores vêm cifrados.
      const { data: freelas, error: e2 } = await sb.from("freelances")
        .select("status, prazo, prazo_ajuste, hora, pago, nf")
        .eq("user_id", p.user_id);
      if (e2) throw e2;
      const resumo = montarResumo(freelas ?? [], p.profissao);
      const linkSair = `${FUNCAO}?sair=${p.token_sair}`;
      const { assunto, html, texto } = montarEmail({ nome: p.nome, resumo, linkApp: APP, linkSair });
      await enviar(p.email, assunto, html, texto, linkSair);
      enviados++;
    } catch (err) {
      // Sem o e-mail da pessoa no log: só o id da conta.
      falhas.push(p.user_id);
      console.error("email-diario", p.user_id, String(err));
    }
  }
  return { enviados, falhas: falhas.length };
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const tokenSair = url.searchParams.get("sair");
  if (tokenSair) return sair(tokenSair);

  if (req.method !== "POST" || !TOKEN || req.headers.get("x-agendador") !== TOKEN) {
    return new Response("não autorizado", { status: 401 });
  }
  if (!RESEND) return new Response("falta RESEND_API_KEY", { status: 500 });
  try {
    return Response.json(await rodada());
  } catch (err) {
    console.error("email-diario", String(err));
    return new Response("erro", { status: 500 });
  }
});
