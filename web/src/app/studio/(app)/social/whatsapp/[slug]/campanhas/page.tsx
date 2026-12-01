import type { Metadata } from "next";
import Link from "next/link";
import { CAMPAIGN_STATUS, label3, MODES, tone3 } from "@/lib/whatsapp/labels";
import { requireWa } from "@/lib/whatsapp/server";
import { br } from "@/lib/studio/scope";
import { dateTimeBR } from "@/lib/social/labels";
import { NewCampaignForm } from "./CampaignControls";

export const metadata: Metadata = { title: "WhatsApp · Campanhas" };

export default async function CampaignsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ nova?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const { entity, ctx, connection, supabase } = await requireWa(slug);
  const b = `/studio/social/whatsapp/${slug}/campanhas`;
  const [{ data: campaigns }, { data: recs }] = await Promise.all([
    supabase.from("whatsapp_campaigns").select("id,name,description,mode,status,scheduled_at,created_at").eq("entity_id", entity.id).order("created_at", { ascending: false }).limit(200),
    supabase.from("whatsapp_campaign_recipients").select("campaign_id,status").eq("entity_id", entity.id).limit(100000),
  ]);
  const count = (id: string, st?: string[]) => (recs ?? []).filter((r) => r.campaign_id === id && (!st || st.includes(r.status))).length;
  return (
    <>
      <div className="st-actions" style={{ justifyContent: "space-between" }}>
        <p className="st-hint" style={{ margin: 0 }}>
          Crie a campanha, escolha os contatos, escreva a mensagem, confira a prévia de cada pessoa e só então envie.
        </p>
        {ctx.canWrite && (
          <Link className="st-btn" href={sp.nova ? b : `${b}?nova=1`}>
            {sp.nova ? "Fechar" : "+ Nova campanha"}
          </Link>
        )}
      </div>
      {sp.nova && ctx.canWrite && (
        <article className="st-card">
          <h2>Nova campanha</h2>
          <NewCampaignForm slug={slug} connected={connection?.status === "connected"} />
        </article>
      )}
      <ul role="list" className="st-tickets">
        {(campaigns ?? []).map((c) => {
          const total = count(c.id);
          const done = count(c.id, ["enviada", "entregue", "lida", "enviada_manual"]);
          return (
            <li key={c.id}>
              <Link href={`${b}/${c.id}`} className="st-ticket">
                <span className="st-ticket-main">
                  <strong>{c.name}</strong>
                  <small>
                    {label3(MODES, c.mode)} · criada em {br(c.created_at)}
                    {c.scheduled_at ? ` · agendada para ${dateTimeBR(c.scheduled_at)}` : ""}
                    {total ? ` · ${done}/${total} enviadas` : ""}
                  </small>
                </span>
                {total > 0 && (
                  <span className="st-wa-mini-progress" aria-hidden="true">
                    <span style={{ width: `${Math.round((done / total) * 100)}%` }} />
                  </span>
                )}
                <span className="st-status" data-tone={tone3(CAMPAIGN_STATUS, c.status)}>
                  {label3(CAMPAIGN_STATUS, c.status)}
                </span>
              </Link>
            </li>
          );
        })}
        {!campaigns?.length && !sp.nova && (
          <li className="st-card st-wa-empty">
            <strong>Nenhuma campanha ainda</strong>
            <span className="st-hint">Clique em “Nova campanha” para começar.</span>
          </li>
        )}
      </ul>
    </>
  );
}
