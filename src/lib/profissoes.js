// Vocabulário por profissão. O app funciona igual para todo mundo; muda só
// como as coisas se chamam, quais etapas aparecem e os exemplos dos campos.
// Os exemplos são genéricos de propósito (nada de clientes ou trabalhos reais).
import { createContext, useContext } from "react";

const BASE = {
  cliente: "cliente", clientes: "clientes",
  item: "projeto", itens: "projetos", g: "o", // g: artigo do item (o/a)
  etapas: ["Em processo", "Validação", "Ajustes", "Finalizado"],
  status: { "Em processo": "Fazendo", "Validação": "Com o cliente", "Ajustes": "Ajustes", "Finalizado": "Finalizado" },
  passos: {
    "Em processo": [["Validação", "Enviei para o cliente validar"], ["Finalizado", "Entreguei a versão final"]],
    "Validação": [["Finalizado", "Cliente aprovou"], ["Ajustes", "Voltou com ajustes"]],
    "Ajustes": [["Validação", "Reenviei para validação"], ["Finalizado", "Entreguei a versão final"]],
    "Finalizado": [["Em processo", "Reabrir"]],
  },
  explica: {
    "Em processo": "Você está trabalhando nele. O prazo está correndo.",
    "Validação": "Está com o cliente. O prazo fica suspenso até ele responder, então não conta como atraso.",
    "Ajustes": "O cliente pediu mudanças. Vale o prazo do ajuste, não o original.",
    "Finalizado": "Entregue. Agora só falta o dinheiro cair, se ainda não caiu.",
  },
  prazo: "Prazo de entrega",
  entrega: "entrega", // "entrega hoje", "entrega amanhã"
  atraso: "de atraso",
  feito: "Entregue · falta receber",
  // Palavras soltas nos textos de cobrança e resumo.
  entregue: "entregue", entregues: "entregues", entregou: "entregou", daEntrega: "da entrega",
  comPrazoAte: "com prazo até",
  secaoAgora: "Para entregar",
  secaoAgoraDica: "próximos 7 dias",
  vazioAgora: "Nada vencendo nos próximos dias.",
  exItem: "Ex.: Identidade visual de uma padaria",
  exCliente: "Ex.: Padaria Pão Quente",
  exObs: "Contato, link da pasta, detalhes combinados…",
  exObsCliente: "Contato, como prefere ser chamado, forma de pagamento…",
  agenda: false, // true: trabalha com horário marcado (mostra hora e a semana em colunas)
  exClientesOnboarding: "Empresas, agências, pessoas. Dá para adicionar mais depois.",
  perguntaClientes: "Para quem você trabalha?",
  nota: "Nota fiscal", notas: "Notas fiscais",
  tiposNota: ["NFS-e", "Recibo", "Outro"],
  // Modo "Quanto vale a sua hora?": o que contar no tempo de cada trabalho.
  dicaHoras: "Do começo à entrega: pesquisa, reuniões e ajustes também contam. Se você cobra por lauda, página ou peça, ponha o tempo do trabalho todo.",
  dicaHorasSemana: "Só o tempo que vai para trabalhos pagos. Se você cobra por lauda, página ou peça, pense no tempo que passa produzindo. Procurar cliente, estudar e emitir nota ficam de fora.",
};

