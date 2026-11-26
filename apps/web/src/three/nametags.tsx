import { useFrame } from "@react-three/fiber";
import { useEffect, type RefObject } from "react";
import * as THREE from "three";

/** Height above the feet where the bottom of the name tag sits. */
const TAG_HEIGHT = 2.18;

/**
 * Links 3D anchors (avatar groups) to DOM name tags rendered outside the canvas.
 * Positions are projected once per frame and written straight to `style.transform`.
 */
export class TagRegistry {
  readonly anchors = new Map<string, THREE.Object3D>();
  readonly elements = new Map<string, HTMLElement>();
  /** Tag sizes, kept by a ResizeObserver so the per-frame projection never forces a layout. */
  readonly sizes = new WeakMap<HTMLElement, { w: number; h: number }>();
  private readonly observer =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          for (const e of entries) {
            const el = e.target as HTMLElement;
            this.sizes.set(el, { w: el.offsetWidth, h: el.offsetHeight });
          }
        });

  element(id: string) {
    return (el: HTMLElement | null) => {
      const old = this.elements.get(id);
      if (old && old !== el) this.observer?.unobserve(old);
      if (el) {
        this.elements.set(id, el);
        this.observer?.observe(el);
      } else this.elements.delete(id);
    };
  }

  size(el: HTMLElement): { w: number; h: number } {
    let s = this.sizes.get(el);
    if (!s) {
      s = { w: el.offsetWidth, h: el.offsetHeight };
      this.sizes.set(el, s);
    }
    return s;
  }
}

export function useTagAnchor(registry: TagRegistry, id: string, ref: RefObject<THREE.Object3D | null>): void {
  useEffect(() => {
    const object = ref.current;
    if (!object) return;
    registry.anchors.set(id, object);
    return () => {
      if (registry.anchors.get(id) === object) registry.anchors.delete(id);
    };
  }, [registry, id, ref]);
}

const v = new THREE.Vector3();
const TOP_SAFE_PX = 64;
const written = new WeakMap<HTMLElement, string>();

/** Mounted last in the scene so it runs after the camera and avatars have moved this frame. */
export function TagProjector({ registry }: { registry: TagRegistry }) {
  // Priority must stay 0: a positive priority would switch R3F to manual rendering.
  useFrame(({ camera, size }) => {
    const placed: { el: HTMLElement; x: number; y: number; w: number; h: number }[] = [];
    for (const [id, el] of registry.elements) {
      const anchor = registry.anchors.get(id);
      if (!anchor) {
        el.style.visibility = "hidden";
        continue;
      }
      anchor.getWorldPosition(v);
      v.y += TAG_HEIGHT + (typeof anchor.userData["tagOffset"] === "number" ? anchor.userData["tagOffset"] : 0);
      v.project(camera);
      const hidden = v.z > 1 || v.z < -1;
      const visibility = hidden ? "hidden" : "visible";
      if (el.style.visibility !== visibility) el.style.visibility = visibility;
      if (hidden) continue;
      const { w, h } = registry.size(el);
      placed.push({ el, x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height, w, h });
    }
    // Tags of guests standing close together would overlap: nudge the farther ones (higher on screen) up.
    placed.sort((a, b) => b.y - a.y);
    for (let i = 0; i < placed.length; i++) {
      const tag = placed[i] as (typeof placed)[number];
      for (let j = 0; j < i; j++) {
        const other = placed[j] as (typeof placed)[number];
        const overlapX = Math.abs(tag.x - other.x) < (tag.w + other.w) / 2 + 4;
        const overlapY = tag.y > other.y - other.h - 4 && tag.y - tag.h < other.y;
        if (overlapX && overlapY) tag.y = other.y - other.h - 4;
      }
      // Keep tags (and their speech bubbles) below the top HUD instead of off-screen.
      tag.y = Math.max(tag.y, tag.h + TOP_SAFE_PX);
      const transform = `translate3d(${tag.x.toFixed(1)}px, ${tag.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      // Compare with what we last wrote: the browser normalises style strings when read back.
      if (written.get(tag.el) !== transform) {
        written.set(tag.el, transform);
        tag.el.style.transform = transform;
      }
    }
  });
  return null;
}
