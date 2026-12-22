import { GLYPH } from "../segments";

const W = 22;
const H = 42;
const K = 5;

/** Centre and direction of each segment, inside a figure W by H. */
const BARS: [string, number, number, boolean][] = [
  ["a", W / 2, 0, false],
  ["g", W / 2, H / 2, false],
  ["d", W / 2, H, false],
  ["f", 0, H / 4, true],
  ["b", W, H / 4, true],
  ["e", 0, (H * 3) / 4, true],
  ["c", W, (H * 3) / 4, true],
];

function bar(cx: number, cy: number, upright: boolean): string {
  const a = (upright ? H / 2 : W) / 2 - 0.9;
  const b = K / 2;
  return [[-a, 0], [-a + b, -b], [a - b, -b], [a, 0], [a - b, b], [-a + b, b]]
    .map(([x, y]) => (upright ? `${cx + y!},${cy + x!}` : `${cx + x!},${cy + y!}`))
    .join(" ");
}
const SHAPES = BARS.map(([id, x, y, up]) => ({ id, points: bar(x, y, up) }));

/** The clock as the prop shows it: lit segments over the ghosts of the unlit ones. */
export function Readout({ text, className = "" }: { text: string; className?: string }) {
  let x = 6;
  const cells = [...text].map((ch) => {
    const at = x;
    x += ch === ":" ? 13 : W + 11;
    return { ch, at };
  });
  return (
    <span className={`readout ${className}`}>
      <span className="sr-only">{text}</span>
      <svg aria-hidden="true" viewBox={`0 0 ${x + 2} ${H + 12}`}>
        <g transform={`translate(4 6) skewX(-5)`}>
          {cells.map(({ ch, at }, i) =>
            ch === ":" ? (
              <g key={i} className="seg-on">
                <circle cx={at + 1} cy={H * 0.3} r={2.7} />
                <circle cx={at + 1} cy={H * 0.7} r={2.7} />
              </g>
            ) : (
              <g key={i} transform={`translate(${at} 0)`}>
                {SHAPES.map((s) => (
                  <polygon key={s.id} points={s.points} className={(GLYPH[ch] ?? "g").includes(s.id) ? "seg-on" : "seg-off"} />
                ))}
              </g>
            ),
          )}
        </g>
      </svg>
    </span>
  );
}
