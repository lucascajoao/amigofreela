// DM do beta: quem comenta a palavra-chave num post do Instagram do AmigoFreela
// recebe por DM o link para pedir o convite. Aqui ficam as regras, sem banco e sem
// segredo, para os testes rodarem com um Instagram de mentira. Quem usa: functions/dm.
//
// Por que consultar de tempos em tempos, e não receber avisos (webhooks) da Meta:
// os avisos de comentário exigem Advanced Access, que passa por análise da Meta. Ler os
// comentários da própria conta pede só Standard Access.
//
// A Meta tem dois tipos de acesso. Apps criados desde o fim de outubro de 2026 só têm o
// "Unified login": o token começa com EAA, fala com graph.facebook.com e a conta vem da lista
// de contas ligadas a ele. Os apps mais antigos usam o login do Instagram (token IG...).
export const CONTA = "amigofreela"; // nunca mandar em nome de outra conta que o mesmo acesso alcance
const ANTIGO = "https://graph.instagram.com/v26.0";
const NOVO = "https://graph.facebook.com/v26.0";
export const tokenAntigo = (token) => String(token).startsWith("IG");
const DIA = 86400000;
export const JANELA_DIAS = 7; // a Meta aceita a DM até 7 dias depois do comentário

const limpar = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// A palavra precisa aparecer inteira: "Beta!" vale, "alfabeta" não.
export function temPalavra(texto, palavra) {
  const p = limpar(palavra).trim();
  if (!p) return false;
  return limpar(texto).split(/[^\p{L}\p{N}]+/u).includes(p);
}

// Erro devolvido pela Meta. "certo" quer dizer que ela respondeu e recusou: a mensagem não
// saiu. Sem resposta, ou com erro 5xx, não dá para saber, e nesse caso nunca se tenta de novo.
export class ErroDaMeta extends Error {
  constructor(status, corpo) {
    const e = corpo?.error || {};
    super(String(e.message || `HTTP ${status}`).slice(0, 200));
    this.codigo = e.code ?? null;
    this.subcodigo = e.error_subcode ?? null;
    this.certo = status >= 400 && status < 500 && Boolean(corpo?.error);
    this.limite = [4, 17, 32, 613, 80002, 80006].includes(this.codigo);
    this.token = this.codigo === 190;
  }
}

