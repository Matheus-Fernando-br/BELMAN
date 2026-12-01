"use client";

import { useMemo, useState } from "react";
import { FormMessage } from "@/components/studio/SubmitButton";
import { META_CATEGORY, MODES } from "@/lib/whatsapp/labels";
import { formatPhone } from "@/lib/whatsapp/phone";
import { metaParams, renderMessage, VARIABLES, variablesIn, type ParamMap, type VariableKey } from "@/lib/whatsapp/render";
import { prepare, saveCampaign } from "../actions";
import { Bubble } from "../Bubble";
import { MessageEditor } from "../modelos/TemplateEditor";
import { useWaAction } from "../ui";

export type EditorContact = { id: string; name: string; phone: string; company: string | null; status: string; consent: boolean; last_inbound_at: string | null; tags: string[] };
type Template = { id: string; name: string; body: string };
type MetaTemplate = { id: string; name: string; language: string; category: string; status: string; body: string };
type Campaign = {
  id: string;
  name: string;
  description: string | null;
  mode: string;
  body: string;
  template_id: string | null;
  meta_template_id: string | null;
  variable_map: ParamMap;
  contact_filter: { all?: boolean; tag?: string };
  selected_contact_ids: string[];
  scheduled_at: string | null;
};

// agendamento sempre no horário de Brasília (sem horário de verão desde 2019), igual no servidor e no navegador
const toLocal = (iso: string | null) => (iso ? new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => new Date(`${v}:00-03:00`).toISOString();

/** Editor do rascunho da campanha: destinatários → mensagem → pré-visualização → validar. */
export function CampaignEditor({ slug, campaign, contacts, templates, metaTemplates, connected }: { slug: string; campaign: Campaign; contacts: EditorContact[]; templates: Template[]; metaTemplates: MetaTemplate[]; connected: boolean }) {
  const [name, setName] = useState(campaign.name);
  const [description, setDescription] = useState(campaign.description ?? "");
  const [mode, setMode] = useState(campaign.mode);
  const [who, setWho] = useState<"todos" | "etiqueta" | "escolher">(campaign.contact_filter?.all ? (campaign.contact_filter.tag ? "etiqueta" : "todos") : "escolher");
  const [tag, setTag] = useState(campaign.contact_filter?.tag ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set(campaign.selected_contact_ids));
  const [search, setSearch] = useState("");
  const [body, setBody] = useState(campaign.body);
  const [templateId, setTemplateId] = useState(campaign.template_id ?? "");
  const [metaId, setMetaId] = useState(campaign.meta_template_id ?? "");
  const [map, setMap] = useState<ParamMap>(campaign.variable_map ?? {});
  const [scheduledAt, setScheduledAt] = useState(toLocal(campaign.scheduled_at));
  const [idx, setIdx] = useState(0);
  const { state, busy, run } = useWaAction();

  const tags = useMemo(() => [...new Set(contacts.flatMap((c) => c.tags))].sort(), [contacts]);
  const meta = metaTemplates.find((t) => t.id === metaId);
  const metaVars = meta ? variablesIn(meta.body) : [];

  const chosen = useMemo(() => {
    if (who === "todos") return contacts;
    if (who === "etiqueta") return tag ? contacts.filter((c) => c.tags.includes(tag)) : [];
    return contacts.filter((c) => picked.has(c.id));
  }, [who, tag, picked, contacts]);

  // mesma regra do servidor, para mostrar já na tela quem não vai receber e por quê
  const [dayAgo] = useState(() => Date.now() - 24 * 3600_000);
  const checked = chosen.map((c) => {
    let skip: string | null = null;
    if (c.status !== "ativo") skip = c.status === "descadastrado" ? "Pediu para não receber mensagens" : "Contato bloqueado";
    else if (mode !== "assistido" && !c.consent) skip = "Sem consentimento registrado (necessário na API)";
    else if (mode === "api_texto" && (!c.last_inbound_at || Date.parse(c.last_inbound_at) < dayAgo)) skip = "Não escreveu nas últimas 24 h";
    const vars = { name: c.name, phone: c.phone, company: c.company };
    const r = mode === "api_modelo" ? (meta ? metaParams(meta.body, map, vars) : { ok: false as const, preview: "", error: "Escolha um modelo aprovado" }) : renderMessage(body, vars);
    const text = "text" in r ? r.text : r.preview;
    if (!r.ok) skip ??= r.error;
    return { c, text, skip };
  });
  const ready = checked.filter((x) => !x.skip).length;
  const current = checked[Math.min(idx, Math.max(0, checked.length - 1))];

  const visibleContacts = contacts.filter((c) => !search.trim() || `${c.name} ${c.phone} ${c.company ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 300);
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const payload = () => ({
    name,
    description,
    mode,
    body,
    templateId: templateId || null,
    metaTemplateId: metaId || null,
    variableMap: map,
    all: who !== "escolher",
    tag: who === "etiqueta" ? tag : "",
    contactIds: [...picked],
    scheduledAt: scheduledAt ? fromLocal(scheduledAt) : null,
  });

  return (
    <div className="st-wa-steps">
      {/* 1. dados */}
      <section className="st-card st-wa-step">
        <h2>
          <span className="st-wa-step-n">1</span> Campanha
        </h2>
        <div className="st-row">
          <div className="st-field">
            <label htmlFor="cp-name">Nome da campanha</label>
            <input id="cp-name" className="st-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </div>
          <div className="st-field">
            <label htmlFor="cp-desc">Descrição (opcional)</label>
            <input id="cp-desc" className="st-input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
          </div>
        </div>
        <div className="st-field">
          <span className="st-label">Forma de envio</span>
          <div className="st-wa-modes" role="radiogroup" aria-label="Forma de envio">
            {MODES.map(([v, l, d]) => {
              const needsApi = v !== "assistido";
              return (
                <button key={v} type="button" role="radio" aria-checked={mode === v} className="st-wa-mode" data-on={mode === v || undefined} onClick={() => setMode(v)}>
                  <strong>{l}</strong>
                  <span>{d}</span>
                  {needsApi && !connected && <em>Precisa conectar o número</em>}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. destinatários */}
      <section className="st-card st-wa-step">
        <h2>
          <span className="st-wa-step-n">2</span> Destinatários <small className="st-hint">{chosen.length} escolhido(s)</small>
        </h2>
        <div className="st-actions" role="radiogroup" aria-label="Quem recebe">
          {(
            [
              ["todos", `Todos os contatos (${contacts.length})`],
              ["etiqueta", "Por etiqueta"],
              ["escolher", "Escolher um a um"],
            ] as const
          ).map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={who === v} className="st-tag" aria-current={who === v ? "true" : undefined} onClick={() => setWho(v)} style={{ cursor: "pointer" }}>
              {l}
            </button>
          ))}
        </div>
        {who === "etiqueta" && (
          <select className="st-input" value={tag} onChange={(e) => setTag(e.target.value)} style={{ maxWidth: 320 }} aria-label="Etiqueta">
            <option value="">Escolha a etiqueta</option>
            {tags.map((t) => (
              <option key={t} value={t}>
                {t} ({contacts.filter((c) => c.tags.includes(t)).length})
              </option>
            ))}
          </select>
        )}
        {who === "escolher" && (
          <>
            <div className="st-actions">
              <input className="st-input" placeholder="Buscar contato" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 280 }} aria-label="Buscar contato" />
              <button type="button" className="st-linkbtn" onClick={() => setPicked(new Set([...picked, ...visibleContacts.filter((c) => c.status === "ativo").map((c) => c.id)]))}>
                Marcar os visíveis
              </button>
              <button type="button" className="st-linkbtn" onClick={() => setPicked(new Set())}>
                Limpar
              </button>
            </div>
            <ul className="st-wa-picklist" role="list">
              {visibleContacts.map((c) => (
                <li key={c.id}>
                  <label className="st-check">
                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} disabled={c.status !== "ativo" && !picked.has(c.id)} />
                    <span className="st-grow">
                      {c.name} <small className="st-hint">{formatPhone(c.phone)}</small>
                    </span>
                    {c.status !== "ativo" && <small className="st-hint">descadastrado</small>}
                    {c.status === "ativo" && !c.consent && <small className="st-hint">sem consentimento</small>}
                  </label>
                </li>
              ))}
              {!contacts.length && <li className="st-hint">Nenhum contato. Importe uma planilha na aba Contatos.</li>}
            </ul>
          </>
        )}
      </section>

      {/* 3. mensagem */}
      <section className="st-card st-wa-step">
        <h2>
          <span className="st-wa-step-n">3</span> Mensagem
        </h2>
        {mode === "api_modelo" ? (
          <>
            <div className="st-field">
              <label htmlFor="cp-meta">Modelo aprovado pela Meta</label>
              <select
                id="cp-meta"
                className="st-input"
                value={metaId}
                onChange={(e) => {
                  setMetaId(e.target.value);
                  setMap({});
                }}
              >
                <option value="">Escolha um modelo</option>
                {metaTemplates.map((t) => (
                  <option key={t.id} value={t.id} disabled={t.status !== "APPROVED"}>
                    {t.name} · {t.language} · {META_CATEGORY[t.category] ?? t.category}
                    {t.status !== "APPROVED" ? " (não aprovado)" : ""}
                  </option>
                ))}
              </select>
              {!metaTemplates.length && <span className="st-hint">Nenhum modelo da Meta. Sincronize ou crie um na aba Modelos de mensagens.</span>}
            </div>
            {meta && (
              <>
                <p className="st-wa-template-text">{meta.body}</p>
                {metaVars.map((v) => {
                  const src = map[v];
                  return (
                    <div key={v} className="st-actions">
                      <strong style={{ minWidth: "3.5rem" }}>{`{{${v}}}`}</strong>
                      <select
                        className="st-input"
                        style={{ width: "auto" }}
                        value={src ? (src.kind === "campo" ? src.field : "fixo") : ""}
                        onChange={(e) => setMap({ ...map, [v]: e.target.value === "fixo" ? { kind: "fixo", text: "" } : { kind: "campo", field: e.target.value as VariableKey } })}
                        aria-label={`Valor de {{${v}}}`}
                      >
                        <option value="">Preencher com…</option>
                        {VARIABLES.map(([k, l]) => (
                          <option key={k} value={k}>
                            {l} do contato
                          </option>
                        ))}
                        <option value="fixo">Texto fixo (igual para todos)</option>
                      </select>
                      {src?.kind === "fixo" && (
                        <input className="st-input" style={{ maxWidth: 280 }} value={src.text} onChange={(e) => setMap({ ...map, [v]: { kind: "fixo", text: e.target.value } })} placeholder="Texto" aria-label={`Texto de {{${v}}}`} />
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </>
        ) : (
          <>
            {templates.length > 0 && (
              <div className="st-field">
                <label htmlFor="cp-tpl">Começar de um modelo (o texto é copiado; você pode mudar à vontade)</label>
                <select
                  id="cp-tpl"
                  className="st-input"
                  value={templateId}
                  onChange={(e) => {
                    setTemplateId(e.target.value);
                    const t = templates.find((x) => x.id === e.target.value);
                    if (t && (!body.trim() || confirm("Trocar o texto atual pelo do modelo?"))) setBody(t.body);
                  }}
                >
                  <option value="">Escrever do zero</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <MessageEditor value={body} onChange={setBody} sample={current ? { name: current.c.name, phone: current.c.phone, company: current.c.company } : undefined} />
          </>
        )}
        {mode !== "assistido" && (
          <div className="st-field" style={{ maxWidth: 320 }}>
            <label htmlFor="cp-when">Agendar (opcional, horário de Brasília)</label>
            <input id="cp-when" type="datetime-local" title="Horário de Brasília" className="st-input" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            <span className="st-hint">Vazio = enviar quando você clicar em Iniciar.</span>
          </div>
        )}
      </section>

      {/* 4. pré-visualização */}
      <section className="st-card st-wa-step">
        <h2>
          <span className="st-wa-step-n">4</span> Pré-visualização <small className="st-hint">{ready} de {chosen.length} prontos</small>
        </h2>
        {current ? (
          <div className="st-wa-preview">
            <div className="st-actions">
              <button type="button" className="st-btn" data-variant="ghost" onClick={() => setIdx(Math.max(0, idx - 1))} disabled={idx === 0} aria-label="Contato anterior">
                ←
              </button>
              <span>
                Contato {Math.min(idx, checked.length - 1) + 1} de {checked.length}
              </span>
              <button type="button" className="st-btn" data-variant="ghost" onClick={() => setIdx(Math.min(checked.length - 1, idx + 1))} disabled={idx >= checked.length - 1} aria-label="Próximo contato">
                →
              </button>
              {checked.some((x) => x.skip) && (
                <button type="button" className="st-linkbtn" onClick={() => setIdx(checked.findIndex((x) => x.skip))}>
                  Ir para o primeiro com problema
                </button>
              )}
            </div>
            <Bubble text={current.text} name={current.c.name} phone={formatPhone(current.c.phone)} error={current.skip} />
            {chosen.length - ready > 0 && (
              <p className="st-hint">
                {chosen.length - ready} contato(s) não vão receber ({[...new Set(checked.filter((x) => x.skip).map((x) => x.skip))].slice(0, 3).join("; ")}).
              </p>
            )}
          </div>
        ) : (
          <p className="st-hint">Escolha os destinatários para ver como cada mensagem vai ficar.</p>
        )}
      </section>

      <FormMessage state={state} />
      <div className="st-actions st-wa-savebar">
        <button type="button" className="st-btn" data-variant="ghost" disabled={busy} onClick={() => run(() => saveCampaign(slug, campaign.id, payload()))}>
          {busy ? "Salvando…" : "Salvar rascunho"}
        </button>
        <button
          type="button"
          className="st-btn"
          disabled={busy || !ready}
          onClick={() =>
            run(async () => {
              const s = await saveCampaign(slug, campaign.id, payload());
              if (s?.error) return s;
              return prepare(slug, campaign.id);
            })
          }
        >
          Validar e preparar envio ({ready})
        </button>
        <span className="st-hint">Preparar não envia nada: monta a lista final para você conferir.</span>
      </div>
    </div>
  );
}
