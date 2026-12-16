// Peças de interface reaproveitadas em todas as telas.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { brlCurto, situacao } from "../lib/prazos.js";
import { cap, useTermos } from "../lib/profissoes.js";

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
  semana: "M4 6h16v14H4zM4 10h16M9 3v5M15 3v5",
  editar: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  lixo: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  seta: "M5 12h14M13 6l6 6-6 6",
  sair: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  baixar: "M12 4v11M7 10l5 5 5-5M4 20h16",
  subir: "M12 20V9M7 14l5-5 5 5M4 4h16",
  x: "M6 6l12 12M18 6L6 18",
  alerta: "M12 4l9 16H3L12 4zM12 10v4M12 17h.01",
  relogio: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  nota: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
  email: "M3 6h18v12H3zM3 7l9 6 9-6",
  copiar: "M9 9h11v11H9zM5 15H4V4h11v1",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  balao: "M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5",
  painel: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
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
  const T = useTermos();
  return <span className={`selo st-${STATUS_CLASSE[status] || "processo"}`}>{T.status[status] || status}</span>;
}

// ── Cartão de projeto ───────────────────────────────────────────────────────
// Gestos no celular: deslizar para a esquerda marca (ou desmarca) o pagamento;
// para a direita, avança para a próxima etapa. Os botões continuam valendo.
export const GestosContext = createContext(null);
const LIMIAR = 90;

export function proximaEtapa(f, T) {
  if (!f || f.status === "Finalizado") return null;
  const passo = T.passos?.[f.status]?.[0];
  return passo && passo[0] !== "Ajustes" ? passo[0] : null;
}

function useDeslize(onEsquerda, onDireita) {
  const ini = useRef(null);
  const moveu = useRef(false);
  const [dx, setDx] = useState(0);
  return {
    dx,
    handlers: {
      onTouchStart: (e) => { const t = e.touches[0]; ini.current = { x: t.clientX, y: t.clientY, dir: null }; moveu.current = false; },
      onTouchMove: (e) => {
        const i = ini.current; if (!i) return;
        const t = e.touches[0]; const ddx = t.clientX - i.x; const ddy = t.clientY - i.y;
        if (!i.dir) {
          if (Math.abs(ddx) > 12 && Math.abs(ddx) > Math.abs(ddy) * 1.5) i.dir = "h";
          else if (Math.abs(ddy) > 12) i.dir = "v";
        }
        if (i.dir !== "h") return;
        moveu.current = true;
        if ((ddx < 0 && !onEsquerda) || (ddx > 0 && !onDireita)) return setDx(0);
        setDx(Math.max(-130, Math.min(130, ddx)));
      },
      onTouchEnd: () => {
        if (dx <= -LIMIAR) onEsquerda?.();
        else if (dx >= LIMIAR) onDireita?.();
        setDx(0); ini.current = null;
      },
      onTouchCancel: () => { setDx(0); ini.current = null; },
      onClickCapture: (e) => { if (moveu.current) { e.preventDefault(); e.stopPropagation(); moveu.current = false; } },
    },
  };
}

