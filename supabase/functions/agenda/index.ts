// Função agenda (Supabase Edge Function): entrega a agenda para o calendário do celular.
//
// O endereço que a pessoa copia é https://www.amigofreela.com.br/agenda/<segredo>.ics; a Vercel
// repassa para cá (vercel.json). O segredo é a única credencial, porque calendário não faz login.
// O que sai: dias, horários e uma palavra genérica. Ver migracao-v21.sql e _shared/agenda.js.
//
// Publicar com: supabase functions deploy agenda --no-verify-jwt
// Não registra o endereço nos logs. SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase fornece.
import { createClient } from "npm:@supabase/supabase-js@2";
import { responderAgenda } from "../_shared/agenda.js";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve((req) => responderAgenda(req, async (token: string) => {
  const { data, error } = await sb.rpc("agenda_do_endereco", { p_token: token });
  if (error) {
    console.error("agenda", error.code, error.message);
    throw error;
  }
  return data;
}));
