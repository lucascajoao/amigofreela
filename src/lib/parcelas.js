// Pagamento parcelado: um valor total combinado para um trabalho, recebido em várias datas.
// Lógica pura, coberta por parcelas.test.js.
//
// Cada parcela é uma linha comum em `freelances`, com valor, vencimento e pagamento próprios.
// Assim o dinheiro entra no mês em que cada uma é paga, e a cobrança, a nota e o modo sem
// internet já funcionam. O banco não precisa mudar. O que liga as linhas:
//   serie_id     o id do trabalho
//   serie_regra  { parcela: 2, de: 3, cada, ate }: qual delas é (`cada` e `ate` são exigidos
//                pelo banco e impedem que uma versão antiga do app crie parcelas a mais)
// O trabalho fica sem valor próprio, para o total nunca contar duas vezes, e as parcelas
// ficam na etapa "Validação", que não entra em prazos nem nos e-mails de prazo.
import { fmtCurto, hojeISO } from "./prazos.js";
import { avancar } from "./serie.js";

const ETAPA = "Validação";
export const MAX_PARCELAS = 60;

export const ehParcela = (f) => !!(f?.serie_id && f.serie_regra?.parcela);
export const parcelasDe = (freelas, id) => freelas.filter((f) => ehParcela(f) && f.serie_id === id)
  .sort((a, b) => a.serie_regra.parcela - b.serie_regra.parcela || a.prazo.localeCompare(b.prazo));

// ── Nomes ───────────────────────────────────────────────────────────────────
const FINAL = / · parcela \d+ de \d+$/;
export const nomeDaParcela = (trabalho, n, de) => `${trabalho.trim().slice(0, 270)} · parcela ${n} de ${de}`;
export const nomeDoTrabalho = (f) => f.projeto.replace(FINAL, "");
export const qualParcela = (f) => `parcela ${f.serie_regra.parcela} de ${f.serie_regra.de}`;

// ── Contas (sempre em centavos, para a soma fechar) ──────────────────────────
const cent = (v) => Math.round((Number(v) || 0) * 100);
export const somar = (lista) => lista.reduce((a, p) => a + cent(p.valor), 0) / 100;
// 1000 em 3 → 333,34 + 333,33 + 333,33
export function dividir(total, n) {
  const c = Math.max(0, cent(total)), base = Math.floor(c / n);
  return Array.from({ length: n }, (_, i) => (base + (i < c - base * n ? 1 : 0)) / 100);
}
// As pagas e as que a pessoa mudou à mão (`fixa`) ficam; as outras dividem o que falta.
export function ajustar(lista, total) {
  const livres = lista.filter((p) => !p.pago && !p.fixa);
  if (!livres.length) return lista;
  const partes = dividir(total - somar(lista.filter((p) => p.pago || p.fixa)), livres.length);
  return lista.map((p) => (p.pago || p.fixa ? p : { ...p, valor: partes[livres.indexOf(p)] }));
}

