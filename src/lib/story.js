// Imagem da retrospectiva no formato story (1080 × 1920), para postar no
// Instagram ou mandar no WhatsApp. Valores em reais nunca entram na imagem:
// ela mostra quantos trabalhos, para quantos clientes, o melhor mês e a forma
// do ano (as barras não têm números). O conteúdo fica entre 250 e 1670 px,
// longe das faixas de cima e de baixo que o Instagram cobre no story.

export const LARGURA = 1080;
export const ALTURA = 1920;

const COR = { fundo: "#15110d", fundo2: "#2a2119", tinta: "#f6eee3", tinta2: "rgba(246,238,227,0.62)", acento: "#f5a03a", peca: "#f4ecdf" };
const DISPLAY = '"Bebas Neue", Impact, "Arial Narrow", sans-serif';
const TEXTO = '"Archivo Variable", "Archivo", system-ui, sans-serif';
const INICIAIS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

// O que a imagem diz, separado do desenho para poder ser testado.
export function textosStory(r, T) {
  const saude = T.id === "saude";
  const um = r.entregues === 1;
  return {
    titulo: `Meu ${r.ano}`,
    numero: String(r.entregues),
    rotulo: `${um ? T.item : T.itens} ${T.agenda ? `concluíd${T.g === "a" ? "a" : "o"}${um ? "" : "s"}` : um ? "entregue" : "entregues"}`,
    clientes: r.clientes ? `${saude ? "com" : "para"} ${r.clientes} ${r.clientes === 1 ? T.cliente : T.clientes}` : "",
    melhorMes: r.melhorMes ? r.melhorMes.nome : "",
    fechamento: `Bora pra ${Number(r.ano) + 1}!`,
    meses: r.meses,
  };
}

function simbolo(ctx, x, y, tam) {
  ctx.save();
  ctx.translate(x + tam / 2, y + tam / 2);
  ctx.rotate((-4 * Math.PI) / 180);
  ctx.translate(-tam / 2, -tam / 2);
  const s = tam / 100;
  const poli = (pts, cor) => {
    ctx.beginPath();
    pts.forEach(([px, py], k) => (k ? ctx.lineTo(px * s, py * s) : ctx.moveTo(px * s, py * s)));
    ctx.closePath();
    ctx.fillStyle = cor;
    ctx.fill();
  };
  poli([[8, 92], [36.68, 19], [41.81, 19], [47.74, 34.11], [25, 92]], COR.peca);
  poli([[33.54, 55], [55.95, 55], [61.06, 68], [28.43, 68]], COR.peca);
  poli([[42, 8], [59, 8], [92, 92], [75, 92]], COR.acento);
  ctx.restore();
}

// Diminui a fonte até o texto caber na largura.
function caber(ctx, texto, peso, familia, tamanho, max) {
  let t = tamanho;
  ctx.font = `${peso} ${t}px ${familia}`;
  while (t > 20 && ctx.measureText(texto).width > max) { t -= 4; ctx.font = `${peso} ${t}px ${familia}`; }
  return t;
}

export function desenharStory(ctx, x) {
  const M = 96, W = LARGURA - M * 2;
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  // Faixa diagonal de acento, como no cartão do app.
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = COR.acento;
  ctx.beginPath();
  ctx.moveTo(LARGURA * 0.55, 0); ctx.lineTo(LARGURA, 0); ctx.lineTo(LARGURA, ALTURA * 0.42); ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  simbolo(ctx, M, 250, 110);
  ctx.fillStyle = COR.tinta;
  ctx.font = `400 64px ${DISPLAY}`;
  ctx.fillText("AMIGOFREELA", M + 140, 330);

  ctx.fillStyle = COR.acento;
  caber(ctx, x.titulo.toUpperCase(), 400, DISPLAY, 200, W);
  ctx.fillText(x.titulo.toUpperCase(), M - 6, 570);

  ctx.fillStyle = COR.tinta;
  caber(ctx, x.numero, 400, DISPLAY, 360, W);
  ctx.fillText(x.numero, M - 8, 890);
  ctx.font = `600 58px ${TEXTO}`;
  ctx.fillText(x.rotulo, M, 965);
  if (x.clientes) { ctx.fillStyle = COR.tinta2; ctx.font = `400 50px ${TEXTO}`; ctx.fillText(x.clientes, M, 1030); }

  if (x.melhorMes) {
    ctx.fillStyle = COR.tinta2;
    ctx.font = `600 38px ${TEXTO}`;
    ctx.fillText("MELHOR MÊS", M, 1130);
    ctx.fillStyle = COR.acento;
    caber(ctx, x.melhorMes.toUpperCase(), 400, DISPLAY, 150, W);
    ctx.fillText(x.melhorMes.toUpperCase(), M - 4, 1265);
  }

  // A forma do ano, sem números.
  const topo = 1320, base = 1480, gap = 14, larg = (W - gap * 11) / 12;
  const maior = Math.max(1, ...x.meses);
  x.meses.forEach((v, k) => {
    const h = Math.max(8, ((base - topo) * v) / maior);
    ctx.fillStyle = v ? COR.acento : COR.fundo2;
    ctx.fillRect(M + k * (larg + gap), base - h, larg, h);
    ctx.fillStyle = COR.tinta2;
    ctx.font = `600 30px ${TEXTO}`;
    ctx.textAlign = "center";
    ctx.fillText(INICIAIS[k], M + k * (larg + gap) + larg / 2, base + 50);
    ctx.textAlign = "left";
  });

  ctx.fillStyle = COR.tinta;
  ctx.font = `400 76px ${DISPLAY}`;
  ctx.fillText(x.fechamento.toUpperCase(), M, 1650);
  ctx.fillStyle = COR.tinta2;
  ctx.font = `500 34px ${TEXTO}`;
  ctx.textAlign = "right";
  ctx.fillText("amigofreela.com.br", LARGURA - M, 1642);
  ctx.textAlign = "left";
}

// Gera o PNG. Devolve null quando o aparelho não consegue desenhar.
export async function gerarStory(r, T) {
  try {
    if (typeof document === "undefined") return null;
    if (document.fonts?.load) {
      await Promise.all([
        document.fonts.load(`400 100px ${DISPLAY}`),
        document.fonts.load(`600 50px ${TEXTO}`),
      ]).catch(() => {});
    }
    const canvas = document.createElement("canvas");
    canvas.width = LARGURA;
    canvas.height = ALTURA;
    const ctx = canvas.getContext?.("2d");
    if (!ctx) return null;
    desenharStory(ctx, textosStory(r, T));
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
    return blob || null;
  } catch {
    return null;
  }
}
