import { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { Language } from '../../types';
import {
  LOW_ATTENDANCE_THRESHOLD,
  type DailyTrendPoint,
  type SectionBreakdownPoint,
} from '../../utils/attendanceStore';

function getRateColor(rate: number, threshold = LOW_ATTENDANCE_THRESHOLD): string {
  if (rate < threshold) return '#DC2626'; // Crimson at-risk
  if (rate < 85) return '#D97706'; // Amber watch
  return '#059669'; // Emerald healthy
}

function useContainerWidth(ref: React.RefObject<HTMLDivElement | null>, fallback = 520): number {
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => update());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [ref]);

  return width;
}

/* ============================================================================
 * 1. REAL-TIME D3 ATTENDANCE TREND AREA & LINE CHART
 * ========================================================================== */
interface AttendanceTrendD3ChartProps {
  data: DailyTrendPoint[];
  selectedDate: string;
  threshold?: number;
  lang: Language;
  onSelectDate?: (isoDate: string) => void;
}

export function AttendanceTrendD3Chart({
  data,
  selectedDate,
  threshold = LOW_ATTENDANCE_THRESHOLD,
  lang,
  onSelectDate,
}: AttendanceTrendD3ChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useContainerWidth(containerRef, 580);
  const [hovered, setHovered] = useState<{
    point: DailyTrendPoint;
    x: number;
    y: number;
  } | null>(null);

  const height = 270;

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (data.length === 0) return;

    const margin = { top: 22, right: 20, bottom: 38, left: 44 };
    const innerW = Math.max(120, width - margin.left - margin.right);
    const innerH = Math.max(120, height - margin.top - margin.bottom);

    const defs = svg.append('defs');
    const grad = defs
      .append('linearGradient')
      .attr('id', 'att-trend-area-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    grad.append('stop').attr('offset', '0%').attr('stop-color', '#059669').attr('stop-opacity', 0.24);
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#059669').attr('stop-opacity', 0.02);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scalePoint<string>()
      .domain(data.map((d) => d.date))
      .range([0, innerW])
      .padding(0.3);

    const minVal = d3.min(data, (d) => d.attendanceRate) ?? 50;
    const yMin = Math.max(0, Math.min(50, Math.floor((minVal - 10) / 10) * 10));

    const yScale = d3.scaleLinear().domain([yMin, 100]).range([innerH, 0]).nice();

    // Subtle horizontal gridlines
    const yTicks = yScale.ticks(5);
    g.selectAll('.grid-line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', '#E2E8F0')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '2,3');

    // Low-attendance danger band (< 75%)
    const thresholdY = yScale(threshold);
    if (thresholdY < innerH) {
      g.append('rect')
        .attr('x', 0)
        .attr('y', thresholdY)
        .attr('width', innerW)
        .attr('height', Math.max(0, innerH - thresholdY))
        .attr('fill', '#FEF2F2')
        .attr('opacity', 0.55);
    }

    // Y Axis
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(5)
      .tickSize(0)
      .tickPadding(8)
      .tickFormat((d) => `${d}%`);
    const yAxisG = g.append('g').call(yAxis);
    yAxisG.select('.domain').remove();
    yAxisG
      .selectAll('text')
      .attr('fill', '#64748B')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');

    // X Axis (thin out ticks cleanly on narrow viewports)
    const maxLabels = Math.max(3, Math.floor(innerW / 68));
    const step = Math.max(1, Math.ceil(data.length / maxLabels));
    const tickDates = data
      .filter((_, idx) => idx % step === 0 || idx === data.length - 1)
      .map((d) => d.date);

    const dateLabelMap = new Map(data.map((d) => [d.date, d.label]));
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues(tickDates)
      .tickSize(0)
      .tickPadding(12)
      .tickFormat((iso) => dateLabelMap.get(iso) || iso);

    const xAxisG = g.append('g').attr('transform', `translate(0,${innerH})`).call(xAxis);
    xAxisG.select('.domain').attr('stroke', '#CBD5E1');
    xAxisG
      .selectAll('text')
      .attr('fill', '#64748B')
      .attr('font-size', '11px')
      .attr('font-weight', '600');

    // Area & Line paths
    const areaGen = d3
      .area<DailyTrendPoint>()
      .x((d) => xScale(d.date) ?? 0)
      .y0(innerH)
      .y1((d) => yScale(d.attendanceRate))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<DailyTrendPoint>()
      .x((d) => xScale(d.date) ?? 0)
      .y((d) => yScale(d.attendanceRate))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(data)
      .attr('fill', 'url(#att-trend-area-gradient)')
      .attr('d', areaGen);

    const linePath = g
      .append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#0F766E')
      .attr('stroke-width', 2.75)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round')
      .attr('d', lineGen);

    // Smooth entry stroke reveal when points update
    const totalLen = linePath.node()?.getTotalLength() || 0;
    if (totalLen > 0) {
      linePath
        .attr('stroke-dasharray', `${totalLen} ${totalLen}`)
        .attr('stroke-dashoffset', totalLen * 0.25)
        .transition()
        .duration(320)
        .ease(d3.easeCubicOut)
        .attr('stroke-dashoffset', 0)
        .on('end', () => {
          linePath.attr('stroke-dasharray', null);
        });
    }

    // 75% Threshold dashed reference line
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', thresholdY)
      .attr('y2', thresholdY)
      .attr('stroke', '#DC2626')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '6,4');

    g.append('text')
      .attr('x', innerW - 2)
      .attr('y', thresholdY - 6)
      .attr('text-anchor', 'end')
      .attr('fill', '#B91C1C')
      .attr('font-size', '10.5px')
      .attr('font-weight', '700')
      .text(
        lang === 'or' ? `${threshold}% ସର୍ବନିମ୍ନ ସୀମା` : `${threshold}% Min Threshold`
      );

    // Selected-date vertical highlight guide
    const selectedPoint = data.find((d) => d.date === selectedDate);
    if (selectedPoint) {
      const sx = xScale(selectedPoint.date) ?? 0;
      g.append('line')
        .attr('x1', sx)
        .attr('x2', sx)
        .attr('y1', 0)
        .attr('y2', innerH)
        .attr('stroke', '#0F172A')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3,3')
        .attr('opacity', 0.45);
    }

    // Data point nodes + large invisible hit targets for touch friendliness
    const nodesG = g.selectAll('.trend-node').data(data).enter().append('g').attr('class', 'trend-node');

    nodesG
      .append('circle')
      .attr('cx', (d) => xScale(d.date) ?? 0)
      .attr('cy', (d) => yScale(d.attendanceRate))
      .attr('r', (d) => (d.date === selectedDate ? 6.5 : 4.2))
      .attr('fill', (d) => getRateColor(d.attendanceRate, threshold))
      .attr('stroke', '#FFFFFF')
      .attr('stroke-width', (d) => (d.date === selectedDate ? 2.5 : 1.75));

    nodesG
      .append('circle')
      .attr('cx', (d) => xScale(d.date) ?? 0)
      .attr('cy', (d) => yScale(d.attendanceRate))
      .attr('r', 16)
      .attr('fill', 'transparent')
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, d) {
        const cx = (xScale(d.date) ?? 0) + margin.left;
        const cy = yScale(d.attendanceRate) + margin.top;
        setHovered({ point: d, x: cx, y: cy });
      })
      .on('mouseleave', () => setHovered(null))
      .on('click', (_event, d) => {
        const cx = (xScale(d.date) ?? 0) + margin.left;
        const cy = yScale(d.attendanceRate) + margin.top;
        setHovered({ point: d, x: cx, y: cy });
        onSelectDate?.(d.date);
      });
  }, [data, width, selectedDate, threshold, lang, onSelectDate]);

  if (data.length === 0) {
    return (
      <div
        ref={containerRef}
        className="h-[270px] flex items-center justify-center rounded-xl bg-slate-50 border border-dashed border-slate-300 text-sm text-slate-500 px-4 text-center"
      >
        {lang === 'or'
          ? 'ଏହି ଫିଲ୍ଟର୍ ପାଇଁ କୌଣସି ଉପସ୍ଥାନ ତଥ୍ୟ ନାହିଁ।'
          : 'No attendance records found for this date window and filter.'}
      </div>
    );
  }

  // Clamp tooltip inside container width
  const tooltipLeft = hovered
    ? Math.max(8, Math.min(width - 208, hovered.x - 100))
    : 0;
  const tooltipTop = hovered ? Math.max(4, hovered.y - 98) : 0;

  return (
    <div ref={containerRef} className="relative w-full select-none">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        role="img"
        aria-label={
          lang === 'or' ? 'ଦୈନିକ ଉପସ୍ଥାନ ଧାରା ଚାର୍ଟ' : 'Real-time daily attendance trend chart'
        }
        className="w-full h-auto overflow-visible"
      />

      {hovered && (
        <div
          style={{ left: `${tooltipLeft}px`, top: `${tooltipTop}px` }}
          className="pointer-events-none absolute z-20 w-[200px] rounded-xl border border-slate-200 bg-slate-950/95 px-3 py-2.5 text-white shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-1.5 mb-1.5">
            <span className="text-xs font-bold text-slate-200">{hovered.point.label}</span>
            <span
              className={`text-sm font-extrabold font-mono-tabular ${
                hovered.point.attendanceRate < threshold
                  ? 'text-rose-400'
                  : hovered.point.attendanceRate < 85
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }`}
            >
              {hovered.point.attendanceRate.toFixed(1)}%
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] font-mono-tabular text-slate-300">
            <span>
              {lang === 'or' ? 'ଉପସ୍ଥିତ' : 'Present'}: {hovered.point.presentCount}
            </span>
            <span>
              {lang === 'or' ? 'ବିଳମ୍ବ' : 'Late'}: {hovered.point.lateCount}
            </span>
            <span>
              {lang === 'or' ? 'ଅନୁପସ୍ଥିତ' : 'Absent'}: {hovered.point.absentCount}
            </span>
            <span>
              {lang === 'or' ? 'ଛୁଟି' : 'Excused'}: {hovered.point.excusedCount}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. D3 GRADE & SECTION BREAKDOWN HORIZONTAL BAR CHART
 * ========================================================================== */
interface AttendanceBreakdownD3ChartProps {
  data: SectionBreakdownPoint[];
  activeGrade: string;
  activeSection: string;
  threshold?: number;
  lang: Language;
  onSelectClass?: (grade: string, section: string) => void;
}

export function AttendanceBreakdownD3Chart({
  data,
  activeGrade,
  activeSection,
  threshold = LOW_ATTENDANCE_THRESHOLD,
  lang,
  onSelectClass,
}: AttendanceBreakdownD3ChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useContainerWidth(containerRef, 420);

  const rowHeight = 44;
  const height = Math.max(150, data.length * rowHeight + 48);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (data.length === 0) return;

    const margin = { top: 18, right: 56, bottom: 26, left: 122 };
    const innerW = Math.max(90, width - margin.left - margin.right);
    const innerH = Math.max(80, height - margin.top - margin.bottom);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3.scaleLinear().domain([0, 100]).range([0, innerW]);
    const yScale = d3
      .scaleBand<string>()
      .domain(data.map((d) => d.classId))
      .range([0, innerH])
      .padding(0.32);

    // Subtle track bars (100% background)
    g.selectAll('.bar-track')
      .data(data)
      .enter()
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.classId) ?? 0)
      .attr('width', innerW)
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', '#F1F5F9');

    // Filled value bars
    const bars = g
      .selectAll('.bar-fill')
      .data(data)
      .enter()
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.classId) ?? 0)
      .attr('width', 0)
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', (d) => getRateColor(d.attendanceRate, threshold))
      .attr('opacity', (d) => {
        if (activeGrade === 'ALL' && activeSection === 'ALL') return 0.92;
        const isMatch =
          (activeGrade === 'ALL' || d.grade === activeGrade) &&
          (activeSection === 'ALL' || d.section === activeSection);
        return isMatch ? 1 : 0.35;
      })
      .style('cursor', 'pointer')
      .on('click', (_e, d) => onSelectClass?.(d.grade, d.section));

    bars
      .transition()
      .duration(360)
      .ease(d3.easeCubicOut)
      .attr('width', (d) => Math.max(4, xScale(d.attendanceRate)));

    // 75% vertical reference line
    const tx = xScale(threshold);
    g.append('line')
      .attr('x1', tx)
      .attr('x2', tx)
      .attr('y1', -4)
      .attr('y2', innerH + 4)
      .attr('stroke', '#DC2626')
      .attr('stroke-width', 1.4)
      .attr('stroke-dasharray', '4,3');

    g.append('text')
      .attr('x', tx)
      .attr('y', innerH + 18)
      .attr('text-anchor', 'middle')
      .attr('fill', '#B91C1C')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .text(`${threshold}%`);

    // Left labels (Class · Sec)
    g.selectAll('.class-label')
      .data(data)
      .enter()
      .append('text')
      .attr('x', -10)
      .attr('y', (d) => (yScale(d.classId) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'end')
      .attr('fill', '#1E293B')
      .attr('font-size', '12px')
      .attr('font-weight', '700')
      .style('cursor', 'pointer')
      .text((d) => d.label)
      .on('click', (_e, d) => onSelectClass?.(d.grade, d.section));

    // Right percentage labels
    g.selectAll('.pct-label')
      .data(data)
      .enter()
      .append('text')
      .attr('x', innerW + 8)
      .attr('y', (d) => (yScale(d.classId) ?? 0) + yScale.bandwidth() / 2)
      .attr('dy', '0.35em')
      .attr('text-anchor', 'start')
      .attr('fill', (d) => getRateColor(d.attendanceRate, threshold))
      .attr('font-size', '12px')
      .attr('font-weight', '800')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .text((d) => `${d.attendanceRate.toFixed(1)}%`);
  }, [data, width, height, activeGrade, activeSection, threshold, onSelectClass]);

  if (data.length === 0) {
    return (
      <div
        ref={containerRef}
        className="h-[160px] flex items-center justify-center rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500"
      >
        {lang === 'or' ? 'ଶ୍ରେଣୀ ତଥ୍ୟ ଉପଲବ୍ଧ ନାହିଁ।' : 'No grade/section breakdown data available.'}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full select-none">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        role="img"
        aria-label={
          lang === 'or'
            ? 'ଶ୍ରେଣୀ ଓ ସେକ୍ସନ୍ ଉପସ୍ଥାନ ତୁଳନା'
            : 'Attendance comparison by grade and section'
        }
        className="w-full h-auto"
      />
    </div>
  );
}

