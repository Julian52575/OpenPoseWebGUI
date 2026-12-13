import { isFrontView, viewPeople } from "../model/camera";
import { useCallback, useEffect, useRef, useState } from "react";
import { editableSets, hitTest, personHandles } from "../editor/hitTest";
import { sameNode, useEditor, type EditorState } from "../editor/store";
import { hasPlace, isVisible, type Vec2 } from "../model/geometry";
import { pointName } from "../model/skeleton";
import type { SetName } from "../model/types";
import { drawHidden, drawPose } from "../render/drawPose";
import { applyImport, imageSizes, parseImport, setReferenceFromFile } from "./actions";
import { requestImport } from "./importRequest";

interface View {
  zoom: number;
  panX: number;
  panY: number;
}

type Drag =
  | { kind: "point"; key: string; personId: string; set: SetName; index: number; offset: Vec2 }
  | { kind: "points"; key: string; last: Vec2 }
  | { kind: "person"; key: string; personId: string; last: Vec2 }
  | { kind: "rotate"; key: string; personId: string; center: Vec2; lastAngle: number }
  | { kind: "scale"; key: string; personId: string; center: Vec2; lastDist: number }
  | { kind: "reference"; key: string; last: Vec2 }
  | { kind: "pan"; last: Vec2 };

/** Hit radius on screen, in CSS pixels. */
const HIT_PX = 9;
let dragCounter = 0;

const images = new Map<string, HTMLImageElement>();
function cachedImage(url: string, onLoad: () => void): HTMLImageElement {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.onload = () => {
      imageSizes.set(url, { width: img!.naturalWidth, height: img!.naturalHeight });
      onLoad();
    };
    img.src = url;
    images.set(url, img);
  }
  return img;
}

function fitView(el: HTMLElement, w: number, h: number): View {
  const cw = el.clientWidth || 800;
  const ch = el.clientHeight || 600;
  const zoom = Math.min((cw - 40) / w, (ch - 40) / h) || 1;
  return { zoom, panX: (cw - w * zoom) / 2, panY: (ch - h * zoom) / 2 };
}

