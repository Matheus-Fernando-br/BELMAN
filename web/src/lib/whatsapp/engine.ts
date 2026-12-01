import "server-only";
import { createHash } from "node:crypto";
import { sb } from "@/lib/social/engine/db";
import { getSecret, putSecret } from "@/lib/social/engine/secrets";
import { cloud, friendlyError, WaError } from "./cloud";
import { DELIVERY_RANK, PLANS, type PlanKey } from "./labels";
import { metaParams, renderMessage, type ParamMap } from "./render";

// Motor do WhatsApp: preparação de campanhas, fila de envio pela Cloud API e webhooks.
// Usa a service role (servidor), sempre depois de a ação conferir a permissão do usuário.
// Garantias: 1 destinatário por número por campanha; o envio "reserva" a linha antes de chamar a
// Meta; se algo cair no meio do envio, a linha vira "falhou (verificar)" e NUNCA é reenviada sozinha.

// nome no cofre: só [a-z0-9_], até 40 caracteres (regra da tabela integration_secrets)
export const tokenName = (entityId: string) => `wa_tok_${entityId.replace(/-/g, "").toLowerCase()}`;
export const getToken = (entityId: string) => getSecret(tokenName(entityId));
export const putToken = (entityId: string, token: string | null, actor: string) => putSecret(tokenName(entityId), token, actor);

export type Settings = {
  entity_id: string;
  plan: PlanKey;
  max_contacts: number;
  monthly_send_limit: number;
  daily_send_limit: number;
  sends_per_minute: number;
  default_country: string;
  opt_out_keywords: string[];
  opt_out_footer: string;
  append_opt_out_footer: boolean;
};

export async function getSettings(entityId: string): Promise<Settings> {
  const { data } = await sb().from("whatsapp_settings").select("*").eq("entity_id", entityId).maybeSingle();
  if (data) return data as Settings;
  const p = PLANS.basico;
  const { data: created } = await sb()
    .from("whatsapp_settings")
    .upsert({ entity_id: entityId, plan: "basico", max_contacts: p.maxContacts, monthly_send_limit: p.monthly, daily_send_limit: p.daily }, { onConflict: "entity_id" })
    .select("*")
    .single();
  return created as Settings;
}

const startOfDay = () => new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) + "T00:00:00-03:00").toISOString();
const startOfMonth = () => new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7) + "-01T00:00:00-03:00").toISOString();

/** Envios pela API hoje e no mês (para os limites do plano). */
export async function usage(entityId: string) {
  const count = async (from: string) =>
    (
      await sb()
        .from("whatsapp_campaign_recipients")
        .select("id", { count: "exact", head: true })
        .eq("entity_id", entityId)
        .not("sent_at", "is", null)
        .not("wamid", "is", null)
        .gte("sent_at", from)
    ).count ?? 0;
  const [today, month] = await Promise.all([count(startOfDay()), count(startOfMonth())]);
  return { today, month };
}

type Campaign = {
  id: string;
  entity_id: string;
  mode: "assistido" | "api_modelo" | "api_texto";
  status: string;
  body: string;
  meta_template_id: string | null;
  meta_template_name: string | null;
  meta_template_language: string | null;
  meta_template_body: string | null;
  meta_parameter_format: string | null;
  variable_map: ParamMap;
  selected_contact_ids: string[];
  contact_filter: { all?: boolean; tag?: string };
  scheduled_at: string | null;
};
type Contact = { id: string; name: string; phone: string; company: string | null; status: string; consent: boolean; last_inbound_at: string | null; tags: string[] };

async function loadCampaign(id: string) {
  const { data } = await sb().from("whatsapp_campaigns").select("*").eq("id", id).maybeSingle();
  if (!data) throw new Error("Campanha não encontrada.");
  return data as Campaign;
}

