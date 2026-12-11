import { computed, signal } from '@angular/core';

export const LIGHTBOX_MIN_SCALE = 1;
export const LIGHTBOX_MAX_SCALE = 3;
export const LIGHTBOX_DOUBLE_TAP_SCALE = 2.25;
export const LIGHTBOX_ZOOM_STEP = 0.5;

const DOUBLE_TAP_DELAY_MS = 300;
const DOUBLE_TAP_MAX_DISTANCE_PX = 36;
const SWIPE_THRESHOLD_PX = 48;
const TAP_MAX_MOVEMENT_PX = 12;
const FALLBACK_STAGE_DIMENSION_PX = 360;
const WHEEL_LINE_HEIGHT_PX = 24;
const WHEEL_PAGE_HEIGHT_PX = 360;
const WHEEL_ZOOM_SENSITIVITY = 0.002;
const MAX_WHEEL_SCALE_DELTA = 0.25;

interface PointerPoint {
  readonly x: number;
  readonly y: number;
}

export interface LightboxGestureCallbacks {
  readonly hasMultiple: () => boolean;
  readonly getBaseDimensions: () => { readonly width: number; readonly height: number };
  readonly onSwipeNext: () => void;
  readonly onSwipePrevious: () => void;
}

/**
 * Signal-backed Pointer Events gesture controller for ImageLightboxComponent.
 * Supports pinch-to-zoom (1x..3x), double-tap zoom toggle (1x <-> 2.25x),
 * bounded drag-to-pan while zoomed, and horizontal swipe navigation at 1x.
 */
export class LightboxGestureController {
  readonly scale = signal(LIGHTBOX_MIN_SCALE);
  readonly translateX = signal(0);
  readonly translateY = signal(0);
  readonly isGesturing = signal(false);

  readonly isZoomed = computed(() => this.scale() > LIGHTBOX_MIN_SCALE + 0.01);
  readonly canZoomIn = computed(() => this.scale() < LIGHTBOX_MAX_SCALE - 0.01);
  readonly canZoomOut = computed(() => this.scale() > LIGHTBOX_MIN_SCALE + 0.01);

  private readonly panBounds = computed(() => this.getPanBounds(this.scale()));
  readonly canPanLeft = computed(
    () => this.isZoomed() && this.translateX() < this.panBounds().maxX - 0.01,
  );
  readonly canPanRight = computed(
    () => this.isZoomed() && this.translateX() > -this.panBounds().maxX + 0.01,
  );
  readonly canPanUp = computed(
    () => this.isZoomed() && this.translateY() < this.panBounds().maxY - 0.01,
  );
  readonly canPanDown = computed(
    () => this.isZoomed() && this.translateY() > -this.panBounds().maxY + 0.01,
  );

  readonly zoomLabel = computed(() => {
    const rounded = Math.round(this.scale() * 100) / 100;
    return Number.isInteger(rounded) ? `${rounded}x` : `${Number(rounded.toFixed(2))}x`;
  });

  readonly transform = computed(
    () => `translate3d(${this.translateX()}px, ${this.translateY()}px, 0) scale(${this.scale()})`,
  );

  private readonly activePointers = new Map<number, PointerPoint>();
  private pinchStartDistance = 0;
  private pinchStartScale = LIGHTBOX_MIN_SCALE;
  private pinchStartMidpoint: PointerPoint = { x: 0, y: 0 };
  private pinchStartTranslateX = 0;
  private pinchStartTranslateY = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginTranslateX = 0;
  private dragOriginTranslateY = 0;
  private gestureMovedDistance = 0;
  private didPinch = false;
  private lastTapTime = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  constructor(private readonly callbacks: LightboxGestureCallbacks) {}

  zoomIn(): void {
    this.setZoom(this.scale() + LIGHTBOX_ZOOM_STEP);
  }

  zoomOut(): void {
    this.setZoom(this.scale() - LIGHTBOX_ZOOM_STEP);
  }

