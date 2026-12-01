"use client";

import { useRef, useState } from "react";
import { FormMessage } from "@/components/studio/SubmitButton";
import { TEMPLATE_CATEGORIES } from "@/lib/whatsapp/labels";
import { formatPhone } from "@/lib/whatsapp/phone";
import { renderMessage, VARIABLES } from "@/lib/whatsapp/render";
import { saveTemplate, submitMetaTemplate } from "../actions";
import { Bubble } from "../Bubble";
import { useWaAction } from "../ui";

const SAMPLE = { name: "João Silva", phone: "5531999990001", company: "Loja Exemplo" };

/** Campo de texto com contador, botões de variável e prévia. Usado em modelos e campanhas. */
export function MessageEditor({ value, onChange, name = "body", sample = SAMPLE, max = 4096 }: { value: string; onChange: (v: string) => void; name?: string; sample?: { name: string; phone: string; company?: string | null }; max?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (v: string) => {
    const el = ref.current;
    const token = `{{${v}}}`;
    if (!el) return onChange(value + token);
    const s = el.selectionStart ?? value.length;
    const e = el.selectionEnd ?? value.length;
    const next = value.slice(0, s) + token + value.slice(e);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  };
  const r = renderMessage(value, sample);
  return (
    <div className="st-wa-editor">
      <div className="st-field">
        <div className="st-actions" style={{ gap: "0.35rem" }}>
          <span className="st-hint">Inserir:</span>
          {VARIABLES.map(([v, l]) => (
            <button key={v} type="button" className="st-tag" onClick={() => insert(v)} style={{ cursor: "pointer" }}>
              {l}
            </button>
          ))}
        </div>
        <textarea ref={ref} name={name} className="st-input" rows={8} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} placeholder={"Olá, {{primeiro_nome}}! Tudo bem?\n\nEscreva aqui a sua mensagem."} aria-label="Texto da mensagem" />
        <span className="st-hint" style={{ textAlign: "right" }}>
          {value.length}/{max} caracteres
        </span>
      </div>
      <div>
        <p className="st-hint" style={{ margin: "0 0 0.4rem" }}>
          Prévia com um contato de exemplo
        </p>
        <Bubble text={r.text} name={sample.name} phone={formatPhone(sample.phone)} error={r.ok ? null : r.error} />
      </div>
    </div>
  );
}

export function TemplateEditor({ slug, template, onClose }: { slug: string; template?: { id: string; name: string; category: string; body: string }; onClose?: () => void }) {
  const { state, busy, run } = useWaAction();
  const [body, setBody] = useState(template?.body ?? "");
  return (
    <form
      className="st-form"
      action={(fd) => run(() => saveTemplate(slug, { id: template?.id, name: String(fd.get("name") ?? ""), category: String(fd.get("category") ?? ""), body }), () => !template && setBody(""))}
    >
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="tp-name">Nome do modelo</label>
          <input id="tp-name" name="name" className="st-input" required maxLength={100} defaultValue={template?.name} placeholder="Ex.: Convite para o evento" />
        </div>
        <div className="st-field">
          <label htmlFor="tp-cat">Categoria</label>
          <select id="tp-cat" name="category" className="st-input" defaultValue={template?.category ?? "personalizada"}>
            {TEMPLATE_CATEGORIES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <MessageEditor value={body} onChange={setBody} />
      <FormMessage state={state} />
      <div className="st-actions">
        <button type="submit" className="st-btn" disabled={busy}>
          {busy ? "Salvando…" : "Salvar modelo"}
        </button>
        {onClose && (
          <button type="button" className="st-btn" data-variant="ghost" onClick={onClose}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

/** Envia um modelo para aprovação da Meta (só texto; variáveis {{1}}, {{2}}…). */
export function MetaTemplateForm({ slug }: { slug: string }) {
  const { state, busy, run } = useWaAction();
  const [body, setBody] = useState("Olá, {{1}}! ");
  const vars = [...body.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i);
  return (
    <form
      className="st-form"
      action={(fd) => {
        if (!confirm("Enviar este modelo para análise da Meta? Isso não envia mensagem para ninguém.")) return;
        run(() => submitMetaTemplate(slug, { name: String(fd.get("name") ?? ""), category: String(fd.get("category") ?? ""), body, examples: vars.map((_, i) => String(fd.get(`ex${i}`) ?? "")) }));
      }}
    >
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="mt-name">Nome (minúsculas e _)</label>
          <input id="mt-name" name="name" className="st-input" required placeholder="convite_evento_novembro" />
        </div>
        <div className="st-field">
          <label htmlFor="mt-cat">Categoria na Meta</label>
          <select id="mt-cat" name="category" className="st-input" defaultValue="MARKETING">
            <option value="MARKETING">Marketing (divulgação, convites, promoções)</option>
            <option value="UTILITY">Utilidade (aviso sobre algo que a pessoa já contratou/pediu)</option>
          </select>
        </div>
      </div>
      <div className="st-field">
        <label htmlFor="mt-body">Texto (use {"{{1}}"}, {"{{2}}"}… para as partes que mudam, como o nome)</label>
        <textarea id="mt-body" className="st-input" rows={5} maxLength={1024} value={body} onChange={(e) => setBody(e.target.value)} />
        <span className="st-hint" style={{ textAlign: "right" }}>
          {body.length}/1024
        </span>
      </div>
      {vars.length > 0 && (
        <div className="st-row">
          {vars.map((v, i) => (
            <div key={v} className="st-field">
              <label htmlFor={`ex${i}`}>Exemplo para {`{{${v}}}`}</label>
              <input id={`ex${i}`} name={`ex${i}`} className="st-input" required placeholder={i === 0 ? "João" : "exemplo"} />
            </div>
          ))}
        </div>
      )}
      <FormMessage state={state} />
      <div className="st-actions">
        <button type="submit" className="st-btn" data-variant="ghost" disabled={busy}>
          {busy ? "Enviando…" : "Enviar para aprovação da Meta"}
        </button>
      </div>
    </form>
  );
}
