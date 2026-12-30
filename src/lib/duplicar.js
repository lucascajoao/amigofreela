import { valorCheio } from "./prazos.js";

// Duplicar um trabalho trocando só o número ("Material 01" → "Material 02").
// Lógica pura, coberta por testes em duplicar.test.js.

export const MAX_COPIAS = 30;

const numeros = (nome) => [...nome.matchAll(/\d+/g)].map((m) => ({ texto: m[0], em: m.index }));
const pareceAno = (t) => /^(19|20)\d{2}$/.test(t);
const chave = (nome) => nome.trim().toLowerCase();

// Qual dos números do nome identifica o trabalho. Se a pessoa já trocou um deles
// na primeira cópia, é esse; senão, o último que não pareça um ano.
function qualNumero(nome, anterior) {
  const ns = numeros(nome);
  const antes = anterior ? numeros(anterior) : [];
  if (antes.length === ns.length) {
    const mudaram = ns.map((n, i) => i).filter((i) => ns[i].texto !== antes[i].texto);
    if (mudaram.length === 1) return ns[mudaram[0]];
  }
  return ns.filter((n) => !pareceAno(n.texto)).at(-1) || ns.at(-1);
}

// O próximo nome da sequência, mantendo os zeros à esquerda (09 → 10, 001 → 002).
export function proximoNome(nome, anterior = "") {
  const n = qualNumero(nome, anterior);
  if (!n) return `${nome.trim()} 2`;
  const novo = String(BigInt(n.texto) + 1n).padStart(n.texto.length, "0");
  return nome.slice(0, n.em) + novo + nome.slice(n.em + n.texto.length);
}

// Nomes das cópias. `editados` guarda, por posição, o que a pessoa escreveu:
// as cópias seguintes continuam a contagem a partir dali. Pula os que já existem.
export function nomesDasCopias(original, quantas, editados = {}, existentes = []) {
  const usados = new Set([original, ...existentes, ...Object.values(editados)].map(chave));
  const nomes = [];
  let anterior = "", atual = original;
  for (let i = 0; i < quantas; i++) {
    let nome = editados[i];
    if (nome === undefined) {
      nome = proximoNome(atual, anterior);
      while (usados.has(chave(nome))) nome = proximoNome(nome, atual);
      usados.add(chave(nome));
    }
    nomes.push(nome);
    if (nome.trim()) { anterior = atual; atual = nome; }
  }
  return nomes;
}

// A cópia leva cliente, valor, horário e observações, mas começa do zero:
// sem pagamento, nota, ajuste nem horas do trabalho original.
export function copiaDe(f, { projeto, prazo, hoje, status = "Em processo" }) {
  return {
    projeto, prazo, status, inicio: hoje, status_desde: hoje,
    client_id: f.client_id, valor: valorCheio(f), hora: f.hora, obs: f.obs,
    nf: f.nf === "Não se aplica" ? f.nf : "",
    prazo_ajuste: "", pago: false, pago_em: "",
  };
}
