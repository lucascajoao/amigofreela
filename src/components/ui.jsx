// Peças de interface reaproveitadas em todas as telas.
import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { brlCurto, situacao, valorCheio } from "../lib/prazos.js";
import { cap, useTermos } from "../lib/profissoes.js";
import { ehPagamento, nomeDe, ondeEstaPago, semCobranca, situacaoPacote, venceu } from "../lib/pacote.js";
import { textoPagas } from "../lib/parcelas.js";
import { etiquetaRepete } from "../lib/serie.js";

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
  repetir: "M4 11a8 8 0 0 1 14-4.5M18 2.5v4h-4M20 13a8 8 0 0 1-14 4.5M6 21.5v-4h4",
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
export const STATUS_CLASSE = { "Orçamento": "validacao", "Marcado": "processo", "Em processo": "processo", "Validação": "validacao", "Ajustes": "ajustes", "Finalizado": "finalizado" };
export const STATUS_COR = { "Orçamento": "var(--suspenso)", "Marcado": "var(--perto)", "Em processo": "var(--acento)", "Validação": "var(--suspenso)", "Ajustes": "var(--ajustes)", "Finalizado": "var(--feito)" };
export const STATUS_CURTO = { "Orçamento": "Orçamento", "Marcado": "Marcado", "Em processo": "Fazendo", "Validação": "Com o cliente", "Ajustes": "Ajustes", "Finalizado": "Finalizado" };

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
  return passo && passo[0] !== "Ajustes" && !passo[2] ? passo[0] : null; // passo[2]: precisa perguntar a data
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

export function CartaoProjeto({ f, cliente, onAbrir, onPago, onDuplicar, esmaecido, semSelo }) {
  const T = useTermos();
  const gestos = useContext(GestosContext);
  const gratis = semCobranca(T, f);
  const pacote = ehPagamento(f); // um mês do pacote ou uma parcela, não um trabalho
  const nome = nomeDe(f);
  const sit = pacote ? situacaoPacote(f) : f.parcelado && f.status === "Finalizado" ? { texto: T.status.Finalizado, tom: "feito" } : gratis && f.status === "Finalizado" ? { texto: `${T.status.Finalizado}, ${f.noPacote ? ondeEstaPago(f) : "sem cobrança"}`, tom: "feito" } : situacao(f, new Date(), T);
  const proxima = gestos?.onAvancar && !pacote ? proximaEtapa(f, T) : null;
  // Quando o pagamento entra (de não pago para pago), o botão comemora.
  const pagoAntes = useRef(f.pago);
  const [festa, setFesta] = useState(0);
  useEffect(() => { if (f.pago && !pagoAntes.current) setFesta((n) => n + 1); pagoAntes.current = f.pago; }, [f.pago]);
  const { dx, handlers } = useDeslize(
    gestos?.onPago && !gratis && f.status !== "Orçamento" ? () => gestos.onPago(f) : null,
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
        onClick={() => onAbrir(f)} onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onAbrir(f))}>
        <div>
          <div className="cliente">{cliente?.nome || `Sem ${T.cliente}`}</div>
          <div className="nome">{nome}</div>
        </div>
        {f.noPacote ? <div className="valor no-pacote">{ondeEstaPago(f)}</div> : <div className={`valor${f.pago ? " pago" : ""}`}>{brlCurto(valorCheio(f))}</div>}
        <div className="rodape">
          <span className={`sit tom-${sit.tom}`}>{sit.texto}{f.hora && f.status !== "Finalizado" && f.status !== "Orçamento" ? ` · ${f.hora}` : ""}</span>
          {etiquetaRepete(f) && <span className="repete-texto"><Icone nome="repetir" /> {etiquetaRepete(f)}</span>}
          {f.parcelado && <span className={f.pago ? "tom-feito" : "parcelas-texto"}>{textoPagas(f)}</span>}
          {!semSelo && !pacote && <Selo status={f.status} />}
          {f.nf === "A emitir" && <span className="tom-cobrar">{T.nota} a emitir</span>}
          <span className="acoes">
            {onPago && !gratis && !f.pago && (pacote ? venceu(f) : f.status === "Finalizado") && gestos?.onCobrar && (
              <button type="button" className="rapido cobrar" onClick={(e) => { e.stopPropagation(); gestos.onCobrar(f); }} aria-label={`Cobrar ${nome}`}>
                Cobrar
              </button>
            )}
            {onPago && !gratis && (
              <button type="button" key={festa} className={`rapido${f.pago ? " feito" : ""}${festa && f.pago ? " estoura" : ""}`} onClick={(e) => { e.stopPropagation(); onPago(f); }}
                aria-label={f.pago ? `Desmarcar pagamento de ${nome}` : `Marcar ${nome} como pago`}>
                {festa > 0 && f.pago && <span className="raios" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <i key={n} style={{ "--n": n }} />)}</span>}
                {f.pago ? <><Icone nome="check" /> Pago</> : "Recebi"}
              </button>
            )}
            {onDuplicar && (
              <button type="button" className="rapido duplicar" title="Duplicar" onClick={(e) => { e.stopPropagation(); onDuplicar(f); }} aria-label={`Duplicar ${f.projeto}`}>
                <Icone nome="copiar" /> <span>Duplicar</span>
              </button>
            )}
            <Icone nome="seta" className="seta-cartao" />
          </span>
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

