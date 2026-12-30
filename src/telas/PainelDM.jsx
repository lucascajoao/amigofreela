// Painel → DM do beta: quem comenta a palavra-chave num post do Instagram recebe o link do convite.
// Quem lê os comentários e manda é o servidor (supabase/functions/dm); aqui se liga, edita e acompanha.
import { useState } from "react";
import * as api from "../lib/api.js";

const quando = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const dia = (iso) => (iso ? new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("pt-BR") : "");
export const LIMITE_DM = 1000; // bytes, limite da Meta: letra com acento conta como duas
export const tamanhoDM = (t) => new TextEncoder().encode(t).length;
const soma = (posts, k) => posts.reduce((t, p) => t + Number(p[k] || 0), 0);

// O servidor confere o Instagram a cada 2 minutos. Sem notícia há 15, algo parou.
export function situacaoDM(d, agora = Date.now()) {
  if (!d.conferido_em) return { ok: false, texto: "O Instagram ainda não foi conectado." };
  if (d.erro) return { ok: false, texto: `O Instagram respondeu com erro: ${d.erro}` };
  if (agora - new Date(d.conferido_em).getTime() > 15 * 60000) return { ok: false, texto: `Sem notícia do servidor desde ${quando(d.conferido_em)}.` };
  return { ok: true, texto: `Conectado como @${d.conta}. Conferido em ${quando(d.conferido_em)}.` };
}

function erroDoTexto(e) {
  if (!/^[\p{L}\p{N}]{2,20}$/u.test(e.palavra.trim())) return "A palavra precisa ser uma só, de 2 a 20 letras, sem espaço.";
  if (!e.dm.trim()) return "Escreva a mensagem da DM.";
  if (tamanhoDM(e.dm.trim()) > LIMITE_DM) return "A DM passou do tamanho que o Instagram aceita.";
  return "";
}

