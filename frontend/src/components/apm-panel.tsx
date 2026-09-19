// apm-panel.tsx — APM (Slice 1): saúde + throughput + fontes + mais-chamados +
// gaps + pulso. Auto-contido (useQuery + fetch relativo). Gráficos = SVG inline,
// cores dos tokens do cockpit (hsl(var(--blue/ok/warn/danger))) → theme-aware.
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface Health { id: string; label: string; online: boolean; detail: string }
interface Op { key: string; count: number; errors: number }
interface Pulse { repo: string; path: string; op: string; source: string; status: string; ts: string }
interface Bucket { count: number; errors: number }
interface ApmData {
  health: Health[];
  ops: Op[];
  gaps: { key: string; errors: number }[];
  pulse: Pulse[];
  timeline: Bucket[];
  bucket_s: number;
  status_split: { ok: number; error: number };
  totals: { events: number; sources: Record<string, number> };
  note: string;
  ts: string;
}

const SHADES = [0.9, 0.62, 0.42, 0.28, 0.18];
const timeShort = (ts: string) => {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString();
};

/** Coluna temporal: eventos por bucket (ok azul + erro vermelho empilhado). */
function Throughput({ data, bucketS }: { data: Bucket[]; bucketS: number }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const n = Math.max(1, data.length);
  const gap = 1, W = 100, H = 34;
  const bw = (W - gap * (n - 1)) / n;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="46" preserveAspectRatio="none"
         role="img" aria-label="throughput de eventos ao vivo">
      {data.map((d, i) => {
        const x = i * (bw + gap);
        const h = (d.count / max) * H;
        const eh = (d.errors / max) * H;
        return (
          <g key={i}>
            <title>{`${(n - i) * bucketS}s atrás · ${d.count} eventos${d.errors ? ` · ${d.errors} erro` : ""}`}</title>
            {h > 0 && <rect x={x} y={H - h} width={bw} height={h} fill="hsl(var(--blue) / 0.85)" />}
            {eh > 0 && <rect x={x} y={H - eh} width={bw} height={eh} fill="hsl(var(--danger))" />}
          </g>
        );
      })}
    </svg>
  );
}

/** Barra 100% empilhada por fonte (ramp de azul, ordem fixa) + legenda. */
function Sources({ sources }: { sources: Record<string, number> }) {
  const entries = Object.entries(sources).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0) || 1;
  const shade = (i: number) => `hsl(var(--blue) / ${SHADES[Math.min(i, SHADES.length - 1)]})`;
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-secondary/40">
        {entries.map(([k, v], i) => (
          <div key={k} title={`${k}: ${v} (${Math.round((v / total) * 100)}%)`}
               style={{ width: `${(v / total) * 100}%`, background: shade(i), marginLeft: i ? "2px" : 0 }} />
        ))}
      </div>
      <div className="mt-2 space-y-0.5">
        {entries.length === 0 && <div className="text-[11px] text-muted-foreground/50">sem atividade</div>}
        {entries.map(([k, v], i) => (
          <div key={k} className="flex items-center gap-1.5 text-[11px]">
            <span className="size-2 shrink-0 rounded-sm" style={{ background: shade(i) }} />
            <span className="truncate text-muted-foreground">{k}</span>
            <span className="ml-auto tabular-nums text-muted-foreground/70">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Donut de saúde: fração de peças no ar (arco verde sobre trilho vermelho). */
function HealthDonut({ online, total, errRate }: { online: number; total: number; errRate: number }) {
  const pct = total ? online / total : 0;
  const R = 15.9, C = 2 * Math.PI * R;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 40 40" width="66" height="66" role="img" aria-label={`${online} de ${total} peças no ar`}>
        <circle cx="20" cy="20" r={R} fill="none" stroke="hsl(var(--danger) / 0.22)" strokeWidth="5" />
        <circle cx="20" cy="20" r={R} fill="none" stroke="hsl(var(--ok))" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={`${pct * C} ${C}`} transform="rotate(-90 20 20)" />
        <text x="20" y="20" textAnchor="middle" dominantBaseline="central"
              style={{ fill: "hsl(var(--foreground))", fontSize: "9px", fontWeight: 600 }}>{online}/{total}</text>
      </svg>
      <div className="text-xs">
        <div className={cn(online === total ? "text-ok" : "text-warn")}>
          {online === total ? "tudo no ar" : `${total - online} fora`}
        </div>
        <div className="text-[11px] text-muted-foreground/60">{errRate > 0 ? `${errRate}% erro` : "sem erros"}</div>
      </div>
    </div>
  );
}

function MiniCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border/60 bg-secondary/20 p-2.5">
      <div className="mb-2 text-[10px] uppercase tracking-wide text-muted-foreground/60">{title}</div>
      {children}
    </div>
  );
}