// ── Camadas: janelas abertas umas sobre as outras ──────────────────────────
// Quando uma janela abre por cima de outra, a de baixo recua um pouco (fica
// menor e mais escura), e o app inteiro recua atrás da primeira.
let pilha = [];
const ouvintes = new Set();
const avisarPilha = () => {
  ouvintes.forEach((fn) => fn());
  if (typeof document !== "undefined") document.documentElement.classList.toggle("com-folha", pilha.length > 0);
};
const pilhaStore = {
  entrar(id) { pilha = [...pilha, id]; avisarPilha(); },
  sair(id) { pilha = pilha.filter((x) => x !== id); avisarPilha(); },
  assinar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
  ler: () => pilha,
};
function useCamada() {
  const id = useId();
  useEffect(() => { pilhaStore.entrar(id); return () => pilhaStore.sair(id); }, [id]);
  const atual = useSyncExternalStore(pilhaStore.assinar, pilhaStore.ler, pilhaStore.ler);
  const i = atual.indexOf(id);
  return { id, profundidade: i < 0 ? 0 : atual.length - 1 - i }; // 0 = a de cima
}

// ── Folha: janela que sobe de baixo (no computador, fica no centro) ─────────
export function Folha({ titulo, onFechar, children, className = "" }) {
  const ref = useRef(null);
  const { id: camada, profundidade } = useCamada();
  const [saindo, setSaindo] = useState(false);
  const fechar = useRef(null);
  fechar.current = () => {
    if (!onFechar) return;
    if (!querMovimento()) return onFechar();
    setSaindo(true);
    setTimeout(onFechar, 180);
  };
  useEffect(() => {
    const antes = document.activeElement;
    const alvo = ref.current?.querySelector("[data-foco]") || ref.current?.querySelector("input, select, textarea, button:not([data-fechar])");
    alvo?.focus();
    const esc = (e) => e.key === "Escape" && pilhaStore.ler().at(-1) === camada && fechar.current();
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); antes?.focus?.(); };
  }, [onFechar, camada]);
  // Vai direto para o body: assim o app ao fundo pode recuar sem levar a janela junto.
  return createPortal(
    <div className={`veu${profundidade ? " atras" : ""}${saindo ? " saindo" : ""}`} style={{ "--profundidade": profundidade }} onMouseDown={(e) => e.target === e.currentTarget && !profundidade && fechar.current()}>
      <div className={`folha${className ? ` ${className}` : ""}`} role="dialog" aria-modal="true" aria-label={titulo} ref={ref} aria-hidden={profundidade ? true : undefined}>
        <span className="folha-alca" aria-hidden="true" />
        {onFechar && <button type="button" className="folha-x" data-fechar aria-label="Fechar janela" onClick={() => fechar.current()}><Icone nome="x" /></button>}
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>,
    document.body,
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
        {pedido.segurar
          ? <BotaoSegurar rotulo={pedido.sim || "Confirmar"} onConfirmar={() => responder(true)} />
          : <button type="button" className={`botao${pedido.perigo ? " perigo" : ""}`} onClick={() => responder(true)}>{pedido.sim || "Confirmar"}</button>}
        <button type="button" className="botao fantasma" data-fechar onClick={() => responder(false)}>{pedido.nao || "Cancelar"}</button>
      </div>
    </Folha>
  );
  return [confirmar, janela];
}

// ── Botões com resposta ─────────────────────────────────────────────────────
// Rodinha que gira dentro do botão enquanto algo é salvo ou enviado.
export function Girando() {
  return <i className="girando" aria-hidden="true" />;
}

