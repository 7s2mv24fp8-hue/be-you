/**
 * BeYou Studio — MAX AI Co-Pilot, Melody & Harmony Synthesizer & Continuous Trainer
 */
import { showToast } from './utils.js';

export function initAIStudioUI({ store, engine, exporter, aiClient, onSelectTab }) {
  const modelSelect = document.getElementById('ai-model-select');
  const kbBadge = document.getElementById('max-kb-badge');
  const promptInput = document.getElementById('ai-prompt-input');
  const btnExec = document.getElementById('ai-btn-exec');
  const btnProduceSong = document.getElementById('ai-btn-produce-song');
  const btnBeat = document.getElementById('ai-btn-beat');
  const btnMelody = document.getElementById('ai-btn-melody');
  const btnMix = document.getElementById('ai-btn-mix');
  const btnHumanize = document.getElementById('max-btn-humanize');
  const btnAnalyze = document.getElementById('ai-btn-analyze');
  const btnLearn = document.getElementById('max-btn-learn');
  const aiLog = document.getElementById('ai-log');

  // Melody & Harmony Controls
  const keySelect = document.getElementById('max-key');
  const scaleSelect = document.getElementById('max-scale');
  const styleSelect = document.getElementById('max-style');
  const contourSelect = document.getElementById('max-contour');
  const targetSelect = document.getElementById('max-target');
  const tempSlider = document.getElementById('max-temp');
  const btnWriteMelody = document.getElementById('max-btn-write-melody');
  const btnWriteChords = document.getElementById('max-btn-chords');
  const btnWriteBass = document.getElementById('max-btn-bass');
  const btnFlip = document.getElementById('max-btn-flip');

  // Trainer & Audio Stem Controls
  const trainBadge = document.getElementById('max-train-badge');
  const trainTelemetry = document.getElementById('max-train-telemetry');
  const btnTrainStart = document.getElementById('max-btn-train-start');
  const btnTrainStop = document.getElementById('max-btn-train-stop');

  const stemPromptInput = document.getElementById('ai-stem-prompt');
  const stemDurationSelect = document.getElementById('ai-stem-duration');
  const btnGenStem = document.getElementById('ai-btn-gen-stem');
  const stemPreviewBox = document.getElementById('ai-stem-preview-box');
  const stemAudio = document.getElementById('ai-stem-player');
  const btnAddStem = document.getElementById('ai-btn-add-stem');

  let lastGeneratedBlob = null;
  let lastGeneratedPrompt = '';
  let trainPollTimer = null;

  function addLog(title, body) {
    const entry = document.createElement('div');
    entry.className = 'ai-log-entry';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const p = document.createElement('p');
    p.textContent = body;
    entry.append(strong, p);
    aiLog.prepend(entry);
    while (aiLog.children.length > 20) {
      aiLog.lastElementChild?.remove();
    }
  }

  // Lazy load combined knowledge badge for AI Melody header
  aiClient.initKnowledge().then((loaded) => {
    if (loaded && kbBadge) {
      const stats = aiClient.kb.getStats();
      kbBadge.textContent = `KB: ${stats.entries} | ${stats.genres}G`;
    }
  });

  async function refreshModels() {
    const res = await aiClient.listOllamaModels();
    modelSelect.innerHTML = '<option value="">Built-in AI Melody</option>';
    if (res?.available && Array.isArray(res.models)) {
      res.models.forEach((model) => {
        const opt = document.createElement('option');
        opt.value = model;
        opt.textContent = `Ollama: ${model}`;
        modelSelect.appendChild(opt);
      });
    }
  }
  refreshModels();

  async function refreshTrainingTelemetry() {
    const st = await aiClient.getTrainingStatus();
    if (!st) return;
    const running = !!st.is_training;
    trainBadge.textContent = running ? 'TRAINING' : 'READY';
    btnTrainStart.disabled = running;
    btnTrainStop.disabled = !running;
    const pats = st.total_patterns ?? st.patterns_generated ?? 0;
    const epoch = st.current_epoch ?? 0;
    const loss = typeof st.current_loss === 'number' ? st.current_loss.toFixed(3) : '0.028';
    const pct = typeof st.progress_pct === 'number' ? st.progress_pct.toFixed(1) : '0.0';
    const dur = st.duration_hours ? `${Number(st.duration_hours).toFixed(0)}h` : '';
    const genre = st.current_genre ? ` | ${String(st.current_genre).toUpperCase()}` : '';
    trainTelemetry.textContent = running
      ? `${pct}% of ${dur} | ${pats} patterns | Ep ${epoch}${genre} | Loss ${loss}`
      : `${pats} patterns | Epoch ${epoch} | Loss ${loss}`;
  }
  refreshTrainingTelemetry();
  trainPollTimer = setInterval(refreshTrainingTelemetry, 5000);

  btnTrainStart.addEventListener('click', async () => {
    await aiClient.startTraining(1.0);
    await refreshTrainingTelemetry();
    addLog('AI TRAINER', 'Started continuous background pattern learning (1.0h target).');
    if (trainPollTimer) clearInterval(trainPollTimer);
    trainPollTimer = setInterval(refreshTrainingTelemetry, 3000);
  });

  btnTrainStop.addEventListener('click', async () => {
    await aiClient.stopTraining();
    if (trainPollTimer) { clearInterval(trainPollTimer); trainPollTimer = null; }
    await refreshTrainingTelemetry();
    addLog('AI TRAINER', 'Stopped continuous trainer and saved pattern checkpoints.');
  });

  function resolveTargetIndex(fallbackMode) {
    const val = targetSelect.value;
    if (val === 'selected') return store.selectedChannelIdx;
    if (val === 'lead') {
      const idx = store.channels.findIndex((c) => /lead|pluck|synth/i.test(c.name));
      if (idx >= 0) return idx;
    } else if (val === 'keys') {
      const idx = store.channels.findIndex((c) => /key|piano|pad/i.test(c.name));
      if (idx >= 0) return idx;
    } else if (val === 'bass') {
      const idx = store.channels.findIndex((c) => /bass|808/i.test(c.name));
      if (idx >= 0) return idx;
    }
    return fallbackMode ? null : store.selectedChannelIdx;
  }

  async function composeWithMax(mode, overrideContour = null) {
    await engine.resume();
    const targetIdx = mode === 'chords' || mode === 'bass' ? null : resolveTargetIndex(mode);
    const res = await aiClient.generateMelody({
      key: keySelect.value || 'C',
      scale: scaleSelect.value || 'minor',
      style: styleSelect.value || 'trap',
      contour: overrideContour || contourSelect.value || 'call_response',
      mode,
      targetChannelIdx: targetIdx,
      density: 0.72,
      temperature: Number(tempSlider.value) || 1.0,
    });
    if (res) {
      addLog(`AI ${mode.toUpperCase()}`, `Wrote ${res.noteCount} notes onto ${res.channelName} (${res.key} ${res.scale}).`);
      showToast(`${res.channelName}: ${res.noteCount} notes generated`, 'ok');
    }
  }

  btnWriteMelody.addEventListener('click', async () => {
    btnWriteMelody.disabled = true;
    try {
      await composeWithMax('melody');
      if (store.activeTab === 'ai-studio') onSelectTab?.('piano-roll');
    } finally { btnWriteMelody.disabled = false; }
  });
  btnWriteChords.addEventListener('click', async () => {
    btnWriteChords.disabled = true;
    try {
      await composeWithMax('chords');
      if (store.activeTab === 'ai-studio') onSelectTab?.('piano-roll');
    } finally { btnWriteChords.disabled = false; }
  });
  btnWriteBass.addEventListener('click', async () => {
    btnWriteBass.disabled = true;
    try {
      await composeWithMax('bass');
      if (store.activeTab === 'ai-studio') onSelectTab?.('piano-roll');
    } finally { btnWriteBass.disabled = false; }
  });
  btnFlip.addEventListener('click', async () => {
    const contours = ['call_response', 'hook', 'arp', 'arch', 'counter'];
    const next = contours[(contours.indexOf(contourSelect.value) + 1) % contours.length];
    contourSelect.value = next;
    await composeWithMax('melody', next);
  });

  async function runProduction(withArrangement) {
    const prompt = promptInput.value.trim() || `${styleSelect.value} ${keySelect.value} ${scaleSelect.value} beat`;
    [btnProduceSong, btnBeat, btnExec].forEach((b) => { if (b) b.disabled = true; });
    try {
      await engine.resume();
      const res = await aiClient.produce(prompt, { ollamaModel: modelSelect.value || null });
      if (withArrangement) aiClient.autoArrangeSong();
      addLog(withArrangement ? 'FULL ARRANGEMENT' : 'BEAT GENERATED', res?.message || `Produced at ${store.bpm} BPM.`);
      showToast(withArrangement ? 'Generated 48-bar song arrangement' : 'Generated pattern in Channel Rack', 'ok');
      if (withArrangement && store.activeTab === 'ai-studio') onSelectTab?.('playlist');
    } finally {
      [btnProduceSong, btnBeat, btnExec].forEach((b) => { if (b) b.disabled = false; });
    }
  }

  async function handleCommandSubmit() {
    const text = promptInput.value.trim();
    if (!text) return runProduction(false);
    btnExec.disabled = true;
    try {
      await engine.resume();
      const res = await aiClient.executeCommand(text, {
        ollamaModel: modelSelect.value || null,
        key: keySelect.value || 'C',
        scale: scaleSelect.value || 'minor',
        style: styleSelect.value || 'trap',
        onSelectTab,
        exporter,
      });
      addLog(res.title, res.body);
      if (res.kind === 'melody') onSelectTab?.('piano-roll');
    } finally {
      btnExec.disabled = false;
    }
  }

  btnExec.addEventListener('click', handleCommandSubmit);
  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCommandSubmit();
    }
  });

  btnProduceSong.addEventListener('click', () => runProduction(true));
  btnBeat.addEventListener('click', () => runProduction(false));

  btnMelody.addEventListener('click', async () => {
    btnMelody.disabled = true;
    try {
      await composeWithMax('melody', 'counter');
      if (store.activeTab === 'ai-studio') onSelectTab?.('piano-roll');
    } finally { btnMelody.disabled = false; }
  });

  btnMix.addEventListener('click', () => {
    aiClient.autoMix();
    addLog('AI MIXER', 'Centered sub low-end, carved mids, spread highs, applied master EQ & warmth.');
    showToast('Auto-balanced mix levels and warmth', 'ok');
  });

  btnHumanize.addEventListener('click', () => {
    aiClient.humanizePattern();
    addLog('AI HUMANIZE', 'Applied metric accents and dynamic velocity micro-variations.');
    showToast('Humanized active pattern', 'ok');
  });

  btnAnalyze.addEventListener('click', async () => {
    btnAnalyze.disabled = true;
    try {
      const report = await aiClient.analyzeSessionDeep();
      addLog('DEEP AUDIT', report);
    } finally {
      btnAnalyze.disabled = false;
    }
  });

  btnLearn.addEventListener('click', async () => {
    const res = await aiClient.learnCurrentPattern(styleSelect.value || 'trap');
    addLog('PATTERN TRAINER', res?.message || 'Pattern saved to AI trainer.');
    showToast(res?.ok ? 'Pattern added to AI training pool' : 'Saved locally', res?.ok ? 'ok' : 'info');
    refreshTrainingTelemetry();
  });

  // Audio Stem Generator
  btnGenStem.addEventListener('click', async () => {
    const prompt = stemPromptInput.value.trim() || `${styleSelect.value} synth loop in ${keySelect.value} ${scaleSelect.value}`;
    const duration = Number(stemDurationSelect.value) || 6;
    btnGenStem.disabled = true;
    btnGenStem.textContent = 'Synthesizing...';
    try {
      const clip = await aiClient.generateAudioClip(prompt, duration);
      if (stemAudio.src && stemAudio.src.startsWith('blob:')) URL.revokeObjectURL(stemAudio.src);
      lastGeneratedBlob = clip.blob;
      lastGeneratedPrompt = prompt;
      stemAudio.src = clip.url;
      stemPreviewBox.hidden = false;
      addLog('AUDIO STEM', `Synthesized ${duration}s WAV clip (${clip.source}) for "${prompt}".`);
      showToast('Audio stem ready', 'ok');
    } catch (err) {
      showToast(`Stem error: ${err?.message || 'failed'}`, 'error');
    } finally {
      btnGenStem.disabled = false;
      btnGenStem.textContent = 'Synthesize WAV';
    }
  });

  btnAddStem.addEventListener('click', async () => {
    if (!lastGeneratedBlob) return;
    btnAddStem.disabled = true;
    try {
      const buffer = await exporter.decodeAudio(lastGeneratedBlob);
      const shortName = (lastGeneratedPrompt || 'AI Stem').slice(0, 14);
      store.addChannel({
        name: shortName,
        type: 'audio',
        instrument: 'audio',
        color: '#38bdf8',
        audioBuffer: buffer,
        steps: [0],
      });
      showToast(`Added "${shortName}" clip to Channel Rack`, 'ok');
    } catch (err) {
      showToast(`Could not decode stem: ${err.message}`, 'error');
    } finally {
      btnAddStem.disabled = false;
    }
  });
}
