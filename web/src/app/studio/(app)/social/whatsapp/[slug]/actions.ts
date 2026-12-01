"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { tokenHint } from "@shared/social/crypto";
import { sb } from "@/lib/social/engine/db";
import { cloud, templateBody, WaError } from "@/lib/whatsapp/cloud";
import { closeIfDone, getSettings, getToken, prepareCampaign, putToken, startCampaign, whatsappTick, type Prepared } from "@/lib/whatsapp/engine";
import { PLANS, type PlanKey } from "@/lib/whatsapp/labels";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { variablesIn, type ParamMap } from "@/lib/whatsapp/render";
import { requireWa } from "@/lib/whatsapp/server";

export type WaState = { error?: string; message?: string; id?: string; prepared?: Prepared } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MODES = ["assistido", "api_modelo", "api_texto"];
const CATEGORIES = ["convite", "comunicado", "aviso", "divulgacao", "cobranca", "lembrete", "personalizada"];
const base = (slug: string) => `/studio/social/whatsapp/${slug}`;
const refresh = (slug: string) => revalidatePath(base(slug), "layout");
const fail = (e: unknown): WaState => ({ error: e instanceof Error ? e.message : "Algo deu errado." });

/** Quem pode editar (Sócio/Admin e Colaborador com escrita) e enxerga a empresa. */
async function writer(slug: string) {
  const w = await requireWa(slug);
  if (!w.ctx.canWrite) throw new Error("Seu acesso é só de leitura.");
  return w;
}
/** Conexão, limites e modelos da Meta: só Sócio/Admin. */
async function admin(slug: string) {
  const w = await requireWa(slug);
  if (!w.ctx.isAdmin) throw new Error("Só Sócio/Admin pode mexer na conexão e nos limites do WhatsApp.");
  return w;
}

// ================================================================ contatos

type ImportRow = { name: string; phone: string; company?: string };

