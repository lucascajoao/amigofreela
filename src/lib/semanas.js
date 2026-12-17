// Semanas seguidas usando o app: cada semana em que a pessoa abre o app conta.
// A cada 4 semanas seguidas ela ganha uma folga, que segura a sequência se
// faltar uma semana (férias, semana corrida). Fica guardado neste aparelho.
import { hojeLocal, isoDe, parseISODate } from "./prazos.js";

export const MARCOS = [4, 8, 12, 26, 52];
const GUARDAR = 80;

// Segunda-feira da semana de uma data, como "AAAA-MM-DD".
export function semanaDe(agora = new Date()) {
  const d = hojeLocal(agora);
  const volta = (d.getDay() + 6) % 7; // segunda = 0
  return isoDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() - volta));
}

const somaSemanas = (iso, n) => { const d = parseISODate(iso); return isoDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n)); };

// Calcula a sequência a partir das semanas visitadas (lista de segundas-feiras).
export function calcularSequencia(visitadas, agora = new Date()) {
  const atual = semanaDe(agora);
  const set = new Set(visitadas);
  set.add(atual);
  const ordenadas = [...set].filter((s) => s <= atual).sort();
  const estados = {}; // semana → "sim" | "folga" | "nao"
  let seguidas = 0;
  let folga = 0;
  for (let s = ordenadas[0]; s <= atual; s = somaSemanas(s, 1)) {
    if (set.has(s)) {
      seguidas += 1;
      estados[s] = "sim";
      if (seguidas % 4 === 0) folga = 1;
    } else if (folga) {
      folga = 0;
      estados[s] = "folga";
    } else {
      seguidas = 0;
      estados[s] = "nao";
    }
  }
  const ultimas = [];
  for (let i = 7; i >= 0; i--) {
    const s = somaSemanas(atual, -i);
    ultimas.push({ semana: s, estado: estados[s] || "nao" });
  }
  return { seguidas, folga: folga === 1, ultimas };
}

const chave = (userId) => `amigofreela-semanas:${userId || "anon"}`;

export function lerSemanas(userId) {
  try { return JSON.parse(localStorage.getItem(chave(userId)) || "[]"); } catch { return []; }
}

// Marca a semana atual como visitada. Devolve a sequência e, se a pessoa
// acabou de bater um marco (4, 8, 12, 26 ou 52 semanas), qual foi.
export function registrarSemana(userId, agora = new Date()) {
  const antes = lerSemanas(userId);
  const atual = semanaDe(agora);
  const lista = antes.includes(atual) ? antes : [...antes, atual].sort().slice(-GUARDAR);
  try { localStorage.setItem(chave(userId), JSON.stringify(lista)); } catch { /* sem espaço: segue */ }
  const seq = calcularSequencia(lista, agora);
  let marco = null;
  if (!antes.includes(atual) && MARCOS.includes(seq.seguidas)) {
    const k = `${chave(userId)}:marco:${seq.seguidas}:${atual}`;
    try {
      if (!localStorage.getItem(k)) { localStorage.setItem(k, "1"); marco = seq.seguidas; }
    } catch { marco = seq.seguidas; }
  }
  return { ...seq, marco };
}
