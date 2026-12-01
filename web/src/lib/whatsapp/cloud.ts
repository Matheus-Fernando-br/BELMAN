import "server-only";

// Cliente da WhatsApp Business Platform — Cloud API (API oficial da Meta, Graph API).
// Só roda no servidor; o token chega aqui decifrado e nunca vai para o navegador nem para logs.
// Docs: https://developers.facebook.com/docs/whatsapp/cloud-api/

export const WA_GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v27.0";
// WHATSAPP_GRAPH_BASE só existe para testes locais com um servidor falso; em produção fica vazio.
const BASE = (process.env.WHATSAPP_GRAPH_BASE || `https://graph.facebook.com/${WA_GRAPH_VERSION}`).replace(/\/$/, "");

/** Erros que valem tentar de novo mais tarde (limite de taxa, instabilidade). */
const RETRYABLE = new Set([1, 2, 4, 17, 341, 80007, 130429, 131016, 131048, 131056, 133004]);
const AUTH = new Set([190, 102, 10, 200, 3]);

/** Explicação em português para os erros mais comuns da Cloud API (o texto original da Meta vem junto). */
const FRIENDLY: Record<number, string> = {
  131026: "O número não pode receber a mensagem (pode não ter WhatsApp ou estar com versão antiga)",
  131047: "Fora da janela de 24 h: para iniciar conversa é preciso um modelo aprovado",
  131049: "A Meta segurou esta mensagem de marketing para não cansar o usuário; tente outro dia",
  131050: "A pessoa pediu para não receber mensagens de marketing desta empresa",
  131030: "Número fora da lista de teste (no número de teste da Meta só dá para enviar a números cadastrados)",
  131031: "Conta do WhatsApp Business bloqueada ou restrita pela Meta",
  131042: "Problema de pagamento na conta da Meta (cadastre ou confira a forma de pagamento)",
  131051: "Tipo de mensagem não suportado",
  131056: "Muitas mensagens seguidas para o mesmo número; tente mais tarde",
  130429: "Limite de envio por segundo atingido; o Studio tenta de novo",
  132000: "Quantidade de variáveis diferente da do modelo aprovado",
  132001: "Modelo não existe neste idioma ou ainda não foi aprovado",
  132005: "Texto do modelo ficou longo demais com as variáveis",
  132007: "O conteúdo viola a política de modelos da Meta",
  132015: "Modelo pausado pela Meta por baixa qualidade",
  132016: "Modelo desativado pela Meta",
  133010: "Número ainda não registrado na Cloud API",
  368: "A Meta bloqueou temporariamente a conta por violação de política",
  190: "Token inválido ou vencido: gere um novo e conecte de novo",
};

export const friendlyError = (code: number | null | undefined, original: string) => (code != null && FRIENDLY[code] ? `${FRIENDLY[code]} (Meta ${code}: ${original})` : original);

export class WaError extends Error {
  constructor(
    message: string,
    public code: number | null,
    public status: number,
    public retryable: boolean,
    public auth: boolean,
  ) {
    super(message);
  }
}

type Opts = { method?: "GET" | "POST" | "DELETE"; body?: unknown; query?: Record<string, string> };

