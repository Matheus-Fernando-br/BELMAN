"use client";

import { useMemo, useRef, useState } from "react";
import { FormMessage } from "@/components/studio/SubmitButton";
import { normalizePhone } from "@/lib/whatsapp/phone";
import { guessColumns, readSheetFile, type Sheet } from "@/lib/whatsapp/sheet";
import { importContacts } from "../actions";
import { useWaAction } from "../ui";

type Row = { name: string; phone: string; company: string };
type Checked = Row & { i: number; status: "ok" | "invalido" | "vazio" | "duplicado" | "existente"; note: string; normalized: string | null };

const STATUS_LABEL: Record<Checked["status"], [string, string]> = {
  ok: ["Pronto", "ok"],
  invalido: ["Telefone inválido", "bad"],
  vazio: ["Campo vazio", "bad"],
  duplicado: ["Repetido na planilha", "warn"],
  existente: ["Já cadastrado", "neutral"],
};

/** Importação de planilha: lê no navegador, valida, deixa corrigir e só então envia ao servidor. */
export function ImportContacts({ slug, existingPhones, country }: { slug: string; existingPhones: string[]; country: string }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [fileName, setFileName] = useState("");
  const [cols, setCols] = useState({ name: -1, phone: -1, company: -1 });
  const [edits, setEdits] = useState<Record<number, Partial<Row>>>({});
  const [readError, setReadError] = useState("");
  const [drag, setDrag] = useState(false);
  const [consent, setConsent] = useState(false);
  const [consentSource, setConsentSource] = useState("");
  const [tag, setTag] = useState("");
  const [updateNames, setUpdateNames] = useState(false);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { state, busy, run, setState } = useWaAction();
  const known = useMemo(() => new Set(existingPhones), [existingPhones]);

  const load = async (f: File | undefined) => {
    if (!f) return;
    setReadError("");
    setState(undefined);
    try {
      if (f.size > 10 * 1048576) throw new Error("Arquivo acima de 10 MB.");
      const s = await readSheetFile(f);
      if (!s.rows.length) throw new Error("A planilha está vazia.");
      setSheet(s);
      setFileName(f.name);
      setCols(guessColumns(s));
      setEdits({});
    } catch (e) {
      setSheet(null);
      setReadError((e as Error).message || "Não consegui ler o arquivo.");
    }
  };

  const checked: Checked[] = useMemo(() => {
    if (!sheet) return [];
    const seen = new Map<string, number>();
    return sheet.rows.map((r, i) => {
      const base: Row = { name: cols.name >= 0 ? (r[cols.name] ?? "") : "", phone: cols.phone >= 0 ? (r[cols.phone] ?? "") : "", company: cols.company >= 0 ? (r[cols.company] ?? "") : "" };
      const row = { ...base, ...edits[i] };
      const p = normalizePhone(row.phone, country);
      let status: Checked["status"] = "ok";
      let note = p.ok ? p.display : p.error;
      if (!row.name.trim() || !row.phone.trim()) {
        status = "vazio";
        note = !row.name.trim() ? "Nome vazio" : "Telefone vazio";
      } else if (!p.ok) status = "invalido";
      else if (seen.has(p.phone)) {
        status = "duplicado";
        note = `Igual à linha ${seen.get(p.phone)! + 2}`;
      } else if (known.has(p.phone)) status = "existente";
      if (p.ok && !seen.has(p.phone)) seen.set(p.phone, i);
      return { ...row, i, status, note, normalized: p.ok ? p.phone : null };
    });
  }, [sheet, cols, edits, country, known]);

  const counts = checked.reduce((a, c) => ({ ...a, [c.status]: (a[c.status] ?? 0) + 1 }), {} as Record<string, number>);
  const toImport = checked.filter((c) => c.status === "ok" || (updateNames && c.status === "existente"));
  const visible = (onlyProblems ? checked.filter((c) => c.status !== "ok") : checked).slice(0, 400);
  const edit = (i: number, k: keyof Row, v: string) => setEdits((e) => ({ ...e, [i]: { ...e[i], [k]: v } }));

  if (!sheet) {
    return (
      <div className="st-form">
        <label
          className="st-dropzone"
          data-drag={drag || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            load(e.dataTransfer.files?.[0]);
          }}
        >
          <input ref={input} type="file" accept=".xlsx,.csv,text/csv" className="visually-hidden" onChange={(e) => load(e.target.files?.[0])} />
          <span className="st-dropzone-icon" aria-hidden="true">
            ↑
          </span>
          <strong>Arraste a planilha aqui ou clique para escolher</strong>
          <span className="st-hint">Excel (.xlsx) ou CSV · colunas Nome e Telefone (Empresa é opcional). O arquivo é lido no seu navegador.</span>
        </label>
        {readError && (
          <p className="st-alert" role="alert">
            {readError}
          </p>
        )}
        <details className="st-hint">
          <summary>Exemplo de planilha</summary>
          <table className="st-table" style={{ marginTop: "0.5rem", maxWidth: 420 }}>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Telefone</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>João Silva</td>
                <td>31999990001</td>
              </tr>
              <tr>
                <td>Maria Oliveira</td>
                <td>31988880002</td>
              </tr>
            </tbody>
          </table>
        </details>
      </div>
    );
  }

  const colSelect = (k: "name" | "phone" | "company", labelText: string, optional = false) => (
    <div className="st-field">
      <label htmlFor={`col-${k}`}>{labelText}</label>
      <select id={`col-${k}`} className="st-input" value={cols[k]} onChange={(e) => setCols({ ...cols, [k]: Number(e.target.value) })}>
        {optional && <option value={-1}>— nenhuma —</option>}
        {!optional && cols[k] < 0 && <option value={-1}>Escolha a coluna</option>}
        {sheet.headers.map((h, i) => (
          <option key={i} value={i}>
            {h}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="st-form">
      <div className="st-actions" style={{ justifyContent: "space-between" }}>
        <p style={{ margin: 0 }}>
          <strong>{fileName}</strong> · {sheet.rows.length} linha(s)
        </p>
        <button type="button" className="st-linkbtn" onClick={() => setSheet(null)}>
          Trocar arquivo
        </button>
      </div>
      <div className="st-row">
        {colSelect("name", "Coluna do nome")}
        {colSelect("phone", "Coluna do telefone")}
        {colSelect("company", "Coluna da empresa (opcional)", true)}
      </div>

      <div className="st-actions">
        {(Object.keys(STATUS_LABEL) as Checked["status"][]).map((s) =>
          counts[s] ? (
            <span key={s} className="st-status" data-tone={STATUS_LABEL[s][1]}>
              {STATUS_LABEL[s][0]}: {counts[s]}
            </span>
          ) : null,
        )}
        <label className="st-check" style={{ marginLeft: "auto" }}>
          <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} /> Mostrar só o que precisa de atenção
        </label>
      </div>

      <div className="st-table-wrap" style={{ maxHeight: 420, overflowY: "auto" }}>
        <table className="st-table st-wa-import">
          <thead>
            <tr>
              <th>Linha</th>
              <th>Nome</th>
              <th>Telefone</th>
              {cols.company >= 0 && <th>Empresa</th>}
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((c) => (
              <tr key={c.i} data-status={c.status}>
                <td className="st-hint">{c.i + 2}</td>
                <td>
                  <input className="st-input st-input-sm" value={c.name} onChange={(e) => edit(c.i, "name", e.target.value)} aria-label={`Nome da linha ${c.i + 2}`} />
                </td>
                <td>
                  <input className="st-input st-input-sm" value={c.phone} onChange={(e) => edit(c.i, "phone", e.target.value)} aria-label={`Telefone da linha ${c.i + 2}`} />
                </td>
                {cols.company >= 0 && (
                  <td>
                    <input className="st-input st-input-sm" value={c.company} onChange={(e) => edit(c.i, "company", e.target.value)} aria-label={`Empresa da linha ${c.i + 2}`} />
                  </td>
                )}
                <td>
                  <span className="st-status" data-tone={STATUS_LABEL[c.status][1]}>
                    {STATUS_LABEL[c.status][0]}
                  </span>{" "}
                  <small className="st-hint">{c.note}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {checked.length > visible.length && <p className="st-hint">Mostrando as primeiras {visible.length} linhas; a validação vale para todas.</p>}

      <fieldset className="st-card st-wa-consent">
        <legend>Consentimento (obrigatório para envio pela API oficial)</legend>
        <label className="st-check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Estes contatos autorizaram receber mensagens desta empresa pelo WhatsApp
        </label>
        {consent && (
          <input className="st-input" placeholder="Como foi a autorização? Ex.: cadastro no evento de 10/11, formulário do site" value={consentSource} onChange={(e) => setConsentSource(e.target.value)} maxLength={200} />
        )}
        <span className="st-hint">Sem consentimento, os contatos podem receber pelo envio assistido, mas não pela API oficial. Enviar para quem não autorizou gera denúncias e pode bloquear o número.</span>
      </fieldset>
      <div className="st-row">
        <div className="st-field">
          <label htmlFor="imp-tag">Etiqueta para estes contatos (opcional)</label>
          <input id="imp-tag" className="st-input" placeholder="Ex.: evento-novembro" value={tag} onChange={(e) => setTag(e.target.value)} maxLength={40} />
        </div>
        <label className="st-check" style={{ alignSelf: "end" }}>
          <input type="checkbox" checked={updateNames} onChange={(e) => setUpdateNames(e.target.checked)} /> Atualizar nome/empresa dos que já estão cadastrados
        </label>
      </div>
      <FormMessage state={state} />
      <div className="st-actions">
        <button
          type="button"
          className="st-btn"
          disabled={busy || !toImport.length || cols.name < 0 || cols.phone < 0}
          onClick={() =>
            run(
              () => importContacts(slug, toImport.map((c) => ({ name: c.name, phone: c.phone, company: c.company })), { consent, consentSource, tag, updateNames }),
              () => setSheet(null),
            )
          }
        >
          {busy ? "Importando…" : `Importar ${toImport.length} contato(s)`}
        </button>
        {(counts.invalido || counts.vazio || counts.duplicado) && <span className="st-hint">Linhas com problema não entram. Corrija na tabela acima se quiser incluí-las.</span>}
      </div>
    </div>
  );
}