  zoomByWheelDelta(deltaY: number, deltaMode = 0): void {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;

    let normalizedPixels = deltaY;
    if (deltaMode === 1) {
      normalizedPixels = deltaY * WHEEL_LINE_HEIGHT_PX;
    } else if (deltaMode === 2) {
      normalizedPixels = deltaY * WHEEL_PAGE_HEIGHT_PX;
    }

    const rawScaleDelta = -normalizedPixels * WHEEL_ZOOM_SENSITIVITY;
    const clampedDelta = Math.min(
      MAX_WHEEL_SCALE_DELTA,
      Math.max(-MAX_WHEEL_SCALE_DELTA, rawScaleDelta),
    );
    const nextScale = Math.round((this.scale() + clampedDelta) * 1000) / 1000;
    this.setZoom(nextScale);
  }

  panBy(dx: number, dy: number): void {
    if (!this.isZoomed()) return;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const clamped = this.clampPan(this.translateX() + dx, this.translateY() + dy, this.scale());
    this.translateX.set(clamped.x);
    this.translateY.set(clamped.y);
  }

  reset(): void {
    this.scale.set(LIGHTBOX_MIN_SCALE);
    this.translateX.set(0);
    this.translateY.set(0);
    this.isGesturing.set(false);
    this.activePointers.clear();
    this.didPinch = false;
    this.gestureMovedDistance = 0;
  }

  toggleDoubleTapZoom(): void {
    if (this.isZoomed()) {
      this.reset();
    } else {
      this.setZoom(LIGHTBOX_DOUBLE_TAP_SCALE);
    }
  }

