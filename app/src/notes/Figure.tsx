import { createElement, type ReactNode } from 'react';
import type { FigureNode } from './data';

const TAGS = new Set(['svg', 'g', 'text', 'tspan', 'rect', 'path', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'marker', 'defs']);
const camel = (k: string) => k.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());

/** Whitelisted SVG tree (pipeline/promptuarium/figure.py) -> React elements. No markup strings, no event handlers, no links. */
function node(n: FigureNode | string, key: number): ReactNode {
  if (typeof n === 'string') return n;
  const [tag, attrs, kids] = n;
  if (!TAGS.has(tag)) return null;
  const props: Record<string, string | number> = { key };
  for (const [k, v] of Object.entries(attrs)) if (!/^on|href|style/i.test(k)) props[camel(k)] = v;
  return createElement(tag, props, ...kids.map(node));
}

export function Figure({ svg, label, cap, caption }: { svg: FigureNode; label: string; cap: string; caption: ReactNode }) {
  const [tag, attrs, kids] = svg;
  return (
    <figure className="nt-fig card">
      <div className="nt-fig-draw" tabIndex={0} role="group" aria-label={`Figure: ${label || cap}`}>
        {tag === 'svg' && <svg viewBox={attrs.viewBox} role="img" aria-label={label || cap}>{kids.map(node)}</svg>}
      </div>
      <figcaption className="text-small text-slate">{caption}</figcaption>
    </figure>
  );
}
