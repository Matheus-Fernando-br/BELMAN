import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CAMPAIGN_STATUS, label3, MODES, RECIPIENT_STATUS, tone3 } from "@/lib/whatsapp/labels";
import { formatPhone, waLink } from "@/lib/whatsapp/phone";
import { requireWa } from "@/lib/whatsapp/server";
import { backToDraft, deleteCampaign, duplicateCampaign, pause, resume } from "../../actions";
import { ActionButton } from "../../ui";
import { AssistedRow, StartPanel } from "../CampaignControls";
import { CampaignEditor, type EditorContact } from "../CampaignEditor";

export const metadata: Metadata = { title: "WhatsApp · Campanha" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function CampaignPage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ r?: string }> }) {
  const { slug, id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const { entity, ctx, connection, supabase } = await requireWa(slug);
  const { data: c } = await supabase.from("whatsapp_campaigns").select("*").eq("id", id).eq("entity_id", entity.id).maybeSingle();
  if (!c) notFound();
  const b = `/studio/social/whatsapp/${slug}/campanhas`;
  const draft = c.status === "rascunho";
  const connected = connection?.status === "connected";

  if (draft && ctx.canWrite) {
    const [{ data: contacts }, { data: templates }, { data: metaTemplates }] = await Promise.all([
      supabase.from("whatsapp_contacts").select("id,name,phone,company,status,consent,last_inbound_at,tags").eq("entity_id", entity.id).order("name").limit(20000),
      supabase.from("whatsapp_templates").select("id,name,body").eq("entity_id", entity.id).order("name"),
      supabase.from("whatsapp_meta_templates").select("id,name,language,category,status,body").eq("entity_id", entity.id).order("name"),
    ]);
    return (
      <>
        <Header c={c} b={b} slug={slug} canWrite />
        <CampaignEditor slug={slug} campaign={c} contacts={(contacts ?? []) as EditorContact[]} templates={templates ?? []} metaTemplates={metaTemplates ?? []} connected={connected} />
      </>
    );
  }

  const { data: recipients } = await supabase.from("whatsapp_campaign_recipients").select("*").eq("campaign_id", id).order("status").order("name").limit(20000);
  const all = recipients ?? [];
  const by = (s: string[]) => all.filter((r) => s.includes(r.status)).length;
  const sent = by(["enviada", "entregue", "lida", "enviada_manual"]);
  const counts = {
    total: all.length,
    pendentes: by(["pendente", "na_fila", "enviando"]),
    enviadas: sent,
    entregues: by(["entregue", "lida"]),
    lidas: by(["lida"]),
    falhas: by(["falhou"]),
    ignoradas: by(["ignorada"]),
  };
  const toSend = all.filter((r) => r.status !== "ignorada").length;
  const shown = (sp.r ? all.filter((r) => r.status === sp.r) : all).slice(0, 1000);
  const reasonCount: Record<string, number> = {};
  for (const r of all) if (r.status === "ignorada") reasonCount[r.skip_reason ?? "—"] = (reasonCount[r.skip_reason ?? "—"] ?? 0) + 1;
  const reasons = Object.entries(reasonCount);
  const api = c.mode !== "assistido";

  return (
    <>
      <Header c={c} b={b} slug={slug} canWrite={ctx.canWrite} />

      {c.status === "em_preparacao" && ctx.canWrite && (
        <article className="st-card st-wa-step">
          <h2>Pronta para enviar</h2>
          {api && !connected && <p className="st-banner">O número não está conectado: a API não vai aceitar o envio. Conecte na aba Número conectado.</p>}
          <StartPanel slug={slug} id={c.id} mode={c.mode} ready={by(["pendente"])} scheduledAt={c.scheduled_at} />
        </article>
      )}

      <dl className="st-kpis">
        <div className="st-kpi">
          <dt>Destinatários</dt>
          <dd>{toSend}</dd>
          <span className="st-delta">{counts.ignoradas ? `${counts.ignoradas} não serão enviados` : "todos válidos"}</span>
        </div>
        <div className="st-kpi">
          <dt>{api ? "Enviadas" : "Confirmadas por você"}</dt>
          <dd>{counts.enviadas}</dd>
          <span className="st-delta">{counts.pendentes} pendente(s)</span>
        </div>
        {api && (
          <>
            <div className="st-kpi">
              <dt>Entregues</dt>
              <dd>{counts.entregues}</dd>
              <span className="st-delta">informado pela Meta</span>
            </div>
            <div className="st-kpi">
              <dt>Lidas</dt>
              <dd>{counts.lidas}</dd>
              <span className="st-delta">só quando a pessoa permite</span>
            </div>
          </>
        )}
        <div className="st-kpi">
          <dt>Falhas</dt>
          <dd>{counts.falhas}</dd>
          <span className="st-delta">{counts.falhas ? "veja o motivo abaixo" : "nenhuma"}</span>
        </div>
      </dl>
      {toSend > 0 && (
        <div className="st-wa-progress" aria-label={`${counts.enviadas} de ${toSend} enviadas`}>
          <span style={{ width: `${Math.round((counts.enviadas / toSend) * 100)}%` }} />
        </div>
      )}
      {!api && <p className="st-hint">No envio assistido, o Studio não sabe se a mensagem foi entregue ou lida: só registra o que você confirmou.</p>}

      {reasons.length > 0 && (
        <article className="st-card">
          <h2>Não serão enviados</h2>
          <ul className="st-list">
            {reasons.map(([reason, n]) => (
              <li key={reason}>
                <span className="st-grow">{reason}</span>
                <strong>{n}</strong>
              </li>
            ))}
          </ul>
        </article>
      )}

      <div className="st-actions">
        {[["", "Todos"], ...RECIPIENT_STATUS.filter(([s]) => all.some((r) => r.status === s)).map(([s, l]) => [s, l])].map(([s, l]) => (
          <Link key={s} className="st-tag" href={s ? `${b}/${id}?r=${s}` : `${b}/${id}`} aria-current={(sp.r ?? "") === s ? "true" : undefined}>
            {l}
          </Link>
        ))}
      </div>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Contato</th>
              <th>Mensagem</th>
              <th>Situação</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: "nowrap" }}>
                  {r.name}
                  <div className="st-hint">{formatPhone(r.phone)}</div>
                </td>
                <td className="st-hint" style={{ maxWidth: 420 }}>
                  <span className="st-wa-clamp">{r.rendered_text}</span>
                </td>
                <td>
                  <span className="st-status" data-tone={tone3(RECIPIENT_STATUS, r.status)}>
                    {label3(RECIPIENT_STATUS, r.status)}
                  </span>
                  {r.skip_reason && <div className="st-hint">{r.skip_reason}</div>}
                  {r.error_message && <div className="st-hint">{r.error_message}</div>}
                  {r.opened_at && r.status === "pendente" && <div className="st-hint">conversa aberta, envio não confirmado</div>}
                </td>
                <td>{!api && ctx.canWrite && ["em_andamento", "pausada", "concluida"].includes(c.status) && <AssistedRow slug={slug} id={r.id} link={waLink(r.phone, r.rendered_text)} status={r.status} />}</td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={4}>Nenhum destinatário{sp.r ? " nesta situação" : ""}.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Header({ c, b, slug, canWrite }: { c: { id: string; name: string; description: string | null; status: string; mode: string }; b: string; slug: string; canWrite: boolean }) {
  return (
    <div className="st-page-head" style={{ marginTop: "0.5rem" }}>
      <div>
        <p className="st-eyebrow">
          <Link href={b}>Campanhas</Link> · {label3(MODES, c.mode)}
        </p>
        <h2 className="st-wa-title">{c.name}</h2>
        {c.description && <p>{c.description}</p>}
      </div>
      <div className="st-actions">
        <span className="st-status" data-tone={tone3(CAMPAIGN_STATUS, c.status)}>
          {label3(CAMPAIGN_STATUS, c.status)}
        </span>
        {canWrite && ["em_andamento", "agendada"].includes(c.status) && <ActionButton variant="ghost" action={pause.bind(null, slug, c.id)}>Pausar</ActionButton>}
        {canWrite && c.status === "pausada" && <ActionButton action={resume.bind(null, slug, c.id)}>Retomar</ActionButton>}
        {canWrite && ["em_preparacao", "agendada", "pausada"].includes(c.status) && <ActionButton variant="ghost" action={backToDraft.bind(null, slug, c.id)}>Voltar para editar</ActionButton>}
        {canWrite && <ActionButton variant="ghost" action={duplicateCampaign.bind(null, slug, c.id)} redirectTo={`${b}/{id}`}>Duplicar</ActionButton>}
        {canWrite && !["em_andamento", "agendada"].includes(c.status) && (
          <ActionButton variant="danger" confirmText="Excluir esta campanha?" action={deleteCampaign.bind(null, slug, c.id)} redirectTo={b}>
            Excluir
          </ActionButton>
        )}
      </div>
    </div>
  );
}
