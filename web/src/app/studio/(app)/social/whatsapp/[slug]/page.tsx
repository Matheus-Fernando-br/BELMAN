import type { Metadata } from "next";
import Link from "next/link";
import { getSettings, usage } from "@/lib/whatsapp/engine";
import { CAMPAIGN_STATUS, label3, MODES, tone3 } from "@/lib/whatsapp/labels";
import { requireWa } from "@/lib/whatsapp/server";
import { br } from "@/lib/studio/scope";
import { WaGlyph } from "./ui";

export const metadata: Metadata = { title: "WhatsApp · Visão geral" };

export default async function WhatsAppOverview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { entity, connection, supabase } = await requireWa(slug);
  const b = `/studio/social/whatsapp/${slug}`;
  const [{ data: contacts }, { data: campaigns }, settings, used] = await Promise.all([
    supabase.from("whatsapp_contacts").select("status,consent").eq("entity_id", entity.id).limit(100000),
    supabase.from("whatsapp_campaigns").select("id,name,status,mode,created_at").eq("entity_id", entity.id).order("created_at", { ascending: false }).limit(5),
    getSettings(entity.id),
    usage(entity.id),
  ]);
  const all = contacts ?? [];
  const active = all.filter((c) => c.status === "ativo");
  const connected = connection?.status === "connected";

  return (
    <>
      <div className="st-grid" data-cols="2-1">
        <article className="st-card st-wa-conn" data-on={connected || undefined}>
          <div className="st-hub-head">
            <span className="st-hub-icon st-wa-icon">
              <WaGlyph size={22} />
            </span>
            <div>
              <h2>{connected ? (connection?.verified_name ?? "Número conectado") : "Número não conectado"}</h2>
              <p className="st-hint">
                {connected
                  ? `${connection?.display_phone_number ?? ""} · API oficial (Cloud API) · qualidade ${connection?.quality_rating ?? "—"}`
                  : "Seu WhatsApp ainda não está conectado. Conecte sua conta para começar a gerenciar campanhas e mensagens pela Belma Studio."}
              </p>
            </div>
          </div>
          <p className="st-hint" style={{ margin: 0 }}>
            {connected
              ? "Campanhas podem usar o envio assistido ou a API oficial com modelos aprovados."
              : "Enquanto isso, você já pode importar contatos, escrever modelos e usar o envio assistido (o Studio abre cada conversa com o texto pronto e você confirma no WhatsApp)."}
          </p>
          <div className="st-actions">
            <Link className="st-btn" href={`${b}/numero`}>
              {connected ? "Ver conexão" : "Conectar WhatsApp"}
            </Link>
          </div>
        </article>
        <article className="st-card">
          <h2>Atalhos</h2>
          <div className="st-wa-shortcuts">
            <Link href={`${b}/contatos?importar=1`}>Importar planilha</Link>
            <Link href={`${b}/campanhas?nova=1`}>Nova campanha</Link>
            <Link href={`${b}/modelos?novo=1`}>Novo modelo</Link>
          </div>
        </article>
      </div>

      <dl className="st-kpis">
        <div className="st-kpi">
          <dt>Contatos ativos</dt>
          <dd>{active.length}</dd>
          <span className="st-delta">{active.filter((c) => c.consent).length} com consentimento</span>
        </div>
        <div className="st-kpi">
          <dt>Descadastrados</dt>
          <dd>{all.filter((c) => c.status === "descadastrado").length}</dd>
          <span className="st-delta">não recebem mais mensagens</span>
        </div>
        <div className="st-kpi">
          <dt>Envios pela API hoje</dt>
          <dd>{used.today}</dd>
          <span className="st-delta">limite {settings.daily_send_limit}/dia</span>
        </div>
        <div className="st-kpi">
          <dt>Envios pela API no mês</dt>
          <dd>{used.month}</dd>
          <span className="st-delta">limite {settings.monthly_send_limit}/mês</span>
        </div>
      </dl>

      <article className="st-card">
        <div className="st-card-head">
          <h2>Campanhas recentes</h2>
          <Link href={`${b}/campanhas`}>Ver todas</Link>
        </div>
        <ul className="st-list">
          {(campaigns ?? []).map((c) => (
            <li key={c.id}>
              <Link className="st-grow" href={`${b}/campanhas/${c.id}`}>
                {c.name}
              </Link>
              <small>
                {label3(MODES, c.mode)} · {br(c.created_at)}
              </small>
              <span className="st-status" data-tone={tone3(CAMPAIGN_STATUS, c.status)}>
                {label3(CAMPAIGN_STATUS, c.status)}
              </span>
            </li>
          ))}
          {!campaigns?.length && <li className="st-hint">Nenhuma campanha ainda. Comece importando seus contatos.</li>}
        </ul>
      </article>
    </>
  );
}
