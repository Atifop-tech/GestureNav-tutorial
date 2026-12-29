// MediaPipe Tasks Vision runs locally in the browser.
// The dependency is version-pinned instead of using @latest.
import {
  FilesetResolver,
  HandLandmarker,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

const VISION_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

export async function createHandTracker(video, onFrame) {
  let stream = null;
  let landmarker = null;
  let animationId = 0;
  let stopped = false;
  let previousVideoTime = -1;
  let lastTimestamp = 0;

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera access requires HTTPS or localhost.");
    }

    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 960 },
        height: { ideal: 540 },
      },
    });

    video.srcObject = stream;
    await video.play();

    const vision = await FilesetResolver.forVisionTasks(`${VISION_CDN}/wasm`);
    const baseOptions = { modelAssetPath: MODEL_URL };

    try {
      landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: { ...baseOptions, delegate: "GPU" },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      });
    } catch (gpuError) {
      console.warn("MediaPipe GPU delegate unavailable; falling back to CPU.", gpuError);
      landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions,
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      });
    }

    const loop = () => {
      if (stopped) return;

      if (
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.currentTime !== previousVideoTime
      ) {
        previousVideoTime = video.currentTime;
        const timestamp = Math.max(performance.now(), lastTimestamp + 1);
        lastTimestamp = timestamp;

        const result = landmarker.detectForVideo(video, timestamp);
        onFrame(
          result.landmarks ?? [],
          video.videoWidth,
          video.videoHeight
        );
      }

      animationId = requestAnimationFrame(loop);
    };

    loop();

    return () => {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(animationId);
      landmarker?.close();
      stream?.getTracks().forEach((track) => track.stop());
      video.pause();
      video.srcObject = null;
    };
  } catch (error) {
    stopped = true;
    landmarker?.close();
    stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    throw error;
  }
}
