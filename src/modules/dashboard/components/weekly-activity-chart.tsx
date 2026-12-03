"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { formatIsoWeekdayAndDay } from "@/platform/dates";

import type { WeeklyActivity } from "../service";
import { WEEKLY_ACTIVITY_KINDS } from "./home-labels";

const BAR_RADIUS: [number, number, number, number] = [4, 4, 0, 0];
const BAR_GAP_PIXELS = 2;
const Y_AXIS_WIDTH_PIXELS = 28;

type ChartRow = { day: string } & Record<string, number | string>;

const SERIES_ORDER: readonly unknown[] = Object.keys(WEEKLY_ACTIVITY_KINDS);

// 7.2: el detalle sigue el mismo orden fijo de las barras, no el alfabético.
function getSeriesPosition({ dataKey }: { dataKey?: unknown }): number {
  return SERIES_ORDER.indexOf(dataKey);
}

function buildChartRows({ windowDates, series }: WeeklyActivity): ChartRow[] {
  return windowDates.map((date, position) => {
    const row: ChartRow = { day: formatIsoWeekdayAndDay(date) };
    for (const { kind, dailyCounts } of series) {
      row[kind] = dailyCounts[position]?.count ?? 0;
    }
    return row;
  });
}

function buildChartConfig({ series }: WeeklyActivity): ChartConfig {
  return Object.fromEntries(
    series.map(({ kind }) => [
      kind,
      {
        label: WEEKLY_ACTIVITY_KINDS[kind].label,
        color: WEEKLY_ACTIVITY_KINDS[kind].chartColor,
      },
    ]),
  );
}

// RF-DAS-03: lo mismo que el gráfico, en una tabla para quien usa lector de pantalla.
function WeeklyActivityTable({
  activity,
  rows,
}: {
  activity: WeeklyActivity;
  rows: ChartRow[];
}) {
  return (
    <table className="sr-only">
      <caption>Registros de cada día de los últimos 7 días</caption>
      <thead>
        <tr>
          <th scope="col">Día</th>
          {activity.series.map(({ kind }) => (
            <th key={kind} scope="col">
              {WEEKLY_ACTIVITY_KINDS[kind].label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.day}>
            <th scope="row">{row.day}</th>
            {activity.series.map(({ kind }) => (
              <td key={kind}>{row[kind]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function WeeklyActivityChart({
  activity,
}: {
  activity: WeeklyActivity;
}) {
  const rows = buildChartRows(activity);
  return (
    <>
      <ChartContainer
        config={buildChartConfig(activity)}
        className="aspect-auto h-64 w-full"
        aria-hidden="true"
      >
        <BarChart data={rows} barGap={BAR_GAP_PIXELS}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={Y_AXIS_WIDTH_PIXELS}
          />
          <ChartTooltip
            content={<ChartTooltipContent />}
            itemSorter={getSeriesPosition}
          />
          <ChartLegend content={<ChartLegendContent />} itemSorter={null} />
          {activity.series.map(({ kind }) => (
            <Bar
              key={kind}
              dataKey={kind}
              fill={`var(--color-${kind})`}
              radius={BAR_RADIUS}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <WeeklyActivityTable activity={activity} rows={rows} />
    </>
  );
}
