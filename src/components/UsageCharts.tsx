export type UsageDayPoint = {
  date: string;
  mistral: number;
  gemini: number;
  groq: number;
  total: number;
  calls: number;
};

const COLORS = {
  mistral: "#1a433a",
  gemini: "#e85d04",
  groq: "#2a9d8f",
  total: "#264653",
} as const;

type ProviderKey = "mistral" | "gemini" | "groq";

export function UsageLineChart({
  series,
  metric = "total",
}: {
  series: UsageDayPoint[];
  metric?: "total" | ProviderKey;
}) {
  const width = 640;
  const height = 220;
  const pad = { top: 16, right: 12, bottom: 28, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const values = series.map((p) =>
    metric === "total" ? p.total : p[metric],
  );
  const max = Math.max(1, ...values);

  const points = series.map((p, i) => {
    const x =
      pad.left +
      (series.length <= 1 ? innerW / 2 : (i / (series.length - 1)) * innerW);
    const v = metric === "total" ? p.total : p[metric];
    const y = pad.top + innerH - (v / max) * innerH;
    return { x, y, v, date: p.date };
  });

  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  const area =
    points.length > 0
      ? `${line} L${points[points.length - 1]!.x.toFixed(1)},${(
          pad.top + innerH
        ).toFixed(1)} L${points[0]!.x.toFixed(1)},${(pad.top + innerH).toFixed(
          1,
        )} Z`
      : "";

  const stroke =
    metric === "total" ? COLORS.total : COLORS[metric];

  const labelEvery = Math.max(1, Math.ceil(series.length / 6));

  return (
    <svg
      className="usage-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Courbe de consommation de tokens"
    >
      {/* grille */}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = pad.top + innerH * (1 - t);
        return (
          <g key={t}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y}
              y2={y}
              stroke="rgba(26,67,58,0.12)"
              strokeWidth="1"
            />
            <text
              x={pad.left - 6}
              y={y + 3}
              textAnchor="end"
              fontSize="10"
              fill="#5c6b66"
            >
              {Math.round(max * t).toLocaleString("fr-FR")}
            </text>
          </g>
        );
      })}
      {area && (
        <path d={area} fill={stroke} opacity="0.12" />
      )}
      {line && (
        <path
          d={line}
          fill="none"
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {points.map((p, i) =>
        i % labelEvery === 0 || i === points.length - 1 ? (
          <text
            key={p.date}
            x={p.x}
            y={height - 8}
            textAnchor="middle"
            fontSize="9"
            fill="#5c6b66"
          >
            {p.date.slice(5)}
          </text>
        ) : null,
      )}
    </svg>
  );
}

export function UsageStackedBars({ series }: { series: UsageDayPoint[] }) {
  const width = 640;
  const height = 180;
  const pad = { top: 12, right: 12, bottom: 28, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...series.map((p) => p.total));
  const gap = 2;
  const barW =
    series.length === 0
      ? 0
      : Math.max(2, innerW / series.length - gap);
  const labelEvery = Math.max(1, Math.ceil(series.length / 6));

  return (
    <svg
      className="usage-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Barres journalières par fournisseur"
    >
      {series.map((p, i) => {
        const x = pad.left + i * (barW + gap);
        const hM = (p.mistral / max) * innerH;
        const hG = (p.gemini / max) * innerH;
        const hQ = (p.groq / max) * innerH;
        let y = pad.top + innerH;
        const parts: { h: number; color: string; key: string }[] = [
          { h: hM, color: COLORS.mistral, key: "m" },
          { h: hG, color: COLORS.gemini, key: "g" },
          { h: hQ, color: COLORS.groq, key: "q" },
        ];
        return (
          <g key={p.date}>
            {parts.map((part) => {
              y -= part.h;
              if (part.h < 0.5) return null;
              return (
                <rect
                  key={part.key}
                  x={x}
                  y={y}
                  width={barW}
                  height={part.h}
                  fill={part.color}
                  rx="1"
                />
              );
            })}
            {(i % labelEvery === 0 || i === series.length - 1) && (
              <text
                x={x + barW / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="9"
                fill="#5c6b66"
              >
                {p.date.slice(5)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function UsageProviderBars({
  byProvider,
}: {
  byProvider: {
    provider: string;
    totalTokens: number;
    calls: number;
  }[];
}) {
  const providers: ProviderKey[] = ["mistral", "gemini", "groq"];
  const max = Math.max(
    1,
    ...providers.map(
      (p) => byProvider.find((x) => x.provider === p)?.totalTokens ?? 0,
    ),
  );

  return (
    <div className="usage-provider-bars">
      {providers.map((p) => {
        const row = byProvider.find((x) => x.provider === p);
        const tokens = row?.totalTokens ?? 0;
        const pct = Math.round((tokens / max) * 100);
        return (
          <div key={p} className="usage-provider-row">
            <div className="usage-provider-label">
              <span
                className="usage-dot"
                style={{ background: COLORS[p] }}
              />
              {p}
            </div>
            <div className="usage-provider-track">
              <div
                className="usage-provider-fill"
                style={{
                  width: `${pct}%`,
                  background: COLORS[p],
                }}
              />
            </div>
            <div className="usage-provider-val">
              {tokens.toLocaleString("fr-FR")}
              <small> · {(row?.calls ?? 0).toLocaleString("fr-FR")} appels</small>
            </div>
          </div>
        );
      })}
    </div>
  );
}
