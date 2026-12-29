import { detectGesture, detectTwoHandControl } from "./gesture-detector.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createControls({
  cursor,
  stage,
  stageCursor,
  onGesture,
  onAction,
  onControlState,
}) {
  let enabled = true;
  let previousControlGesture = null;

  let cursorX = window.innerWidth / 2;
  let cursorY = window.innerHeight / 2;
  let anchorHandX = 0;
  let anchorHandY = 0;
  let anchorCursorX = cursorX;
  let anchorCursorY = cursorY;
  let wasActive = false;

  let scrollAnchorY = 0;
  let scrollActive = false;

  let swipeStartY = null;
  let swipeTriggered = false;
  const swipeThreshold = 0.20;
  const scrollSensitivity = 1200;
  const smoothening = 5;

  let isPinching = false;
  let pinchTarget = null;
  let dragState = null;

  function updateCursor(point) {
    if (!wasActive) {
      anchorHandX = point.x;
      anchorHandY = point.y;
      anchorCursorX = cursorX;
      anchorCursorY = cursorY;
      wasActive = true;
    }

    const targetX = clamp(
      anchorCursorX - (point.x - anchorHandX) * window.innerWidth,
      0,
      window.innerWidth - 1
    );
    const targetY = clamp(
      anchorCursorY + (point.y - anchorHandY) * window.innerHeight,
      0,
      window.innerHeight - 1
    );

    cursorX += (targetX - cursorX) / smoothening;
    cursorY += (targetY - cursorY) / smoothening;

    cursor.style.left = `${cursorX}px`;
    cursor.style.top = `${cursorY}px`;
    cursor.classList.add("visible");

    const stageRect = stage.getBoundingClientRect();
    const localX = clamp(cursorX - stageRect.left, 0, stageRect.width);
    const localY = clamp(cursorY - stageRect.top, 0, stageRect.height);
    stageCursor.style.left = `${localX}px`;
    stageCursor.style.top = `${localY}px`;
  }

  function startPinch() {
    if (isPinching) return;
    isPinching = true;
    cursor.classList.add("pinch");
    stageCursor.classList.add("pinch");

    const hit = document.elementFromPoint(cursorX, cursorY);
    const draggable = hit?.closest("[data-gesture-draggable]");

    if (draggable) {
      const parent = draggable.offsetParent;
      const rect = draggable.getBoundingClientRect();
      const parentRect = parent.getBoundingClientRect();

      dragState = {
        element: draggable,
        parent,
        startX: cursorX,
        startY: cursorY,
        left: rect.left - parentRect.left + parent.scrollLeft,
        top: rect.top - parentRect.top + parent.scrollTop,
        width: rect.width,
        height: rect.height,
      };

      draggable.classList.add("gesture-dragging");
      pinchTarget = null;
      onAction("Pinch started · dragging the demo card");
      return;
    }

    pinchTarget = hit?.closest(
      "[data-gesture-target], button, a, [role='button'], input, select, textarea"
    ) ?? null;

    if (pinchTarget) {
      onAction("Pinch held · release to activate the target");
    } else {
      onAction("Pinch detected · move the cursor over a clickable target");
    }
  }

  function moveDrag() {
    if (!dragState) return;

    const { element, parent, startX, startY, left, top, width, height } = dragState;
    const parentWidth = parent.clientWidth;
    const parentHeight = parent.clientHeight;
    const nextLeft = clamp(
      left + cursorX - startX,
      0,
      Math.max(0, parentWidth - width)
    );
    const nextTop = clamp(
      top + cursorY - startY,
      0,
      Math.max(0, parentHeight - height)
    );

    element.style.left = `${nextLeft}px`;
    element.style.top = `${nextTop}px`;
    element.style.transform = "none";
  }

  function endPinch() {
    if (!isPinching) return;

    isPinching = false;
    cursor.classList.remove("pinch");
    stageCursor.classList.remove("pinch");

    if (dragState) {
      dragState.element.classList.remove("gesture-dragging");
      dragState = null;
      onAction("Drag completed");
      return;
    }

    if (pinchTarget && document.contains(pinchTarget) && !pinchTarget.disabled) {
      const target = pinchTarget;
      pinchTarget = null;
      target.click();
      onAction("Pinch · activated " + (target.getAttribute("aria-label") || target.textContent.trim().slice(0, 35)));
    } else {
      pinchTarget = null;
    }
  }

  function releaseAll() {
    endPinch();
    wasActive = false;
    scrollActive = false;
    swipeStartY = null;
    swipeTriggered = false;
    cursor.classList.remove("visible");
  }

  function processHands(hands) {
    const safeHands = Array.isArray(hands) ? hands : [];
    const primary = safeHands[0] ?? [];
    const second = safeHands[1] ?? [];
    const primaryGesture = primary.length ? detectGesture(primary) : "NO HAND";
    const secondGesture = second.length ? detectGesture(second) : "NO HAND";
    const controlGesture = detectTwoHandControl(safeHands);

    onGesture({
      primary: primaryGesture,
      second: secondGesture,
      handCount: safeHands.length,
      enabled,
      controlGesture,
    });

    // Edge-trigger the two-hand pause/resume commands.
    if (
      controlGesture === "TWO_HAND_FIST" &&
      previousControlGesture !== "TWO_HAND_FIST"
    ) {
      enabled = false;
      releaseAll();
      onControlState(false);
      onAction("Both fists · gesture controls paused");
    } else if (
      controlGesture === "TWO_HAND_THUMBS_UP" &&
      previousControlGesture !== "TWO_HAND_THUMBS_UP"
    ) {
      enabled = true;
      onControlState(true);
      onAction("Both thumbs up · gesture controls resumed");
    }

    previousControlGesture = controlGesture;

    if (!safeHands.length) {
      releaseAll();
      previousControlGesture = null;
      onGesture({
        primary: "NO HAND",
        second: "NO HAND",
        handCount: 0,
        enabled,
        controlGesture: null,
      });
      return;
    }

    if (!enabled) {
      releaseAll();
      return;
    }

    const hand = primary;
    const gesture = primaryGesture;

    // 1. Open-palm vertical scrolling, matching the Python anchor/delta logic.
    if (gesture === "OPEN PALM") {
      if (!scrollActive) {
        scrollAnchorY = hand[9].y;
        scrollActive = true;
      } else {
        const currentY = hand[9].y;
        const movement = scrollAnchorY - currentY;

        if (Math.abs(movement) > 0.015) {
          const scrollAmount = movement * scrollSensitivity;
          // Positive Python scroll means page-up; window.scrollBy uses positive for page-down.
          window.scrollBy({ top: -scrollAmount, left: 0, behavior: "auto" });
          scrollAnchorY = currentY;
        }
      }
    } else {
      scrollActive = false;
    }

    // 2. Victory-sign vertical swipe: up = browser back, down = browser forward.
    if (gesture === "VICTORY") {
      const currentY = hand[9].y;

      if (swipeStartY === null) {
        swipeStartY = currentY;
      } else if (!swipeTriggered) {
        const movement = swipeStartY - currentY;

        if (movement > swipeThreshold) {
          swipeTriggered = true;
          if (window.history.length > 1) {
            window.history.back();
            onAction("Victory swipe up · requested browser Back");
          } else {
            onAction("Victory swipe up · no previous history entry in this tab");
          }
        } else if (movement < -swipeThreshold) {
          swipeTriggered = true;
          window.history.forward();
          onAction("Victory swipe down · requested browser Forward");
        }
      }
    } else {
      swipeStartY = null;
      swipeTriggered = false;
    }

    // 3. Pointing and pinch both move the on-page cursor.
    if (gesture === "POINTING" || gesture === "PINCH") {
      updateCursor(hand[8]);

      if (gesture === "PINCH") {
        if (!isPinching) startPinch();
        moveDrag();
      } else {
        endPinch();
      }
    } else {
      endPinch();
      wasActive = false;
    }
  }

  processHands.reset = () => {
    releaseAll();
    enabled = true;
    previousControlGesture = null;
    onControlState(true);
  };

  return processHands;
}