export const PROFISSOES = {
  freela: {
    ...BASE, id: "freela", nome: "Freelancer", desc: "Design, texto, revisão, vídeo, foto, programação…",
  },
  servicos: {
    ...BASE, id: "servicos", nome: "Prestador de serviços", desc: "Consultoria, manutenção, eventos, reformas…",
    item: "serviço", itens: "serviços",
    exItem: "Ex.: Instalação elétrica da sala", exCliente: "Ex.: Condomínio Jardim",
    dicaHoras: "Conte também a visita, o deslocamento, a compra de material e algum retorno. Se você cobra por diária ou serviço fechado, ponha o tempo todo.",
    dicaHorasSemana: "Só o tempo que vai para serviços pagos. Se você cobra por diária ou serviço fechado, some as horas trabalhadas. Fazer orçamento e emitir nota ficam de fora.",
    // Do pedido ao pagamento: Orçamento → Marcado → (Fazendo, se levar mais de um dia) → Concluído.
    // Retorno só aparece quando o cliente chama de volta. "Validação" (Com o cliente) não é
    // mais oferecida, mas quem já tinha serviço nela continua vendo e consegue avançar.
    agenda: true, comOrcamento: true, inicial: "Marcado",
    etapas: ["Orçamento", "Marcado", "Em processo", "Finalizado"],
    etapasNomes: ["Orçamento", "Marcado", "Em processo", "Ajustes", "Finalizado"],
    status: { "Orçamento": "Orçamento", "Marcado": "Marcado", "Em processo": "Fazendo", "Validação": "Com o cliente", "Ajustes": "Retorno", "Finalizado": "Concluído" },
    // [etapa, botão, pergunta a fazer antes (ver `perguntas`)]
    passos: {
      "Orçamento": [["Marcado", "Cliente aprovou", "marcar"]],
      "Marcado": [["Finalizado", "Concluí o serviço"], ["Em processo", "Comecei, termino outro dia", "comecar"]],
      "Em processo": [["Finalizado", "Concluí o serviço"]],
      "Validação": [["Finalizado", "Concluí o serviço"], ["Ajustes", "Preciso voltar lá", "retorno"]],
      "Ajustes": [["Finalizado", "Retorno feito"]],
      "Finalizado": [["Ajustes", "Cliente chamou de volta", "retorno"], ["Marcado", "Voltar para marcado"]],
    },
    perguntas: {
      marcar: { titulo: "Quando vai ser o serviço?", texto: "Se ainda não combinaram o dia, dá para marcar depois.", campo: "Data do serviço", comHora: true, botao: "Marcar serviço", semData: "Ainda não tem data" },
      comecar: { titulo: "Quando você termina?", texto: "Até lá o serviço fica em Fazendo e não conta como atraso.", campo: "Previsão de término", botao: "Começar" },
      retorno: { titulo: "Quando você volta lá?", texto: "O valor e o pagamento do serviço continuam como estão.", campo: "Data do retorno", comHora: true, botao: "Marcar retorno" },
    },
    explica: {
      "Orçamento": "O cliente ainda não respondeu. O valor só entra em “a receber” depois que ele aprovar.",
      "Marcado": "O cliente aprovou. No dia, é só marcar como concluído.",
      "Em processo": "O serviço está em andamento.",
      "Validação": "Está com o cliente. O prazo fica suspenso até ele responder, então não conta como atraso.",
      "Ajustes": "O cliente chamou de volta. Depois da visita, marque o retorno como feito.",
      "Finalizado": "Serviço concluído. Agora só falta o dinheiro cair, se ainda não caiu.",
    },
    prazo: "Data do serviço", entrega: "serviço",
    prazos: { "Orçamento": "Dia da visita, se tiver", "Em processo": "Previsão de término" },
    entregaDe: { "Orçamento": "visita", "Em processo": "termina", "Ajustes": "" },
    atraso: "sem marcar como concluído",
    aconteceu: ["Foi concluído", "Foram concluídos"],
    feito: "Concluído · falta receber",
    entregue: "concluído", entregues: "concluídos", entregou: "concluiu", daEntrega: "do serviço", comPrazoAte: "marcados até",
    secaoAgora: "Próximos serviços", vazioAgora: "Nenhum serviço nos próximos dias.",
    exObs: "Endereço, contato, material combinado…",
  },
  saude: {
    ...BASE, id: "saude", nome: "Profissional da saúde", desc: "Psicologia, medicina, odontologia, nutrição…",
    agenda: true,
    pacote: true, // sessões, consultas e atendimentos também podem ter valor fechado por mês
    cliente: "paciente", clientes: "pacientes", item: "atendimento", itens: "atendimentos",
    etapas: ["Em processo", "Finalizado"],
    status: { ...BASE.status, "Em processo": "Agendado", "Finalizado": "Realizado" },
    passos: { "Em processo": [["Finalizado", "Atendimento realizado"]], "Finalizado": [["Em processo", "Voltar para agendado"]] },
    explica: {
      ...BASE.explica,
      "Em processo": "Agendado. Depois do atendimento, marque como realizado.",
      "Finalizado": "Realizado. Falta só registrar o pagamento, se ainda não caiu.",
    },
    prazo: "Data do atendimento", entrega: "atendimento", atraso: "sem marcar como realizado",
    feito: "Realizado · falta receber",
    secaoAgora: "Próximos atendimentos", vazioAgora: "Nenhum atendimento nos próximos dias.",
    exItem: "Ex.: Consulta, sessão, retorno…", exCliente: "Iniciais ou apelido, ex.: M. S.",
    exObs: "Evite anotações clínicas aqui: use só o que for administrativo.",
    exObsCliente: "Só o administrativo: horário preferido, forma de pagamento, convênio… Nada clínico.",
    exClientesOnboarding: "Use iniciais ou apelidos: o app não é prontuário. Dá para adicionar depois.",
    perguntaClientes: "Quem você atende?",
    dicaHoras: "Se você cobra por sessão ou consulta, conte o atendimento e o que vem junto: preparo, registro e deslocamento.",
    dicaHorasSemana: "Some o tempo das sessões ou consultas pagas numa semana comum, com preparo, registro e deslocamento. Horário vago fica de fora.",
    nota: "Recibo", notas: "Recibos e notas",
    tiposNota: ["Receita Saúde", "NFS-e", "Recibo", "Outro"],
  },
  aulas: {
    ...BASE, id: "aulas", nome: "Aulas particulares", desc: "Reforço, idiomas, música, esportes…",
    cliente: "aluno", clientes: "alunos", item: "aula", itens: "aulas", g: "a",
    etapas: ["Em processo", "Finalizado"],
    status: { ...BASE.status, "Em processo": "Marcada", "Finalizado": "Dada" },
    passos: { "Em processo": [["Finalizado", "Aula dada"]], "Finalizado": [["Em processo", "Voltar para marcada"]] },
    explica: {
      ...BASE.explica,
      "Em processo": "Marcada. Depois da aula, marque como dada.",
      "Finalizado": "Aula dada. Falta só registrar o pagamento, se ainda não caiu.",
    },
    prazo: "Data da aula", entrega: "aula", atraso: "sem marcar como dada",
    feito: "Dada · falta receber",
    secaoAgora: "Próximas aulas", vazioAgora: "Nenhuma aula nos próximos dias.",
    agenda: true,
    pacote: true, // pode cobrar um valor fechado por mês de um aluno (pacote.js)
    exItem: "Ex.: Aula de inglês", exCliente: "Ex.: Ana (inglês)",
    exObsCliente: "Responsável, nível, material, forma de pagamento…",
    exClientesOnboarding: "Nome ou apelido de cada aluno. Dá para adicionar mais depois.",
    perguntaClientes: "Quem são seus alunos?",
    dicaHoras: "Se você cobra por aula, conte a aula e o que vem junto: preparo, correção e deslocamento.",
    dicaHorasSemana: "Some o tempo das aulas pagas numa semana comum, com preparo, correção e deslocamento. Horário vago fica de fora.",
  },
};

