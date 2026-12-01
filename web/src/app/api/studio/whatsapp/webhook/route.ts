import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { processWebhook } from "@/lib/whatsapp/engine";
import { validSignature } from "@/lib/whatsapp/webhook-signature";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Webhook da WhatsApp Cloud API (configurado no app da Meta → WhatsApp → Configuração).
// GET: verificação inicial (hub.verify_token = WHATSAPP_VERIFY_TOKEN).
// POST: status de envio/entrega/leitura e mensagens recebidas, assinados com o App Secret
// (cabeçalho X-Hub-Signature-256). Sem assinatura válida, nada é processado.

function sameText(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN ?? "";
  if (p.get("hub.mode") === "subscribe" && expected.length >= 16 && sameText(p.get("hub.verify_token") ?? "", expected)) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("forbidden", { status: 403 });
}

export async function POST(request: NextRequest) {
  const secret = process.env.WHATSAPP_APP_SECRET ?? "";
  if (!secret) return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 1_000_000 || !validSignature(raw, request.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  // responde rápido (a Meta espera 200 em poucos segundos) e processa em seguida
  after(() => processWebhook(raw).catch(() => undefined));
  return NextResponse.json({ ok: true }, { status: 200 });
}
