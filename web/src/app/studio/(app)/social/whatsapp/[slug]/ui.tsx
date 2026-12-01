"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/studio/SubmitButton";
import type { WaState } from "./actions";

/** Executa uma ação do servidor, mostra o resultado e atualiza a tela. */
export function useWaAction() {
  const router = useRouter();
  const [state, setState] = useState<WaState>();
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<WaState>, after?: (r: WaState) => void) =>
    start(async () => {
      const r = await fn();
      setState(r);
      if (!r?.error) {
        after?.(r);
        router.refresh();
      }
    });
  return { state, setState, busy, run };
}

export function ActionButton({
  action,
  children,
  variant,
  confirmText,
  disabled,
  onDone,
  redirectTo,
}: {
  action: () => Promise<WaState>;
  children: React.ReactNode;
  variant?: "ghost" | "danger";
  confirmText?: string;
  disabled?: boolean;
  onDone?: (r: WaState) => void;
  /** Depois de dar certo, vai para este endereço ("{id}" é trocado pelo id devolvido). */
  redirectTo?: string;
}) {
  const router = useRouter();
  const { state, busy, run } = useWaAction();
  return (
    <span className="st-wa-action">
      <button type="button" className="st-btn" data-variant={variant} disabled={busy || disabled} aria-disabled={busy || disabled} onClick={() =>
          (!confirmText || confirm(confirmText)) &&
          run(action, (r) => {
            onDone?.(r);
            if (redirectTo) router.push(redirectTo.replace("{id}", r?.id ?? ""));
          })
        }
      >
        {busy ? "Aguarde…" : children}
      </button>
      <FormMessage state={state} />
    </span>
  );
}

/** Ícone do WhatsApp (traço), para estados vazios e cabeçalhos. */
export function WaGlyph({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5zM9 8.2c.3-.6.6-.6.9-.6h.6c.2 0 .4.1.5.4l.8 1.8c.1.3 0 .5-.1.7l-.6.7c-.1.2-.2.4 0 .6.4.8 1.6 2.1 2.9 2.6.2.1.4 0 .6-.1l.7-.8c.2-.2.4-.3.7-.2l1.8.8c.3.1.4.3.4.5 0 .9-.7 2-1.8 2.1-2.8.3-6.6-3-7.2-5.9-.2-1 .1-1.9.8-2.6z" />
    </svg>
  );
}