/* ============================================================================
 * 3. D3 DAILY STATUS DONUT CHART (SELECTED DATE DISTRIBUTION)
 * ========================================================================== */
interface AttendanceStatusDonutD3ChartProps {
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  absentCount: number;
  attendanceRate: number;
  threshold?: number;
  lang: Language;
}

export function AttendanceStatusDonutD3Chart({
  presentCount,
  lateCount,
  excusedCount,
  absentCount,
  attendanceRate,
  threshold = LOW_ATTENDANCE_THRESHOLD,
  lang,
}: AttendanceStatusDonutD3ChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const size = 168;

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const total = presentCount + lateCount + excusedCount + absentCount;
    const radius = size / 2 - 8;
    const innerRadius = radius * 0.66;

    const g = svg.append('g').attr('transform', `translate(${size / 2},${size / 2})`);

    if (total === 0) {
      g.append('circle')
        .attr('r', (radius + innerRadius) / 2)
        .attr('fill', 'none')
        .attr('stroke', '#E2E8F0')
        .attr('stroke-width', radius - innerRadius);
    } else {
      const slices = [
        { key: 'present', value: presentCount, color: '#059669' },
        { key: 'late', value: lateCount, color: '#D97706' },
        { key: 'excused', value: excusedCount, color: '#2563EB' },
        { key: 'absent', value: absentCount, color: '#DC2626' },
      ].filter((s) => s.value > 0);

      const pie = d3
        .pie<{ key: string; value: number; color: string }>()
        .value((d) => d.value)
        .sort(null)
        .padAngle(0.03);

      const arc = d3
        .arc<d3.PieArcDatum<{ key: string; value: number; color: string }>>()
        .innerRadius(innerRadius)
        .outerRadius(radius)
        .cornerRadius(4);

      g.selectAll('path')
        .data(pie(slices))
        .enter()
        .append('path')
        .attr('d', arc)
        .attr('fill', (d) => d.data.color);
    }

    // Center KPI numeral
    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '-0.05em')
      .attr('fill', total === 0 ? '#94A3B8' : getRateColor(attendanceRate, threshold))
      .attr('font-size', '22px')
      .attr('font-weight', '800')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .text(total === 0 ? '--' : `${attendanceRate.toFixed(0)}%`);

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '1.4em')
      .attr('fill', '#64748B')
      .attr('font-size', '10.5px')
      .attr('font-weight', '600')
      .text(lang === 'or' ? 'ଉପସ୍ଥାନ' : 'Attended');
  }, [presentCount, lateCount, excusedCount, absentCount, attendanceRate, threshold, lang]);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-5">
      <svg
        ref={svgRef}
        width={size}
        height={size}
        role="img"
        aria-label={lang === 'or' ? 'ଦୈନିକ ଉପସ୍ଥାନ ବିଭାଜନ' : 'Daily attendance status distribution'}
        className="shrink-0"
      />
      <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 shrink-0" />
          <div>
            <p className="text-slate-500 font-medium">{lang === 'or' ? 'ଉପସ୍ଥିତ' : 'Present'}</p>
            <p className="text-sm font-bold text-slate-900 font-mono-tabular">{presentCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 shrink-0" />
          <div>
            <p className="text-slate-500 font-medium">{lang === 'or' ? 'ବିଳମ୍ବ' : 'Late'}</p>
            <p className="text-sm font-bold text-slate-900 font-mono-tabular">{lateCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 shrink-0" />
          <div>
            <p className="text-slate-500 font-medium">{lang === 'or' ? 'ଛୁଟି' : 'Excused'}</p>
            <p className="text-sm font-bold text-slate-900 font-mono-tabular">{excusedCount}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 shrink-0" />
          <div>
            <p className="text-slate-500 font-medium">{lang === 'or' ? 'ଅନୁପସ୍ଥିତ' : 'Absent'}</p>
            <p className="text-sm font-bold text-slate-900 font-mono-tabular">{absentCount}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