const passo = (primeira, cada) => ({ cada, ...(cada === "mes" ? { dia: Number(primeira.slice(8, 10)) } : {}) });
export function planejar({ total, vezes, primeira, cada = "mes" }) {
  return dividir(total, vezes).map((valor, i) => ({ prazo: avancar(primeira, passo(primeira, cada), i), valor }));
}
// Muda a quantidade: entram depois da última; saem as últimas que não foram pagas.
export function mudarVezes(lista, vezes, total, cada = "mes") {
  const l = [...lista];
  while (l.length > vezes) {
    const i = l.findLastIndex((p) => !p.pago);
    if (i < 0) break;
    l.splice(i, 1);
  }
  while (l.length < vezes) l.push({ prazo: avancar(l.at(-1).prazo, passo(l[0].prazo, cada)), valor: 0 });
  return ajustar(l, total);
}
// "" = pode salvar.
export function faltaNoPlano(lista, total) {
  if (!(total > 0)) return "Escreva o valor total.";
  if (!lista.length) return "Escolha a data da primeira parcela.";
  if (lista.some((p) => !p.prazo)) return "Falta a data de uma parcela.";
  if (lista.some((p) => !(p.valor > 0))) return "Toda parcela precisa ter valor.";
  return cent(somar(lista)) === cent(total) ? "" : "A soma das parcelas não fecha com o total.";
}
// "3x de R$ 100" ou "3 parcelas"; a primeira em aberto diz a próxima data.
export function fraseDoPlano(lista, brl) {
  const iguais = lista.every((p) => Math.abs(cent(p.valor) - cent(lista.at(-1).valor)) <= 1);
  const proxima = lista.find((p) => !p.pago);
  return `${iguais ? `${lista.length}x de ${brl(lista.at(-1).valor)}` : `${lista.length} parcelas, ${brl(somar(lista))} no total`}${proxima ? `, a próxima em ${fmtCurto(proxima.prazo)}` : ""}`;
}

// ── Linhas para salvar ──────────────────────────────────────────────────────
// lista: [{ id?, prazo, valor, pago?, pago_em? }]. As que já têm id mantêm pagamento e nota.
export function linhasDasParcelas(trabalho, lista, cada = "mes", hoje = hojeISO(), novoId = () => crypto.randomUUID()) {
  const ordem = [...lista].sort((a, b) => a.prazo.localeCompare(b.prazo));
  const ate = ordem.at(-1).prazo, de = ordem.length;
  return ordem.map((p, i) => ({
    status: ETAPA, inicio: hoje, status_desde: hoje, prazo_ajuste: "", obs: "", hora: "",
    nf: trabalho.nf || "", nota_id: trabalho.nota_id || "",
    ...p, id: p.id || novoId(), nova: !p.id,
    client_id: trabalho.client_id, projeto: nomeDaParcela(trabalho.projeto, i + 1, de),
    pago: !!p.pago, pago_em: p.pago ? p.pago_em || p.prazo : "",
    serie_id: trabalho.id, serie_dia: p.prazo, serie_regra: { ...passo(ordem[0].prazo, cada), ate, parcela: i + 1, de },
  }));
}

// ── Nas telas ───────────────────────────────────────────────────────────────
// Põe no trabalho o resumo das parcelas. O valor próprio dele sai da conta, e ele só está
// pago quando todas estiverem.
export function marcarParcelados(freelas) {
  const grupos = {};
  for (const f of freelas) if (ehParcela(f)) (grupos[f.serie_id] ||= []).push(f);
  if (!Object.keys(grupos).length) return freelas;
  return freelas.map((f) => {
    const lista = !ehParcela(f) && grupos[f.id];
    if (!lista) return f;
    const pagas = lista.filter((p) => p.pago);
    const tudo = pagas.length === lista.length;
    return {
      ...f, valor: 0, nf: "", pago: tudo, pago_em: tudo ? pagas.map((p) => p.pago_em || "").sort().at(-1) : "",
      parcelado: { total: somar(lista), recebido: somar(pagas), quantas: lista.length, pagas: pagas.length, ate: lista.map((p) => p.prazo).sort().at(-1) },
    };
  });
}
export const textoPagas = (f) => `${f.parcelado.pagas} de ${f.parcelado.quantas} parcelas pagas`;

// Quem atende ou dá aula: a sessão sem valor, marcada entre o trabalho parcelado e a última
// parcela dele, faz parte do que já foi combinado.
export const parcelamentoQueCobre = (freelas, f) => (!f.client_id || Number(f.valor) > 0 || f.parcelado ? null
  : freelas.find((x) => x.parcelado && x.client_id === f.client_id && x.id !== f.id && x.prazo
    && (f.prazo || hojeISO()) >= x.prazo && (f.prazo || hojeISO()) <= x.parcelado.ate) || null);