  onPointerDown(event: PointerEvent, stageElement?: HTMLElement | null): void {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    if (stageElement && typeof stageElement.setPointerCapture === 'function') {
      try {
        stageElement.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic PointerEvents without active browser pointer IDs.
      }
    }

    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.isGesturing.set(true);

    if (this.activePointers.size === 1) {
      this.didPinch = false;
      this.gestureMovedDistance = 0;
      this.dragStartX = event.clientX;
      this.dragStartY = event.clientY;
      this.dragOriginTranslateX = this.translateX();
      this.dragOriginTranslateY = this.translateY();
    } else if (this.activePointers.size === 2) {
      this.beginPinch();
    }
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.activePointers.has(event.pointerId)) {
      return;
    }

    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.activePointers.size >= 2) {
      this.updatePinch();
      return;
    }

    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;
    this.gestureMovedDistance = Math.max(this.gestureMovedDistance, Math.hypot(dx, dy));

    if (this.isZoomed()) {
      const clamped = this.clampPan(
        this.dragOriginTranslateX + dx,
        this.dragOriginTranslateY + dy,
        this.scale(),
      );
      this.translateX.set(clamped.x);
      this.translateY.set(clamped.y);
      return;
    }

    if (this.callbacks.hasMultiple() && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) {
      this.translateX.set(dx * 0.45);
      this.translateY.set(0);
    }
  }

  onPointerUp(event: PointerEvent): void {
    if (!this.activePointers.has(event.pointerId)) {
      return;
    }

    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;
    this.activePointers.delete(event.pointerId);

    if (this.activePointers.size === 1) {
      const remaining = Array.from(this.activePointers.values())[0];
      if (remaining) {
        this.dragStartX = remaining.x;
        this.dragStartY = remaining.y;
        this.dragOriginTranslateX = this.translateX();
        this.dragOriginTranslateY = this.translateY();
      }
      return;
    }

    this.isGesturing.set(false);

    if (this.didPinch) {
      this.didPinch = false;
      this.lastTapTime = 0;
      if (this.scale() <= LIGHTBOX_MIN_SCALE + 0.05) {
        this.reset();
      }
      return;
    }

    if (!this.isZoomed()) {
      if (
        this.callbacks.hasMultiple() &&
        Math.abs(dx) >= SWIPE_THRESHOLD_PX &&
        Math.abs(dx) > Math.abs(dy)
      ) {
        this.lastTapTime = 0;
        if (dx < 0) {
          this.callbacks.onSwipeNext();
        } else {
          this.callbacks.onSwipePrevious();
        }
        return;
      }

      this.translateX.set(0);
      this.translateY.set(0);
    }

    if (this.gestureMovedDistance <= TAP_MAX_MOVEMENT_PX) {
      this.handleTap(event.clientX, event.clientY, event.timeStamp || Date.now());
    }
  }

  onPointerCancel(event: PointerEvent): void {
    this.activePointers.delete(event.pointerId);
    if (this.activePointers.size === 0) {
      this.isGesturing.set(false);
      this.didPinch = false;
      if (!this.isZoomed()) {
        this.translateX.set(0);
        this.translateY.set(0);
      }
    }
  }

  private setZoom(targetScale: number): void {
    const clampedScale = this.clampScale(targetScale);
    this.scale.set(clampedScale);
    if (clampedScale <= LIGHTBOX_MIN_SCALE + 0.01) {
      this.scale.set(LIGHTBOX_MIN_SCALE);
      this.translateX.set(0);
      this.translateY.set(0);
      return;
    }
    const clampedPan = this.clampPan(this.translateX(), this.translateY(), clampedScale);
    this.translateX.set(clampedPan.x);
    this.translateY.set(clampedPan.y);
  }

  private beginPinch(): void {
    const points = Array.from(this.activePointers.values());
    const first = points[0];
    const second = points[1];
    if (!first || !second) return;

    this.didPinch = true;
    this.lastTapTime = 0;
    this.pinchStartDistance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
    this.pinchStartScale = this.scale();
    this.pinchStartMidpoint = {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
    };
    this.pinchStartTranslateX = this.translateX();
    this.pinchStartTranslateY = this.translateY();
  }

  private updatePinch(): void {
    const points = Array.from(this.activePointers.values());
    const first = points[0];
    const second = points[1];
    if (!first || !second) return;

    const currentDistance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
    const nextScale = this.clampScale(
      this.pinchStartScale * (currentDistance / this.pinchStartDistance),
    );
    this.scale.set(nextScale);

    if (nextScale <= LIGHTBOX_MIN_SCALE + 0.01) {
      this.translateX.set(0);
      this.translateY.set(0);
      return;
    }

    const midpointX = (first.x + second.x) / 2;
    const midpointY = (first.y + second.y) / 2;
    const clamped = this.clampPan(
      this.pinchStartTranslateX + (midpointX - this.pinchStartMidpoint.x),
      this.pinchStartTranslateY + (midpointY - this.pinchStartMidpoint.y),
      nextScale,
    );
    this.translateX.set(clamped.x);
    this.translateY.set(clamped.y);
  }

  private handleTap(x: number, y: number, timestamp: number): void {
    const elapsed = timestamp - this.lastTapTime;
    const distance = Math.hypot(x - this.lastTapX, y - this.lastTapY);

    if (
      this.lastTapTime > 0 &&
      elapsed >= 0 &&
      elapsed <= DOUBLE_TAP_DELAY_MS &&
      distance <= DOUBLE_TAP_MAX_DISTANCE_PX
    ) {
      this.lastTapTime = 0;
      this.toggleDoubleTapZoom();
      return;
    }

    this.lastTapTime = timestamp;
    this.lastTapX = x;
    this.lastTapY = y;
  }

  private clampScale(value: number): number {
    if (!Number.isFinite(value)) return LIGHTBOX_MIN_SCALE;
    return Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, value));
  }

  private getPanBounds(scale: number): { readonly maxX: number; readonly maxY: number } {
    if (scale <= LIGHTBOX_MIN_SCALE + 0.01) {
      return { maxX: 0, maxY: 0 };
    }
    const { width, height } = this.callbacks.getBaseDimensions();
    const baseWidth = width > 0 ? width : FALLBACK_STAGE_DIMENSION_PX;
    const baseHeight = height > 0 ? height : FALLBACK_STAGE_DIMENSION_PX;
    return {
      maxX: (baseWidth * (scale - 1)) / 2,
      maxY: (baseHeight * (scale - 1)) / 2,
    };
  }

  private clampPan(tx: number, ty: number, scale: number): PointerPoint {
    const { maxX, maxY } = this.getPanBounds(scale);
    if (maxX === 0 && maxY === 0) {
      return { x: 0, y: 0 };
    }
    return {
      x: Math.min(maxX, Math.max(-maxX, tx)),
      y: Math.min(maxY, Math.max(-maxY, ty)),
    };
  }
}