function draw(ctx: CanvasRenderingContext2D, el: HTMLCanvasElement, s: EditorState, view: View, redraw: () => void) {
  const dpr = window.devicePixelRatio || 1;
  const { canvas, people, reference } = s.scene;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#2a2a31";
  ctx.fillRect(0, 0, el.width, el.height);
  ctx.setTransform(view.zoom * dpr, 0, 0, view.zoom * dpr, view.panX * dpr, view.panY * dpr);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (reference) {
    const img = cachedImage(reference.dataUrl, redraw);
    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, canvas.width, canvas.height);
      ctx.clip();
      ctx.globalAlpha = reference.opacity;
      ctx.drawImage(img, reference.x, reference.y, img.naturalWidth * reference.scale, img.naturalHeight * reference.scale);
      ctx.restore();
    }
  }
  if (isFrontView(s.camera3d)) {
    drawHidden(ctx, people, { showPart: (p, part) => p.editParts[part] });
    drawPose(ctx, people, { showPart: (p, part) => p.editParts[part] });
  } else {
    // Preview of a re-render: the pose stays editable underneath, faded.
    ctx.save();
    ctx.globalAlpha = 0.3;
    drawPose(ctx, people, { showPart: (p, part) => p.editParts[part] });
    ctx.restore();
    drawPose(ctx, viewPeople(people, s.camera3d, canvas), { showPart: (p, part) => p.editParts[part] });
  }

  const px = 1 / view.zoom;
  const sel = s.selection;
  const person = sel && people.find((p) => p.id === sel.personId);
  if (person) {
    const h = personHandles(person, HIT_PX * px);
    if (h) {
      ctx.strokeStyle = "#ffbf47";
      ctx.lineWidth = 1.5 * px;
      ctx.setLineDash([6 * px, 4 * px]);
      ctx.strokeRect(h.box.minX, h.box.minY, h.box.maxX - h.box.minX, h.box.maxY - h.box.minY);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo((h.box.minX + h.box.maxX) / 2, h.box.minY);
      ctx.lineTo(h.rotate.x, h.rotate.y);
      ctx.stroke();
      ctx.fillStyle = "#ffbf47";
      ctx.beginPath();
      ctx.arc(h.rotate.x, h.rotate.y, 6 * px, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(h.scale.x - 6 * px, h.scale.y - 6 * px, 12 * px, 12 * px);
    }
  }
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2 * px;
  for (const n of s.selectedNodes) {
    const k = people.find((p) => p.id === n.personId)?.[n.set][n.index];
    if (!k || !(isVisible(k) || hasPlace(k))) continue;
    ctx.beginPath();
    ctx.arc(k.x, k.y, 8 * px, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (s.showLabels) {
    ctx.font = `${11 * px}px system-ui, sans-serif`;
    ctx.fillStyle = "#fff";
    for (const p of people) {
      for (const set of editableSets(p)) {
        if (set === "face") continue;
        p[set].forEach((k, i) => {
          if (!isVisible(k)) return;
          const label = set === "body" ? pointName(set, i) : String(i);
          ctx.fillText(label, k.x + 6 * px, k.y - 6 * px);
        });
      }
    }
  }
}

export default function CanvasEditor() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View>({ zoom: 1, panX: 20, panY: 20 });
  const dragRef = useRef<Drag | null>(null);
  const frame = useRef(0);
  const [zoomLabel, setZoomLabel] = useState(100);
  const canvasSize = useEditor((s) => s.scene.canvas);

  const redraw = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = canvasRef.current;
      const ctx = el?.getContext("2d");
      if (el && ctx) draw(ctx, el, useEditor.getState(), viewRef.current, redraw);
    });
  }, []);

  const setView = useCallback(
    (v: View) => {
      viewRef.current = v;
      setZoomLabel(Math.round(v.zoom * 100));
      redraw();
    },
    [redraw],
  );

  const fit = useCallback(() => {
    const wrap = wrapRef.current;
    const { width, height } = useEditor.getState().scene.canvas;
    if (wrap) setView(fitView(wrap, width, height));
  }, [setView]);

  useEffect(() => useEditor.subscribe(redraw), [redraw]);
  useEffect(fit, [canvasSize.width, canvasSize.height, fit]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const el = canvasRef.current;
    if (!wrap || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      el.width = Math.max(1, Math.round(wrap.clientWidth * dpr));
      el.height = Math.max(1, Math.round(wrap.clientHeight * dpr));
      redraw();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [redraw]);

  const toCanvas = (e: { clientX: number; clientY: number }): Vec2 => {
    const r = canvasRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (e.clientX - r.left - v.panX) / v.zoom, y: (e.clientY - r.top - v.panY) / v.zoom };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = useEditor.getState();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const at = toCanvas(e);
    const screen = { x: e.clientX, y: e.clientY };
    if (e.button === 1 || e.button === 2) {
      dragRef.current = { kind: "pan", last: screen };
      return;
    }
    const hit = hitTest(s.scene.people, at, HIT_PX / viewRef.current.zoom, s.selection?.personId ?? null);
    const key = `drag-${++dragCounter}`;
    if (!hit) {
      s.select(null);
      const r = s.scene.reference;
      const size = r && imageSizes.get(r.dataUrl);
      const onImage =
        r && size && at.x >= r.x && at.y >= r.y && at.x <= r.x + size.width * r.scale && at.y <= r.y + size.height * r.scale;
      dragRef.current = r && !r.locked && onImage ? { kind: "reference", key, last: at } : { kind: "pan", last: screen };
      return;
    }
    const person = s.scene.people.find((p) => p.id === hit.personId)!;
    if (hit.kind === "point") {
      const k = person[hit.set][hit.index];
      const node = { personId: hit.personId, set: hit.set, index: hit.index };
      const inGroup = s.selectedNodes.some((n) => sameNode(n, node));
      if (e.shiftKey) {
        s.toggleNode(node);
        // Shift+click that removes a point starts no drag.
        dragRef.current = inGroup ? null : { kind: "points", key, last: at };
      } else if (inGroup && s.selectedNodes.length > 1) {
        // Dragging one point of a group moves the whole group.
        dragRef.current = { kind: "points", key, last: at };
      } else {
        s.select({ personId: hit.personId, point: { set: hit.set, index: hit.index } });
        dragRef.current = { kind: "point", key, ...node, offset: { x: k.x - at.x, y: k.y - at.y } };
      }
    } else if (hit.kind === "bone") {
      s.select({ personId: hit.personId, point: null });
      dragRef.current = { kind: "person", key, personId: hit.personId, last: at };
    } else {
      const h = personHandles(person, HIT_PX / viewRef.current.zoom)!;
      const center = { x: (h.box.minX + h.box.maxX) / 2, y: (h.box.minY + h.box.maxY) / 2 };
      dragRef.current =
        hit.kind === "rotate"
          ? { kind: "rotate", key, personId: hit.personId, center, lastAngle: Math.atan2(at.y - center.y, at.x - center.x) }
          : { kind: "scale", key, personId: hit.personId, center, lastDist: Math.hypot(at.x - center.x, at.y - center.y) };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const { dispatch } = useEditor.getState();
    if (d.kind === "pan") {
      const v = viewRef.current;
      setView({ ...v, panX: v.panX + e.clientX - d.last.x, panY: v.panY + e.clientY - d.last.y });
      d.last = { x: e.clientX, y: e.clientY };
      return;
    }
    const at = toCanvas(e);
    switch (d.kind) {
      case "point":
        dispatch(
          { type: "setPoint", personId: d.personId, set: d.set, index: d.index, patch: { x: at.x + d.offset.x, y: at.y + d.offset.y } },
          { coalesce: d.key },
        );
        break;
      case "points":
        dispatch(
          { type: "movePoints", nodes: useEditor.getState().selectedNodes, dx: at.x - d.last.x, dy: at.y - d.last.y },
          { coalesce: d.key },
        );
        d.last = at;
        break;
      case "person":
        dispatch({ type: "translatePerson", personId: d.personId, dx: at.x - d.last.x, dy: at.y - d.last.y }, { coalesce: d.key });
        d.last = at;
        break;
      case "reference": {
        const r = useEditor.getState().scene.reference;
        if (r) dispatch({ type: "updateReference", patch: { x: r.x + at.x - d.last.x, y: r.y + at.y - d.last.y } }, { coalesce: d.key });
        d.last = at;
        break;
      }
      case "rotate": {
        const angle = Math.atan2(at.y - d.center.y, at.x - d.center.x);
        dispatch({ type: "rotatePerson", personId: d.personId, radians: angle - d.lastAngle, center: d.center }, { coalesce: d.key });
        d.lastAngle = angle;
        break;
      }
      case "scale": {
        const dist = Math.hypot(at.x - d.center.x, at.y - d.center.y);
        if (d.lastDist > 1 && dist > 1) {
          dispatch({ type: "scalePerson", personId: d.personId, factor: dist / d.lastDist, center: d.center }, { coalesce: d.key });
          d.lastDist = dist;
        }
        break;
      }
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const r = canvasRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    const zoom = Math.min(20, Math.max(0.05, v.zoom * Math.exp(-e.deltaY * 0.0015)));
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    setView({ zoom, panX: mx - ((mx - v.panX) / v.zoom) * zoom, panY: my - ((my - v.panY) / v.zoom) * zoom });
  };

  const zoomBy = (k: number) => {
    const wrap = wrapRef.current;
    const v = viewRef.current;
    const cx = (wrap?.clientWidth ?? 0) / 2;
    const cy = (wrap?.clientHeight ?? 0) / 2;
    const zoom = Math.min(20, Math.max(0.05, v.zoom * k));
    setView({ zoom, panX: cx - ((cx - v.panX) / v.zoom) * zoom, panY: cy - ((cy - v.panY) / v.zoom) * zoom });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const s = useEditor.getState();
    const sel = s.selection;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const dir = arrows[e.key];
    if (dir && sel) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const person = s.scene.people.find((p) => p.id === sel.personId);
      if (!person) return;
      const key = `nudge-${sel.personId}-${sel.point?.set}-${sel.point?.index}-${s.selectedNodes.length}`;
      if (s.selectedNodes.length > 1) {
        s.dispatch({ type: "movePoints", nodes: s.selectedNodes, dx: dir[0] * step, dy: dir[1] * step }, { coalesce: key });
      } else if (sel.point) {
        const k = person[sel.point.set][sel.point.index];
        s.dispatch(
          { type: "setPoint", personId: sel.personId, ...sel.point, patch: { x: k.x + dir[0] * step, y: k.y + dir[1] * step } },
          { coalesce: key },
        );
      } else {
        s.dispatch({ type: "translatePerson", personId: sel.personId, dx: dir[0] * step, dy: dir[1] * step }, { coalesce: key });
      }
    } else if ((e.key === "Delete" || e.key === "Backspace") && sel) {
      e.preventDefault();
      if (s.selectedNodes.length > 1) {
        s.dispatch({
          type: "batch",
          commands: s.selectedNodes.map((n) => ({ type: "setPointVisible" as const, ...n, visible: false })),
        });
      } else if (sel.point) s.dispatch({ type: "setPointVisible", personId: sel.personId, ...sel.point, visible: false });
      else s.deletePerson(sel.personId);
    } else if (e.key === "Escape") {
      s.select(null);
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLCanvasElement>) => {
    const items = Array.from(e.clipboardData.items);
    const image = items.find((i) => i.kind === "file" && i.type.startsWith("image/"))?.getAsFile();
    if (image) {
      e.preventDefault();
      void setReferenceFromFile(image);
      return;
    }
    const text = e.clipboardData.getData("text/plain");
    if (!text.trim()) return;
    e.preventDefault();
    const imported = parseImport(text);
    if (!imported) return;
    if (useEditor.getState().scene.people.length === 0) applyImport(imported, "replace");
    else requestImport(imported);
  };

  return (
    <section className="canvas-area" aria-label="Pose canvas">
      <div className="canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="application"
          aria-label="Pose editor canvas. Drag points or bones; Shift+click adds or removes points, and dragging one moves them all; arrow keys nudge the selection (Shift: 10 px); Delete hides the selected points or deletes the person; Ctrl+V pastes a pose JSON or an image."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onWheel={onWheel}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
      <div className="canvas-tools" role="toolbar" aria-label="View">
        <button type="button" onClick={() => zoomBy(1 / 1.25)} aria-label="Zoom out">
          −
        </button>
        <output aria-label="Zoom level">{zoomLabel}%</output>
        <button type="button" onClick={() => zoomBy(1.25)} aria-label="Zoom in">
          +
        </button>
        <button type="button" onClick={fit}>
          Fit
        </button>
      </div>
    </section>
  );
}
