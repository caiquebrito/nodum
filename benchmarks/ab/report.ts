/**
 * One local HTML page from every saved comparison. Reads results only; never starts Claude.
 *
 *   npm run compare:report -- [--dir ~/nodum-comparisons]
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { homedir } from 'os';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { parseArgs } from 'util';
import type { RunResult } from './grade.js';

export interface Comparison { date: string; model: string; nodumVersion: string; results: RunResult[] }
export interface Pair { task: string; without: RunResult; with: RunResult }
export type Verdict = { label: 'Better' | 'Worse' | 'No clear difference' | 'Not enough data yet'; why: string };

const MIN_TASKS = 5;
const MIN_PAIRS = 10;

/** Runs of the same task and repetition on both sides. A comparison that stopped early leaves unpaired runs out. */
export function pairs(results: RunResult[]): Pair[] {
  return results.filter(r => r.arm === 'without').flatMap(without => {
    const other = results.find(r => r.arm === 'with' && r.task === without.task && r.rep === without.rep);
    return other ? [{ task: without.task, without, with: other }] : [];
  });
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const avg = (ps: Pair[], arm: 'with' | 'without', get: (r: RunResult) => number) => mean(ps.map(p => get(p[arm])));
const percent = (n: number) => `${Math.abs(Math.round(n * 100))}%`;

/** The decision rule from docs/guides/COMPARE.md, plus checks against reading chance as an effect. */
export function verdict(ps: Pair[]): Verdict {
  const tasks = [...new Set(ps.map(p => p.task))];
  if (tasks.length < MIN_TASKS || ps.length < MIN_PAIRS) {
    return { label: 'Not enough data yet', why: `${ps.length} paired runs on ${tasks.length} task(s). Needs at least ${MIN_PAIRS} paired runs on ${MIN_TASKS} tasks.` };
  }
  const used = ps.filter(p => p.with.nodumCalls > 0).length;
  const score = avg(ps, 'with', r => r.score) - avg(ps, 'without', r => r.score);
  const cost = avg(ps, 'with', r => r.costUsd) / avg(ps, 'without', r => r.costUsd) - 1;
  const cheaper = tasks.filter(t => {
    const own = ps.filter(p => p.task === t);
    return avg(own, 'with', r => r.costUsd) < avg(own, 'without', r => r.costUsd);
  }).length;
  const facts = `Score ${score >= 0 ? '+' : ''}${score.toFixed(2)}, cost ${percent(cost) === '0%' ? 'the same' : `${percent(cost)} ${cost < 0 ? 'lower' : 'higher'}`}, cheaper on ${cheaper} of ${tasks.length} tasks.`;

  if (used < ps.length / 2) return { label: 'No clear difference', why: `${facts} Claude used nodum in only ${used} of ${ps.length} runs, so differences are mostly chance.` };
  if (score >= 0.05 && cost <= 0.1) return { label: 'Better', why: facts };
  if (score <= -0.05) return { label: 'Worse', why: facts };
  // A cost change has to show up on most tasks, not come from one expensive outlier.
  if (score >= -1e-9 && cost <= -0.15 && cheaper >= tasks.length * 2 / 3) return { label: 'Better', why: facts };
  if (score < 0.05 && cost >= 0.15 && cheaper <= tasks.length / 3) return { label: 'Worse', why: facts };
  return { label: 'No clear difference', why: facts };
}

/** `<dir>/<project>/<run>/results.jsonl`, oldest first. */
export function load(dir: string): Map<string, Comparison[]> {
  const projects = new Map<string, Comparison[]>();
  if (!existsSync(dir)) return projects;
  for (const project of readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort()) {
    const found = readdirSync(join(dir, project)).sort().flatMap(run => {
      const file = join(dir, project, run, 'results.jsonl');
      if (!existsSync(file)) return [];
      const metaFile = join(dir, project, run, 'meta.json');
      const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf-8')) : {};
      return [{
        date: meta.startedAt?.slice(0, 10) ?? run.slice(0, 10),
        model: meta.model ?? 'unknown', nodumVersion: meta.nodumVersion ?? 'unknown',
        results: readFileSync(file, 'utf-8').split('\n').filter(Boolean).map(l => JSON.parse(l) as RunResult),
      }];
    }).filter(c => pairs(c.results).length > 0);
    if (found.length) projects.set(project, found);
  }
  return projects;
}

/** Only comparisons like the latest one: a new nodum version or model starts a fresh verdict. */
export function current(comparisons: Comparison[]): Comparison[] {
  const last = comparisons[comparisons.length - 1];
  return comparisons.filter(c => c.nodumVersion === last.nodumVersion && c.model === last.model);
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

interface Metric { name: string; hint: string; get: (r: RunResult) => number; show: (n: number) => string }
const METRICS: Metric[] = [
  { name: 'Score', hint: 'higher is better, 1.00 is perfect', get: r => r.score, show: n => n.toFixed(2) },
  { name: 'Input tokens', hint: 'lower is better', get: r => r.inputTokens, show: n => Math.round(n).toLocaleString('en-US') },
  { name: 'Cost per answer', hint: 'lower is better, API list price', get: r => r.costUsd, show: n => `$${n.toFixed(3)}` },
  { name: 'Time', hint: 'lower is better', get: r => r.wallMs / 1000, show: n => `${n.toFixed(0)}s` },
];
const LEGEND = '<p class="legend"><span class="key without"></span>Without nodum <span class="key with"></span>With nodum</p>';

function bars(m: Metric, ps: Pair[]): string {
  const values = { without: avg(ps, 'without', m.get), with: avg(ps, 'with', m.get) };
  const max = Math.max(values.without, values.with) || 1;
  const row = (arm: 'without' | 'with') => `<div class="row" tabindex="0" data-tip="${m.show(values[arm])}|${arm === 'with' ? 'With' : 'Without'} nodum, average of ${ps.length} runs"><div class="track"><div class="bar ${arm}" style="width:${(values[arm] / max) * 100}%"></div></div><span class="value">${m.show(values[arm])}</span></div>`;
  return `<figure><figcaption>${m.name}<small>${m.hint}</small></figcaption>${row('without')}${row('with')}</figure>`;
}

/** Cost per comparison over time, as the change nodum made, so different task sets stay comparable. */
function trend(comparisons: Comparison[]): string {
  if (comparisons.length < 2) return '<p class="note" style="margin-top:20px">The change over time appears here after a second comparison.</p>';
  const points = comparisons.map(c => {
    const ps = pairs(c.results);
    return { c, n: ps.length, change: (avg(ps, 'with', r => r.costUsd) / avg(ps, 'without', r => r.costUsd) - 1) * 100 };
  });
  const limit = Math.max(20, Math.ceil(Math.max(...points.map(p => Math.abs(p.change))) / 20) * 20);
  const [W, H, L, R] = [720, 220, 52, 24];
  const x = (i: number) => L + (i + 0.5) * ((W - L - R) / points.length);
  const y = (v: number) => 16 + ((limit - v) / (2 * limit)) * (H - 48);
  const signed = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)}%`;
  const grid = [limit, limit / 2, 0, -limit / 2, -limit].map(v => `<line class="${v ? 'grid' : 'axis'}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${signed(v)}</text>`).join('');
  const step = Math.ceil(points.length / 8);
  const marks = points.map((p, i) => `<g tabindex="0" data-tip="${signed(p.change)} cost|${esc(`${p.c.date}, nodum ${p.c.nodumVersion}, ${p.c.model}, ${p.n} paired runs`)}"><rect class="hit" x="${x(i) - 14}" y="0" width="28" height="${H}"/><circle cx="${x(i)}" cy="${y(p.change)}" r="5"/></g>${i % step ? '' : `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(p.c.date)}</text>`}`).join('');
  const last = points[points.length - 1];
  return `<figure class="wide"><figcaption>Cost with nodum compared to without, each time you ran it<small>below 0% means nodum was cheaper</small></figcaption>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Change in cost with nodum over ${points.length} comparisons, latest ${signed(last.change)}">${grid}<polyline points="${points.map((p, i) => `${x(i)},${y(p.change)}`).join(' ')}"/>${marks}</svg></figure>`;
}