/** Contatos escolhidos para a campanha (todos ativos, por etiqueta ou marcados um a um). */
export async function campaignContacts(c: Pick<Campaign, "entity_id" | "selected_contact_ids" | "contact_filter">): Promise<Contact[]> {
  let q = sb().from("whatsapp_contacts").select("id,name,phone,company,status,consent,last_inbound_at,tags").eq("entity_id", c.entity_id).order("name").limit(20000);
  if (c.contact_filter?.all) {
    if (c.contact_filter.tag) q = q.contains("tags", [c.contact_filter.tag]);
  } else {
    if (!c.selected_contact_ids?.length) return [];
    q = q.in("id", c.selected_contact_ids);
  }
  const { data } = await q;
  return (data ?? []) as Contact[];
}

export type Prepared = { total: number; ready: number; skipped: number; reasons: Record<string, number> };

/** Monta a lista de destinatários com o texto final de cada um (cópia congelada da campanha). */
export async function prepareCampaign(campaignId: string): Promise<Prepared> {
  const c = await loadCampaign(campaignId);
  if (!["rascunho", "em_preparacao"].includes(c.status)) throw new Error("Só dá para preparar campanhas em rascunho.");
  const { count: done } = await sb().from("whatsapp_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).not("status", "in", "(pendente,ignorada)");
  if (done) throw new Error("Esta campanha já tem envios; duplique-a para mandar de novo.");
  if (c.mode === "api_modelo" && !c.meta_template_name) throw new Error("Escolha um modelo aprovado pela Meta.");
  if (c.mode !== "api_modelo" && !c.body.trim()) throw new Error("Escreva a mensagem.");
  const contacts = await campaignContacts(c);
  if (!contacts.length) throw new Error("Escolha pelo menos um contato.");
  const settings = await getSettings(c.entity_id);
  const { data: optOuts } = await sb().from("whatsapp_opt_outs").select("phone").eq("entity_id", c.entity_id);
  const blocked = new Set((optOuts ?? []).map((o) => o.phone));
  const body = c.mode === "assistido" && settings.append_opt_out_footer && settings.opt_out_footer ? `${c.body.trimEnd()}\n\n${settings.opt_out_footer}` : c.body;
  const dayAgo = Date.now() - 24 * 3600_000;

  const seen = new Set<string>();
  const reasons: Record<string, number> = {};
  const rows = contacts.flatMap((ct) => {
    if (seen.has(ct.phone)) return [];
    seen.add(ct.phone);
    let skip: string | null = null;
    let text = "";
    let params: { name: string; text: string }[] = [];
    if (blocked.has(ct.phone) || ct.status === "descadastrado") skip = "Pediu para não receber mensagens";
    else if (ct.status === "bloqueado") skip = "Contato bloqueado";
    else if (c.mode !== "assistido" && !ct.consent) skip = "Sem consentimento registrado";
    else if (c.mode === "api_texto" && (!ct.last_inbound_at || Date.parse(ct.last_inbound_at) < dayAgo)) skip = "Fora da janela de 24 h (não escreveu nas últimas 24 h)";
    const vars = { name: ct.name, phone: ct.phone, company: ct.company };
    if (c.mode === "api_modelo") {
      const r = metaParams(c.meta_template_body ?? "", c.variable_map ?? {}, vars);
      text = r.preview;
      if (r.ok) params = r.params;
      else skip ??= `Personalização incompleta: ${r.error}`;
    } else {
      const r = renderMessage(body, vars);
      text = r.text;
      if (!r.ok) skip ??= `Personalização incompleta: ${r.error}`;
    }
    if (skip) reasons[skip] = (reasons[skip] ?? 0) + 1;
    return [{ campaign_id: c.id, entity_id: c.entity_id, contact_id: ct.id, name: ct.name, phone: ct.phone, rendered_text: text, params, status: skip ? "ignorada" : "pendente", skip_reason: skip }];
  });

  await sb().from("whatsapp_campaign_recipients").delete().eq("campaign_id", c.id).in("status", ["pendente", "ignorada"]);
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb().from("whatsapp_campaign_recipients").insert(rows.slice(i, i + 500));
    if (error) throw new Error("Não foi possível preparar os destinatários.");
  }
  await sb().from("whatsapp_campaigns").update({ status: "em_preparacao", prepared_at: new Date().toISOString() }).eq("id", c.id);
  const ready = rows.filter((r) => r.status === "pendente").length;
  return { total: rows.length, ready, skipped: rows.length - ready, reasons };
}