export function criarInstagram({ token, buscar = fetch, espera = 15000 }) {
  const antigo = tokenAntigo(token);
  const API = antigo ? ANTIGO : NOVO;
  // O token vai sempre no cabeçalho, para não aparecer em endereço nem em registro de erro.
  async function chamar(caminho, { metodo = "GET", corpo } = {}) {
    const r = await buscar(`${API}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
      ...(corpo ? { body: JSON.stringify(corpo) } : {}),
      signal: AbortSignal.timeout(espera),
    });
    const dados = await r.json().catch(() => null);
    if (!r.ok || dados?.error) throw new ErroDaMeta(r.status, dados);
    return dados;
  }
  return {
    async conta() {
      const contas = antigo ? [await chamar("/me?fields=user_id,username")] : (await chamar("/me/assigned_instagram_accounts?fields=id,username&limit=50"))?.data || [];
      const c = contas.find((x) => limpar(x.username) === CONTA);
      if (!c) throw new Error(contas.length ? `O acesso é de outra conta (${contas.map((x) => `@${x.username}`).join(", ").slice(0, 100)}), não de @${CONTA}` : `O acesso não alcança a conta @${CONTA}`);
      return { user_id: String(c.user_id || c.id), username: c.username };
    },
    posts: async (conta) => (await chamar(`/${conta}/media?fields=id,permalink,caption,timestamp,comments_count&limit=25`))?.data || [],
    async comentarios(post, paginas = 6) {
      const todos = [];
      let depois = "";
      for (let i = 0; i < paginas; i++) {
        const d = await chamar(`/${post}/comments?fields=id,text,timestamp,username,from&limit=50${depois ? `&after=${encodeURIComponent(depois)}` : ""}`);
        todos.push(...(d?.data || []));
        depois = d?.paging?.next ? d?.paging?.cursors?.after : "";
        if (!depois) break;
      }
      return todos;
    },
    mandarDM: (conta, comentario, texto) => chamar(`/${conta}/messages`, { metodo: "POST", corpo: { recipient: { comment_id: comentario }, message: { text: texto } } }),
    responder: (comentario, texto) => chamar(`/${comentario}/replies`, { metodo: "POST", corpo: { message: texto } }),
  };
}

// Escolhe os comentários que pedem o convite: têm a palavra, são de outra pessoa, vieram
// depois de ligar e ainda estão dentro dos 7 dias.
export function pedidosDoPost({ post, comentarios, palavra, desde, conta, agora = Date.now() }) {
  const inicio = Math.max(new Date(desde).getTime(), agora - JANELA_DIAS * DIA);
  return comentarios
    .filter((c) => c.id && temPalavra(c.text, palavra))
    .filter((c) => new Date(c.timestamp).getTime() >= inicio)
    .map((c) => ({ comentario: String(c.id), post: String(post.id), quem: String(c.from?.id || c.username || c.from?.username || ""), usuario: c.username || c.from?.username || "", quando: c.timestamp }))
    .filter((c) => c.usuario !== conta.username && c.quem !== String(conta.user_id))
    .sort((a, b) => new Date(a.quando) - new Date(b.quando));
}

// Quem comentou vira um código que não dá para desfazer sem a chave: serve só para não
// mandar duas DMs para a mesma pessoa no mesmo post. O @ nunca é guardado.
export async function codigoDaPessoa(quem, chave) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const h = await crypto.subtle.sign("HMAC", k, enc.encode(quem));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Uma rodada. `banco` tem as funções de banco (ver functions/dm); `ig` fala com o Instagram.
export async function rodada({ banco, ig, chave, agora = Date.now(), pausa = 400 }) {
  const cfg = await banco.config();
  const conta = await ig.conta();
  const total = { novos: 0, enviadas: 0, falhas: 0, conta: conta.username };
  if (!cfg.ligado) return total;

  // 1. Lê só os posts em que o número de comentários mudou desde a última vez.
  const vistos = await banco.postsVistos();
  let falhaDeLeitura = null;
  for (const post of await ig.posts(conta.user_id)) {
    const n = Number(post.comments_count || 0);
    if (!n || vistos[post.id] === n) continue;
    try {
      const pedidos = pedidosDoPost({ post, comentarios: await ig.comentarios(post.id), palavra: cfg.palavra, desde: cfg.desde, conta, agora });
      const linhas = [];
      // Sem saber quem comentou, o próprio comentário vira a pessoa: continua no máximo uma DM por comentário.
      for (const p of pedidos) linhas.push({ comentario: p.comentario, pessoa: await codigoDaPessoa(p.quem || `comentario:${p.comentario}`, chave), quando: p.quando });
      total.novos += await banco.registrar({ id: post.id, link: post.permalink || "", titulo: String(post.caption || "").split("\n")[0].slice(0, 80), comentarios: n }, linhas);
    } catch (e) {
      if (e.token || e.limite) throw e;
      falhaDeLeitura = e; // os outros posts seguem; este volta na próxima rodada
    }
  }

  // 2. Manda. O banco marca cada um como "enviando" antes de sair daqui, então duas rodadas
  // ao mesmo tempo, ou uma queda no meio, nunca mandam a mesma DM duas vezes.
  const lote = await banco.reservar(20);
  for (const [i, p] of lote.entries()) {
    try {
      await ig.mandarDM(conta.user_id, p.comentario, p.dm);
    } catch (e) {
      total.falhas++;
      if (e instanceof ErroDaMeta && e.certo) await banco.resultado(p.comentario, e.limite || e.token ? "esperar" : "falhou", `${e.codigo ?? "?"}${e.subcodigo ? `/${e.subcodigo}` : ""}: ${e.message}`);
      else await banco.resultado(p.comentario, "incerto", "Sem resposta clara da Meta");
      if (e.limite || e.token) {
        await banco.devolver(lote.slice(i + 1).map((x) => x.comentario)); // os que ainda nem tentaram voltam para a fila
        throw e;
      }
      continue;
    }
    total.enviadas++;
    await banco.resultado(p.comentario, "enviada", "");
    // 3. A resposta pública só sai depois da DM, porque diz que ela já chegou.
    if (p.resposta) {
      try { await ig.responder(p.comentario, p.resposta); await banco.respondido(p.comentario); }
      catch (e) { falhaDeLeitura ??= e; }
    }
    if (pausa) await new Promise((r) => setTimeout(r, pausa));
  }
  if (falhaDeLeitura) total.aviso = falhaDeLeitura.message;
  return total;
}

// Token: Lucas cola um no segredo INSTAGRAM_TOKEN; daí em diante o servidor renova sozinho e
// guarda o novo no cofre. A Meta dá 60 dias e só renova token com mais de 24 horas.
// Isso vale só para o acesso antigo. O novo (EAA) não se renova assim: usa-se como veio.
export async function tokenEmDia({ semente, segredoDoApp = "", guardado, guardar, buscar = fetch, agora = Date.now() }) {
  if (!semente) throw new Error("Falta o segredo INSTAGRAM_TOKEN");
  if (!tokenAntigo(semente)) return { token: semente, vence: null };
  const marca = await codigoDaPessoa("semente", semente);
  const pedir = async (url) => {
    const r = await buscar(url, { signal: AbortSignal.timeout(15000) });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.access_token) throw new ErroDaMeta(r.status, d);
    return { marca, token: d.access_token, em: agora, vence: agora + Number(d.expires_in || 0) * 1000 };
  };
  if (guardado?.marca !== marca) {
    let novo = { marca, token: semente, em: agora, vence: null };
    // Se o painel da Meta entregar um token curto, a troca pelo de 60 dias precisa do segredo do app.
    if (segredoDoApp) {
      try { novo = await pedir(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(segredoDoApp)}&access_token=${encodeURIComponent(semente)}`); }
      catch { /* já era de 60 dias: segue com ele */ }
    }
    await guardar(novo);
    return novo;
  }
  // Renova toda semana; o primeiro, com 25 horas, para logo saber a validade.
  if (agora - guardado.em < (guardado.vence ? 7 * DIA : DIA + 3600000)) return guardado;
  try {
    const novo = await pedir(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(guardado.token)}`);
    await guardar(novo);
    return novo;
  } catch (e) {
    return { ...guardado, aviso: `Não renovei o acesso ao Instagram: ${e.message}` };
  }
}
