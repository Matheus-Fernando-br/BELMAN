import Link from "next/link";
import { SectionTabs } from "@/components/studio/SectionTabs";
import { requireWa } from "@/lib/whatsapp/server";

export default async function WhatsAppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { ctx, entity, connection } = await requireWa(slug);
  const b = `/studio/social/whatsapp/${slug}`;
  const others = ctx.visible.filter((e) => e.kind !== "shared" && e.id !== entity.id);
  const status = connection?.status === "connected" ? ["Conectado", "ok"] : connection?.status === "error" ? ["Conexão com erro", "bad"] : ["Não conectado", "neutral"];
  return (
    <>
      <div className="st-page-head">
        <div>
          <p className="st-eyebrow">
            <Link href="/studio/social">Redes Sociais</Link> · <Link href="/studio/social/whatsapp">WhatsApp</Link> · {entity.name}
          </p>
          <h1>WhatsApp {entity.name}</h1>
          {others.length > 0 && (
            <p className="st-wa-switch">
              Outras empresas:{" "}
              {others.map((o) => (
                <Link key={o.id} href={`/studio/social/whatsapp/${o.slug}`} className="st-tag">
                  <span className="st-dot" style={{ background: o.color }} aria-hidden="true" /> {o.name}
                </Link>
              ))}
            </p>
          )}
        </div>
        <Link href={`${b}/numero`} className="st-status" data-tone={status[1]} style={{ textDecoration: "none" }}>
          {status[0]}
          {connection?.display_phone_number ? ` · ${connection.display_phone_number}` : ""}
        </Link>
      </div>
      {connection?.status === "error" && (
        <p className="st-banner">
          A conexão com a Meta parou de funcionar{connection.last_error ? `: ${connection.last_error}` : "."} Envios pela API ficam pausados. <Link href={`${b}/numero`}>Ver conexão</Link>
        </p>
      )}
      <SectionTabs
        label={`WhatsApp · ${entity.name}`}
        tabs={[
          { href: b, label: "Visão geral" },
          { href: `${b}/campanhas`, label: "Campanhas" },
          { href: `${b}/contatos`, label: "Contatos" },
          { href: `${b}/modelos`, label: "Modelos de mensagens" },
          { href: `${b}/numero`, label: "Número conectado" },
          { href: `${b}/historico`, label: "Histórico de envios" },
          { href: `${b}/configuracoes`, label: "Configurações" },
        ]}
      />
      {children}
    </>
  );
}
