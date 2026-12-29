import { HAND_CONNECTIONS } from "./gesture-detector.js";
import { createHandTracker } from "./hand-tracker.js";
import { createControls } from "./controls.js";

const $ = (selector) => document.querySelector(selector);

const video = $("#camera");
const canvas = $("#landmark-canvas");
const context = canvas.getContext("2d");
const stage = $("#gesture-stage");
const stageCursor = $("#stage-cursor");
const virtualCursor = $("#virtual-cursor");
const startButton = $("#start-button");
const cameraView = $("#camera-view");
const statusText = $("#status-text");
const labState = $("#lab-state");
const cameraBadge = $("#camera-badge");
const gestureName = $("#gesture-name");
const confidence = $("#confidence");
const eventList = $("#event-list");
const toast = $("#toast");
const controlState = $("#control-state");

let stopTracking = null;
let eventCount = 0;
let toastTimer = null;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
}

function nowLabel() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function logEvent(message) {
  eventCount += 1;
  $("#event-count").textContent = `${String(eventCount).padStart(2, "0")} EVENTS`;

  const item = document.createElement("div");
  item.className = "event-item";

  const label = document.createElement("span");
  label.textContent = message;

  const time = document.createElement("time");
  time.textContent = nowLabel();

  item.append(label, time);
  eventList.prepend(item);

  while (eventList.children.length > 4) {
    eventList.lastElementChild.remove();
  }
}

function drawLandmarks(allHands, sourceWidth, sourceHeight) {
  const displayWidth = canvas.clientWidth;
  const displayHeight = canvas.clientHeight;
  if (!displayWidth || !displayHeight || !sourceWidth || !sourceHeight) return;

  const ratio = window.devicePixelRatio || 1;
  const backingWidth = Math.round(displayWidth * ratio);
  const backingHeight = Math.round(displayHeight * ratio);

  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth;
    canvas.height = backingHeight;
  }

  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, displayWidth, displayHeight);

  // Match object-fit: cover so the mirrored landmark overlay lines up with the video.
  const scale = Math.max(displayWidth / sourceWidth, displayHeight / sourceHeight);
  const offsetX = (displayWidth - sourceWidth * scale) / 2;
  const offsetY = (displayHeight - sourceHeight * scale) / 2;

  context.setTransform(
    ratio * scale, 0, 0, ratio * scale,
    ratio * offsetX, ratio * offsetY
  );

  for (const landmarks of allHands) {
    if (!landmarks || landmarks.length < 21) continue;

    context.lineWidth = Math.max(sourceWidth / 400, 2);
    context.strokeStyle = "rgba(197, 244, 103, .88)";

    for (const [start, end] of HAND_CONNECTIONS) {
      context.beginPath();
      context.moveTo(landmarks[start].x * sourceWidth, landmarks[start].y * sourceHeight);
      context.lineTo(landmarks[end].x * sourceWidth, landmarks[end].y * sourceHeight);
      context.stroke();
    }

    for (const landmark of landmarks) {
      context.beginPath();
      context.arc(
        landmark.x * sourceWidth,
        landmark.y * sourceHeight,
        Math.max(sourceWidth / 250, 2.5),
        0,
        Math.PI * 2
      );
      context.fillStyle = "#c5f467";
      context.fill();
    }
  }
}

function updateGestureReadout({ primary, second, handCount, enabled, controlGesture }) {
  const labels = {
    POINTING: "☝",
    PINCH: "👌",
    "OPEN PALM": "✋",
    VICTORY: "✌",
    FIST: "✊",
    "THUMBS UP": "👍",
    UNKNOWN: "…",
    "NO HAND": "✳",
  };

  gestureName.textContent = primary === "NO HAND" ? "Waiting for input" : primary;
  confidence.textContent = primary === "NO HAND" ? "—" : enabled ? "LIVE" : "PAUSED";
  $("#readout-icon").textContent = labels[primary] ?? "✳";
  $("#hand-count").textContent = handCount === 0
    ? "NO HAND"
    : `${handCount} HAND${handCount > 1 ? "S" : ""} · 21 POINTS`;
  $("#hand-total").textContent = `${handCount} / 2 HANDS`;
  $("#second-gesture").textContent = handCount > 1 ? second : "Not detected";

  const hints = {
    POINTING: "Point to move the on-page cursor",
    PINCH: "Pinch and release to click · keep pinching to drag",
    "OPEN PALM": "Move your palm up or down to scroll",
    VICTORY: "Swipe up for Back · swipe down for Forward",
    FIST: "Two fists together pause all controls",
    "THUMBS UP": "Two thumbs up together resume controls",
  };
  $("#stage-hint").textContent = hints[primary] ?? "Show a supported hand gesture";
  if (controlGesture === "TWO_HAND_FIST") {
    $("#stage-hint").textContent = "Both fists detected · pausing controls";
  } else if (controlGesture === "TWO_HAND_THUMBS_UP") {
    $("#stage-hint").textContent = "Both thumbs up detected · resuming controls";
  }
}

