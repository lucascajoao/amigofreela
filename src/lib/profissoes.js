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
};

export const PROFISSOES = {
  freela: {
    ...BASE, id: "freela", nome: "Freelancer", desc: "Design, texto, revisão, vídeo, foto, programação…",
  },
  servicos: {
    ...BASE, id: "servicos", nome: "Prestador de serviços", desc: "Consultoria, manutenção, eventos, reformas…",
    item: "serviço", itens: "serviços",
    exItem: "Ex.: Instalação elétrica da sala", exCliente: "Ex.: Condomínio Jardim",
    explica: { ...BASE.explica, "Em processo": "Você está fazendo o serviço. O prazo está correndo." },
  },
  saude: {
    ...BASE, id: "saude", nome: "Profissional da saúde", desc: "Psicologia, medicina, odontologia, nutrição…",
    agenda: true,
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
    exItem: "Ex.: Aula de inglês", exCliente: "Ex.: Ana (inglês)",
    exObsCliente: "Responsável, nível, material, forma de pagamento…",
    exClientesOnboarding: "Nome ou apelido de cada aluno. Dá para adicionar mais depois.",
    perguntaClientes: "Quem são seus alunos?",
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
export const DIAS_ENTRE_TROCAS = 15;
export function trocaLiberadaEm(perfil, agora = Date.now()) {
  if (!perfil || (perfil.trocas_profissao || 0) < 2 || !perfil.profissao_trocada_em) return null;
  const libera = new Date(perfil.profissao_trocada_em).getTime() + DIAS_ENTRE_TROCAS * 86400000;
  return libera > agora ? new Date(libera) : null;
}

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
