/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls, TransformControls, Html, Edges } from "@react-three/drei";
import * as THREE from "three";
import { useStore, heightOf, type Volume } from "../store";
import { ID_COLORS } from "../../shared/presets";
import { view, setPose, getPose } from "../lib/view";
import { gridLines } from "../lib/capture";
import { shapeGeometry, hasFloors } from "../lib/shapes";

const css = (i: number) => `rgb(${ID_COLORS[i % ID_COLORS.length].join(",")})`;

function FloorLines({ v }: { v: Volume }) {
  const shape = v.shape ?? "box";
  const geo = useMemo(() => {
    const pts: number[] = [];
    for (let k = 1; k < v.floors; k++) {
      const y = -0.5 + k / v.floors;
      if (shape === "cylinder") {
        const n = 64; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; pts.push(Math.cos(a) * 0.501, y, Math.sin(a) * 0.501, Math.cos(b) * 0.501, y, Math.sin(b) * 0.501); }
        continue;
      }
      const rings = shape === "courtyard" ? [0.5005, 0.2995] : [0.5005];
      for (const r of rings) {
        const c = [[-r, -r], [r, -r], [r, r], [-r, r]];
        for (let i = 0; i < 4; i++) { const [a, b] = c[i], [e, f] = c[(i + 1) % 4]; pts.push(a, y, b, e, y, f); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); return g;
  }, [v.floors, shape]);
  return <lineSegments geometry={geo}><lineBasicMaterial color="#7d7a74" transparent opacity={0.55} /></lineSegments>;
}

function VolumeMesh({ v, proxy }: { v: Volume; proxy?: React.Ref<THREE.Group> }) {
  const { selected, set, viewing } = useStore();
  const sel = selected === v.id;
  const h = heightOf(v);
  const [hover, setHover] = useState(false);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if ((e.altKey && useStore.getState().lab === null) || e.delta > 4 || useStore.getState().viewing) return;
    e.stopPropagation(); set({ selected: v.id });
  };
  const viewingOpacity = 1;
  const geo = useMemo(() => shapeGeometry(v), [v.shape, v.count, v.w, v.d, v.floors, v.floorH]);
  return (
    <group ref={proxy} position={[v.x, v.y0 + h / 2, v.z]} rotation={[0, THREE.MathUtils.degToRad(v.rot), 0]} scale={[v.w, h, v.d]}>
      <mesh castShadow receiveShadow onClick={onClick} onPointerOver={() => setHover(true)} onPointerOut={() => setHover(false)} visible={viewingOpacity > 0.01}>
        <primitive object={geo} attach="geometry" />
        <meshStandardMaterial side={(v.shape ?? "box") === "box" ? THREE.FrontSide : THREE.DoubleSide} shadowSide={THREE.FrontSide} color={sel ? "#f4f3f6" : hover ? "#e6e4ea" : "#dddbe2"} roughness={0.9} transparent={viewingOpacity < 1} opacity={viewingOpacity} />
        <Edges key={geo.uuid} threshold={28} color={sel ? "#17161b" : "#5d5b64"} lineWidth={sel ? 2.2 : 1} />
      </mesh>
      {viewingOpacity > 0.01 && hasFloors(v) && <FloorLines v={v} />}
      {sel && !viewing && (
        <Html position={[0, 0.5, 0]} center style={{ pointerEvents: "none" }} zIndexRange={[10, 0]}>
          <div className="vlabel" style={{ transform: "translateY(-20px)" }}>
            <span className="dot" style={{ background: css(v.idIndex) }} />{v.name} · {hasFloors(v) ? `${v.floors} fl · ` : ""}{h.toFixed(1)} m
          </div>
        </Html>
      )}
    </group>
  );
}

