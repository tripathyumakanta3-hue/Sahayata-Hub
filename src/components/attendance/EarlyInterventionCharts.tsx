import { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { Language } from '../../types';
import type {
  ClassTopicLearningGap,
  RiskTier,
  UnifiedStudentRiskProfile,
} from '../../utils/earlyInterventionEngine';

const TIER_COLORS: Record<RiskTier, string> = {
  CRITICAL: '#DC2626',
  HIGH: '#EA580C',
  WATCH: '#D97706',
  ON_TRACK: '#059669',
};

function useChartWidth(ref: React.RefObject<HTMLDivElement | null>, fallback = 520): number {
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    sync();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [ref]);
  return width;
}

/* ============================================================================
 * 1. D3 ATTENDANCE VS. ACADEMIC SCORE 4-QUADRANT RISK MATRIX
 * ========================================================================== */
interface RiskQuadrantD3ChartProps {
  profiles: UnifiedStudentRiskProfile[];
  lang: Language;
  onSelectStudent: (profile: UnifiedStudentRiskProfile) => void;
}

export function RiskQuadrantD3Chart({
  profiles,
  lang,
  onSelectStudent,
}: RiskQuadrantD3ChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useChartWidth(containerRef, 560);
  const [hovered, setHovered] = useState<{
    profile: UnifiedStudentRiskProfile;
    x: number;
    y: number;
  } | null>(null);

  const height = 276;
  const isOr = lang === 'or';

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const margin = { top: 20, right: 20, bottom: 42, left: 46 };
    const innerW = Math.max(160, width - margin.left - margin.right);
    const innerH = Math.max(140, height - margin.top - margin.bottom);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3.scaleLinear().domain([0, 100]).range([0, innerW]);
    const yScale = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

    const xThresh = xScale(75);
    const yThresh = yScale(50);

    // Quadrant shaded zones
    // Bottom-Left: Critical Intervention Zone (<75% Attendance AND <50% Score)
    g.append('rect')
      .attr('x', 0)
      .attr('y', yThresh)
      .attr('width', xThresh)
      .attr('height', Math.max(0, innerH - yThresh))
      .attr('fill', '#FEF2F2')
      .attr('opacity', 0.85);

    // Top-Right: On-Track Zone (>=75% Attendance AND >=50% Score)
    g.append('rect')
      .attr('x', xThresh)
      .attr('y', 0)
      .attr('width', Math.max(0, innerW - xThresh))
      .attr('height', yThresh)
      .attr('fill', '#ECFDF5')
      .attr('opacity', 0.55);

    // Gridlines
    [25, 50, 75, 100].forEach((tick) => {
      g.append('line')
        .attr('x1', 0)
        .attr('x2', innerW)
        .attr('y1', yScale(tick))
        .attr('y2', yScale(tick))
        .attr('stroke', '#E2E8F0')
        .attr('stroke-dasharray', '2,3');
      g.append('line')
        .attr('x1', xScale(tick))
        .attr('x2', xScale(tick))
        .attr('y1', 0)
        .attr('y2', innerH)
        .attr('stroke', '#E2E8F0')
        .attr('stroke-dasharray', '2,3');
    });

    // Threshold lines
    g.append('line')
      .attr('x1', xThresh)
      .attr('x2', xThresh)
      .attr('y1', 0)
      .attr('y2', innerH)
      .attr('stroke', '#DC2626')
      .attr('stroke-width', 1.4)
      .attr('stroke-dasharray', '5,4');

    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', yThresh)
      .attr('y2', yThresh)
      .attr('stroke', '#EA580C')
      .attr('stroke-width', 1.4)
      .attr('stroke-dasharray', '5,4');

    // Quadrant Corner Labels
    g.append('text')
      .attr('x', 8)
      .attr('y', innerH - 8)
      .attr('fill', '#B91C1C')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .text(isOr ? 'ଉଚ୍ଚ ବିପଦ କ୍ଷେତ୍ର' : 'HIGH RISK ZONE');

    g.append('text')
      .attr('x', innerW - 6)
      .attr('y', 14)
      .attr('text-anchor', 'end')
      .attr('fill', '#047857')
      .attr('font-size', '10px')
      .attr('font-weight', '700')
      .text(isOr ? 'ସୁରକ୍ଷିତ ପ୍ରଗତି' : 'ON TRACK');

    // Axes
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues([0, 25, 50, 75, 100])
      .tickFormat((d) => `${d}%`);
    const yAxis = d3
      .axisLeft(yScale)
      .tickValues([0, 25, 50, 75, 100])
      .tickFormat((d) => `${d}%`);

    g.append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(xAxis)
      .selectAll('text')
      .attr('fill', '#475569')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, monospace');

    g.append('g')
      .call(yAxis)
      .selectAll('text')
      .attr('fill', '#475569')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, monospace');

    // Axis titles
    svg
      .append('text')
      .attr('x', margin.left + innerW / 2)
      .attr('y', height - 6)
      .attr('text-anchor', 'middle')
      .attr('fill', '#475569')
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .text(isOr ? 'ଉପସ୍ଥାନ ହାର (%)' : 'Attendance Rate (%) · 75% Threshold');

    svg
      .append('text')
      .attr('transform', `translate(13,${margin.top + innerH / 2}) rotate(-90)`)
      .attr('text-anchor', 'middle')
      .attr('fill', '#475569')
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .text(isOr ? 'ପରୀକ୍ଷା ହାରାହାରି (%)' : 'Academic Avg (%)');

    // Plot each student (students missing score default to 65 visual baseline with ring outline)
    const plotted = profiles.map((p, idx) => {
      const att = p.attendancePercent ?? 80;
      const acad = p.academicAveragePercent ?? (p.homeworkCompletionPercent ?? 70);
      // Tiny deterministic jitter so identical coordinates stay clickable
      const jx = ((idx % 5) - 2) * 0.7;
      const jy = ((Math.floor(idx / 5) % 5) - 2) * 0.7;
      return {
        profile: p,
        cx: xScale(Math.max(2, Math.min(98, att + jx))),
        cy: yScale(Math.max(3, Math.min(97, acad + jy))),
        r: p.riskTier === 'CRITICAL' ? 7.5 : p.riskTier === 'HIGH' ? 6.5 : 5.5,
      };
    });

    g.selectAll('circle.student-dot')
      .data(plotted)
      .enter()
      .append('circle')
      .attr('class', 'student-dot')
      .attr('cx', (d) => d.cx)
      .attr('cy', (d) => d.cy)
      .attr('r', (d) => d.r)
      .attr('fill', (d) => TIER_COLORS[d.profile.riskTier])
      .attr('fill-opacity', 0.85)
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 1.8)
      .style('cursor', 'pointer')
      .on('mouseenter', function (_event, d) {
        d3.select(this).attr('r', d.r + 2.5).attr('stroke', '#0F172A');
        setHovered({
          profile: d.profile,
          x: margin.left + d.cx,
          y: margin.top + d.cy,
        });
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this).attr('r', d.r).attr('stroke', '#ffffff');
        setHovered(null);
      })
      .on('click', (_event, d) => {
        onSelectStudent(d.profile);
      });
  }, [profiles, width, isOr, onSelectStudent]);

  return (
    <div ref={containerRef} className="relative w-full">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Attendance versus Academic Performance Risk Matrix"
      />
      {hovered && (
        <div
          className="pointer-events-none absolute z-20 rounded-xl border border-slate-200 bg-slate-950 text-white px-3 py-2 text-xs shadow-lg max-w-[220px]"
          style={{
            left: Math.min(Math.max(8, hovered.x - 95), Math.max(8, width - 228)),
            top: Math.max(8, hovered.y - 78),
          }}
        >
          <p className="font-bold truncate">{hovered.profile.studentName}</p>
          <p className="text-slate-300 text-[11px]">
            {hovered.profile.classLabel} · Roll {hovered.profile.rollNumber}
          </p>
          <p className="font-mono-tabular mt-1 text-[11px] text-emerald-300">
            Att:{' '}
            {hovered.profile.attendancePercent !== null
              ? `${hovered.profile.attendancePercent.toFixed(0)}%`
              : '--'}{' '}
            · Score:{' '}
            {hovered.profile.academicAveragePercent !== null
              ? `${hovered.profile.academicAveragePercent.toFixed(0)}%`
              : '--'}{' '}
            · Risk: {hovered.profile.riskScore}
          </p>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. D3 RISK TIER DISTRIBUTION BAR CHART (CLICK TO FILTER)
 * ========================================================================== */
interface RiskDistributionD3ChartProps {
  profiles: UnifiedStudentRiskProfile[];
  activeTier: RiskTier | 'ALL';
  lang: Language;
  onSelectTier: (tier: RiskTier | 'ALL') => void;
}

export function RiskDistributionD3Chart({
  profiles,
  activeTier,
  lang,
  onSelectTier,
}: RiskDistributionD3ChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useChartWidth(containerRef, 360);
  const height = 236;
  const isOr = lang === 'or';

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const tiers: Array<{ tier: RiskTier; label: string; count: number }> = [
      {
        tier: 'CRITICAL',
        label: isOr ? 'ଗୁରୁତର (Critical)' : 'Critical Risk',
        count: profiles.filter((p) => p.riskTier === 'CRITICAL').length,
      },
      {
        tier: 'HIGH',
        label: isOr ? 'ଉଚ୍ଚ (High)' : 'High Risk',
        count: profiles.filter((p) => p.riskTier === 'HIGH').length,
      },
      {
        tier: 'WATCH',
        label: isOr ? 'ନଜର (Watch)' : 'Watch List',
        count: profiles.filter((p) => p.riskTier === 'WATCH').length,
      },
      {
        tier: 'ON_TRACK',
        label: isOr ? 'ସୁରକ୍ଷିତ (On Track)' : 'On Track',
        count: profiles.filter((p) => p.riskTier === 'ON_TRACK').length,
      },
    ];

    const margin = { top: 12, right: 44, bottom: 16, left: 108 };
    const innerW = Math.max(100, width - margin.left - margin.right);
    const innerH = Math.max(120, height - margin.top - margin.bottom);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const maxCount = Math.max(1, d3.max(tiers, (t) => t.count) || 1);
    const xScale = d3.scaleLinear().domain([0, maxCount]).range([0, innerW]);
    const yScale = d3
      .scaleBand<string>()
      .domain(tiers.map((t) => t.tier))
      .range([0, innerH])
      .padding(0.32);

    const rows = g.selectAll('g.tier-row').data(tiers).enter().append('g').attr('class', 'tier-row');

    rows
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.tier) ?? 0)
      .attr('width', innerW)
      .attr('height', yScale.bandwidth())
      .attr('rx', 8)
      .attr('fill', '#F1F5F9');

    rows
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => yScale(d.tier) ?? 0)
      .attr('width', (d) => Math.max(d.count > 0 ? 8 : 0, xScale(d.count)))
      .attr('height', yScale.bandwidth())
      .attr('rx', 8)
      .attr('fill', (d) => TIER_COLORS[d.tier])
      .attr('opacity', (d) => (activeTier === 'ALL' || activeTier === d.tier ? 0.92 : 0.35))
      .style('cursor', 'pointer')
      .on('click', (_e, d) => {
        onSelectTier(activeTier === d.tier ? 'ALL' : d.tier);
      });

    rows
      .append('text')
      .attr('x', -10)
      .attr('y', (d) => (yScale(d.tier) ?? 0) + yScale.bandwidth() / 2 + 4)
      .attr('text-anchor', 'end')
      .attr('fill', '#1E293B')
      .attr('font-size', '12px')
      .attr('font-weight', (d) => (activeTier === d.tier ? '800' : '600'))
      .style('cursor', 'pointer')
      .text((d) => d.label)
      .on('click', (_e, d) => {
        onSelectTier(activeTier === d.tier ? 'ALL' : d.tier);
      });

    rows
      .append('text')
      .attr('x', (d) => Math.min(innerW + 6, Math.max(8, xScale(d.count)) + 8))
      .attr('y', (d) => (yScale(d.tier) ?? 0) + yScale.bandwidth() / 2 + 4)
      .attr('fill', '#0F172A')
      .attr('font-size', '12px')
      .attr('font-weight', '800')
      .attr('font-family', 'ui-monospace, monospace')
      .text((d) => String(d.count));
  }, [profiles, activeTier, width, isOr, onSelectTier]);

  return (
    <div ref={containerRef} className="w-full">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Student Risk Tier Distribution"
      />
    </div>
  );
}

