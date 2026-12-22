"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/studio/SubmitButton";
import type { Account, AllocationRule, Category, Counterparty } from "@/lib/studio/finance";
import { deleteRecurrence, generateRecurrences, saveRecurrence } from "../actions";

export function GenerateButton() {
  const [state, action] = useActionState(generateRecurrences, undefined);
  return (
    <form action={action} className="st-actions">
      <SubmitButton variant="ghost" pendingLabel="Gerando…">
        Gerar próximos 6 meses
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export type RecurrenceRow = {
  id: string;
  type: string;
  entity_id: string;
  description: string;
  category_id: string | null;
  counterparty_id: string | null;
  account_id: string | null;
  allocation_rule_id: string | null;
  amount_cents: number;
  frequency: string;
  day_of_month: number;
  start_date: string;
  end_date: string | null;
  is_infrastructure: boolean;
};

const reais = (c: number) => (Number(c) / 100).toFixed(2).replace(".", ",");

/** Botão de excluir com confirmação (a recorrência e os lançamentos previstos dela). */
export function DeleteRecurrenceButton({ id, name }: { id: string; name: string }) {
  return (
    <form
      action={deleteRecurrence}
      onSubmit={(e) => {
        if (!confirm(`Excluir a recorrência "${name}"?\n\nOs lançamentos previstos dela a partir de hoje também saem. O que já foi pago continua no histórico.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="st-linkbtn" style={{ color: "#a3271c", fontSize: "0.8rem" }}>
        Excluir
      </button>
    </form>
  );
}

export function RecurrenceForm({
  entities,
  categories,
  accounts,
  counterparties,
  rules,
  today,
  recurrence,
}: {
  entities: { id: string; name: string; kind: string }[];
  categories: Category[];
  accounts: Account[];
  counterparties: Counterparty[];
  rules: AllocationRule[];
  today: string;
  /** Preenchido = edição. */
  recurrence?: RecurrenceRow;
}) {
  const [state, action] = useActionState(saveRecurrence, undefined);
  const r = recurrence;
  return (
    <form action={action} className="st-form" noValidate key={r?.id ?? "nova"}>
      {r && <input type="hidden" name="id" value={r.id} />}
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="r-type">Tipo</label>
          <select id="r-type" name="type" className="st-input" defaultValue={r?.type ?? "expense"}>
            <option value="expense">Despesa</option>
            <option value="income">Receita</option>
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="r-entity">Entidade</label>
          <select id="r-entity" name="entity_id" className="st-input" defaultValue={r?.entity_id ?? entities.find((e) => e.kind === "shared")?.id}>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="st-field">
        <label htmlFor="r-desc">Descrição</label>
        <input id="r-desc" name="description" maxLength={140} placeholder="Ex.: Render — API Obra Fácil" className="st-input" defaultValue={r?.description} />
      </div>
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="r-amount">Valor (R$)</label>
          <input id="r-amount" name="amount" inputMode="decimal" placeholder="0,00" className="st-input" defaultValue={r ? reais(r.amount_cents) : undefined} />
        </div>
        <div className="st-field">
          <label htmlFor="r-freq">Frequência</label>
          <select id="r-freq" name="frequency" className="st-input" defaultValue={r?.frequency ?? "monthly"}>
            <option value="monthly">Mensal</option>
            <option value="yearly">Anual</option>
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="r-day">Dia do vencimento</label>
          <input id="r-day" name="day_of_month" type="number" min={1} max={28} defaultValue={r?.day_of_month ?? 5} className="st-input" />
        </div>
        <div className="st-field">
          <label htmlFor="r-start">Início</label>
          <input id="r-start" name="start_date" type="date" defaultValue={r?.start_date ?? today} className="st-input" />
        </div>
        <div className="st-field">
          <label htmlFor="r-end">Fim (opcional)</label>
          <input id="r-end" name="end_date" type="date" className="st-input" defaultValue={r?.end_date ?? ""} />
        </div>
        <div className="st-field">
          <label htmlFor="r-cat">Categoria</label>
          <select id="r-cat" name="category_id" className="st-input" defaultValue={r?.category_id ?? ""}>
            <option value="">Sem categoria</option>
            {categories
              .filter((c) => c.active)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.type === "income" ? "Receita · " : ""}
                  {c.name}
                </option>
              ))}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="r-party">Fornecedor/cliente</label>
          <select id="r-party" name="counterparty_id" className="st-input" defaultValue={r?.counterparty_id ?? ""}>
            <option value="">Nenhum</option>
            {counterparties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="r-acc">Conta</label>
          <select id="r-acc" name="account_id" className="st-input" defaultValue={r?.account_id ?? ""}>
            <option value="">Não informada</option>
            {accounts
              .filter((a) => a.active)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </div>
      </div>
      <div className="st-field">
        <label htmlFor="r-rule">Rateio</label>
        <select id="r-rule" name="allocation_rule_id" className="st-input" defaultValue={r ? (r.allocation_rule_id ?? "") : (rules[0]?.id ?? "")}>
          <option value="">Sem rateio</option>
          {rules
            .filter((r) => r.active)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
        </select>
      </div>
      <label className="st-check">
        <input type="checkbox" name="is_infrastructure" defaultChecked={r?.is_infrastructure} />
        Custo de infraestrutura (Render, Vercel, banco, e-mail, domínio, Google Play, API de IA…)
      </label>
      <FormMessage state={state} />
      {r && <p className="st-hint">Ao salvar, os lançamentos previstos daqui para frente são refeitos com os dados novos. Os já pagos, cancelados ou com comprovante não mudam.</p>}
      <SubmitButton pendingLabel="Salvando…">{r ? "Salvar alterações" : "Criar recorrência"}</SubmitButton>
    </form>
  );
}
