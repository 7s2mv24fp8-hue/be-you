/**
 * BeYou Studio — Offline WAV Exporter & Microphone Recorder
 */
import { midiToFreq } from './engine.js';

export class AudioExporter {
  constructor(store, engine) {
    this.store = store;
    this.engine = engine;
    this.micStream = null;
    this.mediaRecorder = null;
    this._chunks = [];
    this.isRecording = false;
    this._noiseCache = new WeakMap();
  }

  _getOfflineNoise(ctx, sr) {
    if (this._noiseCache.has(ctx)) return this._noiseCache.get(ctx);
    const len = Math.ceil(sr * 1.0);
    const b = ctx.createBuffer(1, len, sr);
    const arr = b.getChannelData(0);
    for (let i = 0; i < len; i++) arr[i] = Math.random() * 2 - 1;
    this._noiseCache.set(ctx, b);
    return b;
  }

  async decodeAudio(source) {
    await this.engine.resume();
    const buf = source instanceof ArrayBuffer ? source : await source.arrayBuffer();
    return this.engine.ctx.decodeAudioData(buf.slice(0));
  }

  async exportMix(bars = 4) {
    const sampleRate = 44100;
    const bpm = this.store.bpm || 140;
    const stepDur = (60 / bpm) / 4;
    const stepsPerPat = this.store.steps || 16;
    const isSong = this.store.playbackMode === 'song' && this.store.playlist.tracks.some((t) => t.blocks.length);
    const totalBars = isSong
      ? Math.max(bars, ...this.store.playlist.tracks.flatMap((t) => t.blocks.map((b) => b.bar + (b.length || 1))))
      : bars;
    const barDur = stepDur * stepsPerPat;
    const totalDur = Math.max(1, totalBars * barDur + 1.0);

    const off = new OfflineAudioContext(2, Math.ceil(sampleRate * totalDur), sampleRate);
    const limiter = off.createDynamicsCompressor();
    limiter.threshold.value = -1.2;
    limiter.ratio.value = 18;
    limiter.connect(off.destination);

    const reverbBus = this._buildOfflineReverb(off, limiter, sampleRate);
    const channels = this.store.channels;
    const anySolo = channels.some((c) => c.solo);

    for (let bar = 0; bar < totalBars; bar++) {
      for (let step = 0; step < stepsPerPat; step++) {
        const swingDelay = (step % 2 === 1) ? ((this.store.swing || 0) * stepDur * 0.55) : 0;
        const t = bar * barDur + step * stepDur + swingDelay;

        channels.forEach((ch, idx) => {
          if (ch.muted || (anySolo && !ch.solo)) return;
          let patCh = ch;
          if (isSong && this.store.playlist.tracks[idx]) {
            const blk = this.store.playlist.tracks[idx].blocks.find((b) => bar >= b.bar && bar < b.bar + (b.length || 1));
            if (!blk) return;
            const snap = this.store.getPatternData(blk.patternName);
            const matched = snap?.channels?.[idx] || snap?.channels?.find((c) => c.name === ch.name);
            if (matched) patCh = matched;
          }
          const notes = (patCh.notes || []).filter((n) => Math.floor(n.step) === step);
          if (!patCh.steps?.[step] && !notes.length) return;
          const vel = (patCh.velocity?.[step] ?? 0.82) * (ch.volume ?? 0.85);
          this._scheduleOfflineChannel(off, limiter, reverbBus, ch, notes, t, vel, stepDur, sampleRate);
        });
      }
    }

    const rendered = await off.startRendering();
    const wavBytes = this.encodeWAV(rendered);
    await this._saveWav(wavBytes, `${(this.store.projectTitle || 'BeYou-Mix').replace(/[^a-z0-9-_]/gi, '_')}.wav`);
    return rendered;
  }