/** Confere o que a Meta exige antes de liberar o envio pela API. Devolve o motivo do bloqueio, se houver. */
export async function apiBlocker(c: Campaign, toSend: number): Promise<string | null> {
  const { data: conn } = await sb().from("whatsapp_connections").select("status,phone_number_id").eq("entity_id", c.entity_id).maybeSingle();
  if (!conn || conn.status !== "connected" || !conn.phone_number_id) return "O WhatsApp desta empresa não está conectado (aba Número conectado).";
  if (!(await getToken(c.entity_id))) return "Falta o token de acesso da Meta (aba Número conectado).";
  if (c.mode === "api_modelo") {
    const { data: t } = await sb().from("whatsapp_meta_templates").select("status").eq("id", c.meta_template_id ?? "").maybeSingle();
    if (t?.status !== "APPROVED") return "O modelo escolhido não está aprovado pela Meta. Sincronize os modelos e escolha um aprovado.";
  }
  const s = await getSettings(c.entity_id);
  const u = await usage(c.entity_id);
  if (u.month + toSend > s.monthly_send_limit) return `Passaria do limite mensal do plano (${s.monthly_send_limit} envios; já foram ${u.month}).`;
  if (u.today + toSend > s.daily_send_limit) return `Passaria do limite diário (${s.daily_send_limit} envios; hoje já foram ${u.today}). Divida a campanha ou agende para amanhã.`;
  return null;
}

