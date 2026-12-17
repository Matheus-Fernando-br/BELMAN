import Link from "next/link";
import { pctOf, type ProductUsers } from "@/lib/studio/product-users";

const n = (v: number) => v.toLocaleString("pt-BR");
const dayBR = (d: string) => d.split("-").reverse().slice(0, 2).join("/");

function Growth({ now, before, beforeDay }: { now: number; before: number | null | undefined; beforeDay: string | null }) {
  if (before == null || !beforeDay) return <span className="st-delta">primeiro mês de histórico</span>;
  const diff = now - before;
  return (
    <span className="st-delta" data-tone={diff > 0 ? "up" : diff < 0 ? "down" : undefined}>
      {diff > 0 ? "▲ +" : diff < 0 ? "▼ " : ""}
      {n(diff)} desde {dayBR(beforeDay)}
    </span>
  );
}

/** Números de usuários de um app, em cartões (usado no Dashboard e na página do produto). */
export function UserKpis({ u, showPaying }: { u: ProductUsers; showPaying: boolean }) {
  const t = u.now.total;
  return (
    <dl className="st-kpis st-users-kpis">
      <div className="st-kpi">
        <dt>Total de usuários</dt>
        <dd>{n(t)}</dd>
        <Growth now={t} before={u.before?.total} beforeDay={u.beforeDay} />
      </div>
      <div className="st-kpi">
        <dt>Ativos nos últimos 30 dias</dt>
        <dd>{n(u.now.active30d)}</dd>
        <span className="st-delta">{pctOf(u.now.active30d, t)}% do total</span>
      </div>
      <div className="st-kpi">
        <dt>Ativos nos últimos 7 dias</dt>
        <dd>{n(u.now.active7d)}</dd>
        <span className="st-delta">{pctOf(u.now.active7d, t)}% do total</span>
      </div>
      <div className="st-kpi">
        <dt>Novos neste mês</dt>
        <dd>{n(u.now.newInPeriod)}</dd>
        <span className="st-delta">cadastros desde o dia 1º</span>
      </div>
      <div className="st-kpi">
        <dt>E-mail verificado</dt>
        <dd>{n(u.now.verified)}</dd>
        <span className="st-delta">{pctOf(u.now.verified, t)}% do total</span>
      </div>
      {showPaying && u.paying != null && (
        <div className="st-kpi">
          <dt>Pagantes</dt>
          <dd>{n(u.paying)}</dd>
          <span className="st-delta">{t ? `${((u.paying / t) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% dos usuários` : "—"}</span>
        </div>
      )}
    </dl>
  );
}

/** Cartão do Dashboard: um bloco por app integrado. */
export function ProductUsersCard({ items, showPaying }: { items: { slug: string; name: string; color: string; users: ProductUsers }[]; showPaying: boolean }) {
  if (!items.length) return null;
  return (
    <section className="st-card st-users" aria-label="Usuários dos apps">
      <div className="st-card-head">
        <h2>Usuários dos apps</h2>
        <span>atualizado todo dia às 6h</span>
      </div>
      {items.map((p) => (
        <div key={p.slug} className="st-users-row">
          <div className="st-users-name">
            <span className="st-dot" style={{ background: p.color }} aria-hidden="true" />
            <strong>{p.name}</strong>
            <small className="st-hint">retrato de {dayBR(p.users.day)}</small>
            <Link href={`/studio/produtos/${p.slug}#usuarios`} className="st-users-link">
              Ver detalhes →
            </Link>
          </div>
          <UserKpis u={p.users} showPaying={showPaying} />
        </div>
      ))}
    </section>
  );
}

export const usersChartData = (u: ProductUsers) => {
  // um ponto por semana (mais o último dia) para o gráfico ficar legível
  const pts = u.history.filter((_, i, a) => (a.length - 1 - i) % 7 === 0);
  return {
    labels: pts.map((p) => dayBR(p.day)),
    total: pts.map((p) => p.total),
    active30d: pts.map((p) => p.active30d),
    active7d: pts.map((p) => p.active7d),
  };
};
