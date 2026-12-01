import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { waCompanies } from "@/lib/whatsapp/server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "WhatsApp · Redes Sociais" };

// Escolha da empresa (cada uma conecta o próprio número). Com uma empresa só, vai direto.
export default async function WhatsAppCompanies() {
  const { companies } = await waCompanies();
  if (companies.length === 1) redirect(`/studio/social/whatsapp/${companies[0].slug}`);
  const supabase = await createClient();
  const ids = companies.map((c) => c.id);
  const [{ data: conns }, { data: contacts }] = await Promise.all([
    supabase.from("whatsapp_connections").select("entity_id,status,display_phone_number,verified_name").in("entity_id", ids),
    supabase.from("whatsapp_contacts").select("entity_id").in("entity_id", ids).eq("status", "ativo").limit(50000),
  ]);
  return (
    <>
      <div className="st-page-head">
        <div>
          <p className="st-eyebrow">
            <Link href="/studio/social">Redes Sociais</Link> · WhatsApp
          </p>
          <h1>WhatsApp</h1>
          <p>Cada empresa conecta o próprio número e tem contatos, modelos e campanhas separados.</p>
        </div>
      </div>
      <div className="st-grid" data-cols="3">
        {companies.map((e) => {
          const c = conns?.find((x) => x.entity_id === e.id);
          const on = c?.status === "connected";
          return (
            <Link key={e.id} href={`/studio/social/whatsapp/${e.slug}`} className="st-card st-wa-company">
              <span className="st-wa-company-head">
                <span className="st-dot" style={{ background: e.color, width: 12, height: 12 }} aria-hidden="true" />
                <strong>{e.name}</strong>
                <span className="st-status" data-tone={on ? "ok" : c?.status === "error" ? "bad" : "neutral"}>
                  {on ? "Conectado" : c?.status === "error" ? "Com erro" : "Não conectado"}
                </span>
              </span>
              <span className="st-hint">{c?.display_phone_number ? `${c.display_phone_number}${c.verified_name ? ` · ${c.verified_name}` : ""}` : "Sem número conectado"}</span>
              <span className="st-hint">{(contacts ?? []).filter((x) => x.entity_id === e.id).length} contato(s) ativo(s)</span>
              <span className="st-platform-go">Abrir →</span>
            </Link>
          );
        })}
      </div>
    </>
  );
}
