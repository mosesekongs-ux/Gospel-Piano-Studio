import { SongItem, StudioSettings } from '@/src/types/studio';
import { audioEngine } from '@/src/services/audioEngine';
import {
  computeChordVoicing,
  findActiveChordIndex,
  formatTime,
  formatTimeShort,
  getBeatsUntilNextChord,
  isBlackKey,
  KEYBOARD_END_MIDI,
  KEYBOARD_START_MIDI,
} from '@/src/utils/musicTheory';

// ==================== MIDI SMF FORMAT 0 EXPORT ====================

function writeVarLen(value: number): number[] {
  const bytes: number[] = [];
  let buffer = value & 0x7f;
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  while (true) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
  return bytes;
}

function writeInt32(val: number): number[] {
  return [(val >> 24) & 0xff, (val >> 16) & 0xff, (val >> 8) & 0xff, val & 0xff];
}

function writeInt16(val: number): number[] {
  return [(val >> 8) & 0xff, val & 0xff];
}

export function exportSongToMidi(song: SongItem, settings: StudioSettings): void {
  const ticksPerBeat = 480;
  const microsecondsPerBeat = Math.round(60_000_000 / Math.max(30, song.bpm));

  interface MidiEvent {
    tick: number;
    data: number[];
  }

  const events: MidiEvent[] = [
    // Tempo meta event
    {
      tick: 0,
      data: [
        0xff,
        0x51,
        0x03,
        (microsecondsPerBeat >> 16) & 0xff,
        (microsecondsPerBeat >> 8) & 0xff,
        microsecondsPerBeat & 0xff,
      ],
    },
  ];

  // Track name meta event
  const trackNameBytes = Array.from(
    new TextEncoder().encode(`${song.title} (${settings.targetKey})`)
  );
  events.push({
    tick: 0,
    data: [0xff, 0x03, trackNameBytes.length, ...trackNameBytes],
  });

  for (const chord of song.chords) {
    const voicing = computeChordVoicing(
      chord,
      settings.targetKey,
      settings.chordComplexity,
      settings.playingStyle
    );
    const startTick = Math.round(chord.startTime * (song.bpm / 60) * ticksPerBeat);
    const durTicks = Math.max(
      120,
      Math.round(chord.duration * (song.bpm / 60) * ticksPerBeat) - 24
    );

    const notes = [...voicing.leftHandMidi, ...voicing.rightHandMidi];
    for (const midi of notes) {
      events.push({ tick: startTick, data: [0x90, midi & 0x7f, 88] });
      events.push({ tick: startTick + durTicks, data: [0x80, midi & 0x7f, 0] });
    }
  }

  events.sort((a, b) => a.tick - b.tick || a.data[0] - b.data[0]);

  const trackBytes: number[] = [];
  let lastTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - lastTick);
    lastTick = ev.tick;
    trackBytes.push(...writeVarLen(delta), ...ev.data);
  }
  // End of track
  trackBytes.push(0x00, 0xff, 0x2f, 0x00);

  const header = [
    0x4d, 0x54, 0x68, 0x64, // MThd
    ...writeInt32(6),
    ...writeInt16(0), // Format 0
    ...writeInt16(1), // 1 track
    ...writeInt16(ticksPerBeat),
  ];

  const trackHeader = [
    0x4d, 0x54, 0x72, 0x6b, // MTrk
    ...writeInt32(trackBytes.length),
  ];

  const blob = new Blob([new Uint8Array([...header, ...trackHeader, ...trackBytes])], {
    type: 'audio/midi',
  });
  const slug = song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(blob, `${slug}-${settings.targetKey.replace('#', 'sharp')}.mid`);
}

// ==================== CHORD SHEET EXPORT ====================