async function call<T>(token: string, path: string, { method = "GET", body, query }: Opts = {}): Promise<T> {
  const url = new URL(`${BASE}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    throw new WaError("Sem resposta da Meta (rede). Tente de novo.", null, 0, true, false);
  }
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_user_msg?: string; error_data?: { details?: string } } } & T;
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    const code = typeof e.code === "number" ? e.code : null;
    const original = e.error_user_msg || e.error_data?.details || e.message || `Erro ${res.status} da Meta`;
    const msg = code != null && FRIENDLY[code] ? `${FRIENDLY[code]} (Meta ${code}: ${original})` : original;
    throw new WaError(msg.slice(0, 400), code, res.status, res.status >= 500 || (code != null && RETRYABLE.has(code)), code != null && AUTH.has(code));
  }
  return json;
}

export type PhoneInfo = {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  quality_rating?: string;
  code_verification_status?: string;
  name_status?: string;
  platform_type?: string;
  whatsapp_business_manager_messaging_limit?: string;
};

export type MetaTemplate = {
  id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  parameter_format?: string;
  components?: { type: string; text?: string; format?: string }[];
};

export const cloud = {
  /** Dados do número (não altera nada). */
  async phone(token: string, phoneNumberId: string): Promise<PhoneInfo> {
    const base = await call<PhoneInfo>(token, phoneNumberId, { query: { fields: "display_phone_number,verified_name,quality_rating,code_verification_status,name_status,platform_type" } });
    // o campo de limite mudou de nome ao longo das versões: lê à parte, sem quebrar a conexão
    const limit = await call<PhoneInfo>(token, phoneNumberId, { query: { fields: "whatsapp_business_manager_messaging_limit" } }).catch(() => null);
    return { ...base, ...(limit ?? {}) };
  },
  /** Nome da conta do WhatsApp Business (não altera nada). */
  waba: (token: string, wabaId: string) => call<{ id: string; name?: string }>(token, wabaId, { query: { fields: "name" } }),
  /** Números da conta, para conferir se o número pertence a ela. */
  wabaPhones: (token: string, wabaId: string) => call<{ data: { id: string; display_phone_number?: string }[] }>(token, `${wabaId}/phone_numbers`, { query: { fields: "id,display_phone_number", limit: "100" } }),
  /** Lista os modelos de mensagem da conta (todas as páginas). */
  async templates(token: string, wabaId: string): Promise<MetaTemplate[]> {
    const out: MetaTemplate[] = [];
    let after: string | undefined;
    for (let i = 0; i < 20; i++) {
      const page = await call<{ data: MetaTemplate[]; paging?: { cursors?: { after?: string }; next?: string } }>(token, `${wabaId}/message_templates`, {
        query: { fields: "id,name,language,category,status,components,parameter_format", limit: "100", ...(after ? { after } : {}) },
      });
      out.push(...page.data);
      if (!page.paging?.next) break;
      after = page.paging?.cursors?.after;
    }
    return out;
  },
  /** Envia um modelo para análise da Meta (ação feita só quando o Sócio/Admin pede). */
  createTemplate: (token: string, wabaId: string, t: { name: string; language: string; category: "MARKETING" | "UTILITY"; body: string; examples: string[] }) =>
    call<{ id: string; status: string; category: string }>(token, `${wabaId}/message_templates`, {
      method: "POST",
      body: {
        name: t.name,
        language: t.language,
        category: t.category,
        components: [{ type: "BODY", text: t.body, ...(t.examples.length ? { example: { body_text: [t.examples] } } : {}) }],
      },
    }),
  /** Apps inscritos para receber webhooks da conta. */
  subscribedApps: (token: string, wabaId: string) => call<{ data: { whatsapp_business_api_data?: { id?: string; name?: string } }[] }>(token, `${wabaId}/subscribed_apps`),
  /** Inscreve o app nos webhooks da conta (só quando o Sócio/Admin pede). */
  subscribeApp: (token: string, wabaId: string) => call<{ success: boolean }>(token, `${wabaId}/subscribed_apps`, { method: "POST" }),
  /** Mensagem de modelo aprovado (pode iniciar conversa). */
  sendTemplate: (token: string, phoneNumberId: string, to: string, t: { name: string; language: string; named: boolean; params: { name: string; text: string }[] }) =>
    call<{ messages: { id: string }[] }>(token, `${phoneNumberId}/messages`, {
      method: "POST",
      body: {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "template",
        template: {
          name: t.name,
          language: { code: t.language },
          ...(t.params.length
            ? { components: [{ type: "body", parameters: t.params.map((p) => ({ type: "text", text: p.text, ...(t.named ? { parameter_name: p.name } : {}) })) }] }
            : {}),
        },
      },
    }),
  /** Texto livre (só dentro da janela de 24 h aberta pelo contato). */
  sendText: (token: string, phoneNumberId: string, to: string, text: string) =>
    call<{ messages: { id: string }[] }>(token, `${phoneNumberId}/messages`, {
      method: "POST",
      body: { messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body: text } },
    }),
};

/** Texto do corpo de um modelo da Meta. */
export const templateBody = (t: MetaTemplate) => t.components?.find((c) => c.type === "BODY")?.text ?? "";
