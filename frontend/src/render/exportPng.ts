import type { CanvasSize, Person } from "../model/types";
import { rasterizePose } from "./rasterize";

export function renderSkeletonCanvas(size: CanvasSize, people: readonly Person[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(size.width);
  canvas.height = Math.round(size.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw on a canvas.");
  const raster = rasterizePose(canvas.width, canvas.height, people);
  const image = ctx.createImageData(canvas.width, canvas.height);
  image.data.set(raster.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function skeletonPng(size: CanvasSize, people: readonly Person[]): Promise<Blob> {
  const canvas = renderSkeletonCanvas(size, people);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The PNG could not be created."))), "image/png"),
  );
}
