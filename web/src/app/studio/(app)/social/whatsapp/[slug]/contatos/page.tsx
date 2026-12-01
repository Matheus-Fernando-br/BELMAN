import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/whatsapp/engine";
import { formatPhone } from "@/lib/whatsapp/phone";
import { requireWa } from "@/lib/whatsapp/server";
import { br } from "@/lib/studio/scope";
import { ContactForm, ContactRowActions, OptOutForm, RemoveOptOut } from "./ContactForm";
import { ImportContacts } from "./ImportContacts";

export const metadata: Metadata = { title: "WhatsApp · Contatos" };

const STATUS: Record<string, [string, string]> = { ativo: ["Ativo", "ok"], descadastrado: ["Descadastrado", "bad"], bloqueado: ["Bloqueado", "bad"] };
const SOURCE: Record<string, string> = { manual: "Manual", importacao: "Planilha", whatsapp: "Escreveu no WhatsApp" };

type Sp = { importar?: string; novo?: string; editar?: string; q?: string; s?: string; tag?: string };

export default async function ContactsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Sp> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const { entity, ctx, supabase } = await requireWa(slug);
  const b = `/studio/social/whatsapp/${slug}/contatos`;
  let q = supabase.from("whatsapp_contacts").select("*").eq("entity_id", entity.id).order("name").limit(1000);
  if (sp.s && STATUS[sp.s]) q = q.eq("status", sp.s);
  if (sp.tag) q = q.contains("tags", [sp.tag]);
  if (sp.q?.trim()) {
    const term = sp.q.trim().replace(/[%,()]/g, "");
    q = q.or(`name.ilike.%${term}%,phone.ilike.%${term.replace(/\D/g, "") || term}%,company.ilike.%${term}%`);
  }
  const [{ data: contacts }, { data: allPhones }, { data: optOuts }, settings] = await Promise.all([
    q,
    supabase.from("whatsapp_contacts").select("phone,tags").eq("entity_id", entity.id).limit(100000),
    supabase.from("whatsapp_opt_outs").select("id,phone,source,reason,created_at").eq("entity_id", entity.id).order("created_at", { ascending: false }).limit(200),
    getSettings(entity.id),
  ]);
  const list = contacts ?? [];
  const editing = sp.editar ? list.find((c) => c.id === sp.editar) : undefined;
  const tags = [...new Set((allPhones ?? []).flatMap((c) => c.tags as string[]))].sort();
  const link = (extra: Partial<Sp>) => {
    const u = new URLSearchParams();
    Object.entries({ q: sp.q, s: sp.s, tag: sp.tag, ...extra }).forEach(([k, v]) => v && u.set(k, v));
    const s = u.toString();
    return `${b}${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="st-actions" style={{ justifyContent: "space-between" }}>
        <p className="st-hint" style={{ margin: 0 }}>
          {allPhones?.length ?? 0} contato(s) · limite do plano {settings.max_contacts}
        </p>
        {ctx.canWrite && (
          <span className="st-actions">
            <Link className="st-btn" href={sp.importar ? link({}) : `${b}?importar=1`}>
              {sp.importar ? "Fechar importação" : "Importar planilha"}
            </Link>
            <Link className="st-btn" data-variant="ghost" href={sp.novo ? link({}) : `${b}?novo=1`}>
              {sp.novo ? "Fechar" : "+ Adicionar contato"}
            </Link>
          </span>
        )}
      </div>

      {sp.importar && ctx.canWrite && (
        <article className="st-card">
          <div className="st-card-head">
            <h2>Importar planilha</h2>
            <span>XLSX ou CSV</span>
          </div>
          <ImportContacts slug={slug} existingPhones={(allPhones ?? []).map((c) => c.phone)} country={settings.default_country} />
        </article>
      )}
      {(sp.novo || editing) && ctx.canWrite && (
        <article className="st-card">
          <div className="st-card-head">
            <h2>{editing ? `Editar ${editing.name}` : "Adicionar contato"}</h2>
            <Link href={link({})}>Fechar</Link>
          </div>
          <ContactForm slug={slug} contact={editing} onDoneHref={link({})} />
        </article>
      )}

      <form className="st-actions" action={b}>
        <input name="q" className="st-input" placeholder="Buscar por nome, telefone ou empresa" defaultValue={sp.q} style={{ maxWidth: 320 }} aria-label="Buscar contatos" />
        <select name="s" className="st-input" defaultValue={sp.s ?? ""} style={{ width: "auto" }} aria-label="Situação">
          <option value="">Todas as situações</option>
          {Object.entries(STATUS).map(([v, [l]]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        {tags.length > 0 && (
          <select name="tag" className="st-input" defaultValue={sp.tag ?? ""} style={{ width: "auto" }} aria-label="Etiqueta">
            <option value="">Todas as etiquetas</option>
            {tags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}
        <button className="st-btn" data-variant="ghost" type="submit">
          Filtrar
        </button>
      </form>

      <div className="st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Telefone</th>
              <th>Situação</th>
              <th>Consentimento</th>
              <th>Origem</th>
              <th>Cadastro</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td>
                  {ctx.canWrite ? <Link href={link({ editar: c.id } as Partial<Sp>)}>{c.name}</Link> : c.name}
                  {c.company && <div className="st-hint">{c.company}</div>}
                  {(c.tags as string[]).length > 0 && <div className="st-hint">{(c.tags as string[]).join(" · ")}</div>}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>{formatPhone(c.phone)}</td>
                <td>
                  <span className="st-status" data-tone={STATUS[c.status]?.[1]}>
                    {STATUS[c.status]?.[0] ?? c.status}
                  </span>
                </td>
                <td>{c.consent ? <span title={c.consent_source ?? ""}>Sim · {br(c.consent_at)}</span> : <span className="st-hint">Não registrado</span>}</td>
                <td>{SOURCE[c.source] ?? c.source}</td>
                <td>{br(c.created_at)}</td>
                <td>
                  <ContactRowActions slug={slug} id={c.id} phone={c.phone} optedOut={c.status === "descadastrado"} canWrite={ctx.canWrite} />
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={7}>
                  <div className="st-wa-empty">
                    <strong>Nenhum contato {sp.q || sp.s || sp.tag ? "encontrado" : "ainda"}</strong>
                    <span className="st-hint">Importe uma planilha com Nome e Telefone ou adicione um contato.</span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <article className="st-card">
        <div className="st-card-head">
          <h2>Pedidos de descadastro</h2>
          <span>{optOuts?.length ?? 0} número(s)</span>
        </div>
        <p className="st-hint" style={{ margin: 0 }}>
          Quem responde {settings.opt_out_keywords.slice(0, 3).join(", ")}… (com a API conectada) ou é registrado aqui não recebe mais mensagens desta empresa, mesmo se for importado de novo.
        </p>
        {ctx.canWrite && <OptOutForm slug={slug} />}
        <ul className="st-list">
          {(optOuts ?? []).map((o) => (
            <li key={o.id}>
              <span className="st-grow">{formatPhone(o.phone)}</span>
              <small>
                {o.source === "palavra_chave" ? "Respondeu pedindo para sair" : o.source === "importacao" ? "Importação" : "Registrado manualmente"}
                {o.reason ? ` · ${o.reason}` : ""} · {br(o.created_at)}
              </small>
              {ctx.isAdmin && <RemoveOptOut slug={slug} id={o.id} />}
            </li>
          ))}
        </ul>
      </article>
    </>
  );
}
