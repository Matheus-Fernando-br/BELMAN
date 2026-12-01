"use client";

import { useState } from "react";
import { FormMessage } from "@/components/studio/SubmitButton";
import { deleteContacts, optOut, removeOptOut, saveContact } from "../actions";
import { useWaAction } from "../ui";

type Contact = { id: string; name: string; phone: string; company: string | null; consent: boolean; consent_source: string | null; tags: string[]; notes: string | null };

export function ContactForm({ slug, contact, onDoneHref }: { slug: string; contact?: Contact; onDoneHref: string }) {
  const { state, busy, run } = useWaAction();
  const [consent, setConsent] = useState(contact?.consent ?? false);
  return (
    <form
      className="st-form"
      action={(fd) =>
        run(
          () =>
            saveContact(slug, {
              id: contact?.id,
              name: String(fd.get("name") ?? ""),
              phone: String(fd.get("phone") ?? ""),
              company: String(fd.get("company") ?? ""),
              consent,
              consentSource: String(fd.get("consentSource") ?? ""),
              tags: String(fd.get("tags") ?? ""),
              notes: String(fd.get("notes") ?? ""),
            }),
          () => {
            if (contact) window.location.assign(onDoneHref);
          },
        )
      }
    >
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="ct-name">Nome</label>
          <input id="ct-name" name="name" className="st-input" required maxLength={120} defaultValue={contact?.name} />
        </div>
        <div className="st-field">
          <label htmlFor="ct-phone">Telefone (com DDD)</label>
          <input id="ct-phone" name="phone" className="st-input" required placeholder="31 99999-0001" defaultValue={contact ? `+${contact.phone}` : ""} />
        </div>
        <div className="st-field">
          <label htmlFor="ct-company">Empresa (opcional)</label>
          <input id="ct-company" name="company" className="st-input" maxLength={120} defaultValue={contact?.company ?? ""} />
        </div>
        <div className="st-field">
          <label htmlFor="ct-tags">Etiquetas (separadas por vírgula)</label>
          <input id="ct-tags" name="tags" className="st-input" defaultValue={contact?.tags.join(", ")} />
        </div>
      </div>
      <label className="st-check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Autorizou receber mensagens pelo WhatsApp
      </label>
      {consent && <input name="consentSource" className="st-input" placeholder="Como autorizou? Ex.: pediu pelo Instagram em 12/11" defaultValue={contact?.consent_source ?? ""} maxLength={200} />}
      <div className="st-field">
        <label htmlFor="ct-notes">Observações</label>
        <input id="ct-notes" name="notes" className="st-input" maxLength={2000} defaultValue={contact?.notes ?? ""} />
      </div>
      <FormMessage state={state} />
      <div className="st-actions">
        <button type="submit" className="st-btn" disabled={busy}>
          {busy ? "Salvando…" : contact ? "Salvar contato" : "Adicionar contato"}
        </button>
      </div>
    </form>
  );
}

export function ContactRowActions({ slug, id, phone, optedOut, canWrite }: { slug: string; id: string; phone: string; optedOut: boolean; canWrite: boolean }) {
  const { state, busy, run } = useWaAction();
  if (!canWrite) return null;
  return (
    <span className="st-actions" style={{ gap: "0.4rem", justifyContent: "flex-end" }}>
      {!optedOut && (
        <button type="button" className="st-linkbtn" disabled={busy} onClick={() => confirm("Registrar que este número não quer mais receber mensagens?") && run(() => optOut(slug, phone, "Pedido registrado manualmente"))}>
          Descadastrar
        </button>
      )}
      <button type="button" className="st-linkbtn" disabled={busy} onClick={() => confirm("Excluir este contato? (o histórico de campanhas fica)") && run(() => deleteContacts(slug, [id]))}>
        Excluir
      </button>
      <FormMessage state={state} />
    </span>
  );
}

export function OptOutForm({ slug }: { slug: string }) {
  const { state, busy, run } = useWaAction();
  return (
    <form className="st-actions" action={(fd) => run(() => optOut(slug, String(fd.get("phone") ?? ""), String(fd.get("reason") ?? "")))}>
      <input name="phone" className="st-input" placeholder="Telefone" required style={{ maxWidth: 200 }} aria-label="Telefone para descadastrar" />
      <input name="reason" className="st-input" placeholder="Motivo (opcional)" style={{ maxWidth: 260 }} aria-label="Motivo" />
      <button type="submit" className="st-btn" data-variant="ghost" disabled={busy}>
        Registrar descadastro
      </button>
      <FormMessage state={state} />
    </form>
  );
}

export function RemoveOptOut({ slug, id }: { slug: string; id: string }) {
  const { state, busy, run } = useWaAction();
  return (
    <>
      <button type="button" className="st-linkbtn" disabled={busy} onClick={() => confirm("Remover este descadastro? Só faça isso se foi registrado por engano.") && run(() => removeOptOut(slug, id))}>
        Remover (engano)
      </button>
      <FormMessage state={state} />
    </>
  );
}
