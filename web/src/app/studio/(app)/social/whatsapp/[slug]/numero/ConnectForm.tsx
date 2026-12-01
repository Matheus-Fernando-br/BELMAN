"use client";

import { FormMessage } from "@/components/studio/SubmitButton";
import { connectManual } from "../actions";
import { useWaAction } from "../ui";

/** Conexão manual (IDs + token de usuário do sistema). O token vai direto ao servidor e é guardado cifrado. */
export function ConnectForm({ slug, defaults }: { slug: string; defaults?: { wabaId?: string | null; phoneNumberId?: string | null } }) {
  const { state, busy, run } = useWaAction();
  return (
    <form
      className="st-form"
      autoComplete="off"
      action={(fd) => run(() => connectManual(slug, { wabaId: String(fd.get("waba") ?? ""), phoneNumberId: String(fd.get("phone") ?? ""), token: String(fd.get("token") ?? "") }))}
    >
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="cn-waba">ID da conta do WhatsApp Business (WABA ID)</label>
          <input id="cn-waba" name="waba" className="st-input" inputMode="numeric" required defaultValue={defaults?.wabaId ?? ""} placeholder="Ex.: 1029384756…" />
        </div>
        <div className="st-field">
          <label htmlFor="cn-phone">ID do número de telefone (Phone Number ID)</label>
          <input id="cn-phone" name="phone" className="st-input" inputMode="numeric" required defaultValue={defaults?.phoneNumberId ?? ""} placeholder="Ex.: 1123581321…" />
        </div>
      </div>
      <div className="st-field">
        <label htmlFor="cn-token">Token de acesso permanente (usuário do sistema)</label>
        <input id="cn-token" name="token" type="password" className="st-input" required autoComplete="new-password" spellCheck={false} placeholder="Cole aqui o token gerado no Gerenciador de Negócios" />
        <span className="st-hint">
          Vai direto para o servidor e é guardado cifrado; ninguém consegue ver de novo, nem você. Não use o token temporário de 24 h. O Studio só lê os dados do número para conferir: não registra, não migra
          e não altera nada na sua conta.
        </span>
      </div>
      <FormMessage state={state} />
      <div className="st-actions">
        <button type="submit" className="st-btn" disabled={busy}>
          {busy ? "Conferindo na Meta…" : "Conectar WhatsApp"}
        </button>
      </div>
    </form>
  );
}
