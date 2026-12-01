"use client";

import { FormMessage } from "@/components/studio/SubmitButton";
import { PLANS } from "@/lib/whatsapp/labels";
import { saveSettings } from "../actions";
import { useWaAction } from "../ui";

type S = { plan: string; daily_send_limit: number; monthly_send_limit: number; sends_per_minute: number; default_country: string; opt_out_keywords: string[]; opt_out_footer: string; append_opt_out_footer: boolean };

export function SettingsForm({ slug, s, readOnly }: { slug: string; s: S; readOnly: boolean }) {
  const { state, busy, run } = useWaAction();
  return (
    <form
      className="st-form"
      action={(fd) =>
        run(() =>
          saveSettings(slug, {
            plan: String(fd.get("plan")),
            daily: Number(fd.get("daily")),
            monthly: Number(fd.get("monthly")),
            perMinute: Number(fd.get("perMinute")),
            country: String(fd.get("country")),
            keywords: String(fd.get("keywords")),
            footer: String(fd.get("footer")),
            appendFooter: fd.get("appendFooter") === "on",
          }),
        )
      }
    >
      <fieldset disabled={readOnly} className="st-form" style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="st-row">
          <div className="st-field">
            <label htmlFor="st-plan">Plano (limites de uso)</label>
            <select id="st-plan" name="plan" className="st-input" defaultValue={s.plan}>
              {Object.entries(PLANS).map(([k, p]) => (
                <option key={k} value={k}>
                  {p.name}: até {p.maxContacts.toLocaleString("pt-BR")} contatos, {p.monthly.toLocaleString("pt-BR")} envios/mês
                </option>
              ))}
            </select>
            <span className="st-hint">Ainda sem cobrança: os planos só limitam o uso e preparam o módulo para outras empresas.</span>
          </div>
          <div className="st-field">
            <label htmlFor="st-country">Código do país padrão</label>
            <input id="st-country" name="country" className="st-input" defaultValue={s.default_country} inputMode="numeric" maxLength={3} />
            <span className="st-hint">55 = Brasil. Usado quando o telefone vem sem o código do país.</span>
          </div>
        </div>
        <div className="st-row">
          <div className="st-field">
            <label htmlFor="st-daily">Máximo de envios pela API por dia</label>
            <input id="st-daily" name="daily" type="number" min={0} className="st-input" defaultValue={s.daily_send_limit} />
          </div>
          <div className="st-field">
            <label htmlFor="st-monthly">Máximo de envios pela API por mês</label>
            <input id="st-monthly" name="monthly" type="number" min={0} className="st-input" defaultValue={s.monthly_send_limit} />
          </div>
          <div className="st-field">
            <label htmlFor="st-rate">Envios por minuto</label>
            <input id="st-rate" name="perMinute" type="number" min={1} max={80} className="st-input" defaultValue={s.sends_per_minute} />
            <span className="st-hint">Mais devagar = mais seguro para a qualidade do número.</span>
          </div>
        </div>
        <div className="st-field">
          <label htmlFor="st-kw">Palavras que descadastram (separadas por vírgula)</label>
          <input id="st-kw" name="keywords" className="st-input" defaultValue={s.opt_out_keywords.join(", ")} />
          <span className="st-hint">Com o webhook ativo, quem responder exatamente uma dessas palavras para de receber mensagens.</span>
        </div>
        <div className="st-field">
          <label htmlFor="st-footer">Frase de descadastro</label>
          <input id="st-footer" name="footer" className="st-input" defaultValue={s.opt_out_footer} maxLength={200} />
        </div>
        <label className="st-check">
          <input type="checkbox" name="appendFooter" defaultChecked={s.append_opt_out_footer} /> Acrescentar esta frase no fim das mensagens do envio assistido
        </label>
        <FormMessage state={state} />
        {!readOnly && (
          <div className="st-actions">
            <button type="submit" className="st-btn" disabled={busy}>
              {busy ? "Salvando…" : "Salvar configurações"}
            </button>
          </div>
        )}
      </fieldset>
      {readOnly && <p className="st-hint">Só Sócio/Admin altera estas configurações.</p>}
    </form>
  );
}
