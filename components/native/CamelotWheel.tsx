"use client";

// The interactive Camelot wheel: 24 keys (1–12 on the B and A rings) drawn in
// code. Picking a sector lights it raspberry, outlines its five harmonic
// neighbours and lists the codes it mixes with, using lib/camelot's own
// compatibleCodes() so the ring and the readout can never disagree.

import { useMemo, useState } from "react";
import { compatibleCodes } from "@/lib/camelot";

export type CamelotWheelStrings = {
  label: string;
  hint: string;
  selected: string;
  relative: string;
  mixes: string;
  names: Record<string, string>;
};

const CX = 180;
const CY = 180;

function pt(r: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
}

function wedge(r0: number, r1: number, startDeg: number, endDeg: number): string {
  const [x0, y0] = pt(r1, startDeg);
  const [x1, y1] = pt(r1, endDeg);
  const [x2, y2] = pt(r0, endDeg);
  const [x3, y3] = pt(r0, startDeg);
  return `M${x0} ${y0} A${r1} ${r1} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 0 0 ${x3} ${y3} Z`;
}

const SECTORS: { code: string; n: number; center: number; r0: number; r1: number }[] = [];
for (let n = 1; n <= 12; n += 1) {
  const center = (n % 12) * 30;
  SECTORS.push({ code: `${n}B`, n, center, r0: 122, r1: 170 });
  SECTORS.push({ code: `${n}A`, n, center, r0: 72, r1: 118 });
}

export function CamelotWheel({ ui }: { ui: CamelotWheelStrings }) {
  const [selected, setSelected] = useState("8A");
  const mixes = useMemo(() => compatibleCodes(selected), [selected]);
  const n = Number(selected.slice(0, -1));
  const letter = selected.slice(-1) === "A" ? "A" : "B";
  const relativeCode = `${n}${letter === "A" ? "B" : "A"}`;

  return (
    <div className="cw-wrap">
      <figure className="cw-figure">
        <svg
          className="cw-svg"
          viewBox="0 0 360 360"
          role="group"
          aria-label={ui.label}
        >
          <circle cx={CX} cy={CY} r={176} className="cw-disc" />
          {SECTORS.map((sector) => {
            const isSel = sector.code === selected;
            const isMix = mixes.includes(sector.code);
            const [lx, ly] = pt((sector.r0 + sector.r1) / 2, sector.center);
            return (
              <g
                key={sector.code}
                role="button"
                tabIndex={0}
                aria-label={`${sector.code} — ${ui.names[sector.code] ?? ""}`}
                aria-pressed={isSel}
                className={`cw-seg${isSel ? " is-sel" : isMix ? " is-mix" : ""}`}
                onClick={() => setSelected(sector.code)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelected(sector.code);
                  }
                }}
              >
                <path d={wedge(sector.r0, sector.r1, sector.center - 15, sector.center + 15)} />
                <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" className="cw-lab">
                  {sector.code}
                </text>
              </g>
            );
          })}
          <circle cx={CX} cy={CY} r={62} className="cw-hub" />
          <text x={CX} y={CY - 8} textAnchor="middle" className="cw-center-code">
            {selected}
          </text>
          <text x={CX} y={CY + 18} textAnchor="middle" className="cw-center-name">
            {ui.names[selected] ?? ""}
          </text>
        </svg>
        <figcaption className="cw-caption">{ui.hint}</figcaption>
      </figure>
      <div className="cw-side">
        <p className="cw-picked">
          <span className="cw-k">{ui.selected}</span> <strong>{selected}</strong> · {ui.names[selected] ?? ""}
        </p>
        <p className="cw-rel">
          <span className="cw-k">{ui.relative}</span> {relativeCode} · {ui.names[relativeCode] ?? ""}
        </p>
        <p className="cw-k cw-mixes-head">{ui.mixes}</p>
        <ul className="cw-mix-list">
          {mixes.map((code) => (
            <li key={code}>
              <button type="button" className="cw-mix-btn" onClick={() => setSelected(code)}>
                <strong>{code}</strong> <span>{ui.names[code] ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