export default function PainelDM({ sb, dados, agir }) {
  const [editando, setEditando] = useState(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  if (!dados) return <p className="vazio">Rode a migração v24 no Supabase para usar a DM do beta.</p>;
  const s = situacaoDM(dados);

  async function fazer(fn, ok) {
    if (ocupado) return;
    setOcupado(true);
    try { await agir(fn, ok); } finally { setOcupado(false); }
  }
  function ligar() {
    if (!window.confirm(`Ligar a DM do beta?\n\nDaqui em diante, quem comentar ${dados.palavra} em qualquer post de @${dados.conta} recebe a DM e uma resposta pública. Comentários de antes não contam.`)) return;
    fazer(() => api.ligarDM(sb, true), "DM do beta ligada");
  }
  async function salvar(ev) {
    ev.preventDefault();
    const falta = erroDoTexto(editando);
    setErro(falta);
    if (falta) return;
    await fazer(() => api.salvarDM(sb, { ...editando, palavra: editando.palavra.trim(), dm: editando.dm.trim(), respostas: editando.respostas.map((r) => r.trim()).filter(Boolean) }), "Textos salvos");
    setEditando(null);
  }

  if (editando) {
    const set = (k) => (ev) => setEditando({ ...editando, [k]: ev.target.value });
    return (
      <form className="painel-secao form-email-auto" onSubmit={salvar}>
        <label>Palavra que a pessoa comenta<input value={editando.palavra} maxLength={20} onChange={set("palavra")} /></label>
        <label>DM<textarea rows={12} value={editando.dm} onChange={set("dm")} /></label>
        <p className="painel-dica">{tamanhoDM(editando.dm.trim())} de {LIMITE_DM}. Letra com acento conta como duas. Mantenha ?ref=dm no link, para contar os cliques.</p>
        {editando.respostas.map((r, i) => (
          <label key={i}>Resposta pública {i + 1}<textarea rows={3} value={r} maxLength={500} onChange={(ev) => setEditando({ ...editando, respostas: editando.respostas.map((x, j) => (j === i ? ev.target.value : x)) })} /></label>
        ))}
        <p className="painel-dica">As respostas se alternam. Deixe todas vazias para mandar só a DM.</p>
        <label>Parar sozinho depois de<input type="date" value={editando.ate} onChange={set("ate")} /></label>
        {erro && <p className="aviso" role="alert">{erro}</p>}
        <div className="botoes">
          <button type="submit" className="botao" disabled={ocupado}>Salvar</button>
          <button type="button" className="botao linha" onClick={() => { setEditando(null); setErro(""); }}>Cancelar</button>
        </div>
      </form>
    );
  }

  const NUMEROS = [["pediram", soma(dados.posts, "pedidos")], ["DMs enviadas", soma(dados.posts, "enviadas")], ["cliques no link", dados.cliques], ["pedidos de convite", dados.pedidos_beta], ["falhas", soma(dados.posts, "falhas")]];
  return (
    <section className="painel-secao" aria-label="DM do beta">
      <p className="painel-dica">Quem comenta <b>{dados.palavra}</b> num post recebe por DM o link do convite, em até uns 2 minutos, e no máximo uma vez por post.</p>
      <div className="painel-leva">
        <p><b>{dados.valendo ? "Ligada" : dados.ligado ? "Parada: passou da data" : "Desligada"}</b>{dados.valendo && dados.desde ? `, desde ${quando(dados.desde)}` : ""}{dados.ate ? `. Para sozinha depois de ${dia(dados.ate)}.` : "."}</p>
        <p className="dica-pequena" role={s.ok ? undefined : "alert"}>{s.texto}{s.ok && dados.token_vence ? ` O acesso vale até ${dia(dados.token_vence)} e se renova sozinho.` : ""}</p>
        <div className="botoes">
          {dados.ligado
            ? <button type="button" className="botao pequeno linha" disabled={ocupado} onClick={() => fazer(() => api.ligarDM(sb, false), "DM do beta desligada")}>Desligar</button>
            : <button type="button" className="botao pequeno" disabled={ocupado || !s.ok} onClick={ligar}>Ligar</button>}
          <button type="button" className="botao pequeno linha" onClick={() => setEditando({ palavra: dados.palavra, dm: dados.dm, respostas: [0, 1, 2].map((i) => dados.respostas[i] || "").concat(dados.respostas.slice(3)), ate: dados.ate || "" })}>Editar textos</button>
        </div>
      </div>
      <ul className="painel-barras" aria-label="Números da DM">
        {NUMEROS.map(([r, n]) => <li key={r}><span>{r}</span><i style={{ width: `${Math.min(100, (n / Math.max(1, NUMEROS[0][1], dados.cliques)) * 100)}%` }} /><b>{n}</b></li>)}
      </ul>
      {!dados.posts.length && <p className="vazio">Ninguém pediu por comentário ainda.</p>}
      <ul className="painel-lista">
        {dados.posts.map((p) => (
          <li key={p.id} className="painel-item">
            <div className="painel-topo"><strong>{p.titulo || "Post sem legenda"}</strong><small>{quando(p.ultimo)}</small></div>
            <p>{p.pedidos} {Number(p.pedidos) === 1 ? "pediu" : "pediram"} · {p.enviadas} {Number(p.enviadas) === 1 ? "enviada" : "enviadas"}{Number(p.na_fila) ? ` · ${p.na_fila} na fila` : ""}{Number(p.falhas) ? ` · ${p.falhas} com falha` : ""}</p>
            {/^https:\/\/www\.instagram\.com\//.test(p.link) && <a className="ligacao" href={p.link} target="_blank" rel="noreferrer">Ver o post</a>}
          </li>
        ))}
      </ul>
      {dados.falhas.length > 0 && (
        <details><summary>Falhas ({dados.falhas.length})</summary>
          <p className="painel-dica">&quot;Incerto&quot; quer dizer que a Meta não confirmou. Não mandamos de novo, para ninguém receber duas vezes: confira nas mensagens do Instagram.</p>
          <ul className="painel-lista">{dados.falhas.map((f) => <li key={f.comentario} className="painel-item tipo-problema"><p>{f.titulo || "Post"} · {quando(f.mudou_em)}</p><p className="painel-contato">{f.situacao === "incerto" ? "Incerto" : "Não saiu"}: {f.erro}</p></li>)}</ul>
        </details>
      )}
    </section>
  );
}
