import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone, waLink } from "../phone";
import { metaParams, renderMessage, variablesIn } from "../render";
import { guessColumns, parseCsv, parseXlsx, splitHeader } from "../sheet";

describe("telefones", () => {
  it("normaliza formatos brasileiros comuns para 55 + DDD + número", () => {
    for (const raw of ["31999990001", "(31) 99999-0001", "+55 31 99999-0001", "5531999990001", "031 99999 0001", "0 15 31 99999 0001", "3.1999990001E10"])
      expect(normalizePhone(raw), raw).toMatchObject({ ok: true, phone: "5531999990001" });
    expect(normalizePhone("3133330001")).toMatchObject({ ok: true, phone: "553133330001" }); // fixo
  });
  it("recusa vazio, sem DDD, DDD inexistente e celular sem o 9", () => {
    expect(normalizePhone("")).toMatchObject({ ok: false, error: "Telefone vazio" });
    expect(normalizePhone("99999-0001")).toMatchObject({ ok: false, error: "Falta o DDD" });
    expect(normalizePhone("20999990001")).toMatchObject({ ok: false });
    expect(normalizePhone("31899990001")).toMatchObject({ ok: false });
    expect(normalizePhone("+55 31 9999")).toMatchObject({ ok: false });
  });
  it("aceita número internacional com + e formata", () => {
    expect(normalizePhone("+1 (415) 555-0100")).toMatchObject({ ok: true, phone: "14155550100" });
    expect(formatPhone("5531999990001")).toBe("+55 (31) 99999-0001");
    expect(waLink("5531999990001", "Olá, João!")).toBe("https://wa.me/5531999990001?text=Ol%C3%A1%2C%20Jo%C3%A3o!");
  });
});

describe("variáveis", () => {
  const joao = { name: "João Silva", phone: "5531999990001", company: "" };
  it("personaliza por contato", () => {
    expect(renderMessage("Olá, {{nome}}! Oi {{ primeiro_nome }}.", joao)).toEqual({ ok: true, text: "Olá, João Silva! Oi João." });
    expect(renderMessage("Seu número: {{telefone}}", joao)).toMatchObject({ ok: true, text: "Seu número: +55 (31) 99999-0001" });
  });
  it("nunca deixa passar variável vazia, desconhecida ou mensagem vazia", () => {
    expect(renderMessage("Olá {{empresa}}", joao)).toMatchObject({ ok: false, error: "{{empresa}} vazio" });
    expect(renderMessage("Olá {{cidade}}", joao)).toMatchObject({ ok: false, error: "{{cidade}} não existe" });
    expect(renderMessage("   ", joao)).toMatchObject({ ok: false });
    expect(variablesIn("{{1}} e {{nome}} e {{1}}")).toEqual(["1", "nome"]);
  });
  it("monta parâmetros de modelo da Meta ({{1}}) e recusa variável sem valor", () => {
    const body = "Olá {{1}}, sua inscrição na {{2}} está confirmada.";
    const ok = metaParams(body, { "1": { kind: "campo", field: "primeiro_nome" }, "2": { kind: "fixo", text: "Feira Bellman" } }, joao);
    expect(ok).toEqual({ ok: true, params: [{ name: "1", text: "João" }, { name: "2", text: "Feira Bellman" }], preview: "Olá João, sua inscrição na Feira Bellman está confirmada." });
    expect(metaParams(body, { "1": { kind: "campo", field: "empresa" } }, joao)).toMatchObject({ ok: false });
  });
});

describe("planilhas", () => {
  it("lê CSV com ponto e vírgula, aspas e acentos e acha as colunas", () => {
    const rows = parseCsv('﻿Nome;Telefone;Empresa\n"Silva, João";31999990001;Loja A\nMaria Oliveira;"(31) 98888-0002";\n');
    const s = splitHeader(rows);
    expect(s.headers).toEqual(["Nome", "Telefone", "Empresa"]);
    expect(s.rows[0]).toEqual(["Silva, João", "31999990001", "Loja A"]);
    expect(guessColumns(s)).toEqual({ name: 0, phone: 1, company: 2 });
  });
  it("sem cabeçalho: descobre telefone pelo conteúdo", () => {
    const s = splitHeader(parseCsv("João,31999990001\nMaria,31988880002"));
    expect(s.headers).toEqual(["Coluna 1", "Coluna 2"]);
    expect(guessColumns(s)).toMatchObject({ name: 0, phone: 1 });
  });
  it("lê XLSX (texto compartilhado, número grande e célula vazia)", () => {
    const xml = (s: string) => strToU8(s);
    const zip = zipSync({
      "xl/workbook.xml": xml('<workbook><sheets><sheet name="Contatos" sheetId="1" r:id="rId1"/></sheets></workbook>'),
      "xl/_rels/workbook.xml.rels": xml('<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'),
      "xl/sharedStrings.xml": xml("<sst><si><t>Nome</t></si><si><t>Telefone</t></si><si><t>João &amp; Cia</t></si></sst>"),
      "xl/worksheets/sheet1.xml": xml(
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"><v>3.1999990001E10</v></c></row><row r="3"><c r="B3"><v>31988880002</v></c></row></sheetData></worksheet>',
      ),
    });
    const s = splitHeader(parseXlsx(zip));
    expect(s.headers).toEqual(["Nome", "Telefone"]);
    expect(s.rows).toEqual([["João & Cia", "31999990001"], ["", "31988880002"]]);
  });
});