function setControlState(enabled) {
  controlState.textContent = enabled ? "ACTIVE" : "PAUSED";
  controlState.parentElement.classList.toggle("paused", !enabled);
}

const processGestures = createControls({
  cursor: virtualCursor,
  stage,
  stageCursor,
  onGesture: updateGestureReadout,
  onAction: (message) => {
    logEvent(message);
    if (/activated|completed|paused|resumed|requested browser/i.test(message)) {
      showToast(message);
    }
  },
  onControlState: setControlState,
});

async function start() {
  startButton.disabled = true;
  startButton.textContent = "Starting camera…";
  $("#camera-message").textContent = "Requesting camera access and loading hand tracking…";
  statusText.textContent = "INITIALIZING";

  try {
    stopTracking = await createHandTracker(video, (hands, width, height) => {
      drawLandmarks(hands, width, height);
      processGestures(hands);
    });

    cameraView.classList.add("active");
    labState.classList.add("running");
    statusText.textContent = "TRACKING ACTIVE";
    cameraBadge.textContent = "LIVE";
    cameraBadge.classList.add("live");
    startButton.textContent = "Stop tracking";
    startButton.disabled = false;
    $("#camera-message").textContent = "Video and hand landmarks are processed on this device.";
    logEvent("Camera tracking started");
  } catch (error) {
    console.error("GestureNav startup failed:", error);
    statusText.textContent = "STARTUP FAILED";
    startButton.textContent = "Start tracking";
    startButton.disabled = false;

    const denied = error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError";
    $("#camera-message").textContent = denied
      ? "Camera permission was denied. Allow camera access in your browser, then try again."
      : error?.message || "Could not start hand tracking. Check your internet connection and camera.";
    showToast("Could not start tracking. Check the camera permission and console.");
  }
}

function stop() {
  stopTracking?.();
  stopTracking = null;
  processGestures.reset();

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  cameraView.classList.remove("active");
  labState.classList.remove("running");
  statusText.textContent = "SYSTEM STANDBY";
  cameraBadge.textContent = "OFFLINE";
  cameraBadge.classList.remove("live");
  gestureName.textContent = "Waiting for input";
  confidence.textContent = "—";
  $("#readout-icon").textContent = "✳";
  $("#hand-count").textContent = "NO HAND";
  $("#hand-total").textContent = "0 / 2 HANDS";
  $("#second-gesture").textContent = "Not detected";
  $("#stage-hint").textContent = "Point to move the on-page cursor";
  $("#camera-message").textContent = "Camera access is requested only when you start.";
  startButton.textContent = "Start tracking";
  startButton.disabled = false;
  logEvent("Camera tracking stopped");
}

startButton.addEventListener("click", () => {
  if (stopTracking) stop();
  else start();
});

// The handler is registered once. The timeout uses a saved element reference.
$("#stage-target").addEventListener("click", (event) => {
  const target = event.currentTarget;
  target.classList.add("activated");
  target.innerHTML = "Selected <span>✓</span>";

  window.setTimeout(() => {
    target.classList.remove("activated");
    target.innerHTML = "Pinch to select <span>↗</span>";
  }, 900);
});

$("#theme-toggle").addEventListener("click", () => {
  document.body.classList.toggle("light-theme");
});

window.addEventListener("resize", () => {
  if (video.videoWidth && video.videoHeight) {
    drawLandmarks([], video.videoWidth, video.videoHeight);
  }
});

if (!navigator.mediaDevices?.getUserMedia) {
  $("#camera-message").textContent = "Camera access requires HTTPS or localhost in a supported browser.";
}