  async exportStems(bars = 4) {
    const sampleRate = 44100;
    const bpm = this.store.bpm || 140;
    const stepDur = (60 / bpm) / 4;
    const stepsPerPat = this.store.steps || 16;
    const barDur = stepDur * stepsPerPat;
    const active = this.store.channels.filter((ch) => ch.steps?.some(Boolean) || ch.notes?.length || ch.audioBuffer);
    let count = 0;

    for (const ch of active) {
      const off = new OfflineAudioContext(2, Math.ceil(sampleRate * (bars * barDur + 0.8)), sampleRate);
      const gain = off.createGain();
      gain.gain.value = ch.volume ?? 0.85;
      gain.connect(off.destination);
      for (let bar = 0; bar < bars; bar++) {
        for (let step = 0; step < stepsPerPat; step++) {
          const notes = (ch.notes || []).filter((n) => Math.floor(n.step) === step);
          if (!ch.steps?.[step] && !notes.length) continue;
          const swingDelay = (step % 2 === 1) ? ((this.store.swing || 0) * stepDur * 0.55) : 0;
          const t = bar * barDur + step * stepDur + swingDelay;
          const vel = (ch.velocity?.[step] ?? 0.82) * (ch.volume ?? 0.85);
          this._scheduleOfflineChannel(off, gain, null, ch, notes, t, vel, stepDur, sampleRate);
        }
      }
      const rendered = await off.startRendering();
      await this._saveWav(this.encodeWAV(rendered), `stem_${ch.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}.wav`);
      count++;
    }
    return count;
  }

  _buildOfflineReverb(ctx, dest, sr) {
    const bus = ctx.createGain();
    bus.gain.value = 0.7;
    const len = Math.floor(sr * 1.4);
    const ir = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const ret = ctx.createGain();
    ret.gain.value = 0.45;
    bus.connect(conv); conv.connect(ret); ret.connect(dest);
    return bus;
  }

  _scheduleOfflineChannel(ctx, dest, reverbBus, ch, stepNotes, t, vel, stepDur, sr) {
    const outGain = ctx.createGain();
    outGain.gain.value = 1;
    let outNode = outGain;
    if (ch.pan && Math.abs(ch.pan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, ch.pan));
      outGain.connect(p);
      outNode = p;
    }
    outNode.connect(dest);
    if (reverbBus && ch.reverbSend > 0) {
      const rs = ctx.createGain();
      rs.gain.value = ch.reverbSend * 0.7;
      outNode.connect(rs);
      rs.connect(reverbBus);
    }

