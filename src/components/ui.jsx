// Peças de interface reaproveitadas em todas as telas.
import { useEffect, useRef, useState } from "react";
import { brlCurto, situacao } from "../lib/prazos.js";

// ── Ícones (traço simples, herdam a cor do texto) ──────────────────────────
const P = {
  hoje: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  projetos: "M4 5h16M4 12h16M4 19h10",
  dinheiro: "M3 7h18v12H3zM3 11h18M7 15h3",
  clientes: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5M16 4.5a3.3 3.3 0 0 1 0 6.3M18 14.8c2 .6 3.2 2.5 3.5 5.2",
  mais: "M12 4v16M4 12h16",
  voltar: "M19 12H5M11 6l-6 6 6 6",
  busca: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  check: "M4 12.5l5 5L20 6.5",
  lista: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  quadro: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z",
  editar: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  lixo: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  seta: "M5 12h14M13 6l6 6-6 6",
  sair: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  baixar: "M12 4v11M7 10l5 5 5-5M4 20h16",
  subir: "M12 20V9M7 14l5-5 5 5M4 4h16",
  x: "M6 6l12 12M18 6L6 18",
  alerta: "M12 4l9 16H3L12 4zM12 10v4M12 17h.01",
  relogio: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
};

export function Icone({ nome, ...resto }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...resto}>
      <path d={P[nome]} />
    </svg>
  );
}

// ── Status ──────────────────────────────────────────────────────────────────
export const STATUS_CLASSE = { "Em processo": "processo", "Validação": "validacao", "Ajustes": "ajustes", "Finalizado": "finalizado" };
export const STATUS_COR = { "Em processo": "var(--acento)", "Validação": "var(--suspenso)", "Ajustes": "var(--ajustes)", "Finalizado": "var(--feito)" };
export const STATUS_CURTO = { "Em processo": "Fazendo", "Validação": "Com o cliente", "Ajustes": "Ajustes", "Finalizado": "Finalizado" };

export function Selo({ status }) {
  return <span className={`selo st-${STATUS_CLASSE[status] || "processo"}`}>{status}</span>;
}

// ── Cartão de projeto ───────────────────────────────────────────────────────
export function CartaoProjeto({ f, cliente, onAbrir, onPago, esmaecido, semSelo }) {
  const sit = situacao(f);
  return (
    <div className={`cartao${esmaecido ? " esmaecido" : ""}`} style={{ "--cor": cliente?.cor }} role="button" tabIndex={0}
      onClick={() => onAbrir(f)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onAbrir(f))}>
      <div>
        <div className="cliente">{cliente?.nome || "Sem cliente"}</div>
        <div className="nome">{f.projeto}</div>
      </div>
      <div className={`valor${f.pago ? " pago" : ""}`}>{brlCurto(f.valor)}</div>
      <div className="rodape">
        <span className={`sit tom-${sit.tom}`}>{sit.texto}</span>
        {!semSelo && <Selo status={f.status} />}
        {f.nf === "A emitir" && <span className="tom-cobrar">NF a emitir</span>}
        {onPago && (
          <button type="button" className={`rapido${f.pago ? " feito" : ""}`} onClick={(e) => { e.stopPropagation(); onPago(f); }}
            aria-label={f.pago ? `Desmarcar pagamento de ${f.projeto}` : `Marcar ${f.projeto} como pago`}>
            {f.pago ? <><Icone nome="check" /> Pago</> : "Recebi"}
          </button>
        )}
      </div>
    </div>
  );
}

// ── Campos ──────────────────────────────────────────────────────────────────
export function Campo({ rotulo, dica, children }) {
  return (
    <label className="campo">
      <span>{rotulo}</span>
      {children}
      {dica && <small>{dica}</small>}
    </label>
  );
}

export function Chip({ ativo, cor, onClick, children, bolinha }) {
  return (
    <button type="button" className="chip" aria-pressed={!!ativo} onClick={onClick} style={cor ? { "--cor": cor } : undefined}>
      {bolinha && <i className="bolinha" />}
      {children}
    </button>
  );
}

// ── Folha: janela que sobe de baixo (no computador, fica no centro) ─────────
export function Folha({ titulo, onFechar, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const antes = document.activeElement;
    const alvo = ref.current?.querySelector("input, select, textarea, button:not([data-fechar])");
    alvo?.focus();
    const esc = (e) => e.key === "Escape" && onFechar?.();
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); antes?.focus?.(); };
  }, [onFechar]);
  return (
    <div className="veu" onMouseDown={(e) => e.target === e.currentTarget && onFechar?.()}>
      <div className="folha" role="dialog" aria-modal="true" aria-label={titulo} ref={ref}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

// Pergunta de confirmação, no lugar do window.confirm (que fica feio no app instalado).
export function useConfirmar() {
  const [pedido, setPedido] = useState(null);
  function confirmar(opcoes) {
    return new Promise((resolve) => setPedido({ ...opcoes, resolve }));
  }
  function responder(sim) {
    pedido?.resolve(sim);
    setPedido(null);
  }
  const janela = pedido && (
    <Folha titulo={pedido.titulo} onFechar={() => responder(false)}>
      {pedido.texto && <p>{pedido.texto}</p>}
      <div className="botoes pilha">
        <button type="button" className={`botao${pedido.perigo ? " perigo" : ""}`} onClick={() => responder(true)}>{pedido.sim || "Confirmar"}</button>
        <button type="button" className="botao fantasma" data-fechar onClick={() => responder(false)}>{pedido.nao || "Cancelar"}</button>
      </div>
    </Folha>
  );
  return [confirmar, janela];
}

export function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div role="status" className={`toast${toast.erro ? " erro" : ""}`}>
      <Icone nome={toast.erro ? "alerta" : "check"} />
      {toast.texto}
    </div>
  );
}

export function Carregando({ texto }) {
  return (
    <div className="carregando">
      <img src="/icon-192.png" alt="AmigoFreela" />
      {texto && <p>{texto}</p>}
    </div>
  );
}

export function Marca({ onClick }) {
  return (
    <button type="button" className="marca" onClick={onClick} aria-label="AmigoFreela, ir para Hoje">
      <img src="/icon-192.png" alt="" /> <span>Amigo<b>Freela</b></span>
    </button>
  );
}
