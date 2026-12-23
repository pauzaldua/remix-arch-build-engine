/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Settings (Pro + Play): model info, default render quality, aspect ratio, and variations.
import { useEffect, useState } from "react";
import { X, Cpu, SlidersHorizontal, CheckCircle2 } from "lucide-react";
import { useStore } from "../store";
import { ASPECTS } from "../../shared/presets";

export const refreshStatus = () => window.dispatchEvent(new Event("abe-status"));

interface Status {
  status?: string;
  error?: boolean;
}

export const UPLOAD_RIGHTS_DISCLAIMER = (
  <>
    By using this feature, you confirm that you have the necessary rights to any content that you
    upload. Do not generate content that infringes on others&apos; intellectual property or privacy
    rights. Your use of this generative AI service is subject to our{" "}
    <a
      href="https://policies.google.com/terms/generative-ai/use-policy"
      target="_blank"
      rel="noopener noreferrer"
      style={{ color: "inherit", textDecoration: "underline" }}
    >
      Prohibited Use Policy
    </a>
    . Please note that uploads, including those from Google Workspace, may be used to develop and
    improve Google products and services in accordance with our{" "}
    <a
      href="https://ai.google.dev/gemini-api/terms"
      target="_blank"
      rel="noopener noreferrer"
      style={{ color: "inherit", textDecoration: "underline" }}
    >
      terms
    </a>
    .
  </>
);

export function SettingsDialog() {
  const { settingsOpen, imageSize, aspect, variations, set } = useStore();
  const [st, setSt] = useState<Status | null>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    fetch("/api/status")
      .then((r) => (r.ok ? r.json() : { error: true }))
      .then(setSt)
      .catch(() => setSt({ error: true }));
  }, [settingsOpen]);

  if (!settingsOpen) return null;
  const close = () => set({ settingsOpen: false });

  return (
    <div className="settings-bg" onClick={close}>
      <div className="settings card" onClick={(e) => e.stopPropagation()}>
        <div className="set-h">
          <h2>Settings</h2>
          <button className="iconbtn" onClick={close} aria-label="Close settings">
            <X size={18} />
          </button>
        </div>

        <section>
          <h3>
            <Cpu size={15} /> Image model
          </h3>
          <div className={`set-state ${st?.error ? "bad" : "ok"}`}>
            <CheckCircle2 size={14} />{" "}
            <span>
              Nano Banana 3 <span className="mono">(gemini-nano-banana-3)</span>
            </span>
          </div>
          <p className="hint">
            All renders, relighting, material swaps, cutaways, and renovations run server-side on
            Nano Banana 3. Your generated projects and uploads stay in your browser&apos;s local
            storage.
          </p>
        </section>

        <section>
          <h3>
            <SlidersHorizontal size={15} /> Render defaults
          </h3>
          <div className="shead">
            <span>Output quality</span>
            <span className="mono">{imageSize}</span>
          </div>
          <div className="seg">
            {(["1K", "2K"] as const).map((sz) => (
              <button
                key={sz}
                className={imageSize === sz ? "on" : ""}
                onClick={() => set({ imageSize: sz })}
              >
                {sz === "1K" ? "1K · faster" : "2K · detail"}
              </button>
            ))}
          </div>

          <div className="shead" style={{ marginTop: 10 }}>
            <span>Aspect ratio</span>
            <span className="mono">{aspect}</span>
          </div>
          <div className="seg">
            {ASPECTS.map((a) => (
              <button
                key={a}
                className={aspect === a ? "on" : ""}
                onClick={() => set({ aspect: a, viewing: null })}
              >
                {a}
              </button>
            ))}
          </div>

          <div className="shead" style={{ marginTop: 10 }}>
            <span>Variations per render</span>
            <span className="mono">×{variations}</span>
          </div>
          <div className="seg">
            {([1, 3] as const).map((n) => (
              <button
                key={n}
                className={variations === n ? "on" : ""}
                onClick={() => set({ variations: n })}
              >
                {n === 1 ? "Single (×1)" : "3 options (×3)"}
              </button>
            ))}
          </div>
        </section>

        <section>
          <p className="hint" style={{ margin: 0 }}>
            {UPLOAD_RIGHTS_DISCLAIMER}
          </p>
        </section>
      </div>
    </div>
  );
}
