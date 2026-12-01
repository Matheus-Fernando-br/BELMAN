import type { Metadata } from "next";
import Link from "next/link";
import { CAMPAIGN_STATUS, label3, MODES, tone3 } from "@/lib/whatsapp/labels";
import { formatPhone } from "@/lib/whatsapp/phone";
import { requireWa } from "@/lib/whatsapp/server";
import { br } from "@/lib/studio/scope";
import { dateTimeBR } from "@/lib/social/labels";

export const metadata: Metadata = { title: "WhatsApp · Histórico" };

export default async function HistoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { entity, supabase } = await requireWa(slug);
  const b = `/studio/social/whatsapp/${slug}/campanhas`;
  const [{ data: campaigns }, { data: recs }, { data: messages }] = await Promise.all([
    supabase.from("whatsapp_campaigns").select("id,name,mode,status,created_at,started_at,finished_at").eq("entity_id", entity.id).neq("status", "rascunho").order("created_at", { ascending: false }).limit(200),
    supabase.from("whatsapp_campaign_recipients").select("campaign_id,status").eq("entity_id", entity.id).limit(100000),
    supabase.from("whatsapp_messages").select("id,direction,phone,body,status,type,created_at").eq("entity_id", entity.id).order("created_at", { ascending: false }).limit(50),
  ]);
  const n = (id: string, st: string[]) => (recs ?? []).filter((r) => r.campaign_id === id && st.includes(r.status)).length;
  return (
    <>
      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Campanha</th>
              <th>Data</th>
              <th className="st-num">Destinatários</th>
              <th className="st-num">Enviadas</th>
              <th className="st-num">Entregues</th>
              <th className="st-num">Lidas</th>
              <th className="st-num">Falhas</th>
              <th className="st-num">Pendentes</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {(campaigns ?? []).map((c) => {
              const api = c.mode !== "assistido";
              return (
                <tr key={c.id}>
                  <td>
                    <Link href={`${b}/${c.id}`}>{c.name}</Link>
                    <div className="st-hint">{label3(MODES, c.mode)}</div>
                  </td>
                  <td>{br(c.started_at ?? c.created_at)}</td>
                  <td className="st-num">{n(c.id, ["pendente", "na_fila", "enviando", "enviada", "entregue", "lida", "falhou", "enviada_manual"])}</td>
                  <td className="st-num">{n(c.id, ["enviada", "entregue", "lida", "enviada_manual"])}</td>
                  <td className="st-num">{api ? n(c.id, ["entregue", "lida"]) : "—"}</td>
                  <td className="st-num">{api ? n(c.id, ["lida"]) : "—"}</td>
                  <td className="st-num">{n(c.id, ["falhou"])}</td>
                  <td className="st-num">{n(c.id, ["pendente", "na_fila", "enviando"])}</td>
                  <td>
                    <span className="st-status" data-tone={tone3(CAMPAIGN_STATUS, c.status)}>
                      {label3(CAMPAIGN_STATUS, c.status)}
                    </span>
                  </td>
                </tr>
              );
            })}
            {!campaigns?.length && (
              <tr>
                <td colSpan={9}>Nenhuma campanha enviada ainda.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="st-hint">“—” = a informação não existe nesse modo: no envio assistido o WhatsApp não informa entrega nem leitura ao Studio. “Lidas” só aparece quando a pessoa mantém a confirmação de leitura ligada.</p>

      <article className="st-card">
        <div className="st-card-head">
          <h2>Últimas mensagens pela API</h2>
          <span>enviadas e recebidas</span>
        </div>
        <ul className="st-list">
          {(messages ?? []).map((m) => (
            <li key={m.id}>
              <span className="st-tag">{m.direction === "in" ? "Recebida" : "Enviada"}</span>
              <span className="st-grow">
                {formatPhone(m.phone)} <small className="st-hint">{(m.body ?? "").slice(0, 120)}</small>
              </span>
              <small>
                {m.status ?? ""} · {dateTimeBR(m.created_at)}
              </small>
            </li>
          ))}
          {!messages?.length && <li className="st-hint">Nada por enquanto. Aparece aqui quando o número estiver conectado à API.</li>}
        </ul>
      </article>
    </>
  );
}
