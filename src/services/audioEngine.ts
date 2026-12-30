import {
  AudioMixMode,
  PlayingStyle,
  SeparatedStemsBuffers,
  VoiceProfile,
} from '@/src/types/studio';
import { midiToFrequency } from '@/src/utils/musicTheory';

/**
 * Web Audio Gospel Studio Engine:
 * 1. Independent `pianoMasterGain` bus (NEVER muted by original song vocals/drums mixer!)
 * 2. 8 authentic Web Audio Gospel Piano / Organ / EP voices
 * 3. 8 distinct Gospel Playing Styles (Stripped through Sunday Praise Shout)
 * 4. Real sample-locked STFT HPSS 3-Stem Buffer Player (Vocals / Drums / Instruments)
 *    with real-time Mid/Side spectral fallback for raw tracks
 * 5. Real-time pitch-preserving dual-grain Semitone Shifter (e.g. Bb -> F# = -4 st)
 */
class GospelAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;

  // COMPLETELY INDEPENDENT STUDIO PIANO BUS
  private pianoMasterGain: GainNode | null = null;
  private currentPianoVolume = 0.95;
  private currentVoice: VoiceProfile = 'gospel_grand';
  private activeChordNodes: Array<{ stop: () => void }> = [];

  // SEPARATED 3-STEM BUFFER PLAYBACK (sample-accurate HPSS stems)
  private stemCache = new Map<string, SeparatedStemsBuffers>();
  private activeStemSongId: string | null = null;
  private stemVocSource: AudioBufferSourceNode | null = null;
  private stemDrumSource: AudioBufferSourceNode | null = null;
  private stemInstSource: AudioBufferSourceNode | null = null;
  private stemVocGain: GainNode | null = null;
  private stemDrumGain: GainNode | null = null;
  private stemInstGain: GainNode | null = null;
  private stemStartOffset = 0;
  private stemStartCtxTime = 0;
  private stemPlaybackRate = 1;
  private stemsPlaying = false;

  // Fallback raw <audio> DSP chain (Mid/Side isolator + pitch shifter)
  private attachedElement: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private fullMixGain: GainNode | null = null;
  private isoMixGain: GainNode | null = null;
  private sideInstrumentGain: GainNode | null = null;
  private vocalBandGain: GainNode | null = null;
  private drumSubGain: GainNode | null = null;
  private drumAirGain: GainNode | null = null;

  // Shared Dual-grain Delay Pitch Shifter (for uploaded song transposition into F#!)
  private pitchInputGain: GainNode | null = null;
  private pitchBypassGain: GainNode | null = null;
  private pitchWetGain: GainNode | null = null;
  private pitchDelayA: DelayNode | null = null;
  private pitchDelayB: DelayNode | null = null;
  private pitchWinA: GainNode | null = null;
  private pitchWinB: GainNode | null = null;
  private pitchModGainA: GainNode | null = null;
  private pitchModGainB: GainNode | null = null;
  private pitchGrainRate = 1;
  private pitchRampA: AudioBufferSourceNode | null = null;
  private pitchRampB: AudioBufferSourceNode | null = null;
  private pitchWinModA: AudioBufferSourceNode | null = null;
  private pitchWinModB: AudioBufferSourceNode | null = null;
  private currentSemitoneShift = 0;

  private noiseBuffer: AudioBuffer | null = null;

  public getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.16;

      this.pianoMasterGain = this.ctx.createGain();
      this.pianoMasterGain.gain.value = this.currentPianoVolume;

      this.reverbNode = this.createHallReverb(this.ctx, 2.0, 2.5);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = 0.24;

      // Piano goes strictly through its own independent gain bus!
      this.pianoMasterGain.connect(this.compressor);
      this.pianoMasterGain.connect(this.reverbNode);
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(this.compressor);

      this.compressor.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);

      this.buildSharedPitchShifter(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildSharedPitchShifter(ctx: AudioContext): void {
    if (!this.compressor) return;
    this.pitchInputGain = ctx.createGain();
    this.pitchInputGain.gain.value = 1;

    this.pitchBypassGain = ctx.createGain();
    this.pitchBypassGain.gain.value = 1;
    this.pitchWetGain = ctx.createGain();
    this.pitchWetGain.gain.value = 0;

    this.pitchInputGain.connect(this.pitchBypassGain);
    this.pitchBypassGain.connect(this.compressor);

    const grainTime = 0.085;
    this.pitchDelayA = ctx.createDelay(0.5);
    this.pitchDelayB = ctx.createDelay(0.5);
    this.pitchDelayA.delayTime.value = grainTime * 0.5;
    this.pitchDelayB.delayTime.value = grainTime * 0.5;

    this.pitchWinA = ctx.createGain();
    this.pitchWinB = ctx.createGain();
    this.pitchWinA.gain.value = 0;
    this.pitchWinB.gain.value = 0;

    // Build exact 180-degree staggered sawtooth delay ramps + sin^2/cos^2 constant-power Hann windows
    const bufLen = 2048;
    const makeLoopedBuf = (fn: (phase: number) => number) => {
      const b = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < bufLen; i++) d[i] = fn(i / bufLen);
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.loop = true;
      return src;
    };

    this.pitchRampA = makeLoopedBuf((p) => p - 0.5); // -0.5 .. +0.5
    this.pitchRampB = makeLoopedBuf((p) => ((p + 0.5) % 1) - 0.5); // 180 deg offset!
    this.pitchWinModA = makeLoopedBuf((p) => {
      const s = Math.sin(Math.PI * p);
      return s * s; // 0 at wrap discontinuity, 1 at center!
    });
    this.pitchWinModB = makeLoopedBuf((p) => {
      const c = Math.sin(Math.PI * ((p + 0.5) % 1));
      return c * c; // sin^2 + cos^2 === 1 constant power!
    });

    this.pitchModGainA = ctx.createGain();
    this.pitchModGainB = ctx.createGain();
    this.pitchModGainA.gain.value = 0;
    this.pitchModGainB.gain.value = 0;

    this.pitchRampA.connect(this.pitchModGainA);
    this.pitchRampB.connect(this.pitchModGainB);
    this.pitchModGainA.connect(this.pitchDelayA.delayTime);
    this.pitchModGainB.connect(this.pitchDelayB.delayTime);

    this.pitchWinModA.connect(this.pitchWinA.gain);
    this.pitchWinModB.connect(this.pitchWinB.gain);

    this.pitchInputGain.connect(this.pitchDelayA);
    this.pitchInputGain.connect(this.pitchDelayB);
    this.pitchDelayA.connect(this.pitchWinA);
    this.pitchDelayB.connect(this.pitchWinB);
    this.pitchWinA.connect(this.pitchWetGain);
    this.pitchWinB.connect(this.pitchWetGain);
    this.pitchWetGain.connect(this.compressor);

    const now = ctx.currentTime;
    this.pitchGrainRate = bufLen / ctx.sampleRate / grainTime;
    this.pitchRampA.playbackRate.setValueAtTime(this.pitchGrainRate, now);
    this.pitchRampB.playbackRate.setValueAtTime(this.pitchGrainRate, now);
    this.pitchWinModA.playbackRate.setValueAtTime(this.pitchGrainRate, now);
    this.pitchWinModB.playbackRate.setValueAtTime(this.pitchGrainRate, now);

    this.pitchRampA.start(now);
    this.pitchRampB.start(now);
    this.pitchWinModA.start(now);
    this.pitchWinModB.start(now);

    // Stem mix gain nodes:
    // - Vocals & Instruments go through the seamless pitch shifter into the target key (e.g. F#)
    // - Drums BYPASS the pitch shifter so kick/snare/hi-hats stay 100% crisp & un-shifted!
    this.stemVocGain = ctx.createGain();
    this.stemDrumGain = ctx.createGain();
    this.stemInstGain = ctx.createGain();
    this.stemVocGain.gain.value = 1;
    this.stemDrumGain.gain.value = 0.9;
    this.stemInstGain.gain.value = 1;

    this.stemVocGain.connect(this.pitchInputGain);
    this.stemInstGain.connect(this.pitchInputGain);
    this.stemDrumGain.connect(this.compressor);
  }

  public getMediaStreamDestination(): MediaStreamAudioDestinationNode | null {
    const ctx = this.getContext();
    if (!ctx || !this.pianoMasterGain) return null;
    if (!this.streamDest) {
      this.streamDest = ctx.createMediaStreamDestination();
      this.pianoMasterGain.connect(this.streamDest);
    }
    return this.streamDest;
  }

  /**
   * Independent Studio Piano Volume (0..1.5). Completely unaffected by song Vocals/Drums/Instruments!
   */
  public setPianoVolume(vol: number): void {
    this.currentPianoVolume = Math.max(0, Math.min(1.5, vol));
    if (this.ctx && this.pianoMasterGain) {
      this.pianoMasterGain.gain.setTargetAtTime(
        this.currentPianoVolume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public setVoiceProfile(voice: VoiceProfile): void {
    this.currentVoice = voice;
  }

  // ==================== HPSS 3-STEM BUFFER MANAGEMENT ====================

  public storeSeparatedStems(songId: string, stems: SeparatedStemsBuffers): void {
    this.stemCache.set(songId, stems);
  }

  public hasSeparatedStems(songId: string): boolean {
    return this.stemCache.has(songId);
  }

  public startSeparatedStems(
    songId: string,
    offsetSec: number,
    playbackRate: number
  ): boolean {
    const stems = this.stemCache.get(songId);
    const ctx = this.getContext();
    if (!stems || !ctx || !this.stemVocGain || !this.stemDrumGain || !this.stemInstGain) {
      return false;
    }

    this.stopSeparatedStems();
    this.activeStemSongId = songId;
    this.stemPlaybackRate = playbackRate;
    this.stemStartOffset = Math.max(0, Math.min(stems.durationSec - 0.1, offsetSec));
    this.stemStartCtxTime = ctx.currentTime;

    const makeSource = (buf: AudioBuffer, dest: GainNode) => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.playbackRate.value = playbackRate;
      s.connect(dest);
      s.start(0, this.stemStartOffset);
      return s;
    };

    this.stemVocSource = makeSource(stems.vocals, this.stemVocGain);
    this.stemDrumSource = makeSource(stems.drums, this.stemDrumGain);
    this.stemInstSource = makeSource(stems.instruments, this.stemInstGain);
    this.stemsPlaying = true;
    return true;
  }

  public stopSeparatedStems(): void {
    try {
      this.stemVocSource?.stop();
      this.stemDrumSource?.stop();
      this.stemInstSource?.stop();
    } catch {
      // ignore
    }
    this.stemVocSource = null;
    this.stemDrumSource = null;
    this.stemInstSource = null;
    this.stemsPlaying = false;
  }

  public setStemPlaybackRate(rate: number): void {
    this.stemPlaybackRate = rate;
    if (this.stemVocSource) this.stemVocSource.playbackRate.value = rate;
    if (this.stemDrumSource) this.stemDrumSource.playbackRate.value = rate;
    if (this.stemInstSource) this.stemInstSource.playbackRate.value = rate;
  }

  public getStemCurrentTime(): number | null {
    if (!this.stemsPlaying || !this.ctx || !this.activeStemSongId) return null;
    return (
      this.stemStartOffset +
      (this.ctx.currentTime - this.stemStartCtxTime) * this.stemPlaybackRate
    );
  }

  // ==================== RAW <AUDIO> FALLBACK GRAPH ====================

  public attachAudioElement(el: HTMLAudioElement): void {
    const ctx = this.getContext();
    if (!ctx || !this.pitchInputGain) return;
    if (this.attachedElement === el) return;

    this.detachAudioElement();
    this.attachedElement = el;

    try {
      const src = ctx.createMediaElementSource(el);
      this.mediaSource = src;

      this.fullMixGain = ctx.createGain();
      this.fullMixGain.gain.value = 1;
      this.isoMixGain = ctx.createGain();
      this.isoMixGain.gain.value = 0;

      const splitter = ctx.createChannelSplitter(2);
      const midMerger = ctx.createGain();
      midMerger.gain.value = 0.5;
      const sideMerger = ctx.createGain();
      const invR = ctx.createGain();
      invR.gain.value = -1;

      this.sideInstrumentGain = ctx.createGain();
      this.sideInstrumentGain.gain.value = 0;

      src.connect(splitter);
      splitter.connect(midMerger, 0);
      splitter.connect(midMerger, 1);

      splitter.connect(sideMerger, 0);
      splitter.connect(invR, 1);
      invR.connect(sideMerger);
      sideMerger.connect(this.sideInstrumentGain);

      // Lead vocal band (sharp highpass/lowpass strips bass & cymbal hash)
      const vocalHp = ctx.createBiquadFilter();
      vocalHp.type = 'highpass';
      vocalHp.frequency.value = 300;
      const vocalLp = ctx.createBiquadFilter();
      vocalLp.type = 'lowpass';
      vocalLp.frequency.value = 3400;
      const vocalDip = ctx.createBiquadFilter();
      vocalDip.type = 'peaking';
      vocalDip.frequency.value = 210;
      vocalDip.gain.value = -9;
      this.vocalBandGain = ctx.createGain();
      this.vocalBandGain.gain.value = 1.25;

      midMerger.connect(vocalHp);
      vocalHp.connect(vocalLp);
      vocalLp.connect(vocalDip);
      vocalDip.connect(this.vocalBandGain);

      const kickLp = ctx.createBiquadFilter();
      kickLp.type = 'lowpass';
      kickLp.frequency.value = 122;
      kickLp.Q.value = 0.9;
      this.drumSubGain = ctx.createGain();
      this.drumSubGain.gain.value = 1.45;
      midMerger.connect(kickLp);
      kickLp.connect(this.drumSubGain);

      const airHp = ctx.createBiquadFilter();
      airHp.type = 'highpass';
      airHp.frequency.value = 3900;
      this.drumAirGain = ctx.createGain();
      this.drumAirGain.gain.value = 1.2;
      midMerger.connect(airHp);
      airHp.connect(this.drumAirGain);

      src.connect(this.fullMixGain);
      this.fullMixGain.connect(this.pitchInputGain);

      this.vocalBandGain.connect(this.isoMixGain);
      this.drumSubGain.connect(this.isoMixGain);
      this.drumAirGain.connect(this.isoMixGain);
      this.sideInstrumentGain.connect(this.isoMixGain);
      this.isoMixGain.connect(this.pitchInputGain);

      this.setPitchShiftSemitones(this.currentSemitoneShift);
    } catch {
      // Fallback: let element play natively
    }
  }

  public detachAudioElement(): void {
    try {
      this.mediaSource?.disconnect();
    } catch {
      // ignore
    }
    this.attachedElement = null;
    this.mediaSource = null;
  }

  public setPitchShiftSemitones(semitones: number): void {
    this.currentSemitoneShift = semitones;
    if (
      !this.ctx ||
      !this.pitchBypassGain ||
      !this.pitchWetGain ||
      !this.pitchModGainA ||
      !this.pitchModGainB ||
      !this.pitchRampA ||
      !this.pitchRampB ||
      !this.pitchWinModA ||
      !this.pitchWinModB
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (Math.abs(semitones) < 0.01) {
      this.pitchBypassGain.gain.setTargetAtTime(1, now, 0.03);
      this.pitchWetGain.gain.setTargetAtTime(0, now, 0.03);
      return;
    }

    const grainTime = 0.085;
    const ratio = Math.pow(2, semitones / 12);
    const freqHz = Math.max(0.4, Math.abs(1 - ratio) / grainTime);
    const bufDurSec = 2048 / this.ctx.sampleRate;
    const playbackRate = freqHz * bufDurSec;
    const sign = ratio < 1 ? 1 : -1;

    this.pitchGrainRate = playbackRate;
    this.pitchRampA.playbackRate.setTargetAtTime(playbackRate, now, 0.03);
    this.pitchRampB.playbackRate.setTargetAtTime(playbackRate, now, 0.03);
    this.pitchWinModA.playbackRate.setTargetAtTime(playbackRate, now, 0.03);
    this.pitchWinModB.playbackRate.setTargetAtTime(playbackRate, now, 0.03);

    this.pitchModGainA.gain.setTargetAtTime(grainTime * sign, now, 0.03);
    this.pitchModGainB.gain.setTargetAtTime(grainTime * sign, now, 0.03);

    this.pitchBypassGain.gain.setTargetAtTime(0, now, 0.03);
    this.pitchWetGain.gain.setTargetAtTime(1, now, 0.03);
  }

  /**
   * Controls original song mix ONLY (Vocals, Drums, Instruments).
   * NEVER touches `pianoMasterGain` so the learner's own piano always remains independent!
   */
  public setAudioMixMode(
    mode: AudioMixMode,
    vocalsVolume: number,
    drumsVolume: number,
    instrumentsVolume: number,
    removeBackingChoir: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    const effInst = mode === 'vocals_drums' ? Math.min(instrumentsVolume, 0.0) : instrumentsVolume;

    // 1. Apply directly to separated HPSS stem buffers (cleanest separation!)
    this.stemVocGain?.gain.setTargetAtTime(vocalsVolume * 1.15, now, 0.025);
    this.stemDrumGain?.gain.setTargetAtTime(drumsVolume * 1.25, now, 0.025);
    this.stemInstGain?.gain.setTargetAtTime(effInst * 0.95, now, 0.025);

    // 2. Apply to raw <audio> fallback Mid/Side spectral isolator
    if (this.fullMixGain && this.isoMixGain) {
      if (mode === 'vocals_drums' || effInst < 0.95) {
        this.fullMixGain.gain.setTargetAtTime(0, now, 0.03);
        this.isoMixGain.gain.setTargetAtTime(1, now, 0.03);
        this.vocalBandGain?.gain.setTargetAtTime(vocalsVolume * 1.35, now, 0.03);
        this.drumSubGain?.gain.setTargetAtTime(drumsVolume * 1.5, now, 0.03);
        this.drumAirGain?.gain.setTargetAtTime(drumsVolume * 1.25, now, 0.03);
        this.sideInstrumentGain?.gain.setTargetAtTime(
          removeBackingChoir ? effInst * 0.15 : effInst * 0.75,
          now,
          0.03
        );
      } else {
        this.fullMixGain.gain.setTargetAtTime(1, now, 0.03);
        this.isoMixGain.gain.setTargetAtTime(0, now, 0.03);
      }
    }
  }

  public playDrumBeat(beatInBar: number, volume = 0.72): void {
    const ctx = this.getContext();
    if (!ctx || !this.compressor || volume <= 0.02) return;

    const now = ctx.currentTime;
    const v = Math.min(1.5, Math.max(0, volume));

    if (this.noiseBuffer) {
      const hat = ctx.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.055 * v, now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
      hat.connect(hp);
      hp.connect(g);
      g.connect(this.compressor);
      hat.start(now);
      hat.stop(now + 0.07);
    }

    if (beatInBar === 0 || beatInBar === 2) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(beatInBar === 0 ? 128 : 112, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      const g = ctx.createGain();
      const peak = (beatInBar === 0 ? 0.38 : 0.25) * v;
      g.gain.setValueAtTime(peak, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2150;
        bp.Q.value = 0.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.2 * v, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        noise.connect(bp);
        bp.connect(g);
        g.connect(this.compressor);
        noise.start(now);
        noise.stop(now + 0.16);
      }

      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(195, now);
      body.frequency.exponentialRampToValueAtTime(118, now + 0.07);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.16 * v, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      body.connect(bg);
      bg.connect(this.compressor);
      body.start(now);
      body.stop(now + 0.1);
    }
  }

  /**
   * Plays a single note synthesized with the active Gospel Piano Voice,
   * routed strictly through the independent `pianoMasterGain` bus!
   */
  public playNote(
    midi: number,
    durationSec = 1.4,
    velocity = 0.72,
    delaySec = 0,
    voiceOverride?: VoiceProfile
  ): { stop: () => void } {
    const ctx = this.getContext();
    if (!ctx || !this.pianoMasterGain) {
      return { stop: () => {} };
    }

    const voice = voiceOverride ?? this.currentVoice;
    const startTime = ctx.currentTime + delaySec;
    const freq = midiToFrequency(midi);
    const peak = Math.min(0.26, velocity * 0.18);

    const noteGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const oscs: OscillatorNode[] = [];

    const addOsc = (
      type: OscillatorType,
      freqMult: number,
      detune: number,
      gainVal: number
    ) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq * freqMult, startTime);
      o.detune.setValueAtTime(detune, startTime);
      const g = ctx.createGain();
      g.gain.value = gainVal;
      o.connect(g);
      g.connect(filter);
      oscs.push(o);
    };

    let attack = 0.014;
    let decayScale = 1.0;

    switch (voice) {
      case 'bright_stage':
        filter.frequency.setValueAtTime(Math.min(7200, 1800 + freq * 4), startTime);
        filter.frequency.exponentialRampToValueAtTime(Math.max(850, freq * 2.2), startTime + 0.7);
        addOsc('triangle', 1, 0, 0.68);
        addOsc('sawtooth', 1, -2, 0.22);
        addOsc('sine', 2, 3, 0.22);
        addOsc('sine', 3, -1, 0.08);
        attack = 0.008;
        break;

      case 'rhodes_ep':
        filter.frequency.setValueAtTime(2900, startTime);
        filter.frequency.exponentialRampToValueAtTime(920, startTime + 0.9);
        addOsc('sine', 1, 0, 0.78);
        addOsc('sine', 2, 4, 0.24);
        addOsc('triangle', 4, -2, 0.09); // bell tine shimmer
        attack = 0.01;
        decayScale = 1.35;
        break;

      case 'dx_worship':
        filter.frequency.setValueAtTime(4200, startTime);
        filter.frequency.exponentialRampToValueAtTime(1400, startTime + 0.65);
        addOsc('sine', 1, 0, 0.66);
        addOsc('sine', 1, 7, 0.34); // lush stereo detune chorus
        addOsc('sine', 2, -3, 0.22);
        addOsc('triangle', 3, 2, 0.14);
        attack = 0.007;
        decayScale = 1.25;
        break;

      case 'felt_intimate':
        filter.frequency.setValueAtTime(780 + freq * 1.1, startTime);
        filter.frequency.exponentialRampToValueAtTime(380, startTime + 0.5);
        addOsc('triangle', 1, 0, 0.85);
        addOsc('sine', 1, -3, 0.25);
        attack = 0.028;
        decayScale = 0.92;
        break;

      case 'hammond_b3':
        filter.frequency.setValueAtTime(2400, startTime);
        filter.frequency.setValueAtTime(2200, startTime + durationSec);
        addOsc('sine', 0.5, 0, 0.22); // 16' drawbar
        addOsc('sine', 1, 0, 0.45); // 8'
        addOsc('sine', 1.498, 2, 0.24); // 5 1/3'
        addOsc('sine', 2, -2, 0.24); // 4'
        addOsc('sine', 4, 3, 0.09); // 2'
        attack = 0.022;
        decayScale = 1.6;
        break;

      case 'church_upright':
        filter.frequency.setValueAtTime(Math.min(3400, 1100 + freq * 2.2), startTime);
        filter.frequency.exponentialRampToValueAtTime(600, startTime + 0.45);
        addOsc('triangle', 1, 1.5, 0.72);
        addOsc('sawtooth', 1, -5, 0.18); // warm upright unison detune
        addOsc('sine', 2, 6, 0.14);
        attack = 0.011;
        break;

      case 'piano_pad':
        filter.frequency.setValueAtTime(Math.min(4400, 1100 + freq * 2.8), startTime);
        filter.frequency.exponentialRampToValueAtTime(700, startTime + 0.65);
        addOsc('triangle', 1, 0, 0.74);
        addOsc('sine', 2, 2.5, 0.18);
        addOsc('sawtooth', 1, -2.5, 0.09);
        // Subtle blended worship pad harmonic
        this.playWarmPad(midi, Math.min(3.5, durationSec * 0.95));
        break;

      case 'gospel_grand':
      default:
        filter.frequency.setValueAtTime(Math.min(4800, 950 + freq * 3.1), startTime);
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(480, (950 + freq * 3.1) * 0.65),
          startTime + 0.55
        );
        addOsc('triangle', 1, 0, 0.76);
        addOsc('sine', 2, 2.5, 0.19);
        addOsc('sawtooth', 1, -2.5, 0.09);
        break;
    }

    filter.connect(noteGain);
    noteGain.connect(this.pianoMasterGain);

    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peak, startTime + attack);
    if (voice === 'hammond_b3') {
      // Sustained organ envelope
      noteGain.gain.setValueAtTime(peak * 0.85, startTime + durationSec * 0.9);
      noteGain.gain.exponentialRampToValueAtTime(0.0008, startTime + durationSec + 0.18);
    } else {
      noteGain.gain.exponentialRampToValueAtTime(peak * 0.54, startTime + 0.3 * decayScale);
      noteGain.gain.exponentialRampToValueAtTime(
        0.0008,
        startTime + durationSec * decayScale + 0.45
      );
    }

    const stopAt = startTime + durationSec * decayScale + 0.58;
    oscs.forEach((o) => {
      o.start(startTime);
      o.stop(stopAt);
    });

    let stopped = false;
    return {
      stop: () => {
        if (stopped || !this.ctx) return;
        stopped = true;
        try {
          const now = this.ctx.currentTime;
          noteGain.gain.cancelScheduledValues(now);
          noteGain.gain.setValueAtTime(Math.max(0.0001, noteGain.gain.value), now);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
          oscs.forEach((o) => o.stop(now + 0.14));
        } catch {
          // ignore
        }
      },
    };
  }

  /**
   * Plays a gospel chord shaped by the selected Playing Style (all 8 styles).
   */
  public playChord(
    leftHandMidi: number[],
    rightHandMidi: number[],
    durationSec: number,
    style: PlayingStyle,
    softPad = false
  ): void {
    this.stopActiveChord();
    const safeDur = Math.max(0.75, Math.min(durationSec, 8.0));

    if (style === 'stripped') {
      leftHandMidi.forEach((m, i) => {
        this.activeChordNodes.push(
          this.playNote(m, safeDur, i === 0 ? 0.72 : 0.6, 0)
        );
      });
      rightHandMidi.forEach((m) => {
        this.activeChordNodes.push(this.playNote(m, safeDur, 0.58, 0.014));
      });
    } else if (style === 'flowing') {
      const all = [...leftHandMidi, ...rightHandMidi].sort((a, b) => a - b);
      all.forEach((m, i) => {
        this.activeChordNodes.push(
          this.playNote(m, safeDur, i < leftHandMidi.length ? 0.68 : 0.56, i * 0.036)
        );
      });
    } else if (style === 'worship_swell') {
      const all = [...leftHandMidi, ...rightHandMidi].sort((a, b) => a - b);
      all.forEach((m, i) => {
        this.activeChordNodes.push(
          this.playNote(m, safeDur, 0.58, i * 0.055)
        );
      });
      if (leftHandMidi.length > 0) this.playWarmPad(leftHandMidi[0] + 12, safeDur);
    } else if (style === 'gospel_bounce') {
      // Rhythmic on-beat gospel chord chops
      const hitCount = safeDur >= 3 ? 4 : safeDur >= 1.8 ? 2 : 1;
      const step = safeDur / hitCount;
      for (let h = 0; h < hitCount; h++) {
        const delay = h * step;
        const accent = h === 0 ? 0.76 : h % 2 === 0 ? 0.62 : 0.46;
        leftHandMidi.forEach((m) => {
          if (h === 0 || h === 2) {
            this.activeChordNodes.push(this.playNote(m, step * 0.85, accent, delay));
          }
        });
        rightHandMidi.forEach((m) => {
          this.activeChordNodes.push(this.playNote(m, step * 0.72, accent * 0.9, delay));
        });
      }
    } else if (style === 'call_response') {
      // Bass anchor on beat 1, warm right-hand answer shortly after
      leftHandMidi.forEach((m, i) => {
        this.activeChordNodes.push(this.playNote(m, safeDur, 0.72, i * 0.02));
      });
      rightHandMidi.forEach((m, i) => {
        this.activeChordNodes.push(
          this.playNote(m, safeDur * 0.78, 0.62, Math.min(0.45, safeDur * 0.24) + i * 0.03)
        );
      });
    } else if (style === 'quartal_neo') {
      // Silky staggered neo-soul chord voicing
      const all = [...leftHandMidi, ...rightHandMidi].sort((a, b) => a - b);
      all.forEach((m, i) => {
        this.activeChordNodes.push(this.playNote(m, safeDur, 0.62, i * 0.026));
      });
    } else if (style === 'sunday_shout') {
      // Driving energetic octave bass + bright upper triad stabs
      const hits = safeDur >= 2.2 ? 4 : 2;
      const step = safeDur / hits;
      for (let h = 0; h < hits; h++) {
        const d = h * step;
        const bassHit = h % 2 === 0;
        leftHandMidi.forEach((m) => {
          this.activeChordNodes.push(
            this.playNote(m, step * 0.65, bassHit ? 0.82 : 0.52, d)
          );
        });
        rightHandMidi.forEach((m) => {
          this.activeChordNodes.push(
            this.playNote(m, step * 0.58, bassHit ? 0.74 : 0.66, d + (bassHit ? 0 : 0.04))
          );
        });
      }
    } else {
      // Full pianist
      const all = [...leftHandMidi, ...rightHandMidi].sort((a, b) => a - b);
      all.forEach((m, i) => {
        this.activeChordNodes.push(
          this.playNote(m, safeDur, i === 0 ? 0.74 : 0.58, i * 0.04)
        );
      });
      if (safeDur >= 2.2) {
        rightHandMidi.slice(0, 2).forEach((m, i) => {
          this.activeChordNodes.push(
            this.playNote(m, safeDur * 0.45, 0.36, safeDur * 0.5 + i * 0.05)
          );
        });
      }
    }

    if (softPad && leftHandMidi.length > 0 && style !== 'worship_swell') {
      this.playWarmPad(leftHandMidi[0] + 12, safeDur * 0.94);
    }
  }

  private playWarmPad(midi: number, durationSec: number): void {
    const ctx = this.getContext();
    if (!ctx || !this.pianoMasterGain) return;

    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const oscFifth = ctx.createOscillator();
    oscFifth.type = 'sine';
    oscFifth.frequency.setValueAtTime(freq * 1.498, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec + 0.4);

    osc.connect(filter);
    oscFifth.connect(filter);
    filter.connect(gain);
    gain.connect(this.pianoMasterGain);

    osc.start(now);
    oscFifth.start(now);
    osc.stop(now + durationSec + 0.5);
    oscFifth.stop(now + durationSec + 0.5);

    this.activeChordNodes.push({
      stop: () => {
        try {
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
          osc.stop(ctx.currentTime + 0.2);
          oscFifth.stop(ctx.currentTime + 0.2);
        } catch {
          // ignore
        }
      },
    });
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createHallReverb(ctx: AudioContext, durationSec: number, decay: number): ConvolverNode {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.42;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  public stopActiveChord(): void {
    this.activeChordNodes.forEach((n) => n.stop());
    this.activeChordNodes = [];
  }
}

export const audioEngine = new GospelAudioEngine();