    if (ch.type === 'audio' && ch.audioBuffer) {
      const s = ctx.createBufferSource();
      s.buffer = ch.audioBuffer;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel, t);
      s.connect(g); g.connect(outGain);
      s.start(t);
      return;
    }

    if (ch.type === 'drum') {
      this._scheduleOfflineDrum(ctx, outGain, ch.instrument || ch.name, t, vel, sr);
      return;
    }

    const notes = stepNotes.length
      ? stepNotes
      : [{ midi: ch.instrument === '808' ? 36 : (ch.instrument === 'rhodes' ? 60 : 72), length: 2, velocity: 0.85 }];

    notes.forEach((n) => {
      const f = midiToFreq(n.midi || 60);
      const dur = Math.max(0.06, (n.length || 1) * stepDur);
      const nv = Math.max(0.05, (n.velocity ?? 0.82) * vel);
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      const env = ctx.createGain();

      const inst = (ch.instrument || '').toLowerCase();
      if (inst === '808' || inst.includes('bass') || inst === 'acid' || inst === 'reese' || inst === 'upright') {
        o1.type = inst === '808' ? 'sine' : (inst === 'upright' ? 'triangle' : 'sawtooth');
        o2.type = inst === 'reese' ? 'sawtooth' : 'triangle';
        o1.frequency.setValueAtTime(inst === '808' ? f * 2.1 : f, t);
        if (inst === '808') o1.frequency.exponentialRampToValueAtTime(f, t + 0.03);
        o2.frequency.value = inst === 'reese' ? f * 1.012 : f * 0.5;
        lpf.frequency.value = inst === '808' ? 340 : (inst === 'acid' ? 1400 : 800);
        if (inst === 'acid') lpf.Q.value = 6.5;
        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(nv * 0.68, t + 0.006);
        env.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.14);
      } else {
        const isSoft = ['strings', 'choir', 'pad', 'flute'].includes(inst);
        const isBright = ['harpsichord', 'sitar', 'brass', 'retro_lead', 'supersaw'].includes(inst);
        o1.type = ['rhodes', 'bell', 'marimba', 'flute', 'organ'].includes(inst) ? 'sine' : (isBright ? 'sawtooth' : 'triangle');
        o2.type = inst === 'harpsichord' || inst === 'retro_lead' ? 'square' : 'triangle';
        o1.frequency.value = f;
        o2.frequency.value = ['rhodes', 'organ', 'flute'].includes(inst) ? f * 2 : (inst === 'sitar' ? f * 1.5 : f * 1.006);
        lpf.frequency.value = isBright ? 3800 : (isSoft ? 2000 : 3000);
        if (inst === 'sitar') lpf.Q.value = 3.5;
        env.gain.setValueAtTime(0.001, t);
        env.gain.linearRampToValueAtTime(nv * 0.34, t + (isSoft ? 0.06 : 0.008));
        env.gain.exponentialRampToValueAtTime(0.001, t + dur + (isSoft ? 0.42 : 0.28));
      }
      o1.connect(lpf); o2.connect(lpf);
      lpf.connect(env); env.connect(outGain);
      o1.start(t); o2.start(t);
      o1.stop(t + dur + 0.32); o2.stop(t + dur + 0.32);
    });
  }

  _scheduleOfflineDrum(ctx, dest, instName, t, vel, sr) {
    const n = (instName || '').toLowerCase();
    const sharedNoise = this._getOfflineNoise(ctx, sr);
    if (n.includes('kick')) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(n.includes('808') ? 135 : 175, t);
      o.frequency.exponentialRampToValueAtTime(n.includes('808') ? 38 : 48, t + 0.085);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel * 0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + 0.45);
    } else if (n.includes('cowbell')) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 720; bp.Q.value = 2.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel * 0.6, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      [540, 800].forEach((freq) => {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = freq;
        o.connect(bp); o.start(t); o.stop(t + 0.28);
      });
      bp.connect(g); g.connect(dest);
    } else if (n.includes('rim')) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(520, t);
      const g = ctx.createGain(); g.gain.setValueAtTime(vel * 0.72, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.07);
    } else if (n.includes('conga') || n.includes('tom')) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(n.includes('conga') ? 310 : 175, t);
      o.frequency.exponentialRampToValueAtTime(n.includes('conga') ? 185 : 92, t + 0.16);
      const g = ctx.createGain(); g.gain.setValueAtTime(vel * 0.7, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.26);
    } else if (n.includes('shaker')) {
      const s = ctx.createBufferSource(); s.buffer = sharedNoise;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 6200;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vel * 0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      s.connect(bp); bp.connect(g); g.connect(dest); s.start(t); s.stop(t + 0.11);
    } else if (n.includes('snare') || n.includes('clap')) {
      const s = ctx.createBufferSource();
      s.buffer = sharedNoise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = n.includes('clap') ? 1400 : 3000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel * 0.72, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      s.connect(bp); bp.connect(g); g.connect(dest);
      s.start(t); s.stop(t + 0.2);
    } else {
      const dur = n.includes('open') ? 0.35 : 0.07;
      const s = ctx.createBufferSource();
      s.buffer = sharedNoise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 7800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel * 0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(hp); hp.connect(g); g.connect(dest);
      s.start(t); s.stop(t + dur + 0.02);
    }
  }

  encodeWAV(audioBuffer) {
    const numCh = audioBuffer.numberOfChannels;
    const len = audioBuffer.length;
    const sr = audioBuffer.sampleRate;
    const dataBytes = len * numCh * 2;
    const ab = new ArrayBuffer(44 + dataBytes);
    const v = new DataView(ab);
    const str = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + dataBytes, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, numCh, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * numCh * 2, true); v.setUint16(32, numCh * 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, dataBytes, true);

    const chans = Array.from({ length: numCh }, (_, c) => audioBuffer.getChannelData(c));
    let ptr = 44;
    for (let i = 0; i < len; i++) {
      for (let c = 0; c < numCh; c++) {
        const s = Math.max(-1, Math.min(1, chans[c][i]));
        v.setInt16(ptr, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        ptr += 2;
      }
    }
    return ab;
  }

  async _saveWav(arrayBuffer, filename) {
    if (window.electronAPI?.exportAudioFile) {
      return window.electronAPI.exportAudioFile(arrayBuffer, filename);
    }
    const blob = new Blob([arrayBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async toggleMicRecording(onClipReady) {
    if (this.isRecording && this.mediaRecorder) {
      this.mediaRecorder.stop();
      this.isRecording = false;
      return false;
    }
    await this.engine.resume();
    this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this._chunks = [];
    this.mediaRecorder = new MediaRecorder(this.micStream);
    this.mediaRecorder.addEventListener('dataavailable', (e) => { if (e.data.size > 0) this._chunks.push(e.data); });
    this.mediaRecorder.addEventListener('stop', async () => {
      const blob = new Blob(this._chunks, { type: this.mediaRecorder.mimeType });
      const buf = await this.decodeAudio(blob);
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
      if (onClipReady) onClipReady(buf, `Vocal Take ${this.store.recordedClips.length + 1}`);
    });
    this.mediaRecorder.start(100);
    this.isRecording = true;
    return true;
  }
}
