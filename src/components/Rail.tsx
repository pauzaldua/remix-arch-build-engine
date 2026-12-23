/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { MousePointer2, Move, RotateCw, Maximize2, Plus, Undo2, Redo2, Settings, ImagePlus, Lock, Unlock, Camera } from "lucide-react";
import { pickSiteFile, saveCamera } from "../lib/site";
import { useStore, type Tool } from "../store";

const TOOLS: [Tool, any, string][] = [["select", MousePointer2, "Select  Q"], ["move", Move, "Move  W"], ["rotate", RotateCw, "Rotate  E"], ["scale", Maximize2, "Scale  R"]];

export function Rail() {
  const s = useStore();
  return (
    <nav className="rail">
      <div className="rail-pill">
        {TOOLS.map(([t, Icon, tip]) => (
          <button key={t} className={`rbtn ${s.tool === t ? "on" : ""}`} data-tip={tip} onClick={() => s.set({ tool: t })}><Icon size={17} /></button>
        ))}
        <span className="rsep" />
        <button className="rbtn" data-tip="Add volume  Shift+A" onClick={() => s.add()}><Plus size={18} /></button>
      </div>
      <div className="rail-pill light">
        <button className="rbtn" data-tip="Site photo (background)" onClick={pickSiteFile}><ImagePlus size={17} /></button>
        <button className={`rbtn ${s.camLock ? "lit" : ""}`} data-tip={s.camLock ? "Camera locked  L" : "Lock camera  L"} onClick={() => s.set({ camLock: !s.camLock })}>{s.camLock ? <Lock size={16} /> : <Unlock size={16} />}</button>
        <button className="rbtn" data-tip="Save camera  C" onClick={saveCamera}><Camera size={16} /></button>
      </div>
      <div className="rail-pill light">
        <button className="rbtn" data-tip="Undo  Ctrl+Z" onClick={s.undo} disabled={!s.past.length}><Undo2 size={16} /></button>
        <button className="rbtn" data-tip="Redo  Ctrl+Shift+Z" onClick={s.redo} disabled={!s.future.length}><Redo2 size={16} /></button>
      </div>
      <div className="rail-fill" />
      <button className="rbtn round" data-tip="Settings: model & render quality" onClick={() => useStore.getState().set({ settingsOpen: true })}><Settings size={17} /></button>
    </nav>
  );
}
