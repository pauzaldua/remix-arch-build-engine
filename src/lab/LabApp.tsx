/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from "react";
import { ArrowUpRight, Settings as SettingsIcon } from "lucide-react";
import { SettingsDialog, UPLOAD_RIGHTS_DISCLAIMER } from "../components/Settings";
import { useStore } from "../store";
import { Reality, Lot, Inside, Room, Materials, Light, Move, Styles } from "./labs";
import { rid, EX } from "./common";
import { boot } from "./boot";
import { AppSwitch, goPro } from "../switch";

export const LABS = [
  { id: "reality", name: "3D to Reality", line: "Stack a few blocks, pick a style, get a photo.", cover: () => rid(EX.neo)?.url, C: Reality },
  { id: "lot", name: "Build on My Lot", line: "A photo of an empty lot: the camera matches itself, tap where the building goes.", cover: () => rid(EX.lot)?.url, C: Lot },
  { id: "inside", name: "Inside the Building", line: "Construction timelapse, floor-by-floor lift and a dollhouse cut.", cover: () => { const r = rid(EX.tower); const c = r?.cuts && Object.values(r.cuts)[0]; return c?.dollhouse ?? r?.url; }, C: Inside },
  { id: "room", name: "Renovation", line: "Rooms, buildings and gardens: pick a few changes, then watch the works.", cover: () => rid(EX.interiorReno)?.url, C: Room },
  { id: "materials", name: "Material Swap", line: "Tap a part of the building, tap a material.", cover: () => rid("r_mx3rx76ql4")?.url ?? rid(EX.tower)?.url, C: Materials },
  { id: "light", name: "Day to Night", line: "One scrubber from morning to night, windows coming on.", cover: () => rid("r_mx3qkuo8")?.url ?? rid(EX.tower)?.url, C: Light },
  { id: "move", name: "Living Photo", line: "Any image gets a 3D camera move. Save it as a video.", cover: () => rid(EX.calle)?.url, C: Move },
  { id: "styles", name: "Style Shuffle", line: "One massing, every style. Tap to flip, tap a gray one to make it.", cover: () => rid(EX.styles[1])?.url, C: Styles },
];

function useRoute() {
  const get = () => location.hash.replace(/^#\/?/, "").split("?")[0];
  const [r, setR] = useState(get());
  useEffect(() => { const f = () => setR(get()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []);
  return r;
}

function Home() {
  useEffect(() => { useStore.getState().set({ lab: "home", viewing: null }); }, []);
  const loaded = useStore((s) => s.loaded);
  return (
    <div className="lab-home">
      <header className="home-head">
        <div className="home-top"><div className="wordmark"><span className="mark"><i /><i /><i /></span>Architectural Build Engine <em>Play</em></div><AppSwitch current="play" onPick={() => goPro("home", null)} /><button className="lab-gear" title="Settings: model & render quality" onClick={() => useStore.getState().set({ settingsOpen: true })}><SettingsIcon size={17} /></button></div>
        <p>Small, single-purpose experiments with Nano Banana 3. Each one opens on a working example. Bring your own image or massing when you're ready.</p>
        <a className="home-full" href="/?app=pro">Open Architectural Build Engine Pro, the full engine <ArrowUpRight size={15} /></a>
      </header>
      <div className="home-grid">
        {LABS.map((l, i) => (
          <a key={l.id} className="home-card" href={`#/${l.id}`}>
            <span className="cover" style={loaded && l.cover() ? { backgroundImage: `url(${l.cover()})` } : undefined} />
            <span className="num mono">{String(i + 1).padStart(2, "0")}</span>
            <b>{l.name}</b><span className="line">{l.line}</span>
          </a>
        ))}
      </div>
      <p style={{ maxWidth: 720, margin: "20px auto 0", textAlign: "center", fontSize: 12, opacity: 0.65 }}>{UPLOAD_RIGHTS_DISCLAIMER}</p>
    </div>
  );
}

export default function LabApp() {
  const route = useRoute(); const [ready, setReady] = useState(false); const key = useStore((s) => s.labKey);
  useEffect(() => { boot.catch(() => {}).finally(() => setReady(true)); }, []);
  const loaded = useStore((s) => s.loaded) && ready;
  const lab = LABS.find((l) => l.id === route);
  if (!lab) return <><Home /><SettingsDialog /></>;
  if (!loaded) return <div className="lab-loading">Loading…</div>;
  const C = lab.C; return <><C key={`${lab.id}_${key}`} /><SettingsDialog /></>;
}
