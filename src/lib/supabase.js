import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Sem as variáveis de ambiente, o app mostra uma tela de configuração
// em vez de quebrar em silêncio.
export const supabase = url && key ? createClient(url, key) : null;
