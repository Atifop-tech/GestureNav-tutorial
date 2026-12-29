# GestureNav Web

A browser-based version of GestureNav. It uses MediaPipe Tasks Vision to detect up to two hands in the browser. Camera frames and landmark processing stay on the user's device.

## Run locally

Use Python 3:

```bash
python -m http.server 8000
```

Open <http://localhost:8000> in Chrome or Edge and choose **Start tracking**. Camera access requires `localhost` or HTTPS. The first run needs an internet connection to load MediaPipe's JavaScript/WASM files and the hand-landmarker model.

## Gesture mapping

| Gesture | Action |
| --- | --- |
| Pointing finger | Move the on-page cursor |
| Pinch | Click a page target on pinch release |
| Pinch + move | Drag the demo card in the interaction stage |
| Open palm | Scroll the webpage vertically |
| Victory sign + upward swipe | Request browser Back navigation |
| Victory sign + downward swipe | Request browser Forward navigation |
| Both hands make fists | Pause all gesture actions |
| Both hands show thumbs up | Resume gesture actions |

The detector uses the same landmark comparisons and gesture priority as the original Python `gesture_detector.py`: finger extension from y-coordinates, the thumb-distance ratio, palm-normalized pinch distance (`0.35`), and the same two-hand pause/resume shapes.

## Important browser limitations

This is a website, not a desktop automation process. Browser security prevents a normal webpage from moving the actual Windows cursor, controlling other applications, or sending system-wide keyboard shortcuts. The cursor is drawn inside the webpage; pinch interactions are simulated within the page; history gestures call the browser History API for the current tab. Browser navigation may leave this demo page if the tab has a previous/next history entry.

For system-wide mouse/keyboard control, keep using the original local Python application or build a separately installed desktop companion. A browser extension is a separate later milestone for interactions across permitted webpages.

## Project structure

```text
GestureNav-Web/
├── index.html
├── style.css
├── README.md
├── LICENSE
└── src/
    ├── controls.js
    ├── gesture-detector.js
    ├── hand-tracker.js
    └── main.js
```