/** Importa contatos já revisados no navegador (tudo é validado de novo aqui). */
export async function importContacts(slug: string, rows: ImportRow[], opts: { consent: boolean; consentSource: string; tag: string; updateNames: boolean }): Promise<WaState> {
  try {
    const { entity, supabase, ctx } = await writer(slug);
    if (!Array.isArray(rows) || !rows.length) return { error: "Nenhum contato para importar." };
    if (rows.length > 5000) return { error: "Importe no máximo 5.000 contatos por vez." };
    const settings = await getSettings(entity.id);
    const valid = new Map<string, { name: string; company: string | null }>();
    let invalid = 0;
    for (const r of rows) {
      const p = normalizePhone(r.phone, settings.default_country);
      const name = String(r.name ?? "").trim().slice(0, 120);
      if (!p.ok || !name) {
        invalid++;
        continue;
      }
      valid.set(p.phone, { name, company: String(r.company ?? "").trim().slice(0, 120) || null });
    }
    if (!valid.size) return { error: "Nenhuma linha válida (confira nome e telefone)." };
    const { count } = await supabase.from("whatsapp_contacts").select("id", { count: "exact", head: true }).eq("entity_id", entity.id);
    const { data: existing } = await supabase.from("whatsapp_contacts").select("phone").eq("entity_id", entity.id).in("phone", [...valid.keys()]);
    const known = new Set((existing ?? []).map((e) => e.phone));
    const fresh = [...valid.keys()].filter((p) => !known.has(p));
    if ((count ?? 0) + fresh.length > settings.max_contacts) return { error: `Passaria do limite de ${settings.max_contacts} contatos do plano.` };
    const tag = opts.tag.trim().slice(0, 40);
    const now = new Date().toISOString();
    const consent = opts.consent ? { consent: true, consent_at: now, consent_source: opts.consentSource.trim().slice(0, 200) || "Importação de planilha" } : {};
    const inserts = fresh.map((phone) => ({ entity_id: entity.id, phone, ...valid.get(phone)!, source: "importacao", tags: tag ? [tag] : [], created_by: ctx.profile.id, ...consent }));
    for (let i = 0; i < inserts.length; i += 500) {
      const { error } = await supabase.from("whatsapp_contacts").insert(inserts.slice(i, i + 500));
      if (error) return { error: "Não foi possível importar. Nada foi alterado depois deste ponto." };
    }
    let updated = 0;
    if (opts.updateNames || opts.consent || tag) {
      for (const phone of [...valid.keys()].filter((p) => known.has(p))) {
        const v = valid.get(phone)!;
        await supabase
          .from("whatsapp_contacts")
          .update({ ...(opts.updateNames ? { name: v.name, company: v.company } : {}), ...consent })
          .eq("entity_id", entity.id)
          .eq("phone", phone);
        updated++;
      }
    }
    refresh(slug);
    return { message: `${inserts.length} contato(s) novo(s)${updated ? `, ${updated} atualizado(s)` : ""}${known.size && !updated ? `, ${known.size} já existiam` : ""}${invalid ? `, ${invalid} linha(s) inválida(s) ignorada(s)` : ""}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function saveContact(slug: string, input: { id?: string; name: string; phone: string; company: string; consent: boolean; consentSource: string; tags: string; notes: string }): Promise<WaState> {
  try {
    const { entity, supabase, ctx } = await writer(slug);
    const settings = await getSettings(entity.id);
    const p = normalizePhone(input.phone, settings.default_country);
    if (!p.ok) return { error: `Telefone: ${p.error}.` };
    const name = input.name.trim().slice(0, 120);
    if (!name) return { error: "Informe o nome." };
    const row = {
      name,
      phone: p.phone,
      company: input.company.trim().slice(0, 120) || null,
      consent: input.consent,
      consent_at: input.consent ? new Date().toISOString() : null,
      consent_source: input.consent ? input.consentSource.trim().slice(0, 200) || "Cadastro manual" : null,
      tags: input.tags.split(",").map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 10),
      notes: input.notes.trim().slice(0, 2000) || null,
    };
    if (input.id) {
      if (!UUID.test(input.id)) return { error: "Contato inválido." };
      const { error } = await supabase.from("whatsapp_contacts").update(row).eq("id", input.id).eq("entity_id", entity.id);
      if (error) return { error: error.code === "23505" ? "Já existe um contato com este telefone." : "Não foi possível salvar." };
    } else {
      const { count } = await supabase.from("whatsapp_contacts").select("id", { count: "exact", head: true }).eq("entity_id", entity.id);
      if ((count ?? 0) >= settings.max_contacts) return { error: `Limite de ${settings.max_contacts} contatos do plano atingido.` };
      const { error } = await supabase.from("whatsapp_contacts").insert({ ...row, entity_id: entity.id, source: "manual", created_by: ctx.profile.id });
      if (error) return { error: error.code === "23505" ? "Já existe um contato com este telefone." : "Não foi possível salvar." };
    }
    refresh(slug);
    return { message: input.id ? "Contato atualizado." : "Contato adicionado." };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteContacts(slug: string, ids: string[]): Promise<WaState> {
  try {
    const { entity, supabase } = await writer(slug);
    const list = ids.filter((i) => UUID.test(i)).slice(0, 5000);
    if (!list.length) return { error: "Nenhum contato escolhido." };
    const { error } = await supabase.from("whatsapp_contacts").delete().eq("entity_id", entity.id).in("id", list);
    if (error) return { error: "Não foi possível excluir." };
    refresh(slug);
    return { message: `${list.length} contato(s) excluído(s). Pedidos de descadastro continuam valendo.` };
  } catch (e) {
    return fail(e);
  }
}

/** Registra que o número não quer mais receber mensagens (vale também para reimportações). */
export async function optOut(slug: string, phone: string, reason: string): Promise<WaState> {
  try {
    const { entity, supabase, ctx } = await writer(slug);
    const p = normalizePhone(phone, (await getSettings(entity.id)).default_country);
    if (!p.ok) return { error: `Telefone: ${p.error}.` };
    const { error } = await supabase.from("whatsapp_opt_outs").upsert({ entity_id: entity.id, phone: p.phone, source: "manual", reason: reason.trim().slice(0, 300) || null, created_by: ctx.profile.id }, { onConflict: "entity_id,phone", ignoreDuplicates: true });
    if (error) return { error: "Não foi possível registrar." };
    refresh(slug);
    return { message: "Descadastro registrado. Este número não receberá mais mensagens." };
  } catch (e) {
    return fail(e);
  }
}

/** Desfaz um descadastro registrado por engano (Sócio/Admin). O contato volta sem consentimento. */
export async function removeOptOut(slug: string, id: string): Promise<WaState> {
  try {
    const { entity } = await admin(slug);
    if (!UUID.test(id)) return { error: "Registro inválido." };
    const { data: o } = await sb().from("whatsapp_opt_outs").select("phone").eq("id", id).eq("entity_id", entity.id).maybeSingle();
    if (!o) return { error: "Registro não encontrado." };
    await sb().from("whatsapp_opt_outs").delete().eq("id", id);
    await sb().from("whatsapp_contacts").update({ status: "ativo", consent: false }).eq("entity_id", entity.id).eq("phone", o.phone);
    refresh(slug);
    return { message: "Descadastro removido. O contato voltou como ativo, sem consentimento: registre o consentimento antes de enviar." };
  } catch (e) {
    return fail(e);
  }
}

// ================================================================ modelos do Studio

export async function saveTemplate(slug: string, input: { id?: string; name: string; category: string; body: string }): Promise<WaState> {
  try {
    const { entity, supabase, ctx } = await writer(slug);
    const row = { name: input.name.trim().slice(0, 100), category: CATEGORIES.includes(input.category) ? input.category : "personalizada", body: input.body.slice(0, 4096) };
    if (!row.name || !row.body.trim()) return { error: "Preencha o nome e o texto." };
    const unknown = variablesIn(row.body).filter((v) => !["nome", "primeiro_nome", "telefone", "empresa"].includes(v.toLowerCase()));
    if (unknown.length) return { error: `Variável desconhecida: {{${unknown[0]}}}. Use {{nome}}, {{primeiro_nome}}, {{telefone}} ou {{empresa}}.` };
    if (input.id) {
      if (!UUID.test(input.id)) return { error: "Modelo inválido." };
      const { error } = await supabase.from("whatsapp_templates").update(row).eq("id", input.id).eq("entity_id", entity.id);
      if (error) return { error: "Não foi possível salvar." };
      refresh(slug);
      return { message: "Modelo atualizado. Campanhas já criadas continuam com o texto delas.", id: input.id };
    }
    const { data, error } = await supabase.from("whatsapp_templates").insert({ ...row, entity_id: entity.id, created_by: ctx.profile.id }).select("id").single();
    if (error || !data) return { error: "Não foi possível salvar." };
    refresh(slug);
    return { message: "Modelo salvo.", id: data.id };
  } catch (e) {
    return fail(e);
  }
}

export async function duplicateTemplate(slug: string, id: string): Promise<WaState> {
  try {
    const { entity, supabase, ctx } = await writer(slug);
    const { data: t } = await supabase.from("whatsapp_templates").select("name,category,body").eq("id", id).eq("entity_id", entity.id).maybeSingle();
    if (!t) return { error: "Modelo não encontrado." };
    const { data } = await supabase.from("whatsapp_templates").insert({ ...t, name: `${t.name} (cópia)`.slice(0, 100), entity_id: entity.id, created_by: ctx.profile.id }).select("id").single();
    refresh(slug);
    return { message: "Modelo duplicado.", id: data?.id };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTemplate(slug: string, id: string): Promise<WaState> {
  try {
    const { entity, supabase } = await writer(slug);
    const { error } = await supabase.from("whatsapp_templates").delete().eq("id", id).eq("entity_id", entity.id);
    if (error) return { error: "Não foi possível excluir." };
    refresh(slug);
    return { message: "Modelo excluído. Campanhas que usaram este texto não mudam." };
  } catch (e) {
    return fail(e);
  }
}

// ================================================================ modelos da Meta

/** Lê os modelos da conta na Meta (só leitura) e atualiza a lista do Studio. */
export async function syncMetaTemplates(slug: string): Promise<WaState> {
  try {
    const { entity, connection, ctx } = await writer(slug);
    if (!connection?.waba_id || connection.status !== "connected") return { error: "Conecte o WhatsApp primeiro." };
    const token = await getToken(entity.id);
    if (!token) return { error: "Falta o token da Meta." };
    const list = await cloud.templates(token, connection.waba_id);
    const now = new Date().toISOString();
    const rows = list.map((t) => ({
      entity_id: entity.id,
      meta_id: t.id,
      name: t.name,
      language: t.language,
      category: t.category,
      status: t.status,
      parameter_format: t.parameter_format ?? "POSITIONAL",
      body: templateBody(t),
      components: t.components ?? [],
      synced_at: now,
      updated_by: ctx.profile.id,
    }));
    if (rows.length) await sb().from("whatsapp_meta_templates").upsert(rows, { onConflict: "entity_id,name,language" });
    // modelos apagados na Meta somem da lista (campanhas antigas guardam a cópia do texto)
    await sb().from("whatsapp_meta_templates").delete().eq("entity_id", entity.id).lt("synced_at", now);
    refresh(slug);
    return { message: `${rows.length} modelo(s) sincronizado(s) da Meta.` };
  } catch (e) {
    return fail(e);
  }
}

/** Envia um modelo novo para análise da Meta (não envia mensagem a ninguém). */
export async function submitMetaTemplate(slug: string, input: { name: string; category: string; body: string; examples: string[] }): Promise<WaState> {
  try {
    const { entity, connection } = await admin(slug);
    if (!connection?.waba_id || connection.status !== "connected") return { error: "Conecte o WhatsApp primeiro." };
    const token = await getToken(entity.id);
    if (!token) return { error: "Falta o token da Meta." };
    const name = input.name.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 512);
    if (!name) return { error: "Dê um nome ao modelo (letras minúsculas, números e _)." };
    const body = input.body.trim();
    if (!body || body.length > 1024) return { error: "O texto do modelo precisa ter entre 1 e 1.024 caracteres." };
    const vars = variablesIn(body);
    if (vars.some((v, i) => v !== String(i + 1))) return { error: "No modelo da Meta use variáveis numeradas em ordem: {{1}}, {{2}}…" };
    if (/^\{\{|\}\}$/.test(body)) return { error: "A Meta não aceita modelo que começa ou termina com variável." };
    const examples = vars.map((_, i) => String(input.examples[i] ?? "").trim());
    if (examples.some((x) => !x)) return { error: "Dê um exemplo para cada variável (ex.: {{1}} = João)." };
    const r = await cloud.createTemplate(token, connection.waba_id, { name, language: "pt_BR", category: input.category === "UTILITY" ? "UTILITY" : "MARKETING", body, examples });
    await syncMetaTemplates(slug).catch(() => undefined);
    refresh(slug);
    return { message: `Modelo "${name}" enviado para análise (situação: ${r.status}). A aprovação costuma levar de minutos a algumas horas.` };
  } catch (e) {
    return fail(e);
  }
}

// ================================================================ campanhas

export async function createCampaign(slug: string, input: { name: string; description: string; mode: string }): Promise<WaState> {
  try {
    const { entity, supabase, ctx } = await writer(slug);
    const name = input.name.trim().slice(0, 120);
    if (!name) return { error: "Dê um nome à campanha." };
    const { data, error } = await supabase
      .from("whatsapp_campaigns")
      .insert({ entity_id: entity.id, name, description: input.description.trim().slice(0, 1000) || null, mode: MODES.includes(input.mode) ? input.mode : "assistido", created_by: ctx.profile.id })
      .select("id")
      .single();
    if (error || !data) return { error: "Não foi possível criar a campanha." };
    refresh(slug);
    return { message: "Campanha criada.", id: data.id };
  } catch (e) {
    return fail(e);
  }
}

type CampaignInput = {
  name: string;
  description: string;
  mode: string;
  body: string;
  templateId: string | null;
  metaTemplateId: string | null;
  variableMap: ParamMap;
  all: boolean;
  tag: string;
  contactIds: string[];
  scheduledAt: string | null;
};

/** Salva o rascunho (destinatários, mensagem, agendamento). Volta a "rascunho" se estava preparada. */
export async function saveCampaign(slug: string, id: string, input: CampaignInput): Promise<WaState> {
  try {
    const { entity, supabase } = await writer(slug);
    if (!UUID.test(id)) return { error: "Campanha inválida." };
    const { data: c } = await supabase.from("whatsapp_campaigns").select("status").eq("id", id).eq("entity_id", entity.id).maybeSingle();
    if (!c) return { error: "Campanha não encontrada." };
    if (!["rascunho", "em_preparacao"].includes(c.status)) return { error: "Esta campanha já começou; duplique para fazer outra." };
    let meta: Record<string, unknown> = { meta_template_id: null, meta_template_name: null, meta_template_language: null, meta_template_category: null, meta_template_body: null, meta_parameter_format: null };
    if (input.mode === "api_modelo" && input.metaTemplateId && UUID.test(input.metaTemplateId)) {
      const { data: t } = await supabase.from("whatsapp_meta_templates").select("id,name,language,category,body,parameter_format").eq("id", input.metaTemplateId).eq("entity_id", entity.id).maybeSingle();
      if (t) meta = { meta_template_id: t.id, meta_template_name: t.name, meta_template_language: t.language, meta_template_category: t.category, meta_template_body: t.body, meta_parameter_format: t.parameter_format };
    }
    const sched = input.scheduledAt ? new Date(input.scheduledAt) : null;
    if (sched && Number.isNaN(sched.getTime())) return { error: "Data de agendamento inválida." };
    const { error } = await supabase
      .from("whatsapp_campaigns")
      .update({
        name: input.name.trim().slice(0, 120) || "Campanha",
        description: input.description.trim().slice(0, 1000) || null,
        mode: MODES.includes(input.mode) ? input.mode : "assistido",
        body: input.body.slice(0, 4096),
        template_id: input.templateId && UUID.test(input.templateId) ? input.templateId : null,
        variable_map: input.variableMap ?? {},
        contact_filter: input.all ? { all: true, ...(input.tag.trim() ? { tag: input.tag.trim().slice(0, 40) } : {}) } : {},
        selected_contact_ids: input.all ? [] : input.contactIds.filter((x) => UUID.test(x)).slice(0, 20000),
        scheduled_at: input.mode !== "assistido" && sched ? sched.toISOString() : null,
        status: "rascunho",
        ...meta,
      })
      .eq("id", id)
      .eq("entity_id", entity.id);
    if (error) return { error: "Não foi possível salvar." };
    // mudou algo: a lista preparada antes deixa de valer
    await sb().from("whatsapp_campaign_recipients").delete().eq("campaign_id", id).in("status", ["pendente", "ignorada"]);
    refresh(slug);
    return { message: "Rascunho salvo." };
  } catch (e) {
    return fail(e);
  }
}

async function ownCampaign(slug: string, id: string) {
  const w = await writer(slug);
  if (!UUID.test(id)) throw new Error("Campanha inválida.");
  const { data: c } = await w.supabase.from("whatsapp_campaigns").select("id,status,mode").eq("id", id).eq("entity_id", w.entity.id).maybeSingle();
  if (!c) throw new Error("Campanha não encontrada.");
  return { ...w, campaign: c as { id: string; status: string; mode: string } };
}

/** Valida e monta a lista final de destinatários (com o texto de cada um). Não envia nada. */
export async function prepare(slug: string, id: string): Promise<WaState> {
  try {
    await ownCampaign(slug, id);
    const prepared = await prepareCampaign(id);
    refresh(slug);
    return { message: `${prepared.ready} pronto(s) para envio${prepared.skipped ? `, ${prepared.skipped} não serão enviados` : ""}.`, prepared };
  } catch (e) {
    return fail(e);
  }
}

/** Inicia ou agenda. Modo API: só aqui as mensagens começam a sair. */
export async function start(slug: string, id: string, confirmText: string): Promise<WaState> {
  try {
    const { campaign } = await ownCampaign(slug, id);
    if (campaign.mode !== "assistido" && confirmText.trim().toUpperCase() !== "ENVIAR") return { error: 'Para confirmar o envio pela API, digite ENVIAR.' };
    const r = await startCampaign(id);
    if (campaign.mode !== "assistido" && !r.scheduled) after(() => whatsappTick({ budgetMs: 240_000 }).catch(() => undefined));
    refresh(slug);
    return {
      message:
        campaign.mode === "assistido"
          ? `Lista liberada: abra cada conversa e confirme o envio no WhatsApp (${r.queued} contato(s)).`
          : r.scheduled
            ? `Campanha agendada (${r.queued} mensagem(ns)).`
            : `Envio iniciado: ${r.queued} mensagem(ns) na fila. Acompanhe o status abaixo.`,
    };
  } catch (e) {
    return fail(e);
  }
}

export async function pause(slug: string, id: string): Promise<WaState> {
  try {
    const { campaign } = await ownCampaign(slug, id);
    if (!["em_andamento", "agendada"].includes(campaign.status)) return { error: "Só campanhas em andamento ou agendadas podem ser pausadas." };
    await sb().from("whatsapp_campaigns").update({ status: "pausada" }).eq("id", id);
    refresh(slug);
    return { message: "Campanha pausada. Nenhuma mensagem nova sai até você retomar." };
  } catch (e) {
    return fail(e);
  }
}

export async function resume(slug: string, id: string): Promise<WaState> {
  try {
    const { campaign } = await ownCampaign(slug, id);
    if (campaign.status !== "pausada") return { error: "A campanha não está pausada." };
    await sb().from("whatsapp_campaigns").update({ status: "em_andamento" }).eq("id", id);
    if (campaign.mode !== "assistido") after(() => whatsappTick({ budgetMs: 240_000 }).catch(() => undefined));
    refresh(slug);
    return { message: "Campanha retomada." };
  } catch (e) {
    return fail(e);
  }
}

export async function backToDraft(slug: string, id: string): Promise<WaState> {
  try {
    const { campaign } = await ownCampaign(slug, id);
    const { count } = await sb().from("whatsapp_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", id).not("status", "in", "(pendente,ignorada)");
    if (count) return { error: "Já houve envios nesta campanha; duplique-a para editar." };
    if (!["em_preparacao", "agendada", "pausada"].includes(campaign.status)) return { error: "Esta campanha já está em rascunho ou terminou." };
    await sb().from("whatsapp_campaigns").update({ status: "rascunho", prepared_at: null }).eq("id", id);
    refresh(slug);
    return { message: "De volta para rascunho." };
  } catch (e) {
    return fail(e);
  }
}

export async function duplicateCampaign(slug: string, id: string): Promise<WaState> {
  try {
    const { entity, supabase, ctx } = await ownCampaign(slug, id);
    const { data: c } = await supabase.from("whatsapp_campaigns").select("*").eq("id", id).single();
    const copy = { ...c } as Record<string, unknown>;
    for (const k of ["id", "status", "prepared_at", "started_at", "finished_at", "created_at", "updated_at", "updated_by", "scheduled_at"]) delete copy[k];
    const { data } = await supabase
      .from("whatsapp_campaigns")
      .insert({ ...copy, entity_id: entity.id, name: `${String(c.name)} (cópia)`.slice(0, 120), created_by: ctx.profile.id })
      .select("id")
      .single();
    refresh(slug);
    return { message: "Campanha duplicada.", id: data?.id };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCampaign(slug: string, id: string): Promise<WaState> {
  try {
    const { campaign } = await ownCampaign(slug, id);
    if (["em_andamento", "agendada"].includes(campaign.status)) return { error: "Pause a campanha antes de excluir." };
    const { count } = await sb().from("whatsapp_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", id).not("status", "in", "(pendente,ignorada)");
    if (count) return { error: "Campanhas com envios ficam no histórico e não podem ser excluídas." };
    await sb().from("whatsapp_campaigns").delete().eq("id", id);
    refresh(slug);
    return { message: "Campanha excluída." };
  } catch (e) {
    return fail(e);
  }
}

/** Modo assistido: registra que a conversa foi aberta (isso NÃO marca como enviada). */
export async function markOpened(slug: string, recipientId: string): Promise<WaState> {
  try {
    const { entity } = await writer(slug);
    if (!UUID.test(recipientId)) return { error: "Destinatário inválido." };
    await sb().from("whatsapp_campaign_recipients").update({ opened_at: new Date().toISOString() }).eq("id", recipientId).eq("entity_id", entity.id).is("opened_at", null);
    return {};
  } catch (e) {
    return fail(e);
  }
}

/** Modo assistido: você confirma que apertou "enviar" no WhatsApp (ou desfaz). */
export async function markManualSent(slug: string, recipientId: string, sent: boolean): Promise<WaState> {
  try {
    const { entity, ctx } = await writer(slug);
    if (!UUID.test(recipientId)) return { error: "Destinatário inválido." };
    const { data: r } = await sb().from("whatsapp_campaign_recipients").select("campaign_id,status,whatsapp_campaigns(mode,status)").eq("id", recipientId).eq("entity_id", entity.id).maybeSingle();
    const camp = r?.whatsapp_campaigns as unknown as { mode: string; status: string } | null;
    if (!r || camp?.mode !== "assistido") return { error: "Só no envio assistido." };
    if (!["em_andamento", "pausada", "concluida"].includes(camp.status)) return { error: "Inicie a campanha antes." };
    if (sent && r.status !== "pendente") return { error: "Este contato não está pendente." };
    if (!sent && r.status !== "enviada_manual") return { error: "Este contato não estava marcado." };
    await sb()
      .from("whatsapp_campaign_recipients")
      .update(sent ? { status: "enviada_manual", manual_marked_at: new Date().toISOString(), manual_marked_by: ctx.profile.id } : { status: "pendente", manual_marked_at: null, manual_marked_by: null })
      .eq("id", recipientId);
    if (sent) await closeIfDone(r.campaign_id);
    else await sb().from("whatsapp_campaigns").update({ status: "em_andamento", finished_at: null }).eq("id", r.campaign_id).eq("status", "concluida");
    refresh(slug);
    return { message: sent ? "Marcado como enviado." : "Marcação desfeita." };
  } catch (e) {
    return fail(e);
  }
}

// ================================================================ conexão (Sócio/Admin)

/**
 * Conecta pela forma manual: IDs da conta e do número + token de usuário do sistema.
 * Só LÊ dados na Meta para conferir (não registra número, não muda nada na conta).
 */
export async function connectManual(slug: string, input: { wabaId: string; phoneNumberId: string; token: string }): Promise<WaState> {
  try {
    const { entity, ctx } = await admin(slug);
    const wabaId = input.wabaId.replace(/\D/g, "");
    const phoneNumberId = input.phoneNumberId.replace(/\D/g, "");
    const token = input.token.trim();
    if (!wabaId || !phoneNumberId) return { error: "Informe o ID da conta do WhatsApp Business e o ID do número." };
    if (token.length < 50 || /\s/.test(token)) return { error: "O token parece incompleto. Copie o token inteiro, sem espaços." };
    const { data: other } = await sb().from("whatsapp_connections").select("entity_id").eq("phone_number_id", phoneNumberId).neq("entity_id", entity.id).maybeSingle();
    if (other) return { error: "Este número já está conectado a outra empresa do Studio." };
    const [phone, waba, phones] = await Promise.all([cloud.phone(token, phoneNumberId), cloud.waba(token, wabaId), cloud.wabaPhones(token, wabaId)]);
    if (!phones.data.some((p) => p.id === phoneNumberId)) return { error: "Este número não pertence a esta conta do WhatsApp Business. Confira os dois IDs." };
    await putToken(entity.id, token, ctx.profile.id);
    const now = new Date().toISOString();
    await sb()
      .from("whatsapp_connections")
      .upsert(
        {
          entity_id: entity.id,
          status: "connected",
          method: "manual",
          waba_id: wabaId,
          phone_number_id: phoneNumberId,
          display_phone_number: phone.display_phone_number ?? null,
          verified_name: phone.verified_name ?? null,
          business_name: waba.name ?? null,
          name_status: phone.name_status ?? null,
          quality_rating: phone.quality_rating ?? null,
          messaging_limit: phone.whatsapp_business_manager_messaging_limit ?? null,
          code_verification_status: phone.code_verification_status ?? null,
          platform_type: phone.platform_type ?? null,
          token_hint: tokenHint(token),
          last_checked_at: now,
          last_error: null,
          connected_at: now,
          connected_by: ctx.profile.id,
          updated_by: ctx.profile.id,
        },
        { onConflict: "entity_id" },
      );
    await getSettings(entity.id);
    refresh(slug);
    const warn = phone.platform_type && phone.platform_type !== "CLOUD_API" ? ` Atenção: a Meta informa que o número está como "${phone.platform_type}", não como Cloud API; ele precisa estar registrado na Cloud API para enviar.` : "";
    return { message: `Conectado: ${phone.display_phone_number ?? "número"} (${phone.verified_name ?? waba.name ?? "conta"}).${warn}` };
  } catch (e) {
    if (e instanceof WaError && e.auth) return { error: `A Meta recusou o token: ${e.message}` };
    return fail(e);
  }
}

/** Testa a conexão lendo os dados do número (não envia mensagem). */
export async function testConnection(slug: string): Promise<WaState> {
  try {
    const { entity, connection } = await writer(slug);
    if (!connection?.phone_number_id) return { error: "Nenhum número conectado." };
    const token = await getToken(entity.id);
    if (!token) return { error: "Falta o token. Conecte de novo." };
    try {
      const phone = await cloud.phone(token, connection.phone_number_id);
      let subscribed = connection.webhooks_subscribed;
      if (connection.waba_id) subscribed = ((await cloud.subscribedApps(token, connection.waba_id).catch(() => null))?.data?.length ?? 0) > 0;
      await sb()
        .from("whatsapp_connections")
        .update({
          status: "connected",
          display_phone_number: phone.display_phone_number ?? connection.display_phone_number,
          verified_name: phone.verified_name ?? connection.verified_name,
          name_status: phone.name_status ?? null,
          quality_rating: phone.quality_rating ?? null,
          messaging_limit: phone.whatsapp_business_manager_messaging_limit ?? connection.messaging_limit,
          code_verification_status: phone.code_verification_status ?? null,
          platform_type: phone.platform_type ?? null,
          webhooks_subscribed: subscribed,
          last_checked_at: new Date().toISOString(),
          last_error: null,
        })
        .eq("entity_id", entity.id);
      refresh(slug);
      return { message: `Conexão OK: ${phone.display_phone_number ?? ""} · qualidade ${phone.quality_rating ?? "—"}.` };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Falha";
      await sb().from("whatsapp_connections").update({ status: "error", last_error: msg, last_checked_at: new Date().toISOString() }).eq("entity_id", entity.id);
      refresh(slug);
      return { error: `A Meta respondeu com erro: ${msg}` };
    }
  } catch (e) {
    return fail(e);
  }
}

/** Ativa o recebimento de status e respostas (inscreve o app nos webhooks da conta). Só quando você clica. */
export async function subscribeWebhooks(slug: string): Promise<WaState> {
  try {
    const { entity, connection } = await admin(slug);
    if (!connection?.waba_id || connection.status !== "connected") return { error: "Conecte o WhatsApp primeiro." };
    if (!process.env.WHATSAPP_APP_SECRET || !process.env.WHATSAPP_VERIFY_TOKEN) return { error: "Configure WHATSAPP_APP_SECRET e WHATSAPP_VERIFY_TOKEN na Vercel antes (veja o passo a passo)." };
    const token = await getToken(entity.id);
    if (!token) return { error: "Falta o token." };
    await cloud.subscribeApp(token, connection.waba_id);
    await sb().from("whatsapp_connections").update({ webhooks_subscribed: true }).eq("entity_id", entity.id);
    refresh(slug);
    return { message: "Recebimento de status ativado para esta conta." };
  } catch (e) {
    return fail(e);
  }
}

/** Desconecta no Studio: apaga o token cifrado e pausa envios. Não mexe em nada na Meta. */
export async function disconnect(slug: string): Promise<WaState> {
  try {
    const { entity, ctx } = await admin(slug);
    await putToken(entity.id, null, ctx.profile.id);
    await sb().from("whatsapp_connections").update({ status: "disconnected", token_hint: null, last_error: null, updated_by: ctx.profile.id }).eq("entity_id", entity.id);
    await sb().from("whatsapp_campaigns").update({ status: "pausada" }).eq("entity_id", entity.id).in("status", ["em_andamento", "agendada"]).neq("mode", "assistido");
    refresh(slug);
    return { message: "Desconectado do Studio. Seu número e sua conta na Meta não foram alterados." };
  } catch (e) {
    return fail(e);
  }
}

// ================================================================ configurações (Sócio/Admin)

export async function saveSettings(
  slug: string,
  input: { plan: string; daily: number; monthly: number; perMinute: number; country: string; keywords: string; footer: string; appendFooter: boolean },
): Promise<WaState> {
  try {
    const { entity, ctx } = await admin(slug);
    const plan = (input.plan in PLANS ? input.plan : "basico") as PlanKey;
    const cap = PLANS[plan];
    const n = (v: number, max: number, min = 0) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
    const keywords = input.keywords
      .split(",")
      .map((k) => k.trim().toUpperCase().slice(0, 30))
      .filter(Boolean)
      .slice(0, 20);
    const { error } = await sb()
      .from("whatsapp_settings")
      .upsert(
        {
          entity_id: entity.id,
          plan,
          max_contacts: cap.maxContacts,
          daily_send_limit: n(input.daily, cap.daily),
          monthly_send_limit: n(input.monthly, cap.monthly),
          sends_per_minute: n(input.perMinute, 80, 1),
          default_country: /^\d{1,3}$/.test(input.country) ? input.country : "55",
          opt_out_keywords: keywords.length ? keywords : ["SAIR"],
          opt_out_footer: input.footer.trim().slice(0, 200),
          append_opt_out_footer: input.appendFooter,
          updated_by: ctx.profile.id,
        },
        { onConflict: "entity_id" },
      );
    if (error) return { error: "Não foi possível salvar." };
    refresh(slug);
    return { message: "Configurações salvas." };
  } catch (e) {
    return fail(e);
  }
}