/** Inicia (ou agenda) o envio. No modo assistido só libera a lista para você abrir cada conversa. */
export async function startCampaign(campaignId: string): Promise<{ queued: number; scheduled: boolean }> {
  const c = await loadCampaign(campaignId);
  if (c.status !== "em_preparacao") throw new Error("Prepare a campanha antes de iniciar.");
  const { count } = await sb().from("whatsapp_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "pendente");
  const pending = count ?? 0;
  if (!pending) throw new Error("Nenhum destinatário pronto para envio.");
  const now = new Date().toISOString();
  if (c.mode === "assistido") {
    await sb().from("whatsapp_campaigns").update({ status: "em_andamento", started_at: now }).eq("id", c.id);
    return { queued: pending, scheduled: false };
  }
  const blocker = await apiBlocker(c, pending);
  if (blocker) throw new Error(blocker);
  if (c.scheduled_at && Date.parse(c.scheduled_at) > Date.now() + 60_000) {
    await sb().from("whatsapp_campaigns").update({ status: "agendada" }).eq("id", c.id);
    return { queued: pending, scheduled: true };
  }
  await queueCampaign(c.id);
  return { queued: pending, scheduled: false };
}

async function queueCampaign(id: string) {
  const now = new Date().toISOString();
  await sb().from("whatsapp_campaign_recipients").update({ status: "na_fila", queued_at: now }).eq("campaign_id", id).eq("status", "pendente");
  await sb().from("whatsapp_campaigns").update({ status: "em_andamento", started_at: now }).eq("id", id);
}

/** Fecha a campanha quando não sobra nada a enviar. */
async function finishIfDone(id: string) {
  const { data: c } = await sb().from("whatsapp_campaigns").select("status,mode").eq("id", id).maybeSingle();
  if (!c || c.status !== "em_andamento") return;
  const { count: open } = await sb().from("whatsapp_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", id).in("status", ["pendente", "na_fila", "enviando"]);
  if (open) return;
  const { count: failed } = await sb().from("whatsapp_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", id).eq("status", "falhou");
  await sb()
    .from("whatsapp_campaigns")
    .update({ status: failed ? "com_falhas" : "concluida", finished_at: new Date().toISOString() })
    .eq("id", id);
}
export const closeIfDone = finishIfDone;

type Row = { id: string; campaign_id: string; entity_id: string; contact_id: string | null; phone: string; rendered_text: string; params: { name: string; text: string }[]; attempts: number };

/** Uma rodada da fila: chamada pelo agendador do Studio (a cada 2 min) e logo após iniciar uma campanha. */
export async function whatsappTick({ budgetMs = 50_000 }: { budgetMs?: number } = {}) {
  const t0 = Date.now();
  const nowIso = new Date().toISOString();
  // 1) campanhas agendadas que venceram
  const { data: due } = await sb().from("whatsapp_campaigns").select("*").eq("status", "agendada").lte("scheduled_at", nowIso);
  for (const c of (due ?? []) as Campaign[]) {
    const { count } = await sb().from("whatsapp_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "pendente");
    const blocker = await apiBlocker(c, count ?? 0);
    if (blocker) await sb().from("whatsapp_campaigns").update({ status: "pausada" }).eq("id", c.id);
    else await queueCampaign(c.id);
  }
  // 2) envio que caiu no meio: não reenvia (poderia duplicar); marca para conferência
  await sb()
    .from("whatsapp_campaign_recipients")
    .update({ status: "falhou", error_message: "Envio interrompido: confira no WhatsApp se a mensagem saiu antes de reenviar.", failed_at: nowIso })
    .eq("status", "enviando")
    .lt("updated_at", new Date(Date.now() - 10 * 60_000).toISOString());

  // 3) envia a fila, empresa por empresa, só de campanhas em andamento
  const { data: running } = await sb().from("whatsapp_campaigns").select("id,entity_id,mode,meta_template_name,meta_template_language,meta_parameter_format").eq("status", "em_andamento").neq("mode", "assistido");
  const byEntity = new Map<string, NonNullable<typeof running>>();
  for (const c of running ?? []) byEntity.set(c.entity_id, [...(byEntity.get(c.entity_id) ?? []), c]);
  let sent = 0;
  for (const [entityId, camps] of byEntity) {
    if (Date.now() - t0 > budgetMs) break;
    const { data: conn } = await sb().from("whatsapp_connections").select("status,phone_number_id").eq("entity_id", entityId).maybeSingle();
    const token = conn?.status === "connected" ? await getToken(entityId) : null;
    if (!conn?.phone_number_id || !token) {
      await sb().from("whatsapp_campaigns").update({ status: "pausada" }).in("id", camps.map((c) => c.id));
      continue;
    }
    const settings = await getSettings(entityId);
    const u = await usage(entityId);
    let room = Math.max(0, Math.min(settings.daily_send_limit - u.today, settings.monthly_send_limit - u.month));
    const gap = Math.ceil(60_000 / settings.sends_per_minute);
    const campById = new Map(camps.map((c) => [c.id, c]));
    while (room > 0 && Date.now() - t0 < budgetMs) {
      const { data: next } = await sb()
        .from("whatsapp_campaign_recipients")
        .select("id")
        .in("campaign_id", [...campById.keys()])
        .eq("status", "na_fila")
        .order("queued_at")
        .limit(Math.min(room, 20));
      if (!next?.length) break;
      // reserva atômica: só quem ainda estava "na_fila" é enviado (evita envio duplo entre rodadas)
      const { data: claimed } = await sb()
        .from("whatsapp_campaign_recipients")
        .update({ status: "enviando" })
        .in("id", next.map((n) => n.id))
        .eq("status", "na_fila")
        .select("id,campaign_id,entity_id,contact_id,phone,rendered_text,params,attempts");
      for (const r of (claimed ?? []) as Row[]) {
        const camp = campById.get(r.campaign_id)!;
        const started = Date.now();
        try {
          const res =
            camp.mode === "api_modelo"
              ? await cloud.sendTemplate(token, conn.phone_number_id, r.phone, { name: camp.meta_template_name!, language: camp.meta_template_language ?? "pt_BR", named: camp.meta_parameter_format === "NAMED", params: r.params ?? [] })
              : await cloud.sendText(token, conn.phone_number_id, r.phone, r.rendered_text);
          const wamid = res.messages?.[0]?.id ?? null;
          const at = new Date().toISOString();
          await sb().from("whatsapp_campaign_recipients").update({ status: "enviada", wamid, sent_at: at, attempts: r.attempts + 1, error_code: null, error_message: null }).eq("id", r.id);
          await sb().from("whatsapp_messages").insert({ entity_id: entityId, contact_id: r.contact_id, recipient_id: r.id, direction: "out", phone: r.phone, wamid, type: camp.mode === "api_modelo" ? "template" : "text", body: r.rendered_text, status: "enviada" });
          sent++;
          room--;
        } catch (e) {
          const err = e instanceof WaError ? e : new WaError((e as Error).message, null, 0, false, false);
          if (err.auth) {
            // token inválido/vencido: para tudo desta empresa, sem perder a fila
            await sb().from("whatsapp_campaign_recipients").update({ status: "na_fila" }).eq("id", r.id);
            await sb().from("whatsapp_connections").update({ status: "error", last_error: `Token recusado pela Meta: ${err.message}` }).eq("entity_id", entityId);
            await sb().from("whatsapp_campaigns").update({ status: "pausada" }).in("id", camps.map((c) => c.id));
            room = 0;
            break;
          }
          if (err.retryable && r.attempts < 4) {
            await sb().from("whatsapp_campaign_recipients").update({ status: "na_fila", attempts: r.attempts + 1, error_code: err.code?.toString() ?? null, error_message: err.message }).eq("id", r.id);
            room = 0; // espera a próxima rodada (limite de taxa)
            break;
          }
          await sb()
            .from("whatsapp_campaign_recipients")
            .update({ status: "falhou", attempts: r.attempts + 1, error_code: err.code?.toString() ?? null, error_message: err.message, failed_at: new Date().toISOString() })
            .eq("id", r.id);
        }
        const wait = gap - (Date.now() - started);
        if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
      }
    }
    for (const c of camps) await finishIfDone(c.id);
  }
  // campanhas assistidas que já foram todas confirmadas também fecham
  return { sent };
}

// ---------------------------------------------------------------- webhooks da Meta

type WebhookValue = {
  metadata?: { phone_number_id?: string };
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: { from: string; id: string; timestamp?: string; type?: string; text?: { body?: string }; button?: { text?: string }; interactive?: { button_reply?: { title?: string } } }[];
  statuses?: { id: string; status: string; timestamp?: string; recipient_id?: string; errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[]; pricing?: { category?: string } }[];
};

const STATUS_MAP: Record<string, string> = { sent: "enviada", delivered: "entregue", read: "lida", failed: "falhou" };

/** Processa um POST do webhook (já com a assinatura conferida). Idempotente pelo corpo. */
export async function processWebhook(raw: string) {
  const payload = JSON.parse(raw) as { object?: string; entry?: { changes?: { field?: string; value?: WebhookValue }[] }[] };
  const dedupe = createHash("sha256").update(raw).digest("hex");
  const firstPhone = payload.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id ?? null;
  const { data: firstConn } = firstPhone ? await sb().from("whatsapp_connections").select("entity_id").eq("phone_number_id", firstPhone).maybeSingle() : { data: null };
  const { error: dup } = await sb().from("whatsapp_webhook_events").insert({ dedupe_key: dedupe, payload, phone_number_id: firstPhone, entity_id: firstConn?.entity_id ?? null });
  if (dup) return { duplicate: true }; // já processado (a Meta reenvia)

  const touched = new Set<string>();
  try {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const v = change.value ?? {};
        const phoneId = v.metadata?.phone_number_id;
        if (!phoneId) continue;
        const { data: conn } = await sb().from("whatsapp_connections").select("entity_id").eq("phone_number_id", phoneId).maybeSingle();
        if (!conn) continue; // número que não é de nenhuma empresa do Studio: ignora
        const entityId = conn.entity_id as string;

        for (const s of v.statuses ?? []) {
          const next = STATUS_MAP[s.status];
          if (!next) continue;
          const { data: rec } = await sb().from("whatsapp_campaign_recipients").select("id,campaign_id,status").eq("wamid", s.id).eq("entity_id", entityId).maybeSingle();
          const at = s.timestamp ? new Date(Number(s.timestamp) * 1000).toISOString() : new Date().toISOString();
          if (rec) {
            const forward = next === "falhou" ? rec.status !== "lida" : (DELIVERY_RANK[next] ?? 0) > (DELIVERY_RANK[rec.status] ?? -1);
            if (forward) {
              const e = s.errors?.[0];
              await sb()
                .from("whatsapp_campaign_recipients")
                .update({
                  status: next,
                  ...(next === "entregue" ? { delivered_at: at } : {}),
                  ...(next === "lida" ? { read_at: at } : {}),
                  ...(next === "falhou" ? { failed_at: at, error_code: e?.code?.toString() ?? null, error_message: friendlyError(e?.code, e?.error_data?.details || e?.message || e?.title || "Falha informada pela Meta").slice(0, 400) } : {}),
                })
                .eq("id", rec.id);
              touched.add(rec.campaign_id);
            }
          }
          await sb().from("whatsapp_messages").update({ status: next, ...(s.pricing?.category ? { pricing_category: s.pricing.category } : {}) }).eq("wamid", s.id).eq("entity_id", entityId);
        }

        if (v.messages?.length) {
          const settings = await getSettings(entityId);
          const keywords = new Set(settings.opt_out_keywords.map((k) => k.trim().toUpperCase()).filter(Boolean));
          for (const m of v.messages) {
            const phone = String(m.from ?? "").replace(/\D/g, "");
            if (!/^[1-9]\d{7,14}$/.test(phone)) continue;
            const at = m.timestamp ? new Date(Number(m.timestamp) * 1000).toISOString() : new Date().toISOString();
            const body = (m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? "").slice(0, 4096);
            const profile = v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name;
            const { data: existing } = await sb().from("whatsapp_contacts").select("id").eq("entity_id", entityId).eq("phone", phone).maybeSingle();
            let contactId = existing?.id as string | undefined;
            if (contactId) await sb().from("whatsapp_contacts").update({ last_inbound_at: at }).eq("id", contactId);
            else {
              // quem escreveu primeiro vira contato (sem consentimento de marketing presumido)
              const { data: created } = await sb()
                .from("whatsapp_contacts")
                .insert({ entity_id: entityId, name: (profile || `+${phone}`).slice(0, 120), phone, source: "whatsapp", consent: false, last_inbound_at: at })
                .select("id")
                .single();
              contactId = created?.id;
            }
            await sb().from("whatsapp_messages").upsert({ entity_id: entityId, contact_id: contactId ?? null, direction: "in", phone, wamid: m.id, type: m.type ?? "text", body }, { onConflict: "wamid", ignoreDuplicates: true });
            if (keywords.has(body.trim().toUpperCase().replace(/[.!]+$/, ""))) {
              await sb().from("whatsapp_opt_outs").upsert({ entity_id: entityId, phone, source: "palavra_chave", reason: `Respondeu "${body.trim().slice(0, 40)}"` }, { onConflict: "entity_id,phone", ignoreDuplicates: true });
            }
          }
        }
      }
    }
    for (const id of touched) await finishIfDone(id);
    await sb().from("whatsapp_webhook_events").update({ processed_at: new Date().toISOString() }).eq("dedupe_key", dedupe);
    return { duplicate: false };
  } catch (e) {
    await sb().from("whatsapp_webhook_events").update({ error: (e as Error).message.slice(0, 500) }).eq("dedupe_key", dedupe);
    throw e;
  }
}