export const LISTA_PROFISSOES = Object.values(PROFISSOES);

// Como a pessoa declara o que recebe. Só o MEI tem limite anual de faturamento.
export const REGIMES = [
  ["mei", "MEI", "Microempreendedor individual"],
  ["simples", "Empresa (ME ou Simples)", "Tenho CNPJ e não sou MEI"],
  ["autonomo", "Autônomo", "Sem CNPJ: Carnê-Leão ou RPA"],
  ["outro", "Outro ou ainda não sei", "Dá para mudar depois no perfil"],
];

// Cada cliente, projeto e nota pertence à profissão em que foi criado.
// Linhas sem profissão (feitas offline, antes de chegar ao banco) contam como da atual.
export function daProfissao(atual) {
  const a = atual === "psicologia" ? "saude" : atual || "freela";
  return (r) => !r.profissao || (r.profissao === "psicologia" ? "saude" : r.profissao) === a;
}

// Duas trocas livres; depois, uma a cada 15 dias. Devolve a data em que libera, ou null.
// Quem administra troca sem limite, para testar todas as profissões (v18).
export const DIAS_ENTRE_TROCAS = 15;
export function trocaLiberadaEm(perfil, agora = Date.now(), admin = false) {
  if (admin || !perfil || (perfil.trocas_profissao || 0) < 2 || !perfil.profissao_trocada_em) return null;
  const libera = new Date(perfil.profissao_trocada_em).getTime() + DIAS_ENTRE_TROCAS * 86400000;
  return libera > agora ? new Date(libera) : null;
}