export function buildChordSheetText(song: SongItem, settings: StudioSettings): string {
  const lines: string[] = [];
  lines.push(`GOSPEL PIANO STUDIO — CHORD & PRACTICE SHEET`);
  lines.push(`============================================`);
  lines.push(`Song:          ${song.title}`);
  lines.push(`Artist:        ${song.artist}`);
  lines.push(`Original Key:  ${song.originalKey}  ->  Target Key: ${settings.targetKey}`);
  lines.push(`Tempo:         ${song.bpm} BPM`);
  lines.push(`Duration:      ${formatTimeShort(song.durationSec)}`);
  lines.push(`Style:         ${settings.playingStyle.replace('_', ' ')}`);
  lines.push(`Complexity:    ${settings.chordComplexity}`);
  lines.push(``);

  let currentSection = '';
  for (const ch of song.chords) {
    if (ch.section !== currentSection) {
      currentSection = ch.section;
      lines.push(`\n[${currentSection.toUpperCase()}]`);
    }
    const v = computeChordVoicing(
      ch,
      settings.targetKey,
      settings.chordComplexity,
      settings.playingStyle
    );
    const lh = v.leftHandNotes.join('-');
    const rh = v.rightHandNotes.join('-');
    const conf = ch.confidence < 0.72 ? ' [CHECK]' : '';
    const cue = ch.lyricCue ? `   "${ch.lyricCue}"` : '';
    lines.push(
      `${formatTime(ch.startTime)}  |  ${v.numberLabel} (${v.romanNumeral})  ${v.chordSymbol.padEnd(7)}  ${ch.beats} beats  |  LH: ${lh.padEnd(10)}  RH: ${rh}${conf}${cue}`
    );
  }

  lines.push(`\nNote: Analysis source — ${song.isSimulatedAnalysis ? 'Local simulated demo data' : 'Backend audio model output'}.`);
  return lines.join('\n');
}

