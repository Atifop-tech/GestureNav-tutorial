// Gesture rules ported from the original Python gesture_detector.py.
// Coordinates are normalized MediaPipe landmarks. As in Python, distances use x/y only.

function distance(point1, point2) {
  return Math.hypot(point1.x - point2.x, point1.y - point2.y);
}

export function detectGesture(hand) {
  if (!hand || hand.length < 21) return "UNKNOWN";

  const index = hand[8].y < hand[6].y;
  const middle = hand[12].y < hand[10].y;
  const ring = hand[16].y < hand[14].y;
  const little = hand[20].y < hand[18].y;

  const thumbExtended =
    distance(hand[4], hand[5]) >
    distance(hand[3], hand[5]) * 1.2;

  const palmSize = distance(hand[0], hand[9]);
  const pinchDistance = distance(hand[4], hand[8]);
  const pinchRatio = pinchDistance / Math.max(palmSize, 0.0001);

  // Keep the same priority/order as the supplied Python implementation.
  if (!index && !middle && !ring && !little && !thumbExtended) {
    return "FIST";
  }

  if (thumbExtended && !index && !middle && !ring && !little) {
    if (hand[4].y < hand[3].y) return "THUMBS UP";
  }

  if (pinchRatio < 0.35) return "PINCH";

  if (index && !middle && !ring && !little) return "POINTING";

  if (index && middle && !ring && !little) return "VICTORY";

  if (index && middle && ring && little) return "OPEN PALM";

  return "UNKNOWN";
}

export function detectTwoHandControl(hands) {
  if (!hands || hands.length < 2) return null;

  const firstGesture = detectGesture(hands[0]);
  const secondGesture = detectGesture(hands[1]);

  if (firstGesture === "FIST" && secondGesture === "FIST") {
    return "TWO_HAND_FIST";
  }

  if (firstGesture === "THUMBS UP" && secondGesture === "THUMBS UP") {
    return "TWO_HAND_THUMBS_UP";
  }

  return null;
}

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];
