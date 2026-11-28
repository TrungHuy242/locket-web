// Native iOS-grade Bottom Sheet touch gesture hook:
// - Updates sheet DOM transform (translate3d) & backdrop opacity directly during touchmove (0 React re-renders)
// - Registers native touchmove with { passive: false } so iOS Safari pull-to-refresh / overscroll is prevented cleanly
// - Distinguishes horizontal carousel swipes (e.g. Film/CCD filter strip) from vertical sheet dismissal
// - Applies rubber-band elastic resistance when dragging upward past resting position
// - Supports fast velocity flick dismissal & locks background scroll (body + vertical .pager) while open
import { useCallback, useEffect, useRef } from 'react';

export const IOS_SHEET_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
export const IOS_SHEET_DURATION_MS = 380;

function isDesktopModal() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 769px)').matches;
}

function rubberBand(negDelta) {
  // Smooth iOS-style upward elastic resistance, capped around -38px
  const abs = Math.abs(negDelta);
  return -Math.min(38, Math.pow(abs, 0.72) * 1.55);
}

export function useBottomSheetGesture({
  open,
  sheetRef,
  backdropRef,
  scrollRef,
  onClose,
  dismissRatio = 0.28,
  velocityThreshold = 0.45, // px/ms (~450 px/s)
}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closingRef = useRef(false);

  // Lock background scroll (html, body, and Locket's vertical .pager) while the sheet is open
  useEffect(() => {
    if (!open) return undefined;
    const html = document.documentElement;
    const body = document.body;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;

    html.classList.add('sheet-scroll-lock');
    body.classList.add('sheet-scroll-lock');
    body.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';

    return () => {
      html.classList.remove('sheet-scroll-lock');
      body.classList.remove('sheet-scroll-lock');
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
    };
  }, [open]);

  // Smooth animated dismiss reusable by tap-outside backdrop, Escape key, close button, or gesture flick
  const dismissAnimated = useCallback((durationMs = 300) => {
    if (closingRef.current) return;
    closingRef.current = true;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;

    if (!sheet || isDesktopModal()) {
      if (sheet) {
        sheet.style.transition = `transform 220ms ${IOS_SHEET_EASE}, opacity 180ms ease`;
        sheet.style.transform = 'translate3d(-50%, 24px, 0) scale(0.96)';
        sheet.style.opacity = '0';
      }
      if (backdrop) {
        backdrop.style.transition = 'opacity 180ms ease';
        backdrop.style.opacity = '0';
      }
      setTimeout(() => {
        closingRef.current = false;
        onCloseRef.current?.();
      }, 190);
      return;
    }

    const dur = Math.max(160, Math.min(340, Math.round(durationMs)));
    sheet.style.transition = `transform ${dur}ms ${IOS_SHEET_EASE}`;
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    if (backdrop) {
      backdrop.style.transition = `opacity ${dur}ms ease`;
      backdrop.style.opacity = '0';
    }
    setTimeout(() => {
      closingRef.current = false;
      onCloseRef.current?.();
    }, dur);
  }, [backdropRef, sheetRef]);

  // Reset inline transform when opening and attach native touch listeners ({ passive: false })
  useEffect(() => {
    if (!open) return undefined;
    closingRef.current = false;
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet) return undefined;

    // Clear stale inline styles from any prior close cycle
    sheet.style.transition = '';
    sheet.style.transform = '';
    sheet.style.opacity = '';
    if (backdrop) {
      backdrop.style.transition = '';
      backdrop.style.opacity = '';
    }

    // Prevent background touch-scrolling through the dimmed backdrop
    const onBackdropTouchMove = (e) => {
      e.preventDefault();
    };
    backdrop?.addEventListener('touchmove', onBackdropTouchMove, { passive: false });

    const state = {
      active: false,
      direction: null, // null | 'horizontal' | 'vertical'
      dragging: false,
      startX: 0,
      startY: 0,
      anchorY: 0,
      currentOffset: 0,
      lastY: 0,
      lastTime: 0,
      velocityY: 0,
      fromHandle: false,
      inHorizontal: false,
    };

    const isScrollableHorizontal = (target) => {
      let el = target;
      while (el && el !== sheet) {
        if (el.dataset?.horizontalScroll === 'true') return true;
        if (el.scrollWidth > el.clientWidth + 2) {
          const ox = window.getComputedStyle(el).overflowX;
          if (ox === 'auto' || ox === 'scroll') return true;
        }
        el = el.parentElement;
      }
      return false;
    };

    const onTouchStart = (e) => {
      if (closingRef.current || isDesktopModal() || e.touches.length !== 1) return;
      const t = e.touches[0];
      state.active = true;
      state.direction = null;
      state.dragging = false;
      state.startX = t.clientX;
      state.startY = t.clientY;
      state.anchorY = t.clientY;
      state.currentOffset = 0;
      state.lastY = t.clientY;
      state.lastTime = performance.now();
      state.velocityY = 0;
      state.fromHandle = !!e.target?.closest?.('[data-sheet-handle="true"]');
      state.inHorizontal = isScrollableHorizontal(e.target);
    };

    const onTouchMove = (e) => {
      if (!state.active || closingRef.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - state.startX;
      const dy = t.clientY - state.startY;

      // Determine gesture axis once finger moves past dead-zone
      if (!state.direction) {
        if (Math.hypot(dx, dy) < 6) return;
        const horizontalBias = state.inHorizontal ? 0.9 : 1.2;
        if (Math.abs(dx) > Math.abs(dy) * horizontalBias) {
          state.direction = 'horizontal';
          return;
        }
        state.direction = 'vertical';
      }

      if (state.direction === 'horizontal') return;

      const scroller = scrollRef?.current;
      const scrollTop = scroller ? scroller.scrollTop : 0;

      // If starting inside scrolled content, allow normal vertical scroll until reaching the top
      if (!state.dragging) {
        if (!state.fromHandle && scrollTop > 1) {
          state.anchorY = t.clientY;
          return;
        }
        // Inside scroll container at scrollTop === 0: dragging UP scrolls down normally if content overflows
        const hasMoreBelow = scroller && scroller.scrollHeight > scroller.clientHeight + 2;
        if (!state.fromHandle && dy < 0 && hasMoreBelow) {
          return;
        }
        state.dragging = true;
        state.anchorY = t.clientY;
        sheet.style.transition = 'none';
        if (backdrop) backdrop.style.transition = 'none';
      }

      // Take full control of the gesture (requires { passive: false })
      if (e.cancelable) e.preventDefault();

      const rawDelta = t.clientY - state.anchorY;
      const now = performance.now();
      const dt = Math.max(1, now - state.lastTime);
      const instantVel = (t.clientY - state.lastY) / dt; // px/ms
      state.velocityY = state.velocityY * 0.45 + instantVel * 0.55;
      state.lastY = t.clientY;
      state.lastTime = now;

      let offset = 0;
      if (rawDelta >= 0) {
        offset = rawDelta;
      } else {
        // Elastic rubber-band resistance when dragging upward past top resting point
        offset = rubberBand(rawDelta);
      }

      state.currentOffset = offset;
      sheet.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;

      if (backdrop) {
        const h = sheet.offsetHeight || 420;
        const progress = offset > 0 ? Math.min(1, offset / h) : 0;
        backdrop.style.opacity = String(Math.max(0, 1 - progress).toFixed(3));
      }
    };

    const onTouchEnd = () => {
      if (!state.active) return;
      const wasDragging = state.dragging;
      const offset = state.currentOffset;
      const vel = state.velocityY;
      state.active = false;
      state.dragging = false;
      state.direction = null;

      if (!wasDragging) return;

      const h = sheet.offsetHeight || 420;
      const thresholdPx = Math.max(92, h * dismissRatio);
      const shouldDismiss = offset > thresholdPx || (vel > velocityThreshold && offset > 22);

      if (shouldDismiss) {
        const remaining = Math.max(0, h - offset);
        const speed = Math.max(0.85, vel);
        const estDuration = Math.min(310, Math.max(165, remaining / speed));
        dismissAnimated(estDuration);
      } else {
        // Snap smoothly back to resting position (also resolves upward rubber-band rebound)
        sheet.style.transition = `transform ${IOS_SHEET_DURATION_MS}ms ${IOS_SHEET_EASE}`;
        sheet.style.transform = 'translate3d(0, 0, 0)';
        if (backdrop) {
          backdrop.style.transition = `opacity 260ms ease`;
          backdrop.style.opacity = '1';
        }
      }
    };

    sheet.addEventListener('touchstart', onTouchStart, { passive: true });
    sheet.addEventListener('touchmove', onTouchMove, { passive: false });
    sheet.addEventListener('touchend', onTouchEnd, { passive: true });
    sheet.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      backdrop?.removeEventListener('touchmove', onBackdropTouchMove);
      sheet.removeEventListener('touchstart', onTouchStart);
      sheet.removeEventListener('touchmove', onTouchMove);
      sheet.removeEventListener('touchend', onTouchEnd);
      sheet.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [open, sheetRef, backdropRef, scrollRef, dismissRatio, velocityThreshold, dismissAnimated]);

  return { dismissAnimated };
}
