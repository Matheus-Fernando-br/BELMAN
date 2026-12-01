// Rótulos do módulo WhatsApp (servidor e navegador).

export const CAMPAIGN_STATUS = [
  ["rascunho", "Rascunho", "neutral"],
  ["em_preparacao", "Pronta para enviar", "warn"],
  ["agendada", "Agendada", "warn"],
  ["em_andamento", "Em andamento", "warn"],
  ["concluida", "Concluída", "ok"],
  ["pausada", "Pausada", "neutral"],
  ["com_falhas", "Concluída com falhas", "bad"],
] as const;

export const RECIPIENT_STATUS = [
  ["pendente", "Pendente", "neutral"],
  ["na_fila", "Na fila", "warn"],
  ["enviando", "Enviando", "warn"],
  ["enviada", "Enviada", "ok"],
  ["entregue", "Entregue", "ok"],
  ["lida", "Lida", "ok"],
  ["falhou", "Falhou", "bad"],
  ["ignorada", "Não será enviada", "neutral"],
  ["enviada_manual", "Enviada (confirmada por você)", "ok"],
] as const;

export const MODES = [
  ["assistido", "Envio assistido", "O Studio abre cada conversa no WhatsApp com o texto pronto; você confirma o envio em cada uma. Não precisa da API."],
  ["api_modelo", "API oficial: modelo aprovado", "Envio automático pela Cloud API da Meta com um modelo aprovado. É o único jeito de iniciar conversa pela API."],
  ["api_texto", "API oficial: texto livre", "Texto livre pela Cloud API, só para quem escreveu para o seu número nas últimas 24 horas (regra da Meta)."],
] as const;

export const TEMPLATE_CATEGORIES = [
  ["convite", "Convites"],
  ["comunicado", "Comunicados"],
  ["aviso", "Avisos"],
  ["divulgacao", "Divulgação"],
  ["cobranca", "Cobranças"],
  ["lembrete", "Lembretes"],
  ["personalizada", "Mensagens personalizadas"],
] as const;

export const META_CATEGORY: Record<string, string> = { MARKETING: "Marketing", UTILITY: "Utilidade", AUTHENTICATION: "Autenticação" };
export const META_STATUS: Record<string, [string, string]> = {
  APPROVED: ["Aprovado", "ok"],
  PENDING: ["Em análise na Meta", "warn"],
  REJECTED: ["Recusado", "bad"],
  PAUSED: ["Pausado pela Meta", "bad"],
  DISABLED: ["Desativado", "bad"],
  IN_APPEAL: ["Em recurso", "warn"],
};

/** Limites por plano (estrutura pronta para cobrança futura; hoje só limitam o uso). */
export const PLANS = {
  basico: { name: "Básico", maxContacts: 1000, monthly: 1000, daily: 250 },
  profissional: { name: "Profissional", maxContacts: 10000, monthly: 10000, daily: 2000 },
  empresarial: { name: "Empresarial", maxContacts: 100000, monthly: 100000, daily: 10000 },
} as const;
export type PlanKey = keyof typeof PLANS;

export const label3 = (list: readonly (readonly string[])[], v: string | null | undefined) => list.find((x) => x[0] === v)?.[1] ?? v ?? "—";
export const tone3 = (list: readonly (readonly string[])[], v: string | null | undefined) => list.find((x) => x[0] === v)?.[2] ?? "neutral";

/** Ordem dos status de entrega: um evento atrasado da Meta nunca "volta" o status. */
export const DELIVERY_RANK: Record<string, number> = { na_fila: 0, enviando: 1, enviada: 2, entregue: 3, lida: 4 };
