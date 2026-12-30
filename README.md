# Gospel Piano Studio

A dark-mode, interactive gospel piano learning studio built with React, TypeScript, Vite, Tailwind CSS, Framer Motion, Web Audio API, and IndexedDB.

## Key Features

- **Single-Screen Learning Stage**: Worship atmosphere backdrop displaying synchronized lyrics, white-outlined active chord with scale degree and quality, and live beat-countdown to the next chord change.
- **Interactive Dual-Hand Piano Keyboard**: Realistic 3-octave keyboard (`C3–E6`) with **blue left-hand** and **orange right-hand** illumination, aligned note badges, mouse/touch support, computer keyboard playability, and synthesized gospel piano audio.
- **Beat-First Chord Timeline**: Scrollable chord strip with active white outline, dashed low-confidence chord borders, click-to-jump navigation, and right-click / long-press manual chord editing persisted to IndexedDB.
- **Transposition & Voicing Styles**: Transpose instantaneously across all 12 keys with proper sharp/flat spelling, switch chord complexity (`Simple`, `Intermediate`, `Best`), and play in `Stripped (Default)` (one sustained chord per chord change), `Flowing`, or `Full pianist`.
- **Audio Player Controls**: Play/Pause, Back 5s, seek bar, section loop, pitch-preserving Slow practice, and Practice Check recording.
- **Exports**:
  - **16:9 Play-Along Video** (real browser-rendered `.webm` using Canvas + `MediaRecorder` + Web Audio).
  - **MIDI File** (`.mid` SMF Format-0 binary export).
  - **Chord Sheet** (preview, print, or download `.txt`).
- **Local Processing Pipeline**: Drag-and-drop song queue with staged percentage progress (`Queued`, `Uploading`, `Separating vocals`, `Detecting chords`, `Timing lyrics`, `Building video`, `Done`), plus failed-state Retry recovery.

## Local Mode vs Backend Workers

This app runs completely locally with zero paid external services required. Preloaded songs and uploaded audio processing run a clearly labeled client-side simulation. To connect real AI backend workers (Demucs + MDX, Beat This!, madmom, BTC chord recognition, faster-whisper, Basic Pitch), configure:

```env
VITE_PROCESSING_API_URL=https://your-worker.example.com
```

## Keyboard Shortcuts

- `Space` — Play / Pause
- `ArrowLeft` / `ArrowRight` — Previous / Next chord (`Shift` + arrow skips 5s)
- Home row (`A S D F G H J K L ;`) & upper keys (`W E T Y U O P`) — Play piano notes
- Bottom row (`Z X C V B N M`) — Bass octave (`C3–B3`)

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
