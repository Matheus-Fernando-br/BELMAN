import "server-only";
import { createClient } from "@/lib/supabase/server";

// Usuários dos apps (Obra Fácil, FINC…): números agregados que o Studio recebe todo dia pelo
// canal assinado e cifrado (product_usage_snapshots). Nenhum dado pessoal.

export type UserCounts = { total: number; verified: number; active7d: number; active30d: number; newInPeriod: number };
export type ProductUsers = {
  entityId: string;
  day: string;
  capturedAt: string;
  now: UserCounts;
  /** Retrato de ~30 dias atrás (para mostrar o crescimento), se existir. */
  before: UserCounts | null;
  beforeDay: string | null;
  /** Assinantes pagantes ativos (só para quem vê o Financeiro). */
  paying: number | null;
  history: { day: string; total: number; active30d: number; active7d: number }[];
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export async function loadProductUsers(entityIds: string[], { withPaying, days = 90 }: { withPaying: boolean; days?: number }): Promise<Map<string, ProductUsers>> {
  const out = new Map<string, ProductUsers>();
  if (!entityIds.length) return out;
  const supabase = await createClient();
  const since = isoDay(new Date(Date.now() - days * 864e5));
  const [{ data: snaps }, { data: revenue }] = await Promise.all([
    supabase.from("product_usage_snapshots").select("entity_id,day,captured_at,users").in("entity_id", entityIds).gte("day", since).order("day", { ascending: true }).limit(5000),
    withPaying
      ? supabase.from("product_revenue_snapshots").select("entity_id,day,subscriptions").in("entity_id", entityIds).order("day", { ascending: false }).limit(entityIds.length * 3)
      : Promise.resolve({ data: null }),
  ]);
  const target = isoDay(new Date(Date.now() - 30 * 864e5));
  for (const id of entityIds) {
    const rows = (snaps ?? []).filter((s) => s.entity_id === id) as { day: string; captured_at: string; users: UserCounts }[];
    const last = rows.at(-1);
    if (!last) continue;
    // retrato mais próximo de 30 dias atrás (o mais recente até essa data)
    const base = [...rows].reverse().find((r) => r.day <= target) ?? null;
    const rev = (revenue ?? []).find((r) => r.entity_id === id) as { subscriptions?: { active?: number } } | undefined;
    out.set(id, {
      entityId: id,
      day: last.day,
      capturedAt: last.captured_at,
      now: last.users,
      before: base?.users ?? null,
      beforeDay: base?.day ?? null,
      paying: rev?.subscriptions?.active ?? null,
      history: rows.map((r) => ({ day: r.day, total: r.users.total, active30d: r.users.active30d, active7d: r.users.active7d })),
    });
  }
  return out;
}

export const pctOf = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
