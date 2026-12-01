import type { Metadata } from "next";
import Link from "next/link";
import { visiblePlatforms, type PlatformKey } from "@/lib/social/platforms";
import { requireStudio } from "@/lib/studio/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Redes Sociais" };

// Entrada da aba Redes Sociais: escolha da plataforma. Os cards vêm de src/lib/social/platforms.ts.
export default async function SocialPlatforms() {
  const ctx = await requireStudio();
  const supabase = await createClient();
  const ids = ctx.visible.filter((e) => e.kind !== "shared").map((e) => e.id);
  const [{ data: ig }, { data: wa }] = await Promise.all([
    supabase.from("social_accounts").select("entity_id,status").eq("platform", "instagram").in("entity_id", ids),
    supabase.from("whatsapp_connections").select("entity_id,status").in("entity_id", ids),
  ]);
  const connected = (rows: { status: string }[] | null) => (rows ?? []).filter((r) => r.status === "connected").length;
  const status: Partial<Record<PlatformKey, { label: string; tone: string }>> = {
    instagram: connected(ig) ? { label: `${connected(ig)} conta(s) conectada(s)`, tone: "ok" } : { label: "Nenhuma conta conectada", tone: "neutral" },
    whatsapp: connected(wa) ? { label: `${connected(wa)} número(s) conectado(s)`, tone: "ok" } : { label: "Disponível · número não conectado", tone: "warn" },
  };

  return (
    <>
      <div className="st-page-head">
        <div>
          <p className="st-eyebrow">Redes Sociais</p>
          <h1>Redes Sociais</h1>
          <p>Escolha a plataforma. Cada empresa (Bellman, FINC, Obra Fácil) tem as próprias contas, contatos e campanhas, separados.</p>
        </div>
      </div>
      <div className="st-platforms">
        {visiblePlatforms().map((p) => (
          <Link key={p.key} href={p.href} className="st-platform" data-platform={p.key}>
            <span className="st-platform-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d={p.icon} />
              </svg>
            </span>
            <span className="st-platform-body">
              <strong>{p.name}</strong>
              <span>{p.description}</span>
            </span>
            {status[p.key] && (
              <span className="st-status" data-tone={status[p.key]!.tone}>
                {status[p.key]!.label}
              </span>
            )}
            <span className="st-platform-go" aria-hidden="true">
              Abrir →
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
