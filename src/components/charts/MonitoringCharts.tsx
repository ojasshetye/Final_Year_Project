import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import type { PatternCount, TrendPoint } from '../../utils/analytics';
import { formatChartDay } from '../../utils/formatters';
import { EmptyState } from '../ui/Primitives';

const CHART_THEMES = {
  dark: {
    axis: '#9BB0CF',
    grid: '#2B3E63',
    tooltipBg: '#1F2F4F',
    tooltipBorder: '#354D78',
    tooltipText: '#F8FAFC',
    tooltipShadow: '0 12px 28px rgba(2, 6, 20, 0.55)',
    legend: '#D6E1F0',
    cursor: '#38BDF8',
    direct: '#38BDF8',
    vehicle: '#FBBF24',
    total: '#2DD4BF',
    pieStroke: '#1B2844',
  },
  light: {
    axis: '#566B87',
    grid: '#DCE6F2',
    tooltipBg: '#FFFFFF',
    tooltipBorder: '#D4E0EE',
    tooltipText: '#0F1D33',
    tooltipShadow: '0 10px 24px rgba(15, 29, 51, 0.14)',
    legend: '#2B3F5C',
    cursor: '#0284C7',
    direct: '#0284C7',
    vehicle: '#D97706',
    total: '#0D9488',
    pieStroke: '#FFFFFF',
  },
} as const;

export function DailyTrendChart({ data, rangeLabel }: { data: TrendPoint[]; rangeLabel: string }) {
  const { theme } = useTheme();
  const pal = CHART_THEMES[theme];
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: pal.tooltipBg,
    border: `1px solid ${pal.tooltipBorder}`,
    borderRadius: 10,
    color: pal.tooltipText,
    boxShadow: pal.tooltipShadow,
    fontSize: 12,
    padding: '8px 12px',
  };

  if (!data.some((d) => d.total > 0)) {
    return (
      <EmptyState
        title="No incidents in this period"
        description={`No suspected dumping events were recorded for ${rangeLabel.toLowerCase()}.`}
      />
    );
  }

  const chartData = data.map((d) => ({ ...d, label: formatChartDay(d.day) }));

  return (
    <div className="h-[280px] w-full px-2 py-4">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: -18 }}>
          <defs>
            <linearGradient id="cwTotalGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={pal.total} stopOpacity={0.28} />
              <stop offset="95%" stopColor={pal.total} stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="cwDirectGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={pal.direct} stopOpacity={0.24} />
              <stop offset="95%" stopColor={pal.direct} stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="cwVehicleGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={pal.vehicle} stopOpacity={0.22} />
              <stop offset="95%" stopColor={pal.vehicle} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={pal.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            stroke={pal.axis}
            tick={{ fill: pal.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: pal.grid }}
            interval="preserveStartEnd"
            minTickGap={16}
          />
          <YAxis
            allowDecimals={false}
            stroke={pal.axis}
            tick={{ fill: pal.axis, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={{ color: pal.legend, marginBottom: 4, fontWeight: 600 }}
            cursor={{ stroke: pal.cursor, strokeWidth: 1 }}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: pal.legend, paddingTop: 8 }} iconType="circle" iconSize={8} />
          <Area
            type="monotone"
            dataKey="total"
            name="Total incidents"
            stroke={pal.total}
            strokeWidth={2.2}
            fill="url(#cwTotalGrad)"
            dot={{ r: 2.5, fill: pal.total, strokeWidth: 0 }}
            activeDot={{ r: 4.5 }}
          />
          <Area
            type="monotone"
            dataKey="directDumping"
            name="Direct dumping"
            stroke={pal.direct}
            strokeWidth={1.8}
            fill="url(#cwDirectGrad)"
            dot={false}
          />
          <Area
            type="monotone"
            dataKey="vehicleDumping"
            name="Vehicle dumping"
            stroke={pal.vehicle}
            strokeWidth={1.8}
            fill="url(#cwVehicleGrad)"
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PatternPieChart({ data }: { data: PatternCount[] }) {
  const { theme } = useTheme();
  const pal = CHART_THEMES[theme];
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: pal.tooltipBg,
    border: `1px solid ${pal.tooltipBorder}`,
    borderRadius: 10,
    color: pal.tooltipText,
    boxShadow: pal.tooltipShadow,
    fontSize: 12,
    padding: '8px 12px',
  };
  const total = data.reduce((s, d) => s + d.value, 0);

  if (total === 0) {
    return (
      <EmptyState
        title="No pattern data"
        description="Detection types will be summarised here once incidents are recorded."
      />
    );
  }

  return (
    <div className="relative h-[280px] w-full px-2 py-4">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="label"
            innerRadius="58%"
            outerRadius="80%"
            paddingAngle={3}
            stroke={pal.pieStroke}
            strokeWidth={2}
          >
            {data.map((d) => (
              <Cell key={d.pattern} fill={d.pattern === 'person_direct' ? pal.direct : pal.vehicle} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} formatter={(val, name) => [`${val} incidents`, String(name)]} />
          <Legend
            verticalAlign="bottom"
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, color: pal.legend, paddingTop: 8 }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-10">
        <span className="text-metric tnum text-content">{total}</span>
        <span className="text-meta text-content-muted">incidents</span>
      </div>
    </div>
  );
}
