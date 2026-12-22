"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/studio/SubmitButton";
import { saveContribution } from "../actions";

export type ContributionRow = { id: string; partner_name: string; kind: string; entity_id: string; amount_cents: number; date: string; account_id: string | null; notes: string | null };

export function ContributionForm({
  entities,
  accounts,
  today,
  contribution: c,
}: {
  entities: { id: string; name: string }[];
  accounts: { id: string; name: string }[];
  today: string;
  /** Preenchido = edição. */
  contribution?: ContributionRow;
}) {
  const [state, action] = useActionState(saveContribution, undefined);
  return (
    <form action={action} className="st-form" noValidate key={c?.id ?? "novo"}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="a-partner">Sócio</label>
          <input id="a-partner" name="partner_name" maxLength={80} className="st-input" defaultValue={c?.partner_name} />
        </div>
        <div className="st-field">
          <label htmlFor="a-kind">Movimento</label>
          <select id="a-kind" name="kind" className="st-input" defaultValue={c?.kind ?? "contribution"}>
            <option value="contribution">Aporte (entrada de capital)</option>
            <option value="withdrawal">Retirada / pró-labore</option>
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="a-entity">Entidade</label>
          <select id="a-entity" name="entity_id" className="st-input" defaultValue={c?.entity_id}>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="a-amount">Valor (R$)</label>
          <input id="a-amount" name="amount" inputMode="decimal" placeholder="0,00" className="st-input" defaultValue={c ? (Number(c.amount_cents) / 100).toFixed(2).replace(".", ",") : undefined} />
        </div>
        <div className="st-field">
          <label htmlFor="a-date">Data</label>
          <input id="a-date" name="date" type="date" defaultValue={c?.date ?? today} className="st-input" />
        </div>
        <div className="st-field">
          <label htmlFor="a-acc">Conta</label>
          <select id="a-acc" name="account_id" className="st-input" defaultValue={c?.account_id ?? ""}>
            <option value="">Não informada</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="st-field">
        <label htmlFor="a-notes">Observações</label>
        <input id="a-notes" name="notes" maxLength={500} className="st-input" defaultValue={c?.notes ?? ""} />
      </div>
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Salvando…">{c ? "Salvar alterações" : "Registrar"}</SubmitButton>
    </form>
  );
}
