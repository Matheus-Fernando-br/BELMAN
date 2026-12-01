"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormMessage } from "@/components/studio/SubmitButton";
import { dateTimeBR } from "@/lib/social/labels";
import { MODES } from "@/lib/whatsapp/labels";
import { createCampaign, markManualSent, markOpened, start } from "../actions";
import { useWaAction } from "../ui";

export function NewCampaignForm({ slug, connected }: { slug: string; connected: boolean }) {
  const router = useRouter();
  const { state, busy, run } = useWaAction();
  const [mode, setMode] = useState("assistido");
  return (
    <form
      className="st-form"
      action={(fd) =>
        run(
          () => createCampaign(slug, { name: String(fd.get("name") ?? ""), description: String(fd.get("description") ?? ""), mode }),
          (r) => r?.id && router.push(`/studio/social/whatsapp/${slug}/campanhas/${r.id}`),
        )
      }
    >
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="nc-name">Nome da campanha</label>
          <input id="nc-name" name="name" className="st-input" required maxLength={120} placeholder="Ex.: Convite evento de dezembro" />
        </div>
        <div className="st-field">
          <label htmlFor="nc-desc">Descrição (opcional)</label>
          <input id="nc-desc" name="description" className="st-input" maxLength={1000} />
        </div>
      </div>
      <div className="st-wa-modes" role="radiogroup" aria-label="Forma de envio">
        {MODES.map(([v, l, d]) => (
          <button key={v} type="button" role="radio" aria-checked={mode === v} className="st-wa-mode" data-on={mode === v || undefined} onClick={() => setMode(v)}>
            <strong>{l}</strong>
            <span>{d}</span>
            {v !== "assistido" && !connected && <em>Precisa conectar o número</em>}
          </button>
        ))}
      </div>
      <FormMessage state={state} />
      <div className="st-actions">
        <button type="submit" className="st-btn" disabled={busy}>
          {busy ? "Criando…" : "Criar e continuar"}
        </button>
      </div>
    </form>
  );
}

/** Botão de iniciar: no modo API pede para digitar ENVIAR (evita disparo por clique acidental). */
export function StartPanel({ slug, id, mode, ready, scheduledAt }: { slug: string; id: string; mode: string; ready: number; scheduledAt: string | null }) {
  const { state, busy, run } = useWaAction();
  const [confirmText, setConfirmText] = useState("");
  const api = mode !== "assistido";
  return (
    <div className="st-form">
      {api ? (
        <>
          <p style={{ margin: 0 }}>
            <strong>{ready} mensagem(ns)</strong> serão enviadas pela API oficial da Meta{scheduledAt ? `, a partir de ${dateTimeBR(scheduledAt)}` : " assim que você confirmar"}. Cada mensagem de
            modelo entregue é cobrada pela Meta conforme a categoria do modelo (veja o guia de custos).
          </p>
          <div className="st-field" style={{ maxWidth: 280 }}>
            <label htmlFor="cf">Para confirmar, digite ENVIAR</label>
            <input id="cf" className="st-input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
          </div>
        </>
      ) : (
        <p style={{ margin: 0 }}>
          O Studio vai listar as <strong>{ready} conversa(s)</strong>. Em cada uma, clique em <em>Abrir no WhatsApp</em>, confira o texto e aperte enviar no próprio WhatsApp. Depois, marque como enviada aqui. Abrir a conversa não
          conta como enviado.
        </p>
      )}
      <FormMessage state={state} />
      <div className="st-actions">
        <button type="button" className="st-btn" disabled={busy || (api && confirmText.trim().toUpperCase() !== "ENVIAR")} onClick={() => run(() => start(slug, id, confirmText))}>
          {busy ? "Aguarde…" : api ? (scheduledAt ? "Agendar envio" : "Iniciar envio pela API") : "Liberar lista para envio assistido"}
        </button>
      </div>
    </div>
  );
}

/** Linha do envio assistido: abrir conversa (wa.me) e confirmar manualmente. */
export function AssistedRow({ slug, id, link, status }: { slug: string; id: string; link: string; status: string }) {
  const { state, busy, run } = useWaAction();
  const [opened, setOpened] = useState(false);
  if (status === "enviada_manual")
    return (
      <span className="st-actions" style={{ gap: "0.4rem", justifyContent: "flex-end" }}>
        <button type="button" className="st-linkbtn" disabled={busy} onClick={() => run(() => markManualSent(slug, id, false))}>
          Desfazer
        </button>
        <FormMessage state={state} />
      </span>
    );
  if (status !== "pendente") return null;
  return (
    <span className="st-actions" style={{ gap: "0.4rem", justifyContent: "flex-end" }}>
      <a
        className="st-btn"
        data-variant="ghost"
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          setOpened(true);
          markOpened(slug, id);
        }}
      >
        Abrir no WhatsApp ↗
      </a>
      <button type="button" className="st-btn" disabled={busy} onClick={() => run(() => markManualSent(slug, id, true))} title={opened ? "" : "Abra a conversa e envie antes de marcar"}>
        Marquei como enviada
      </button>
      <FormMessage state={state} />
    </span>
  );
}
