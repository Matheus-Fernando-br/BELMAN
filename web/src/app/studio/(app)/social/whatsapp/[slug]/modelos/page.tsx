import type { Metadata } from "next";
import Link from "next/link";
import { META_CATEGORY, META_STATUS, TEMPLATE_CATEGORIES } from "@/lib/whatsapp/labels";
import { requireWa } from "@/lib/whatsapp/server";
import { br } from "@/lib/studio/scope";
import { deleteTemplate, duplicateTemplate, syncMetaTemplates } from "../actions";
import { ActionButton } from "../ui";
import { MetaTemplateForm, TemplateEditor } from "./TemplateEditor";

export const metadata: Metadata = { title: "WhatsApp · Modelos" };

export default async function TemplatesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ novo?: string; editar?: string; meta?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const { entity, ctx, connection, supabase } = await requireWa(slug);
  const b = `/studio/social/whatsapp/${slug}/modelos`;
  const [{ data: templates }, { data: metaTemplates }] = await Promise.all([
    supabase.from("whatsapp_templates").select("*").eq("entity_id", entity.id).order("category").order("name"),
    supabase.from("whatsapp_meta_templates").select("*").eq("entity_id", entity.id).order("name"),
  ]);
  const editing = sp.editar ? templates?.find((t) => t.id === sp.editar) : undefined;
  const connected = connection?.status === "connected";

  return (
    <>
      <div className="st-actions" style={{ justifyContent: "space-between" }}>
        <p className="st-hint" style={{ margin: 0, maxWidth: "60ch" }}>
          Textos prontos para não começar do zero. Ao criar uma campanha, o texto é copiado: editar o modelo depois não muda campanhas antigas.
        </p>
        {ctx.canWrite && (
          <Link className="st-btn" href={sp.novo ? b : `${b}?novo=1`}>
            {sp.novo ? "Fechar" : "+ Novo modelo"}
          </Link>
        )}
      </div>

      {(sp.novo || editing) && ctx.canWrite && (
        <article className="st-card">
          <div className="st-card-head">
            <h2>{editing ? `Editar "${editing.name}"` : "Novo modelo"}</h2>
            <Link href={b}>Fechar</Link>
          </div>
          <TemplateEditor key={editing?.id ?? "novo"} slug={slug} template={editing} />
        </article>
      )}

      {TEMPLATE_CATEGORIES.map(([cat, label]) => {
        const list = (templates ?? []).filter((t) => t.category === cat);
        if (!list.length) return null;
        return (
          <section key={cat}>
            <h2 className="st-wa-section">{label}</h2>
            <div className="st-grid" data-cols="3">
              {list.map((t) => (
                <article key={t.id} className="st-card st-wa-template">
                  <div className="st-card-head">
                    <h3 style={{ margin: 0 }}>{t.name}</h3>
                    <span>{br(t.updated_at)}</span>
                  </div>
                  <p className="st-wa-template-text">{t.body}</p>
                  <small className="st-hint">
                    Criado em {br(t.created_at)} · {t.body.length} caracteres
                  </small>
                  {ctx.canWrite && (
                    <div className="st-actions" style={{ gap: "0.4rem" }}>
                      <Link className="st-btn" data-variant="ghost" href={`${b}?editar=${t.id}`}>
                        Editar
                      </Link>
                      <ActionButton variant="ghost" action={duplicateTemplate.bind(null, slug, t.id)}>
                        Duplicar
                      </ActionButton>
                      <ActionButton variant="danger" confirmText={`Excluir o modelo "${t.name}"?`} action={deleteTemplate.bind(null, slug, t.id)}>
                        Excluir
                      </ActionButton>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {!templates?.length && !sp.novo && (
        <div className="st-card st-wa-empty">
          <strong>Nenhum modelo ainda</strong>
          <span className="st-hint">Crie textos para convites, avisos, cobranças… com {"{{nome}}"} para personalizar.</span>
        </div>
      )}

      <article className="st-card">
        <div className="st-card-head">
          <h2>Modelos aprovados pela Meta</h2>
          {connected && ctx.canWrite && <ActionButton variant="ghost" action={syncMetaTemplates.bind(null, slug)}>Sincronizar com a Meta</ActionButton>}
        </div>
        <p className="st-hint" style={{ margin: 0 }}>
          Para iniciar uma conversa pela API oficial, a Meta exige um modelo aprovado por ela (as variáveis viram {"{{1}}"}, {"{{2}}"}…). Fora disso, só dá para responder em até 24 horas
          depois que a pessoa escreve.
        </p>
        {!connected ? (
          <p className="st-hint">
            Conecte o número na aba <Link href={`/studio/social/whatsapp/${slug}/numero`}>Número conectado</Link> para ver e criar modelos da Meta.
          </p>
        ) : (
          <>
            <div className="st-table-wrap">
              <table className="st-table">
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th>Idioma</th>
                    <th>Categoria</th>
                    <th>Texto</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {(metaTemplates ?? []).map((t) => (
                    <tr key={t.id}>
                      <td>{t.name}</td>
                      <td>{t.language}</td>
                      <td>{META_CATEGORY[t.category] ?? t.category}</td>
                      <td className="st-hint" style={{ maxWidth: 420 }}>
                        {t.body}
                      </td>
                      <td>
                        <span className="st-status" data-tone={META_STATUS[t.status]?.[1] ?? "neutral"}>
                          {META_STATUS[t.status]?.[0] ?? t.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!metaTemplates?.length && (
                    <tr>
                      <td colSpan={5}>Nenhum modelo sincronizado. Clique em “Sincronizar com a Meta”.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {ctx.isAdmin && (
              <details className="st-wa-details" open={sp.meta === "1"}>
                <summary>Criar um modelo e enviar para aprovação da Meta</summary>
                <MetaTemplateForm slug={slug} />
              </details>
            )}
          </>
        )}
      </article>
    </>
  );
}
