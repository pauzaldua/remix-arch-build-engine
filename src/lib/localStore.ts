/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Browser-local storage helpers (IndexedDB + guarded localStorage/sessionStorage).
// Keeps user renders, photos, and projects strictly isolated per user in the browser
// so stateless multi-instance Cloud Run deployments never write shared disk state.

const DB_NAME = 'abe_projects_v1';
const STORE_NAME = 'projects';
const memProjects = new Map<string, Record<string, unknown>>();

export function safeGetLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetLocal(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Blocked in restricted cross-site iframe or private browsing
  }
}

export function safeGetSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetSession(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Blocked in restricted cross-site iframe or private browsing
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function readLocalProject(id: string): Promise<Record<string, unknown> | null> {
  if (memProjects.has(id)) {
    return memProjects.get(id)!;
  }
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const val = req.result && typeof req.result === 'object' ? (req.result as Record<string, unknown>) : null;
        if (val) memProjects.set(id, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeLocalProject(id: string, data: Record<string, unknown>): Promise<void> {
  const stamped = { ...data, _updated: Date.now() };
  memProjects.set(id, stamped);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(stamped, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface ProjectSummary {
  id: string;
  name: string;
  renders: number;
  cover: string | null;
  updated: number;
}

export async function listLocalProjects(): Promise<ProjectSummary[]> {
  const entries = new Map<string, Record<string, unknown>>(memProjects);
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve();
            return;
          }
          const id = String(cursor.key);
          if (cursor.value && typeof cursor.value === 'object') {
            entries.set(id, cursor.value as Record<string, unknown>);
          }
          cursor.continue();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const list: ProjectSummary[] = [];
  for (const [id, p] of entries.entries()) {
    if (id === 'lab') continue;
    const renders = Array.isArray(p.renders) ? (p.renders as Array<Record<string, unknown>>) : [];
    const cover = (renders.find((r) => !r.parentId)?.url as string | undefined) ?? null;
    list.push({
      id,
      name:
        typeof p.projectName === 'string' && p.projectName
          ? p.projectName
          : id === 'default'
            ? 'Main project'
            : id,
      renders: renders.length,
      cover,
      updated: typeof p._updated === 'number' ? p._updated : Date.now(),
    });
  }
  return list.sort((a, b) => b.updated - a.updated);
}

export async function createLocalProject(name: string, fromId?: string): Promise<string> {
  const base =
    String(name || 'project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 30) || 'project';
  const existing = new Set((await listLocalProjects()).map((p) => p.id));
  existing.add('default');
  existing.add('lab');
  let id = base;
  let n = 2;
  while (existing.has(id)) {
    id = `${base}-${n++}`;
  }

  let initial: Record<string, unknown> = {};
  if (fromId) {
    const local = await readLocalProject(fromId);
    if (local) {
      initial = { ...local };
    } else {
      try {
        const res = await fetch(`/api/project/${encodeURIComponent(fromId)}`);
        const bundled = await res.json();
        if (bundled && typeof bundled === 'object') {
          initial = bundled as Record<string, unknown>;
        }
      } catch {
        // Ignore
      }
    }
  }
  initial.projectName = name || id;
  await writeLocalProject(id, initial);
  return id;
}

export function clientUid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