export function exportChordSheet(song: SongItem, settings: StudioSettings): void {
  const content = buildChordSheetText(song, settings);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const slug = song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(blob, `${slug}-${settings.targetKey.replace('#', 'sharp')}-chord-sheet.txt`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ==================== 16:9 PLAY-ALONG VIDEO EXPORT ====================

export interface VideoExportOptions {
  song: SongItem;
  settings: StudioSettings;
  previewSeconds?: number;
  onProgress: (pct: number, statusText: string) => void;
}

export async function generatePlayAlongVideo({
  song,
  settings,
  previewSeconds = 16,
  onProgress,
}: VideoExportOptions): Promise<{ blob: Blob; filename: string; durationSec: number }> {
  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available in this browser.');

  // Start right at the Chorus if available for an immediately compelling video
  const chorusSec = song.sections.find((s) => s.name.toLowerCase().includes('chorus'));
  const startOffset = chorusSec ? chorusSec.startTime : 0;
  const durationSec = Math.min(previewSeconds, Math.max(8, song.durationSec - startOffset));

  const stream = canvas.captureStream(30);
  const audioDest = audioEngine.getMediaStreamDestination();
  if (audioDest && audioDest.stream.getAudioTracks().length > 0) {
    stream.addTrack(audioDest.stream.getAudioTracks()[0]);
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  const recorder = new MediaRecorder(
    stream,
    selectedMime ? { mimeType: selectedMime, videoBitsPerSecond: 2_200_000 } : undefined
  );
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  // Precompute white/black key layout for canvas keyboard
  const whiteKeys: number[] = [];
  for (let m = KEYBOARD_START_MIDI; m <= KEYBOARD_END_MIDI; m++) {
    if (!isBlackKey(m)) whiteKeys.push(m);
  }

  return new Promise((resolve, reject) => {
    let lastChordId = '';
    const startWall = performance.now();
    let rafId = 0;

    recorder.onstop = () => {
      cancelAnimationFrame(rafId);
      audioEngine.stopActiveChord();
      const blob = new Blob(chunks, { type: selectedMime || 'video/webm' });
      const slug = song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      resolve({
        blob,
        filename: `${slug}-${settings.targetKey.replace('#', 'sharp')}-playalong-16x9.webm`,
        durationSec,
      });
    };

    recorder.onerror = () => {
      cancelAnimationFrame(rafId);
      reject(new Error('Video encoder encountered an error.'));
    };

    recorder.start(200);

    const drawFrame = () => {
      const elapsed = (performance.now() - startWall) / 1000;
      const songTime = startOffset + elapsed;
      const pct = Math.min(99, Math.round((elapsed / durationSec) * 100));
      onProgress(pct, `Rendering landscape 16:9 play-along (${Math.round(elapsed)}s / ${Math.round(durationSec)}s)`);

      const chordIdx = findActiveChordIndex(song.chords, songTime);
      const activeChord = song.chords[chordIdx] ?? song.chords[0];
      const nextChord = song.chords[chordIdx + 1];
      const activeVoicing = computeChordVoicing(
        activeChord,
        settings.targetKey,
        settings.chordComplexity,
        settings.playingStyle
      );
      const nextVoicing = nextChord
        ? computeChordVoicing(
            nextChord,
            settings.targetKey,
            settings.chordComplexity,
            settings.playingStyle
          )
        : null;

      if (activeChord && activeChord.id !== lastChordId && settings.soundEnabled) {
        lastChordId = activeChord.id;
        audioEngine.playChord(
          activeVoicing.leftHandMidi,
          activeVoicing.rightHandMidi,
          activeChord.duration,
          settings.playingStyle
        );
      }

      const activeLyric =
        song.lyrics.find((l) => songTime >= l.startTime && songTime < l.endTime)?.text ||
        activeChord?.lyricCue ||
        song.title;

      // 1. Background gradient
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#0D1326');
      bg.addColorStop(0.55, '#151A30');
      bg.addColorStop(1, '#2D2118');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Left blue spotlight glow
      const blueGlow = ctx.createRadialGradient(220, 120, 20, 220, 180, 460);
      blueGlow.addColorStop(0, 'rgba(70,140,255,0.42)');
      blueGlow.addColorStop(1, 'rgba(16,18,28,0)');
      ctx.fillStyle = blueGlow;
      ctx.fillRect(0, 0, width, 450);

      // Right gold cross glow
      const goldGlow = ctx.createRadialGradient(1040, 190, 20, 1040, 200, 380);
      goldGlow.addColorStop(0, 'rgba(255,180,60,0.48)');
      goldGlow.addColorStop(1, 'rgba(16,18,28,0)');
      ctx.fillStyle = goldGlow;
      ctx.fillRect(0, 0, width, 450);

      // Subtle glowing cross silhouette on right
      ctx.fillStyle = 'rgba(255,214,130,0.6)';
      ctx.fillRect(1030, 88, 16, 175);
      ctx.fillRect(988, 128, 100, 15);

      // Top metadata strip
      ctx.fillStyle = '#929BB5';
      ctx.font = '600 18px "DM Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Gospel Piano Studio  ·  ${song.title} — ${song.artist}`, 44, 46);
      ctx.textAlign = 'right';
      ctx.fillText(`Key: ${song.originalKey} → ${settings.targetKey}  ·  ${song.bpm} BPM`, width - 44, 46);

      // Active lyric headline
      ctx.fillStyle = '#F7F8FC';
      ctx.font = '700 56px "Manrope", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(activeLyric, width / 2, 168);

      // Current chord box (white outline)
      const boxX = width / 2 - 265;
      const boxY = 205;
      const boxW = 240;
      const boxH = 148;
      ctx.strokeStyle = '#F7F8FC';
      ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(16,18,28,0.62)';
      roundRect(ctx, boxX, boxY, boxW, boxH, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F7F8FC';
      ctx.font = '800 68px "Manrope", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(activeVoicing.chordSymbol, boxX + boxW / 2, boxY + 86);
      ctx.fillStyle = '#929BB5';
      ctx.font = '600 26px "DM Sans", sans-serif';
      ctx.fillText(`${activeVoicing.numberLabel} · ${activeVoicing.qualityLabel}`, boxX + boxW / 2, boxY + 126);

      // Vertical divider
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(width / 2 + 10, boxY + 18, 2, boxH - 36);

      // Upcoming chord text
      const beatsLeft = getBeatsUntilNextChord(activeChord, songTime, song.bpm);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F7F8FC';
      ctx.font = '700 38px "Manrope", sans-serif';
      ctx.fillText(
        nextVoicing ? `Next: ${nextVoicing.numberLabel} · ${nextVoicing.chordSymbol}` : 'Final Chord',
        width / 2 + 42,
        boxY + 68
      );
      ctx.fillStyle = '#FFB43C';
      ctx.font = '600 30px "DM Sans", sans-serif';
      ctx.fillText(
        nextVoicing ? `in ${beatsLeft} ${beatsLeft === 1 ? 'beat' : 'beats'}` : 'Hold softly',
        width / 2 + 42,
        boxY + 114
      );

      // Piano keyboard area
      const kbX = 44;
      const kbY = 408;
      const kbW = width - 88;
      const kbH = 228;
      const wKeyW = kbW / whiteKeys.length;
      const lhSet = new Set(activeVoicing.leftHandMidi);
      const rhSet = new Set(activeVoicing.rightHandMidi);

      // Draw white keys
      whiteKeys.forEach((midi, idx) => {
        const x = kbX + idx * wKeyW;
        const isLH = lhSet.has(midi);
        const isRH = rhSet.has(midi);
        ctx.fillStyle = isLH ? '#468CFF' : isRH ? '#FF8C28' : '#F6F7FB';
        ctx.strokeStyle = '#181B2A';
        ctx.lineWidth = 2;
        roundRect(ctx, x, kbY, wKeyW - 1, kbH, 5);
        ctx.fill();
        ctx.stroke();

        if (isLH || isRH) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 13px "DM Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            isLH
              ? activeVoicing.leftHandNotes[activeVoicing.leftHandMidi.indexOf(midi)]
              : activeVoicing.rightHandNotes[activeVoicing.rightHandMidi.indexOf(midi)],
            x + wKeyW / 2,
            kbY + kbH - 14
          );
        }
      });

      // Draw black keys
      whiteKeys.forEach((midi, idx) => {
        const nextMidi = midi + 1;
        if (nextMidi <= KEYBOARD_END_MIDI && isBlackKey(nextMidi)) {
          const x = kbX + (idx + 0.67) * wKeyW;
          const bw = wKeyW * 0.66;
          const bh = kbH * 0.61;
          const isLH = lhSet.has(nextMidi);
          const isRH = rhSet.has(nextMidi);
          ctx.fillStyle = isLH ? '#3D84FF' : isRH ? '#FF8420' : '#141722';
          ctx.strokeStyle = '#0D0F18';
          ctx.lineWidth = 2;
          roundRect(ctx, x, kbY, bw, bh, 4);
          ctx.fill();
          ctx.stroke();
        }
      });

      // Legend & hand guidance bar
      ctx.fillStyle = '#468CFF';
      ctx.beginPath();
      ctx.arc(width / 2 - 205, 668, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DCE2F2';
      ctx.font = '500 18px "DM Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Left hand: ${activeVoicing.leftHandNotes.join(' - ')}`, width / 2 - 190, 674);

      ctx.fillStyle = '#FF8C28';
      ctx.beginPath();
      ctx.arc(width / 2 + 40, 668, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DCE2F2';
      ctx.fillText(`Right hand: ${activeVoicing.rightHandNotes.join(' - ')}`, width / 2 + 55, 674);

      // Subtle bottom progress bar
      ctx.fillStyle = '#22263A';
      ctx.fillRect(44, 696, width - 88, 6);
      ctx.fillStyle = '#FFB43C';
      ctx.fillRect(44, 696, (width - 88) * Math.min(1, elapsed / durationSec), 6);

      if (elapsed >= durationSec) {
        onProgress(100, 'Finalizing video file...');
        recorder.stop();
        return;
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