function Scene() {
  const { volumes, selected, tool, viewing, update, commit, site, gridOpacity, camLock, lab } = useStore();
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const controls = useRef<any>(null);
  const proxy = useRef<THREE.Group>(null!);
  const [alt, setAlt] = useState(false);
  const sel = volumes.find((v) => v.id === selected);
  const grid = useMemo(() => gridLines(300, 3, 15, 214, 190), []);

  useEffect(() => {
    view.camera = camera; view.controls = controls.current;
    const lp = useStore.getState().lastPose; if (lp) setPose(lp);
  }, [camera]);
  useEffect(() => { grid.traverse((o: any) => { if (o.material) { o.material.transparent = true; o.material.opacity = gridOpacity; o.visible = gridOpacity > 0.01; } }); }, [grid, gridOpacity]);
  useEffect(() => { view.size = { w: size.width, h: size.height }; }, [size]);
  useEffect(() => {
    const d = (e: KeyboardEvent) => setAlt(e.altKey), u = (e: KeyboardEvent) => setAlt(e.altKey), b = () => setAlt(false);
    window.addEventListener("keydown", d); window.addEventListener("keyup", u); window.addEventListener("blur", b);
    return () => { window.removeEventListener("keydown", d); window.removeEventListener("keyup", u); window.removeEventListener("blur", b); };
  }, []);

  const onObjectChange = () => {
    const o = proxy.current; if (!o || !sel) return;
    if (tool === "move" && lab !== null) { // Play: the up arrow makes the block taller instead of lifting it
      const floors = Math.max(1, Math.round(Math.max(sel.floorH, (o.position.y - sel.y0) * 2) / sel.floorH));
      update(sel.id, { x: +o.position.x.toFixed(2), z: +o.position.z.toFixed(2), floors });
    } else if (tool === "move") {
      const h = heightOf(sel);
      update(sel.id, { x: +o.position.x.toFixed(2), z: +o.position.z.toFixed(2), y0: Math.max(0, +(o.position.y - h / 2).toFixed(2)) });
    } else if (tool === "rotate") {
      update(sel.id, { rot: +THREE.MathUtils.radToDeg(o.rotation.y).toFixed(1) });
    } else if (tool === "scale") {
      const floors = Math.max(1, Math.round(Math.abs(o.scale.y) / sel.floorH));
      update(sel.id, { w: Math.max(1, +Math.abs(o.scale.x).toFixed(2)), d: Math.max(1, +Math.abs(o.scale.z).toFixed(2)), floors });
    }
  };

  const mayaNav = alt || lab !== null; // the Lab: plain drag to orbit // Maya / Industry-compatible: Alt + LMB orbit, Alt + MMB pan, Alt + RMB dolly, wheel zoom always
  return (
    <>
      {!(site && site.show) && <color attach="background" args={["#f3f2f5"]} />}
      <hemisphereLight args={["#ffffff", "#8d8a84", 1.4]} />
      <directionalLight position={[40, 80, 30]} intensity={2.2} castShadow shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004} shadow-normalBias={0.04} shadow-camera-left={-80} shadow-camera-right={80} shadow-camera-top={80} shadow-camera-bottom={-80} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, -0.01, 0]} visible={!viewing}>
        <planeGeometry args={[600, 600]} /><shadowMaterial opacity={0.12} />
      </mesh>
      <primitive object={grid} />
      {volumes.map((v) => <VolumeMesh key={v.id} v={v} proxy={v.id === selected ? proxy : undefined} />)}
      {sel && !viewing && tool !== "select" && (
        <TransformControls object={proxy} mode={tool === "move" ? "translate" : tool} showX={tool !== "rotate"} showZ={tool !== "rotate"}
          showY={true} size={0.8} translationSnap={0.5} rotationSnap={THREE.MathUtils.degToRad(5)}
          onMouseDown={() => commit()} onObjectChange={onObjectChange} />
      )}
      <OrbitControls ref={controls} makeDefault enabled={!viewing && !camLock} onEnd={() => { const p = getPose(); if (p) useStore.getState().set({ lastPose: p }); }} enableRotate={mayaNav} enablePan={mayaNav}
        mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.DOLLY }}
        target={[2, 7, 0]} maxPolarAngle={site?.show ? Math.PI - 0.05 : Math.PI / 2 - 0.02} minDistance={1} maxDistance={800} />
    </>
  );
}

export function Viewport() {
  const set = useStore((s) => s.set);
  return (
    <Canvas shadows camera={{ position: [66, 38, 82], fov: 35, near: 0.5, far: 3000 }} dpr={[1, 2]} gl={{ alpha: true }} style={{ position: "absolute", inset: 0 }}
      onPointerMissed={(e) => { if (!e.altKey && !useStore.getState().viewing) set({ selected: null }); }}
      onContextMenu={(e) => e.preventDefault()}>
      <Scene />
    </Canvas>
  );
}
