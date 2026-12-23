/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Pro: projects. Open, new, duplicate, rename (stored locally in browser IndexedDB).
import { useEffect, useState } from "react";
import { ChevronDown, Plus, Copy, Pencil, Check } from "lucide-react";
import { useStore } from "../store";
import { createLocalProject, listLocalProjects, safeSetLocal, type ProjectSummary as P } from "../lib/localStore";

export const openProject = (id: string) => { safeSetLocal("abe_project", id); location.href = `/?app=pro&project=${encodeURIComponent(id)}`; };

export function ProjectMenu() {
  const { projectId, projectName, set } = useStore();
  const [open, setOpen] = useState(false); const [list, setList] = useState<P[]>([]);
  const [edit, setEdit] = useState<null | "new" | "rename" | "dup">(null); const [text, setText] = useState("");
  const name = projectName || (projectId === "default" ? "Main project" : projectId);
  useEffect(() => {
    if (!open) return;
    (async () => {
      const [local, bundled] = await Promise.all([
        listLocalProjects().catch(() => [] as P[]),
        fetch("/api/projects").then((r) => r.json()).catch(() => [] as P[]),
      ]);
      const byId = new Map<string, P>();
      for (const p of bundled) byId.set(p.id, p);
      for (const p of local) byId.set(p.id, p);
      setList([...byId.values()].sort((a, b) => b.updated - a.updated));
    })();
  }, [open]);
  const create = async (from?: string) => {
    const id = await createLocalProject(text.trim() || "New project", from);
    openProject(id);
  };
  const go = () => { if (edit === "rename") { set({ projectName: text.trim() || name }); setEdit(null); } else create(edit === "dup" ? projectId : undefined); };
  return (
    <div className="projwrap">
      <button className="projbtn" onClick={() => { setOpen(!open); setEdit(null); }} title="Projects">{name}<ChevronDown size={15} /></button>
      {open && (
        <div className="projmenu card">
          <div className="projlist">
            {list.map((p) => (
              <button key={p.id} className={`projrow ${p.id === projectId ? "on" : ""}`} onClick={() => p.id !== projectId && openProject(p.id)}>
                <span className="pcov" style={p.cover ? { backgroundImage: `url(${p.cover})` } : undefined} />
                <span className="pname">{p.id === projectId ? name : p.name}<em>{p.renders} images · {new Date(p.updated).toLocaleDateString()}</em></span>
                {p.id === projectId && <Check size={15} />}
              </button>
            ))}
          </div>
          {edit ? (
            <div className="projedit">
              <input autoFocus className="namein light" placeholder={edit === "rename" ? "Project name" : edit === "dup" ? `${name} copy` : "Client / job name"} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
              <button className="mini dark" onClick={go}>{edit === "rename" ? "Rename" : edit === "dup" ? "Duplicate" : "Create"}</button>
            </div>
          ) : (
            <div className="projacts">
              <button className="mini" onClick={() => { setEdit("new"); setText(""); }}><Plus size={13} /> New</button>
              <button className="mini" onClick={() => { setEdit("dup"); setText(`${name} copy`); }}><Copy size={13} /> Duplicate</button>
              <button className="mini" onClick={() => { setEdit("rename"); setText(name); }}><Pencil size={13} /> Rename</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