function taskTable(ps: Pair[]): string {
  const rows = [...new Set(ps.map(p => p.task))].map(t => {
    const own = ps.filter(p => p.task === t);
    const cells = METRICS.map(m => `<td>${m.show(avg(own, 'without', m.get))}</td><td>${m.show(avg(own, 'with', m.get))}</td>`).join('');
    return `<tr><th scope="row">${esc(t)}</th><td>${own.length}</td>${cells}<td>${own.filter(p => p.with.nodumCalls > 0).length} of ${own.length}</td></tr>`;
  }).join('');
  return `<details open><summary>Every task</summary><div class="scroll"><table><thead><tr><th rowspan="2">Task</th><th rowspan="2">Runs per side</th>${METRICS.map(m => `<th colspan="2">${m.name}</th>`).join('')}<th rowspan="2">Used nodum</th></tr><tr>${METRICS.map(() => '<th>without</th><th>with</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

const ICON = { Better: '▲', Worse: '▼', 'No clear difference': '=', 'Not enough data yet': '…' };
const CLASS = { Better: 'good', Worse: 'bad', 'No clear difference': 'even', 'Not enough data yet': 'even' };

function section(project: string, comparisons: Comparison[]): string {
  const now = current(comparisons);
  const ps = now.flatMap(c => pairs(c.results));
  const v = verdict(ps);
  const used = ps.filter(p => p.with.nodumCalls > 0).length;
  const { model, nodumVersion } = now[now.length - 1];
  const older = comparisons.length - now.length;
  return `<section><h2>${esc(project)}</h2>
<p class="verdict ${CLASS[v.label]}"><span class="icon" aria-hidden="true">${ICON[v.label]}</span><strong>${v.label}</strong></p><p>${esc(v.why)}</p>
<p class="note">nodum ${esc(nodumVersion)}, ${esc(model)}, ${now.length} comparison(s).${older ? ` ${older} older one(s) with another nodum version or model count only in the chart over time.` : ''} Claude chose to use nodum in ${used} of ${ps.length} runs.</p>
${LEGEND}<div class="grid4">${METRICS.map(m => bars(m, ps)).join('')}</div>${trend(comparisons)}${taskTable(ps)}</section>`;
}

const CSS = `:root{color-scheme:light;--page:#f9f9f9;--surface:#fff;--ink:#191919;--ink2:#666;--line:#e7e7e7;--axis:#c2c2c2;--with:#257de0;--without:#f47230;--good:#0aac23;--bad:#dc3c3d}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--page:#0b0b0b;--surface:#191919;--ink:#efefef;--ink2:#9c9c9c;--line:#303030;--axis:#474747;--with:#338ced;--without:#e76624}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:960px;margin:0 auto;padding:32px 16px}
h1{font-size:24px;margin:0 0 4px}h2{font-size:19px;margin:0 0 8px;overflow-wrap:anywhere}p{margin:0 0 8px}.note,small,.legend{color:var(--ink2);font-size:13px}
section{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:20px;margin-top:20px}.verdict{font-size:22px}.icon{display:inline-block;width:1.3em}.good .icon{color:var(--good)}.bad .icon{color:var(--bad)}
.key{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 6px 0 12px}.key.without{margin-left:0;background:var(--without)}.key.with{background:var(--with)}.legend{margin-top:16px}
.grid4{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px 32px}figure{margin:0}figure.wide{margin-top:24px}figcaption{font-weight:600;margin-bottom:6px}figcaption small{font-weight:400;margin-left:8px}
.row{display:flex;align-items:center;gap:8px;padding:1px 0}.track{flex:1;border-left:1px solid var(--axis)}.bar{height:18px;border-radius:0 4px 4px 0}.bar.with{background:var(--with)}.bar.without{background:var(--without)}.value{width:72px;font-variant-numeric:tabular-nums}
.row:hover .bar,g:hover circle{filter:brightness(1.12)}svg{width:100%;height:auto;display:block}svg text{fill:var(--ink2);font-size:12px}.grid{stroke:var(--line)}.axis{stroke:var(--axis)}polyline{fill:none;stroke:var(--with);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}circle{fill:var(--with);stroke:var(--surface);stroke-width:2}.hit{fill:transparent}
details{margin-top:20px}summary{cursor:pointer;font-weight:600}.scroll{overflow-x:auto}table{border-collapse:collapse;font-size:13px;margin-top:8px;width:100%}th,td{padding:5px 8px;border-bottom:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}th:first-child{text-align:left}thead th{color:var(--ink2);font-weight:500}
#tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--page);padding:6px 10px;border-radius:6px;font-size:13px;max-width:280px}#tip[hidden]{display:none}#tip strong{display:block}`;

const SCRIPT = `const tip=document.getElementById('tip');
function show(el,x,y){const [v,l]=el.dataset.tip.split('|');tip.replaceChildren(Object.assign(document.createElement('strong'),{textContent:v}),l);tip.hidden=false;
const r=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(x+12,innerWidth-r.width-8))+'px';tip.style.top=Math.max(8,y-r.height-12)+'px'}
for(const el of document.querySelectorAll('[data-tip]')){el.addEventListener('pointermove',e=>show(el,e.clientX,e.clientY));el.addEventListener('pointerleave',()=>tip.hidden=true);
el.addEventListener('focus',()=>{const b=el.getBoundingClientRect();show(el,b.left+b.width/2,b.top)});el.addEventListener('blur',()=>tip.hidden=true)}`;

export function render(projects: Map<string, Comparison[]>): string {
  const body = projects.size
    ? [...projects].map(([name, comparisons]) => section(name, comparisons)).join('')
    : '<section><p>No comparisons yet. Run one with <code>npm run compare</code>, then build this page again.</p></section>';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Is nodum worth it?</title><style>${CSS}</style></head><body><main><h1>Is nodum worth it?</h1><p class="note">Claude Code with and without nodum, on the same tasks. Project names and tasks on this page are private: don't post it publicly.</p>${body}</main><div id="tip" role="status" hidden></div><script>${SCRIPT}</script></body></html>`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { dir: { type: 'string', default: join(homedir(), 'nodum-comparisons') } } });
  const projects = load(values.dir!);
  if (!projects.size) {
    console.log(`No comparisons found in ${values.dir}. Run one first: see docs/guides/COMPARE.md`);
  } else {
    const out = join(values.dir!, 'report.html');
    writeFileSync(out, render(projects));
    for (const [name, c] of projects) console.log(`${name}: ${verdict(current(c).flatMap(x => pairs(x.results))).label}`);
    console.log(`\nOpen ${out}`);
  }
}
