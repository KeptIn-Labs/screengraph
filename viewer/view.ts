import type { Box } from './edges.js';
import type { GraphMap } from './map.js';

const MAX_SCALE = 4;
const MARGIN = 24;

/** The visible part of the map: which point is in the corner of the canvas and how large the map is drawn. */
export class View {
  private x = 0;
  private y = 0;
  private scale = 1;
  /** The whole graph stays in view when the canvas changes its size, until the reader moves the map. */
  private fitted = true;

  constructor(
    private readonly canvas: HTMLElement,
    private readonly map: GraphMap,
    /** Called with the visible part of the map whenever it changes. */
    private readonly onmove: (visible: Box) => void,
  ) {
    this.listen();
    new ResizeObserver(() => (this.fitted ? this.fit() : this.draw())).observe(canvas);
    this.fit();
  }

  fit(): void {
    this.center(this.map.bounds);
    this.fitted = true;
  }

  /** Zooms around a point of the canvas, by default its middle. */
  zoom(factor: number, at = { x: this.canvas.clientWidth / 2, y: this.canvas.clientHeight / 2 }): void {
    const scale = Math.min(MAX_SCALE, Math.max(this.fitScale() / 2, this.scale * factor));
    this.x = at.x - ((at.x - this.x) * scale) / this.scale;
    this.y = at.y - ((at.y - this.y) * scale) / this.scale;
    this.scale = scale;
    this.fitted = false;
    this.draw();
  }

  /** Puts the box in the middle, whole and at most in its natural size or in `maxScale`. */
  center(box: Box, maxScale = 1): void {
    this.scale = Math.min(maxScale, this.scaleOf(box));
    this.x = this.canvas.clientWidth / 2 - (box.x + box.width / 2) * this.scale;
    this.y = this.canvas.clientHeight / 2 - (box.y + box.height / 2) * this.scale;
    this.fitted = false;
    this.draw();
  }

  /** Moves the map by the smallest distance that brings the box into the canvas. */
  reveal(box: Box): void {
    const shift = (start: number, length: number, available: number) => {
      if (start < MARGIN || length > available - 2 * MARGIN) return MARGIN - start;
      return Math.min(0, available - MARGIN - (start + length));
    };
    const left = this.x + box.x * this.scale;
    const top = this.y + box.y * this.scale;
    if (this.fitted) return;
    this.x += shift(left, box.width * this.scale, this.canvas.clientWidth);
    this.y += shift(top, box.height * this.scale, this.canvas.clientHeight);
    this.draw();
  }

  private fitScale(): number {
    return this.scaleOf(this.map.bounds);
  }

  /** The largest scale, up to the natural size, in which the whole box fits into the canvas. */
  scaleOf({ width, height }: { width: number; height: number }): number {
    const available = { width: this.canvas.clientWidth - 2 * MARGIN, height: this.canvas.clientHeight - 2 * MARGIN };
    return Math.max(0.01, Math.min(1, available.width / width, available.height / height));
  }

  private draw(): void {
    const visible = {
      x: -this.x / this.scale,
      y: -this.y / this.scale,
      width: this.canvas.clientWidth / this.scale,
      height: this.canvas.clientHeight / this.scale,
    };
    this.map.draw(visible, this.scale);
    this.map.element.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.scale})`;
    this.onmove(visible);
  }

  private listen(): void {
    const { canvas } = this;
    const pointIn = (event: MouseEvent) => {
      const { left, top } = canvas.getBoundingClientRect();
      return { x: event.clientX - left, y: event.clientY - top };
    };

    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const pixels = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 16;
        // Browsers send a trackpad pinch as a wheel with Ctrl and much smaller steps.
        this.zoom(Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.0015)), pointIn(event));
      },
      { passive: false },
    );
    // Safari sends a pinch as gesture events, which TypeScript does not know.
    let pinched = 1;
    canvas.addEventListener('gesturestart', (event) => {
      event.preventDefault();
      pinched = 1;
    });
    canvas.addEventListener('gesturechange', (event) => {
      event.preventDefault();
      const gesture = event as MouseEvent & { scale: number };
      this.zoom(gesture.scale / pinched, pointIn(gesture));
      pinched = gesture.scale;
    });

    let last: { x: number; y: number } | undefined;
    let dragged = false;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      last = { x: event.clientX, y: event.clientY };
      dragged = false;
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!last || !event.isPrimary) return;
      const moved = { x: event.clientX - last.x, y: event.clientY - last.y };
      // A small movement is still a click on a card.
      if (!dragged && Math.hypot(moved.x, moved.y) < 4) return;
      if (!dragged) canvas.setPointerCapture(event.pointerId);
      dragged = true;
      last = { x: event.clientX, y: event.clientY };
      this.x += moved.x;
      this.y += moved.y;
      this.fitted = false;
      this.draw();
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => (last = undefined));
    canvas.addEventListener(
      'click',
      (event) => {
        // A click from the keyboard has no `detail` and never ends a drag.
        if (dragged && event.detail > 0) event.stopPropagation();
        dragged = false;
      },
      { capture: true },
    );
    // Focus on a card outside the canvas makes the browser scroll it; the map moves instead.
    canvas.addEventListener('scroll', () => canvas.scrollTo(0, 0));
  }
}