/* ============================================================================
 * 3. D3 TOPIC-LEVEL LEARNING GAP MASTERY BAR CHART
 * ========================================================================== */

interface TopicLearningGapD3ChartProps {
  gaps: ClassTopicLearningGap[];
  lang: Language;
  onSelectTopic?: (topic: ClassTopicLearningGap) => void;
}

export function TopicLearningGapD3Chart({
  gaps,
  lang,
  onSelectTopic,
}: TopicLearningGapD3ChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const width = useChartWidth(containerRef, 520);
  const isOr = lang === 'or';
  const topGaps = gaps.slice(0, 7);
  const height = Math.max(170, topGaps.length * 36 + 34);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    if (topGaps.length === 0) return;

    const margin = { top: 16, right: 64, bottom: 20, left: 146 };
    const innerW = Math.max(120, width - margin.left - margin.right);
    const innerH = Math.max(110, height - margin.top - margin.bottom);
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3.scaleLinear().domain([0, 100]).range([0, innerW]);
    const yScale = d3
      .scaleBand<string>()
      .domain(topGaps.map((t) => `${t.subject}:${t.topic}`))
      .range([0, innerH])
      .padding(0.28);

    // 55% Gap Threshold reference line
    const threshX = xScale(55);
    g.append('line')
      .attr('x1', threshX)
      .attr('x2', threshX)
      .attr('y1', -6)
      .attr('y2', innerH)
      .attr('stroke', '#DC2626')
      .attr('stroke-width', 1.2)
      .attr('stroke-dasharray', '4,3');

    g.append('text')
      .attr('x', threshX + 4)
      .attr('y', -4)
      .attr('fill', '#B91C1C')
      .attr('font-size', '9.5px')
      .attr('font-weight', '700')
      .text(isOr ? '55% ସୀମା' : '55% Mastery Gap');

    const rows = g
      .selectAll('g.topic-row')
      .data(topGaps)
      .enter()
      .append('g')
      .attr('class', 'topic-row');

    rows
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => yScale(`${d.subject}:${d.topic}`) ?? 0)
      .attr('width', innerW)
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', '#F1F5F9');

    rows
      .append('rect')
      .attr('x', 0)
      .attr('y', (d) => yScale(`${d.subject}:${d.topic}`) ?? 0)
      .attr('width', (d) => Math.max(6, xScale(d.classAveragePercent)))
      .attr('height', yScale.bandwidth())
      .attr('rx', 6)
      .attr('fill', (d) =>
        d.severity === 'CRITICAL_GAP'
          ? '#DC2626'
          : d.severity === 'MODERATE_GAP'
          ? '#D97706'
          : '#059669'
      )
      .style('cursor', onSelectTopic ? 'pointer' : 'default')
      .on('click', (_e, d) => onSelectTopic?.(d));

    rows
      .append('text')
      .attr('x', -8)
      .attr('y', (d) => (yScale(`${d.subject}:${d.topic}`) ?? 0) + yScale.bandwidth() / 2 + 4)
      .attr('text-anchor', 'end')
      .attr('fill', '#1E293B')
      .attr('font-size', '11px')
      .attr('font-weight', '600')
      .text((d) => (d.topic.length > 20 ? `${d.topic.slice(0, 19)}…` : d.topic));

    rows
      .append('text')
      .attr('x', innerW + 6)
      .attr('y', (d) => (yScale(`${d.subject}:${d.topic}`) ?? 0) + yScale.bandwidth() / 2 + 4)
      .attr('fill', '#0F172A')
      .attr('font-size', '11px')
      .attr('font-weight', '800')
      .attr('font-family', 'ui-monospace, monospace')
      .text((d) => `${d.classAveragePercent.toFixed(0)}%`);
  }, [topGaps, width, height, isOr, onSelectTopic]);

  if (topGaps.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
        {isOr
          ? 'ବିଷୟ-ଭିତ୍ତିକ ଲର୍ଣ୍ଣିଂ ଗ୍ୟାପ୍ ଦେଖିବା ପାଇଁ OMR, ବିଷୟଗତ ବା ପିରିଅଡିକ୍ ପରୀକ୍ଷାକୁ ଅଧ୍ୟାୟ ସହ ଟ୍ୟାଗ୍ କରନ୍ତୁ।'
          : 'Tag OMR, Subjective, Periodic, or Annual exams to chapters/topics to visualize class-wide topic learning gaps.'}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="w-full">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Topic Learning Gap Mastery Chart"
      />
    </div>
  );
}
