// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/social/engine/db", () => ({ sb: () => ({}) }));
vi.mock("@/lib/social/engine/secrets", () => ({ getSecret: vi.fn(), putSecret: vi.fn() }));

import { visiblePlatforms } from "@/lib/social/platforms";
import { cloud, WaError } from "../cloud";
import { DELIVERY_RANK } from "../labels";
import { validSignature } from "../webhook-signature";

afterEach(() => vi.unstubAllGlobals());

describe("webhook", () => {
  it("aceita só a assinatura HMAC-SHA256 correta do App Secret", () => {
    const body = '{"object":"whatsapp_business_account"}';
    const sig = `sha256=${createHmac("sha256", "segredo-de-teste").update(body).digest("hex")}`;
    expect(validSignature(body, sig, "segredo-de-teste")).toBe(true);
    expect(validSignature(body + " ", sig, "segredo-de-teste")).toBe(false);
    expect(validSignature(body, sig, "outro")).toBe(false);
    expect(validSignature(body, null, "segredo-de-teste")).toBe(false);
    expect(validSignature(body, sig, "")).toBe(false);
  });
  it("status de entrega só avança (lida não volta para entregue)", () => {
    expect(DELIVERY_RANK.lida).toBeGreaterThan(DELIVERY_RANK.entregue);
    expect(DELIVERY_RANK.entregue).toBeGreaterThan(DELIVERY_RANK.enviada);
  });
});

describe("cliente da Cloud API", () => {
  it("envia modelo com parâmetros na ordem e o token só no cabeçalho", async () => {
    const fetchMock = vi.fn(async (_url: URL, _init: RequestInit) => new Response(JSON.stringify({ messages: [{ id: "wamid.TESTE" }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await cloud.sendTemplate("TOKEN_X", "123", "5531999990001", { name: "convite", language: "pt_BR", named: false, params: [{ name: "1", text: "João" }] });
    expect(r.messages[0].id).toBe("wamid.TESTE");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/graph\.facebook\.com\/v\d+\.0\/123\/messages$/);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer TOKEN_X");
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "5531999990001",
      type: "template",
      template: { name: "convite", language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: "João" }] }] },
    });
    expect(String(url)).not.toContain("TOKEN_X");
  });
  it("modelo com parâmetros nomeados manda parameter_name", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: "w" }] })));
    vi.stubGlobal("fetch", fetchMock);
    await cloud.sendTemplate("T", "1", "55", { name: "x", language: "pt_BR", named: true, params: [{ name: "nome", text: "Ana" }] });
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [URL, RequestInit])[1].body));
    expect(body.template.components[0].parameters[0]).toEqual({ type: "text", text: "Ana", parameter_name: "nome" });
  });
  it("classifica erros: token vencido (para tudo) x limite de taxa (tenta depois) x definitivo", async () => {
    const err = (code: number, status = 400) => vi.fn(async () => new Response(JSON.stringify({ error: { message: "x", code } }), { status }));
    vi.stubGlobal("fetch", err(190, 401));
    await expect(cloud.sendText("T", "1", "55", "oi")).rejects.toMatchObject({ auth: true, retryable: false });
    vi.stubGlobal("fetch", err(130429));
    await expect(cloud.sendText("T", "1", "55", "oi")).rejects.toMatchObject({ auth: false, retryable: true });
    vi.stubGlobal("fetch", err(131026));
    const e = await cloud.sendText("T", "1", "55", "oi").catch((x) => x);
    expect(e).toBeInstanceOf(WaError);
    expect(e).toMatchObject({ auth: false, retryable: false, code: 131026 });
    expect(e.message).toMatch(/^O número não pode receber/);
  });
});

describe("plataformas", () => {
  it("mostra WhatsApp e Instagram; TikTok e YouTube ficam prontos, mas escondidos", () => {
    expect(visiblePlatforms().map((p) => p.key)).toEqual(["whatsapp", "instagram"]);
    expect(visiblePlatforms(true).map((p) => p.key)).toEqual(["whatsapp", "instagram", "tiktok", "youtube"]);
  });
});

describe("cofre de segredos", () => {
  it("nome do token de cada empresa cabe na regra da tabela (^[a-z0-9_]{3,40}$)", async () => {
    const { tokenName } = await import("../engine");
    const n = tokenName("6F9619FF-8B86-D011-B42D-00C04FC964FF");
    expect(n).toMatch(/^[a-z0-9_]{3,40}$/);
    expect(tokenName("6f9619ff-8b86-d011-b42d-00c04fc964ff")).toBe(n);
  });
});

describe("anexos dos chamados", () => {
  it("aceita imagem e PDF de até 10 MB, só na pasta do próprio usuário", async () => {
    const { checkTicketFiles } = await import("@/lib/studio/tickets");
    const u = "11111111-1111-4111-8111-111111111111";
    expect(checkTicketFiles([{ path: `${u}/a.pdf`, name: "relatorio.pdf", mime: "application/pdf", bytes: 8 * 1048576 }], u)).toHaveLength(1);
    expect(checkTicketFiles([{ path: `${u}/a.png`, name: "print.png", mime: "image/png", bytes: 1000 }], u)).toHaveLength(1);
    expect(() => checkTicketFiles([{ path: `${u}/a.pdf`, name: "x.pdf", mime: "application/pdf", bytes: 11 * 1048576 }], u)).toThrow("10 MB");
    expect(() => checkTicketFiles([{ path: `${u}/a.pdf`, name: "x.pdf", mime: "image/png", bytes: 10 }], u)).toThrow("não confere");
    expect(() => checkTicketFiles([{ path: `${u}/a.exe`, name: "x.exe", mime: "application/octet-stream", bytes: 10 }], u)).toThrow();
    expect(() => checkTicketFiles([{ path: `outro/a.pdf`, name: "x.pdf", mime: "application/pdf", bytes: 10 }], u)).toThrow("Anexo inválido");
  });
});
