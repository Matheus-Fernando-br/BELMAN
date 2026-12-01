import type { Metadata } from "next";
import { getSettings } from "@/lib/whatsapp/engine";
import { requireWa } from "@/lib/whatsapp/server";
import { SettingsForm } from "./SettingsForm";

export const metadata: Metadata = { title: "WhatsApp · Configurações" };

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { entity, ctx } = await requireWa(slug);
  const s = await getSettings(entity.id);
  return (
    <article className="st-card">
      <h2>Configurações do WhatsApp · {entity.name}</h2>
      <SettingsForm slug={slug} s={s} readOnly={!ctx.isAdmin} />
    </article>
  );
}