// ── Profissional da saúde: três perguntas mudam o vocabulário ────────────────
// Guardadas em profiles.termos.saude: { espec, quem, retorno, perguntou }. Nada sobre pacientes.
export const ESPECIALIDADES = {
  psicologia: { nome: "Psicologia", item: "sessão", itens: "sessões", g: "a", retorno: false, ex: "Ex.: Sessão individual" },
  medicina: { nome: "Medicina", item: "consulta", itens: "consultas", g: "a", retorno: true, ex: "Ex.: Consulta de rotina" },
  odontologia: { nome: "Odontologia", item: "consulta", itens: "consultas", g: "a", retorno: true, ex: "Ex.: Limpeza" },
  nutricao: { nome: "Nutrição", item: "consulta", itens: "consultas", g: "a", retorno: true, ex: "Ex.: Primeira consulta" },
  fisioterapia: { nome: "Fisioterapia", item: "sessão", itens: "sessões", g: "a", retorno: false, ex: "Ex.: Sessão" },
  fonoaudiologia: { nome: "Fonoaudiologia", item: "sessão", itens: "sessões", g: "a", retorno: false, ex: "Ex.: Sessão" },
  outra: { nome: "Outra", item: "atendimento", itens: "atendimentos", g: "o", retorno: false, ex: "Ex.: Atendimento" },
};
export const LISTA_ESPECIALIDADES = Object.entries(ESPECIALIDADES).map(([id, e]) => ({ id, ...e }));
const respondeuSaude = (p) => !!(p && (ESPECIALIDADES[p.espec] || p.quem === "cliente" || p.quem === "paciente" || typeof p.retorno === "boolean"));

function termosSaude(base, pref) {
  if (base.id !== "saude" || !respondeuSaude(pref)) return base;
  const e = ESPECIALIDADES[pref.espec] || ESPECIALIDADES.outra;
  const { item, itens, g } = e;
  const cliente = pref.quem === "cliente";
  return {
    ...base, item, itens, g, espec: pref.espec || "",
    cliente: cliente ? "cliente" : "paciente", clientes: cliente ? "clientes" : "pacientes",
    temRetorno: typeof pref.retorno === "boolean" ? pref.retorno : e.retorno,
    status: { ...base.status, "Em processo": `Agendad${g}`, "Finalizado": `Realizad${g}` },
    passos: { "Em processo": [["Finalizado", `${cap(item)} realizad${g}`]], "Finalizado": [["Em processo", `Voltar para agendad${g}`]] },
    explica: {
      ...base.explica,
      "Em processo": `Agendad${g}. Depois d${g} ${item}, marque como realizad${g}.`,
      "Finalizado": `Realizad${g}. Falta só registrar o pagamento, se ainda não caiu.`,
    },
    prazo: `Data d${g} ${item}`, entrega: item, atraso: `sem marcar como realizad${g}`,
    aconteceu: ["Aconteceu", "Aconteceram"],
    feito: `Realizad${g} · falta receber`,
    secaoAgora: `Próxim${g}s ${itens}`, vazioAgora: `Nenhum${g === "a" ? "a" : ""} ${item} nos próximos dias.`,
    exItem: e.ex,
  };
}

// Pergunta uma vez a quem é da saúde: no cadastro, ao trocar para esse modo ou ao abrir o app.
export const faltaPerguntarSaude = (perfil) => termos(perfil?.profissao).id === "saude" && !prefDe(perfil)?.perguntou;

// Retorno sem valor não é cobrança: ao ser realizado, já fica resolvido.
export const retornoGratis = (T, f) => !!T?.temRetorno && !(Number(f?.valor) > 0) && /^retorno(?![\p{L}])/iu.test((f?.projeto || "").trim());

// "psicologia" era a profissão antes da v10 (agora faz parte de "saude").
export function termos(id) {
  return PROFISSOES[id === "psicologia" ? "saude" : id] || PROFISSOES.freela;
}

// "Novo projeto" / "Nova aula"
export const novo = (T) => `${T.g === "a" ? "Nova" : "Novo"} ${T.item}`;
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

const Ctx = createContext(PROFISSOES.freela);
export const TermosProvider = Ctx.Provider;
export const useTermos = () => useContext(Ctx);

// ── Personalização dos nomes ─────────────────────────────────────────────────
// Guardada em profiles.termos, separada por profissão:
// { freela: { funcao: "revisor", nomes: { cliente: "editora", "status.Em processo": "Lendo" }, dispensou: true } }

