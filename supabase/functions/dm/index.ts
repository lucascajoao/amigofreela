// Função dm (Supabase Edge Function): convite do beta por DM para quem comenta a palavra-chave.
//
// Só responde ao relógio (pg_cron, a cada 2 minutos, com o cabeçalho x-agendador). O envio
// nasce desligado: quem liga é quem administra, em Painel → DM do beta. Desligado, a
// função só confere se o acesso ao Instagram está funcionando.
//
// Segredos (Supabase → Edge Functions → Secrets):
//   INSTAGRAM_TOKEN        o token gerado no painel da Meta (obrigatório)
//   INSTAGRAM_APP_SECRET   a chave secreta do app do Instagram (recomendado; ver _shared/dm.js)
// Nenhum dos dois vai para o código, para o banco aberto ou para os registros.
//
// Publicar com: supabase functions deploy dm --no-verify-jwt
import { createClient } from "npm:@supabase/supabase-js@2";
import { criarInstagram, rodada, tokenEmDia } from "../_shared/dm.js";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

// deno-lint-ignore no-explicit-any
async function rpc(nome: string, args: Record<string, unknown> = {}): Promise<any> {
  const { data, error } = await sb.rpc(nome, args);
  if (error) throw new Error(`${nome}: ${error.message}`);
  return data;
}

const banco = {
  config: () => rpc("dm_config"),
  postsVistos: () => rpc("dm_posts_vistos"),
  registrar: (post: unknown, pedidos: unknown) => rpc("dm_registrar", { p_post: post, p_pedidos: pedidos }),
  reservar: (n: number) => rpc("dm_reservar", { p_limite: n }),
  resultado: (c: string, situacao: string, erro: string) => rpc("dm_resultado", { p_comentario: c, p_situacao: situacao, p_erro: erro }),
  respondido: (c: string) => rpc("dm_respondido", { p_comentario: c }),
  devolver: (c: string[]) => rpc("dm_devolver", { p_comentarios: c }),
};

let senha = "";

Deno.serve(async (req) => {
  if (!senha) senha = (await rpc("dm_senha").catch(() => "")) || "";
  if (req.method !== "POST" || !senha || req.headers.get("x-agendador") !== senha) return new Response("não autorizado", { status: 401 });
  try {
    const t = await tokenEmDia({
      semente: (Deno.env.get("INSTAGRAM_TOKEN") ?? "").trim(),
      segredoDoApp: (Deno.env.get("INSTAGRAM_APP_SECRET") ?? "").trim(),
      guardado: await rpc("dm_token"),
      guardar: (novo: unknown) => rpc("dm_guardar_token", { p_token: novo }),
    });
    const r = await rodada({ banco, ig: criarInstagram({ token: t.token }), chave: senha });
    await rpc("dm_estado", { p_conta: r.conta, p_erro: t.aviso || r.aviso || "", p_vence: t.vence ? new Date(t.vence).toISOString() : null });
    return Response.json({ novos: r.novos, enviadas: r.enviadas, falhas: r.falhas });
  } catch (err) {
    const texto = err instanceof Error ? err.message : "erro";
    console.error("dm", texto);
    await rpc("dm_estado", { p_conta: "", p_erro: texto.slice(0, 300), p_vence: null }).catch(() => {});
    return new Response("erro", { status: 500 });
  }
});
