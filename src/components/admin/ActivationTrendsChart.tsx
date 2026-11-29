import React from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailyTrendPoint } from '../../types';

import { ADMIN_UI } from './constants';

interface ActivationTrendsChartProps {
  dailyTrends: DailyTrendPoint[];
  customersCount: number;
  trendDays: 7 | 14 | 30;
  trendMetricMode: 'COMBINED' | 'DAILY';
  onTrendDaysChange: (days: 7 | 14 | 30) => void;
  onTrendMetricModeChange: (mode: 'COMBINED' | 'DAILY') => void;
}

export const ActivationTrendsChart: React.FC<ActivationTrendsChartProps> = ({
  dailyTrends,
  customersCount,
  trendDays,
  trendMetricMode,
  onTrendDaysChange,
  onTrendMetricModeChange,
}) => {
  const chartData = dailyTrends.slice(-trendDays);
  const windowActivations = chartData.reduce((sum, d) => sum + d.dailyActivations, 0);
  const windowNewUsers = chartData.reduce((sum, d) => sum + d.newActiveUsers, 0);
  const latestActiveUsers =
    chartData.length > 0 ? chartData[chartData.length - 1].cumulativeActiveUsers : customersCount;

  return (
    <section className={`${ADMIN_UI.card} p-6 space-y-5`}>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className={ADMIN_UI.sectionTitle}>
            License Activation Trends & Active User Growth
          </h2>
          <p className={`${ADMIN_UI.sectionDesc} tabular-nums`}>
            {windowActivations} workstation activations in last {trendDays}d · {latestActiveUsers} total active users (+{windowNewUsers} new)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={ADMIN_UI.subTabTrack}>
            <button
              type="button"
              onClick={() => onTrendMetricModeChange('COMBINED')}
              className={ADMIN_UI.subTabBtn(trendMetricMode === 'COMBINED')}
            >
              Activations + Growth
            </button>
            <button
              type="button"
              onClick={() => onTrendMetricModeChange('DAILY')}
              className={ADMIN_UI.subTabBtn(trendMetricMode === 'DAILY')}
            >
              Daily New
            </button>
          </div>

          <div className={ADMIN_UI.subTabTrack}>
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => onTrendDaysChange(days)}
                className={`${ADMIN_UI.subTabBtn(trendDays === days)} font-mono`}
              >
                {days}D
              </button>
            ))}
          </div>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="h-[240px] flex items-center justify-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
          No activation or user registration timestamps recorded yet.
        </div>
      ) : (
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
                minTickGap={18}
              />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                width={34}
              />
              {trendMetricMode === 'COMBINED' && (
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={34}
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
                }}
                labelStyle={{ fontWeight: 600, color: '#0F172A', marginBottom: '4px' }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="dailyActivations"
                name="Daily License Activations"
                stroke="#1E40AF"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#1E40AF', strokeWidth: 0 }}
                activeDot={{ r: 4.5 }}
              />
              {trendMetricMode === 'COMBINED' ? (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cumulativeActiveUsers"
                  name="Active Users (Cumulative)"
                  stroke="#16A34A"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: '#16A34A', strokeWidth: 0 }}
                  activeDot={{ r: 4.5 }}
                />
              ) : (
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="newActiveUsers"
                  name="New Active Users"
                  stroke="#16A34A"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: '#16A34A', strokeWidth: 0 }}
                  activeDot={{ r: 4.5 }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
