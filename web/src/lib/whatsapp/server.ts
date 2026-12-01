import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireStudio } from "@/lib/studio/session";
import { createClient } from "@/lib/supabase/server";

// Área do WhatsApp por empresa: /studio/social/whatsapp/<slug>. "Compartilhado" não tem número próprio.

export type Connection = {
  id: string;
  entity_id: string;
  status: "disconnected" | "connected" | "error";
  integration: string;
  method: string;
  waba_id: string | null;
  phone_number_id: string | null;
  display_phone_number: string | null;
  verified_name: string | null;
  business_name: string | null;
  name_status: string | null;
  quality_rating: string | null;
  messaging_limit: string | null;
  code_verification_status: string | null;
  platform_type: string | null;
  token_hint: string | null;
  webhooks_subscribed: boolean;
  last_checked_at: string | null;
  last_error: string | null;
  connected_at: string | null;
};

export const requireWa = cache(async (slug: string) => {
  const ctx = await requireStudio();
  const entity = ctx.visible.find((e) => e.slug === slug && e.kind !== "shared");
  if (!entity) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("whatsapp_connections").select("*").eq("entity_id", entity.id).maybeSingle();
  return { ctx, entity, connection: (data ?? null) as Connection | null, supabase };
});

/** Empresas que podem ter WhatsApp (todas as visíveis, menos "Compartilhado"). */
export async function waCompanies() {
  const ctx = await requireStudio();
  return { ctx, companies: ctx.visible.filter((e) => e.kind !== "shared") };
}