// Treme um elemento (erro, botão que ainda não pode ser usado). Devolve a
// classe para pôr no elemento e a função que dispara o tremor de novo.
export function useTremer() {
  const [vez, setVez] = useState(0);
  const tremer = () => setVez((v) => v + 1);
  return [vez ? `treme treme-${vez % 2}` : "", tremer];
}

// Botão que só confirma depois de segurado por um tempo: o fundo vai enchendo
// e, cheio, confirma. Para ações que não têm volta (apagar tudo, excluir conta).
// Funciona com dedo, mouse e teclado (segurar Enter ou Espaço).
export const TEMPO_SEGURAR = 1200;
export function BotaoSegurar({ rotulo, onConfirmar, tempo = TEMPO_SEGURAR }) {
  const [progresso, setProgresso] = useState(0);
  const [feito, setFeito] = useState(false);
  const [dica, setDica] = useState(false);
  const [classeTremor, tremer] = useTremer();
  const corrida = useRef(null);
  const jaFoi = useRef(false); // confirma uma vez só, mesmo antes de a tela atualizar
  const confirmar = useRef(onConfirmar);
  confirmar.current = onConfirmar;

  function parar() {
    const c = corrida.current; if (!c) return;
    clearTimeout(c.fim); if (c.quadro && typeof cancelAnimationFrame === "function") cancelAnimationFrame(c.quadro);
    corrida.current = null;
    setProgresso(0);
    // Soltou cedo (um toque comum): explica que é para segurar.
    if (Date.now() - c.ini < tempo) { setDica(true); tremer(); }
  }
  function comecar() {
    if (corrida.current || jaFoi.current) return;
    const ini = Date.now();
    const c = { ini, fim: setTimeout(() => { corrida.current = null; jaFoi.current = true; setProgresso(1); setFeito(true); vibrar(18); confirmar.current(); }, tempo) };
    corrida.current = c;
    if (typeof requestAnimationFrame === "function") {
      const passo = () => { if (corrida.current !== c) return; setProgresso(Math.min(1, (Date.now() - ini) / tempo)); c.quadro = requestAnimationFrame(passo); };
      c.quadro = requestAnimationFrame(passo);
    }
  }
  useEffect(() => parar, []); // eslint-disable-line react-hooks/exhaustive-deps

  const segurando = progresso > 0 && !feito;
  return (
    <>
    <button type="button" className={`botao perigo segurar${segurando ? " segurando" : ""}${feito ? " cheio-ok" : ""}${classeTremor && !segurando ? ` ${classeTremor}` : ""}`}
      style={{ "--p": progresso }}
      onPointerDown={(e) => { if (e.button === 0 || e.pointerType !== "mouse") comecar(); }}
      onPointerUp={parar} onPointerLeave={parar} onPointerCancel={parar}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); comecar(); } }}
      onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") parar(); }}
      onClick={(e) => e.preventDefault()}
      aria-label={`${rotulo}: segure o botão para confirmar`}>
      <span className="segurar-texto">{segurando ? "Continue segurando…" : rotulo}</span>
      <span className="segurar-enche" aria-hidden="true"><span>{segurando || feito ? "Continue segurando…" : rotulo}</span></span>
    </button>
    <span className="explica" role="status" aria-live="polite">{dica && !segurando && !feito ? "Segure o botão até encher para confirmar." : ""}</span>
    </>
  );
}

// Botão que ainda não pode ser usado, mas não fica mudo: ao tocar, treme e diz
// o que falta (em vez do botão apagado que não responde nada).
export function BotaoQueExplica({ pronto, motivo, onExplicar, className = "botao", ocupado = false, children, ...resto }) {
  const [classeTremor, tremer] = useTremer();
  const [explicando, setExplicando] = useState(false);
  useEffect(() => { if (pronto) setExplicando(false); }, [pronto]);
  return (
    <>
      <button {...resto} className={`${className}${pronto ? "" : " apagado"}${classeTremor ? ` ${classeTremor}` : ""}`}
        disabled={ocupado} aria-disabled={pronto ? undefined : true}
        onClick={(e) => {
          if (!pronto) { e.preventDefault(); tremer(); vibrar(10); setExplicando(true); onExplicar?.(); return; }
          resto.onClick?.(e);
        }}>
        {children}
      </button>
      <span className="explica" role="status" aria-live="polite">{explicando && !pronto ? motivo : ""}</span>
    </>
  );
}