// Funções na produção editorial: mudam como as etapas se chamam. As etapas por
// dentro continuam as mesmas, então trocar de função não mexe em nenhum projeto.
export const FUNCOES = {
  autor: {
    nome: "Autor", desc: "Escreve o material",
    status: { "Em processo": "Escrevendo", "Validação": "Com o editor", "Ajustes": "Reescrita", "Finalizado": "Entregue" },
    passos: {
      "Em processo": [["Validação", "Enviei para o editor"], ["Finalizado", "Entreguei a versão final"]],
      "Validação": [["Finalizado", "Editor aprovou"], ["Ajustes", "Voltou com pedidos de reescrita"]],
      "Ajustes": [["Validação", "Reenviei para o editor"], ["Finalizado", "Entreguei a versão final"]],
      "Finalizado": [["Em processo", "Reabrir"]],
    },
    explica: {
      "Em processo": "Você está escrevendo. O prazo está correndo.",
      "Validação": "Está com o editor. O prazo fica suspenso até ele devolver, então não conta como atraso.",
      "Ajustes": "O editor pediu mudanças. Vale o prazo da reescrita, não o original.",
      "Finalizado": "Entregue. Agora só falta o dinheiro cair, se ainda não caiu.",
    },
  },
  editor: {
    nome: "Editor", desc: "Edita e acompanha o material",
    status: { "Em processo": "Editando", "Validação": "Em aprovação", "Ajustes": "Ajustes", "Finalizado": "Fechado" },
    passos: {
      "Em processo": [["Validação", "Enviei para aprovação"], ["Finalizado", "Fechei o material"]],
      "Validação": [["Finalizado", "Aprovado"], ["Ajustes", "Voltou com ajustes"]],
      "Ajustes": [["Validação", "Reenviei para aprovação"], ["Finalizado", "Fechei o material"]],
      "Finalizado": [["Em processo", "Reabrir"]],
    },
    explica: {
      "Em processo": "Você está editando. O prazo está correndo.",
      "Validação": "Está com o autor, a coordenação ou o cliente para aprovar. O prazo fica suspenso até a resposta.",
      "Ajustes": "Voltou com ajustes. Vale o prazo do ajuste, não o original.",
      "Finalizado": "Material fechado. Agora só falta o dinheiro cair, se ainda não caiu.",
    },
  },
  revisor: {
    nome: "Revisor", desc: "Revisa o que já passou por autoria e edição",
    etapas: ["Em processo", "Ajustes", "Finalizado"],
    status: { "Em processo": "Revisando", "Validação": "Com a editora", "Ajustes": "Nova rodada", "Finalizado": "Entregue" },
    passos: {
      "Em processo": [["Finalizado", "Entreguei a revisão"]],
      "Validação": [["Finalizado", "Entreguei a revisão"]],
      "Ajustes": [["Finalizado", "Entreguei esta rodada"]],
      "Finalizado": [["Ajustes", "Chegou nova rodada"], ["Em processo", "Reabrir"]],
    },
    explica: {
      "Em processo": "Você está revisando um material que já passou por autoria e edição. O prazo está correndo.",
      "Validação": "Está com a editora. O prazo fica suspenso.",
      "Ajustes": "Chegou uma nova prova para revisar. Vale o prazo desta rodada.",
      "Finalizado": "Revisão entregue. Agora só falta o dinheiro cair, se ainda não caiu.",
    },
  },
  cotejo: {
    nome: "Cotejo", desc: "Compara a prova com o original",
    etapas: ["Em processo", "Ajustes", "Finalizado"],
    status: { "Em processo": "Cotejando", "Validação": "Com a editora", "Ajustes": "Nova prova", "Finalizado": "Entregue" },
    passos: {
      "Em processo": [["Finalizado", "Entreguei o cotejo"]],
      "Validação": [["Finalizado", "Entreguei o cotejo"]],
      "Ajustes": [["Finalizado", "Entreguei esta prova"]],
      "Finalizado": [["Ajustes", "Chegou nova prova"], ["Em processo", "Reabrir"]],
    },
    explica: {
      "Em processo": "Você está comparando a prova com o original. O prazo está correndo.",
      "Validação": "Está com a editora. O prazo fica suspenso.",
      "Ajustes": "Chegou uma nova prova para cotejar. Vale o prazo desta prova.",
      "Finalizado": "Cotejo entregue. Agora só falta o dinheiro cair, se ainda não caiu.",
    },
  },
};
export const LISTA_FUNCOES = Object.entries(FUNCOES).map(([id, f]) => ({ id, ...f }));
// Só faz sentido para quem trabalha numa esteira de produção (freelas).
export const temFuncoes = (profissao) => (profissao || "freela") === "freela";