export function CartaoProjeto({ f, cliente, onAbrir, onPago, esmaecido, semSelo }) {
  const T = useTermos();
  const gestos = useContext(GestosContext);
  const sit = situacao(f, new Date(), T);
  const proxima = gestos?.onAvancar ? proximaEtapa(f, T) : null;
  const { dx, handlers } = useDeslize(
    gestos?.onPago ? () => gestos.onPago(f) : null,
    proxima ? () => gestos.onAvancar(f, proxima) : null,
  );
  return (
    <div className={`deslize${dx ? " ativo" : ""}`} {...handlers}>
      {dx !== 0 && (
        <div className={`deslize-fundo ${dx > 0 ? "direita" : "esquerda"}${Math.abs(dx) >= LIMIAR ? " pronto" : ""}`} aria-hidden="true">
          {dx > 0 ? <span><Icone nome="seta" /> {T.status[proxima] || proxima}</span> : <span>{f.pago ? "Desmarcar pago" : <><Icone nome="check" /> Recebi</>}</span>}
        </div>
      )}
      <div className={`cartao${esmaecido ? " esmaecido" : ""}`} style={{ "--cor": cliente?.cor, transform: dx ? `translateX(${dx}px)` : undefined }} role="button" tabIndex={0}
        onClick={() => onAbrir(f)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onAbrir(f))}>
        <div>
          <div className="cliente">{cliente?.nome || `Sem ${T.cliente}`}</div>
          <div className="nome">{f.projeto}</div>
        </div>
        <div className={`valor${f.pago ? " pago" : ""}`}>{brlCurto(f.valor)}</div>
        <div className="rodape">
          <span className={`sit tom-${sit.tom}`}>{sit.texto}{f.hora && f.status !== "Finalizado" ? ` · ${f.hora}` : ""}</span>
          {!semSelo && <Selo status={f.status} />}
          {f.nf === "A emitir" && <span className="tom-cobrar">{T.nota} a emitir</span>}
          <Icone nome="seta" className="seta-cartao" />
          {onPago && (
            <button type="button" className={`rapido${f.pago ? " feito" : ""}`} onClick={(e) => { e.stopPropagation(); onPago(f); }}
              aria-label={f.pago ? `Desmarcar pagamento de ${f.projeto}` : `Marcar ${f.projeto} como pago`}>
              {f.pago ? <><Icone nome="check" /> Pago</> : "Recebi"}
            </button>
          )}
        </div>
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

// Aviso rápido no rodapé. Pode trazer um botão (ex.: "Desfazer") e, quando algo
// importante acontece (pagamento recebido, entrega), uma pequena comemoração.
export function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div role="status" className={`toast${toast.erro ? " erro" : ""}${toast.festa ? " festa" : ""}`}>
      <Icone nome={toast.erro ? "alerta" : "check"} />
      <span>{toast.texto}</span>
      {toast.acao && <button type="button" className="toast-acao" onClick={toast.acao.fn}>{toast.acao.rotulo}</button>}
    </div>
  );
}

// Enquanto os dados chegam: blocos no formato da tela, em vez de uma tela vazia.
export function Esqueleto() {
  return (
    <div className="esqueleto" role="status" aria-label="Carregando seus dados">
      <i className="e-olho" /><i className="e-titulo" />
      {[0, 1, 2, 3, 4].map((n) => <div key={n} className="e-cartao"><i /><i /><i /></div>)}
    </div>
  );
}

export function Carregando({ texto }) {
  return (
    <div className="carregando">
      <Simbolo titulo="AmigoFreela" />
      {texto && <p>{texto}</p>}
    </div>
  );
}

// Símbolo "ombro a ombro": duas peças que se apoiam formando um A.
// As cores vêm do tema (peça clara = --marca-peca, peça laranja = --acento).
export function Simbolo({ titulo }) {
  return (
    <svg className="simbolo" viewBox="0 0 100 100" role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <g transform="rotate(-4 50 50)">
        <polygon points="8,92 36.68,19 41.81,19 47.74,34.11 25,92" fill="var(--marca-peca)" />
        <polygon points="33.54,55 55.95,55 61.06,68 28.43,68" fill="var(--marca-peca)" />
        <polygon points="42,8 59,8 92,92 75,92" fill="var(--acento)" />
      </g>
    </svg>
  );
}

export function Marca({ onClick }) {
  return (
    <button type="button" className="marca" onClick={onClick} aria-label="AmigoFreela, ir para Hoje">
      <Simbolo /> <span>Amigo<b>Freela</b></span>
    </button>
  );
}

// Foto do perfil: a que a pessoa enviou, a do Google ou as iniciais.
export function Avatar({ perfil, fotoGoogle, grande, ...resto }) {
  const iniciais = (perfil?.nome || "?").trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const foto = perfil?.foto || fotoGoogle;
  return (
    <span className={`avatar${grande ? " grande" : ""}${foto ? " com-foto" : ""}`} {...resto}>
      {foto ? <img src={foto} alt="" referrerPolicy="no-referrer" /> : iniciais}
    </span>
  );
}

export { cap };
