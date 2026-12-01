import type { Metadata } from "next";
import Link from "next/link";
import { requireWa } from "@/lib/whatsapp/server";
import { br } from "@/lib/studio/scope";
import { dateTimeBR } from "@/lib/social/labels";
import { disconnect, subscribeWebhooks, testConnection } from "../actions";
import { ActionButton, WaGlyph } from "../ui";
import { ConnectForm } from "./ConnectForm";

export const metadata: Metadata = { title: "WhatsApp · Número conectado" };

const QUALITY: Record<string, [string, string]> = { GREEN: ["Alta", "ok"], YELLOW: ["Média", "warn"], RED: ["Baixa", "bad"], UNKNOWN: ["Sem avaliação ainda", "neutral"] };
const DOCS = "https://developers.facebook.com/docs/whatsapp/cloud-api/get-started";

export default async function NumberPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ trocar?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const { ctx, connection, entity } = await requireWa(slug);
  const c = connection;
  const connected = c?.status === "connected";
  const site = (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://bellman-tech.vercel.app")).replace(/\/$/, "");
  const webhookUrl = `${site}/api/studio/whatsapp/webhook`;
  const envOk = { secret: Boolean(process.env.WHATSAPP_APP_SECRET), verify: Boolean(process.env.WHATSAPP_VERIFY_TOKEN) };
  const q = c?.quality_rating ? (QUALITY[c.quality_rating] ?? [c.quality_rating, "neutral"]) : null;

  return (
    <>
      <article className="st-card st-wa-connect" data-on={connected || undefined}>
        <div className="st-wa-connect-head">
          <span className="st-hub-icon st-wa-icon">
            <WaGlyph size={26} />
          </span>
          <div>
            <h2>Conectar WhatsApp</h2>
            <span className="st-status" data-tone={connected ? "ok" : c?.status === "error" ? "bad" : "neutral"}>
              {connected ? "Conectado" : c?.status === "error" ? "Conexão com erro" : "Não conectado"}
            </span>
          </div>
        </div>
        {!c || c.status === "disconnected" ? (
          <p className="st-wa-lead">Seu WhatsApp ainda não está conectado. Conecte sua conta para começar a gerenciar campanhas e mensagens pela Belma Studio.</p>
        ) : (
          <dl className="st-wa-facts">
            <div>
              <dt>Número conectado</dt>
              <dd>{c.display_phone_number ?? "—"}</dd>
            </div>
            <div>
              <dt>Nome da conta empresarial</dt>
              <dd>{c.verified_name ?? c.business_name ?? "—"}</dd>
            </div>
            <div>
              <dt>Tipo de integração</dt>
              <dd>API oficial da Meta (Cloud API) · {c.method === "embedded_signup" ? "cadastro incorporado" : "credenciais manuais"}</dd>
            </div>
            <div>
              <dt>Qualidade do número</dt>
              <dd>{q ? <span className="st-status" data-tone={q[1]}>{q[0]}</span> : "—"}</dd>
            </div>
            <div>
              <dt>Limite de conversas iniciadas</dt>
              <dd>{c.messaging_limit ? c.messaging_limit.replace("TIER_", "").replace("UNLIMITED", "ilimitado") + " pessoas/24 h" : "—"}</dd>
            </div>
            <div>
              <dt>Nome de exibição</dt>
              <dd>{c.name_status ?? "—"}</dd>
            </div>
            <div>
              <dt>Token</dt>
              <dd>{c.token_hint ? `guardado cifrado (${c.token_hint})` : "não informado"}</dd>
            </div>
            <div>
              <dt>Última verificação</dt>
              <dd>{c.last_checked_at ? dateTimeBR(c.last_checked_at) : "—"}</dd>
            </div>
          </dl>
        )}
        {c?.last_error && <p className="st-alert">{c.last_error}</p>}
        {c?.platform_type && c.platform_type !== "CLOUD_API" && (
          <p className="st-banner">
            A Meta informa que este número está como “{c.platform_type}”. Para enviar pela API, ele precisa estar registrado na Cloud API (veja o passo a passo). O Studio não faz esse registro sozinho.
          </p>
        )}
        <div className="st-actions">
          {ctx.isAdmin && !connected && (
            <Link className="st-btn" href="#conectar">
              Conectar WhatsApp
            </Link>
          )}
          {c && c.status !== "disconnected" && <ActionButton variant="ghost" action={testConnection.bind(null, slug)}>Testar conexão</ActionButton>}
          {ctx.isAdmin && c && c.status !== "disconnected" && (
            <ActionButton variant="danger" confirmText="Desconectar do Studio? O token é apagado e os envios pela API param. Nada muda no seu número nem na sua conta da Meta." action={disconnect.bind(null, slug)}>
              Desconectar
            </ActionButton>
          )}
          {ctx.isAdmin && connected && (
            <Link className="st-btn" data-variant="ghost" href={`?trocar=1#conectar`}>
              Trocar credenciais
            </Link>
          )}
        </div>
        {!ctx.isAdmin && <p className="st-hint">Só Sócio/Admin conecta ou desconecta o número.</p>}
      </article>

      {ctx.isAdmin && (!connected || sp.trocar) && (
        <article className="st-card" id="conectar">
          <div className="st-card-head">
            <h2>Credenciais da API oficial</h2>
            <a href={DOCS} target="_blank" rel="noopener noreferrer">
              Documentação da Meta ↗
            </a>
          </div>
          <p className="st-hint" style={{ margin: 0 }}>
            Antes, siga o passo a passo (Meta Business, app no Meta for Developers, número na Cloud API, usuário do sistema). Ele está no guia <code>docs/WHATSAPP-INTEGRATION.md</code> do projeto.
          </p>
          <ConnectForm slug={slug} defaults={{ wabaId: c?.waba_id, phoneNumberId: c?.phone_number_id }} />
          <details className="st-wa-details">
            <summary>E o “conectar em 1 clique” (Embedded Signup)?</summary>
            <p className="st-hint">
              É o fluxo oficial em que a empresa conecta o número numa janela da Meta, sem copiar IDs e token. Para oferecer isso, a Bellman precisa ser aprovada pela Meta como <em>Tech Provider</em> (app em
              revisão, verificação da empresa e permissões avançadas). A estrutura do Studio já guarda conexões por empresa, então quando a aprovação sair, basta trocar este formulário pelo botão.
            </p>
          </details>
        </article>
      )}

      <article className="st-card">
        <div className="st-card-head">
          <h2>Status de entrega e respostas (webhook)</h2>
          <span className={c?.webhooks_subscribed ? "" : "st-hint"}>{c?.webhooks_subscribed ? "Ativo nesta conta" : "Não ativado"}</span>
        </div>
        <p className="st-hint" style={{ margin: 0 }}>
          Sem o webhook, as mensagens saem, mas o Studio não fica sabendo se foram entregues, lidas, se falharam, nem quando alguém responde “SAIR”.
        </p>
        <dl className="st-wa-facts">
          <div>
            <dt>URL de retorno (Callback URL)</dt>
            <dd>
              <code>{webhookUrl}</code>
            </dd>
          </div>
          <div>
            <dt>WHATSAPP_VERIFY_TOKEN na Vercel</dt>
            <dd>{envOk.verify ? "Configurado" : "Falta configurar"}</dd>
          </div>
          <div>
            <dt>WHATSAPP_APP_SECRET na Vercel</dt>
            <dd>{envOk.secret ? "Configurado" : "Falta configurar"}</dd>
          </div>
          <div>
            <dt>Campos para assinar no app</dt>
            <dd>
              <code>messages</code>
            </dd>
          </div>
        </dl>
        {ctx.isAdmin && connected && !c?.webhooks_subscribed && (
          <div className="st-actions">
            <ActionButton
              variant="ghost"
              confirmText="Inscrever o app nos webhooks desta conta do WhatsApp Business? Isso só passa a enviar os status para o Studio; não altera o número."
              action={subscribeWebhooks.bind(null, slug)}
              disabled={!envOk.secret || !envOk.verify}
            >
              Ativar recebimento de status
            </ActionButton>
          </div>
        )}
      </article>

      <article className="st-card">
        <h2>Antes de conectar: leia</h2>
        <ul className="st-wa-notes">
          <li>
            <strong>Use um número só para a empresa.</strong> Um número que já tem WhatsApp (pessoal ou Business) só pode ir para a API depois de ter a conta do aplicativo apagada, a não ser pela
            “coexistência”, que só é oferecida por parceiros aprovados da Meta.
          </li>
          <li>
            <strong>O Studio nunca:</strong> migra número, registra número, apaga conta, muda configuração na Meta sem você clicar, nem envia mensagem sem a sua confirmação.
          </li>
          <li>
            <strong>Empresa nova na Meta</strong> começa podendo iniciar conversa com até 250 pessoas por 24 h; o limite sobe com uso de boa qualidade ou com a verificação da empresa.
          </li>
          <li>Conectado em {c?.connected_at ? br(c.connected_at) : "—"} para a empresa {entity.name}. Cada empresa do Studio conecta o próprio número.</li>
        </ul>
      </article>
    </>
  );
}