// Nomes que a pessoa pode trocar livremente em "Personalizar tudo".
export function camposEditaveis(T) {
  return [
    ["cliente", `Como chamar ${T.cliente === BASE.cliente ? "um cliente" : "quem contrata"}`],
    ["clientes", "No plural"],
    ["item", `Como chamar ${T.g === "a" ? "uma" : "um"} ${T.item}`],
    ["itens", "No plural"],
    ...(T.etapasNomes || T.etapas).map((s) => [`status.${s}`, `Etapa: ${T.status[s]}`]),
  ];
}

export const MAX_NOME = 30;
export const limparNome = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NOME);

function trocarPalavra(texto, de, para) {
  if (!de || !para || de === para) return texto;
  const re = new RegExp(`(^|[^\\p{L}])(${de.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![\\p{L}])`, "giu");
  return texto.replace(re, (_, antes, achado) => antes + (achado[0] === achado[0].toUpperCase() ? cap(para) : para));
}

function trocarEmTudo(v, trocas) {
  if (typeof v === "string") return trocas.reduce((t, [de, para]) => trocarPalavra(t, de, para), v);
  if (Array.isArray(v)) return v.map((x) => trocarEmTudo(x, trocas));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocarEmTudo(x, trocas)]));
  return v;
}

// Vocabulário final: o da profissão, depois o da função, depois os nomes escolhidos pela pessoa.
export function personalizar(original, pref) {
  if (!pref || typeof pref !== "object") return original;
  const base = termosSaude(original, pref);
  const f = temFuncoes(base.id) && FUNCOES[pref.funcao];
  let T = f
    ? { ...base, etapas: f.etapas || base.etapas, status: { ...base.status, ...f.status }, passos: f.passos, explica: { ...base.explica, ...f.explica }, funcao: pref.funcao }
    : { ...base };
  const nomes = pref.nomes && typeof pref.nomes === "object" ? pref.nomes : {};
  const n = (k) => limparNome(nomes[k]).toLowerCase();
  // Troca "cliente"/"projeto" também nos textos e botões (plural antes do singular).
  const trocas = [];
  if (n("clientes")) trocas.push([base.clientes, n("clientes")]);
  if (n("cliente")) trocas.push([base.cliente, n("cliente")]);
  if (n("itens")) trocas.push([base.itens, n("itens")]);
  if (n("item")) trocas.push([base.item, n("item")]);
  if (trocas.length) {
    const { id, nome, desc, etapas, ...resto } = T;
    T = { id, nome, desc, etapas, ...trocarEmTudo(resto, trocas) };
    if (n("item")) { T.item = n("item"); T.g = /a$/.test(T.item) ? "a" : "o"; }
    if (n("itens")) T.itens = n("itens");
    if (n("cliente")) T.cliente = n("cliente");
    if (n("clientes")) T.clientes = n("clientes");
  }
  // Por último, os nomes de etapa escolhidos um a um.
  const status = { ...T.status };
  for (const s of Object.keys(status)) { const v = limparNome(nomes[`status.${s}`]); if (v) status[s] = cap(v); }
  T.status = status;
  T.personalizado = !!(f || base !== original || Object.values(nomes).some((v) => limparNome(v)));
  return T;
}

// Etapas que aparecem em filtros e no quadro: as da profissão e, em serviços, também as que
// só existem de vez em quando (Retorno) ou só em serviços antigos (Com o cliente).
export function etapasEmUso(T, freelas) {
  if (!T.comOrcamento) return T.etapas;
  const extras = ["Validação", "Ajustes"].filter((s) => freelas.some((f) => f.status === s));
  return [...T.etapas.slice(0, -1), ...extras, T.etapas.at(-1)];
}

// Preferência da profissão atual, guardada em profiles.termos.
export const prefDe = (perfil) => perfil?.termos?.[termos(perfil?.profissao).id] || null;
export const termosDoPerfil = (perfil) => personalizar(termos(perfil?.profissao), prefDe(perfil));
// Devolve o objeto inteiro de profiles.termos com a profissão atual mudada.
export function comPref(perfil, mudar) {
  const id = termos(perfil?.profissao).id;
  const todos = perfil?.termos && typeof perfil.termos === "object" ? perfil.termos : {};
  const atual = todos[id] || {};
  const nova = mudar(atual);
  const resto = { ...todos };
  if (nova && Object.keys(nova).length) resto[id] = nova; else delete resto[id];
  return resto;
}