export function ApmPanel() {
  const q = useQuery<ApmData>({
    queryKey: ["apm"],
    queryFn: async () => {
      const r = await fetch("/api/apm");
      if (!r.ok) throw new Error(`apm ${r.status}`);
      return r.json() as Promise<ApmData>;
    },
    refetchInterval: 2500,
  });

  const d = q.data;
  const maxCount = Math.max(1, ...(d?.ops ?? []).map((o) => o.count));
  const online = (d?.health ?? []).filter((h) => h.online).length;
  const total = (d?.health ?? []).length;
  const ss = d?.status_split ?? { ok: 0, error: 0 };
  const errRate = ss.ok + ss.error > 0 ? Math.round((ss.error / (ss.ok + ss.error)) * 100) : 0;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          Saúde &amp; APM
          <span className="text-[11px] font-normal text-muted-foreground/60">
            {d ? `${d.totals.events} eventos` : q.isLoading ? "carregando…" : "—"}
          </span>
        </CardTitle>
        <span className={cn("size-2 rounded-full", q.isFetching ? "bg-ok animate-pulse" : "bg-muted-foreground/30")} />
      </CardHeader>

      <CardContent className="space-y-5">
        {/* PEÇAS — online/offline */}
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
          {(d?.health ?? []).map((h) => (
            <div key={h.id} className="flex items-center gap-2 rounded-lg border border-border/60 bg-secondary/40 px-2.5 py-1.5">
              <span className={cn("size-2 shrink-0 rounded-full", h.online ? "bg-ok" : "bg-danger")} />
              <span className="truncate text-sm">{h.label}</span>
              <span className="ml-auto truncate text-[11px] text-muted-foreground/60" title={h.detail}>{h.detail}</span>
            </div>
          ))}
        </div>

        {/* GRÁFICOS — throughput · fontes · donut de saúde */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <MiniCard title={`Throughput (${d?.bucket_s ?? 10}s/barra, 5 min)`}>
            <Throughput data={d?.timeline ?? []} bucketS={d?.bucket_s ?? 10} />
          </MiniCard>
          <MiniCard title="Atividade por fonte">
            <Sources sources={d?.totals.sources ?? {}} />
          </MiniCard>
          <MiniCard title="Saúde do sistema">
            <HealthDonut online={online} total={total} errRate={errRate} />
          </MiniCard>
        </div>

        {/* MAIS CHAMADOS */}
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground/60">Mais chamados</div>
          <div className="space-y-1">
            {(d?.ops ?? []).length === 0 && <div className="text-xs text-muted-foreground/50">sem atividade ainda</div>}
            {(d?.ops ?? []).map((o) => (
              <div key={o.key} className="flex items-center gap-2">
                <div className="relative h-5 flex-1 overflow-hidden rounded bg-secondary/40">
                  <div className="absolute inset-y-0 left-0 rounded" style={{ width: `${(o.count / maxCount) * 100}%`, background: "hsl(var(--blue) / 0.28)" }} />
                  <span className="absolute inset-0 flex items-center truncate px-2 text-[11px]">{o.key}</span>
                </div>
                <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{o.count}</span>
                {o.errors > 0 && <span className="shrink-0 rounded bg-danger/15 px-1 text-[10px] text-danger">{o.errors} err</span>}
              </div>
            ))}
          </div>
        </div>

        {/* GAPS */}
        {(d?.gaps ?? []).length > 0 && (
          <div>
            <div className="mb-2 text-[11px] uppercase tracking-wide text-warn">Gaps (erros)</div>
            <div className="space-y-1">
              {d!.gaps.map((g) => (
                <div key={g.key} className="flex items-center gap-2 text-xs">
                  <span className="size-1.5 rounded-full bg-danger" />
                  <span className="truncate">{g.key}</span>
                  <span className="ml-auto text-danger">{g.errors}×</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PULSO */}
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wide text-muted-foreground/60">Pulso (últimos eventos)</div>
          <div className="max-h-40 space-y-0.5 overflow-y-auto">
            {(d?.pulse ?? []).map((p, i) => (
              <div key={i} className="flex items-center gap-2 text-[11px]">
                <span className={cn("size-1.5 shrink-0 rounded-full", p.status === "error" ? "bg-danger" : "bg-ok/70")} />
                <span className="shrink-0 text-muted-foreground/50">{timeShort(p.ts)}</span>
                <span className="shrink-0 rounded bg-secondary/60 px-1 text-muted-foreground">{p.source}</span>
                <span className="truncate text-muted-foreground/80" title={p.path}>{p.op} · {p.path}</span>
              </div>
            ))}
          </div>
        </div>

        {d?.note && <p className="border-t border-border/60 pt-2 text-[10px] leading-relaxed text-muted-foreground/50">{d.note}</p>}
      </CardContent>
    </Card>
  );
}