// Vibração curta no celular, quando existe (no iPhone o navegador ignora).
export function vibrar(ms = 12) {
  try { if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(ms); } catch { /* sem vibração */ }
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
// O A fica reto, com os dois pés na mesma base (y = 92).
// As cores vêm do tema (peça clara = --marca-peca, peça laranja = --acento).
export function Simbolo({ titulo }) {
  return (
    <svg className="simbolo" viewBox="0 0 100 100" role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true}>
      <polygon points="8,92 36.68,19 41.12,19 47.4,34.98 39.54,55 55.26,55 60.37,68 34.43,68 25,92" fill="var(--marca-peca)" />
      <polygon points="42,8 59,8 92,92 75,92" fill="var(--acento)" />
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

// ── Movimento ───────────────────────────────────────────────────────────────
// Respeita quem pediu menos movimento no sistema (e os testes, sem matchMedia).
export function querMovimento() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function" || typeof window.requestAnimationFrame !== "function") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Número que corre até o valor (ex.: R$ 0 → R$ 1.250) quando aparece ou muda.
export function Contador({ valor, formatar = (v) => String(Math.round(v)), duracao = 700 }) {
  const [mostrado, setMostrado] = useState(() => (querMovimento() ? 0 : valor));
  const anterior = useRef(querMovimento() ? 0 : valor);
  useEffect(() => {
    if (!querMovimento()) { setMostrado(valor); anterior.current = valor; return undefined; }
    const de = anterior.current;
    const ini = performance.now();
    let quadro;
    const passo = (t) => {
      const p = Math.max(0, Math.min(1, (t - ini) / duracao));
      const suave = 1 - (1 - p) ** 3;
      setMostrado(de + (valor - de) * suave);
      if (p < 1) quadro = requestAnimationFrame(passo);
      else anterior.current = valor;
    };
    quadro = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(quadro); anterior.current = valor; };
  }, [valor, duracao]);
  const final = mostrado === valor ? valor : Math.round(mostrado);
  return <span className="contador">{formatar(final)}</span>;
}

// Semanas seguidas usando o app: o número e as últimas 8 semanas em quadradinhos.
// `selo`: versão pequena da tela inicial; os quadradinhos e a regra ficam na folha que ela abre.
export function SemanasSeguidas({ seq, onAbrir, selo = false }) {
  if (!seq) return null;
  const rotulo = seq.seguidas === 1 ? "1 semana seguida" : `${seq.seguidas} semanas seguidas`;
  if (selo) return <button type="button" className="semanas-selo" onClick={onAbrir} aria-label={`${rotulo} usando o app. Saiba como funciona.`}><b>{seq.seguidas}</b> {seq.seguidas === 1 ? "semana seguida" : "semanas seguidas"}</button>;
  return (
    <button type="button" className="semanas" onClick={onAbrir} aria-label={`${rotulo} usando o app${seq.folga ? ", com uma folga guardada" : ""}. Saiba como funciona.`}>
      <span className="semanas-numero"><Contador valor={seq.seguidas} /></span>
      <span className="semanas-texto">{seq.seguidas === 1 ? "semana seguida" : "semanas seguidas"}</span>
      <span className="semanas-grade" aria-hidden="true">
        {seq.ultimas.map((s, i) => <i key={s.semana} className={s.estado} style={{ "--i": i }} />)}
      </span>
      {seq.folga && <span className="semanas-folga">folga guardada</span>}
    </button>
  );
}

// Desconto do beta: 6 semanas seguidas durante o beta valem 70% no lançamento.
export const SEMANAS_DESCONTO = 6;

export function FolhaSemanas({ seq, onFechar, beta = false }) {
  const faltam = Math.max(0, SEMANAS_DESCONTO - (seq?.seguidas || 0));
  return (
    <Folha titulo="Semanas seguidas" onFechar={onFechar}>
      <p>Cada semana em que você abre o app conta. Uma olhada por semana já mantém seus prazos e pagamentos em dia.</p>
      <p>A cada 4 semanas seguidas você ganha uma folga. Se faltar uma semana (férias, semana corrida), a folga segura a sequência.</p>
      <SemanasSeguidas seq={seq} />
      <p className="painel-dica">Os quadradinhos são as últimas 8 semanas: cheio é semana em que você entrou, listrado é folga usada.</p>
      {beta && (
        <p className="semanas-presente">
          Durante o beta, que é grátis, 6 semanas seguidas valem 70% de desconto quando o app for lançado.{" "}
          {faltam === 0 ? "Você já chegou às 6 semanas." : `Faltam ${faltam === 1 ? "1 semana" : `${faltam} semanas`}.`}
        </p>
      )}
      <div className="botoes pilha"><button type="button" className="botao" data-fechar onClick={onFechar}>Entendi</button></div>
    </Folha>
  );
}
