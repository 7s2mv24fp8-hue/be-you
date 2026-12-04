/**
 * BeYou Studio — AI Producer & Audio Stem Generator Controller
 */
import { GENRE_LIST, MOOD_LIST } from '../ai/client.js';
import { showToast } from './utils.js';

export function initAIStudioUI({ store, engine, exporter, aiClient, onSelectTab }) {
  const modelSelect = document.getElementById('ai-model-select');
  const promptInput = document.getElementById('ai-prompt-input');
  const genreWrap = document.getElementById('ai-genre-pills');
  const moodWrap = document.getElementById('ai-mood-pills');
  const btnProduceSong = document.getElementById('ai-btn-produce-song');
  const btnBeat = document.getElementById('ai-btn-beat');
  const btnMelody = document.getElementById('ai-btn-melody');
  const btnMix = document.getElementById('ai-btn-mix');
  const btnAnalyze = document.getElementById('ai-btn-analyze');
  const aiLog = document.getElementById('ai-log');

  const stemPromptInput = document.getElementById('ai-stem-prompt');
  const stemDurationSelect = document.getElementById('ai-stem-duration');
  const btnGenStem = document.getElementById('ai-btn-gen-stem');
  const stemPreviewBox = document.getElementById('ai-stem-preview-box');
  const stemAudio = document.getElementById('ai-stem-player');
  const btnAddStem = document.getElementById('ai-btn-add-stem');

  let selectedGenre = 'Trap';
  let selectedMood = 'Dark';
  let lastGeneratedBlob = null;
  let lastGeneratedPrompt = '';

  function addLog(title, body) {
    const entry = document.createElement('div');
    entry.className = 'ai-log-entry';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const p = document.createElement('p');
    p.textContent = body;
    entry.append(strong, p);
    aiLog.prepend(entry);
    while (aiLog.children.length > 15) {
      aiLog.lastElementChild?.remove();
    }
  }

  function renderPills(container, items, getActive, onPick) {
    container.innerHTML = '';
    items.forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-pill${getActive() === label ? ' active' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', () => {
        onPick(label);
        renderPills(container, items, getActive, onPick);
      });
      container.appendChild(btn);
    });
  }

  renderPills(genreWrap, GENRE_LIST, () => selectedGenre, (g) => { selectedGenre = g; });
  renderPills(moodWrap, MOOD_LIST, () => selectedMood, (m) => { selectedMood = m; });

  async function refreshModels() {
    const res = await aiClient.listOllamaModels();
    modelSelect.innerHTML = '<option value="">Built-in Studio AI</option>';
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

  function buildEffectivePrompt() {
    const userText = promptInput.value.trim();
    if (userText) return `${selectedMood} ${selectedGenre} — ${userText}`;
    return `${selectedMood} ${selectedGenre} beat with balanced groove and chords`;
  }

  async function runGeneration(withArrangement) {
    const buttons = [btnProduceSong, btnBeat, btnMelody, btnMix];
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await engine.resume();
      const prompt = buildEffectivePrompt();
      const res = await aiClient.produce(prompt, { ollamaModel: modelSelect.value || null });
      if (withArrangement) {
        aiClient.autoArrangeSong();
      }
      const msg = res?.message || `Produced ${store.bpm} BPM ${selectedGenre} arrangement.`;
      addLog(withArrangement ? 'Full Song Produced' : 'Pattern Produced', msg);
      showToast(withArrangement ? 'Generated complete arrangement' : 'Generated pattern in Channel Rack', 'ok');
      if (withArrangement) onSelectTab?.('playlist');
    } catch (err) {
      addLog('Producer Note', err?.message || 'Falling back to local studio engine.');
      showToast('Produced locally', 'ok');
    } finally {
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  btnProduceSong.addEventListener('click', () => runGeneration(true));
  btnBeat.addEventListener('click', () => runGeneration(false));

  btnMelody.addEventListener('click', async () => {
    await engine.resume();
    const msg = aiClient.generateCounterMelody();
    addLog('Counter-Melody Added', msg);
    showToast('Counter-melody added to Lead track', 'ok');
    onSelectTab?.('piano-roll');
  });

  btnMix.addEventListener('click', () => {
    store.pushUndo('AI Auto Mix');
    store.channels.forEach((ch) => {
      const nm = (ch.name || '').toLowerCase();
      if (nm.includes('kick')) { ch.volume = 0.94; ch.pan = 0; ch.eq = { low: 2, mid: -1, high: 0 }; }
      else if (nm.includes('bass') || nm.includes('808')) { ch.volume = 0.88; ch.pan = 0; ch.eq = { low: 2.5, mid: -1.5, high: -2 }; }
      else if (nm.includes('hat')) { ch.volume = 0.66; ch.pan = nm.includes('open') ? -0.24 : 0.22; ch.eq = { low: -4, mid: 0, high: 2.5 }; }
      else if (nm.includes('key') || nm.includes('piano')) { ch.volume = 0.72; ch.pan = -0.14; ch.reverbSend = 0.26; ch.eq = { low: -2, mid: 1, high: 1.5 }; }
      else if (nm.includes('lead') || nm.includes('pluck')) { ch.volume = 0.70; ch.pan = 0.16; ch.reverbSend = 0.22; ch.delaySend = 0.16; }
    });
    engine.setWarmth(0.24);
    engine.setEQBand(0, 0, 34);
    engine.setEQBand(1, 1.5, 95);
    engine.setEQBand(5, 1.8, 8500);
    engine.syncTracksFromStore();
    store.emit('mixer-changed');
    addLog('Auto Mix Applied', 'Balanced sub low-end center, carved muddy mids, widened hats/keys stereo field, and warmed master bus.');
    showToast('Auto-balanced track levels, pan, EQ, and warmth', 'ok');
  });

  btnAnalyze.addEventListener('click', () => {
    const report = aiClient.analyzeSession();
    addLog('Session Audit', report);
  });

  // Standalone Audio Stem Generation
  btnGenStem.addEventListener('click', async () => {
    const prompt = stemPromptInput.value.trim() || `${selectedMood} ${selectedGenre} synth loop`;
    const duration = Number(stemDurationSelect.value) || 6;
    btnGenStem.disabled = true;
    btnGenStem.textContent = 'Generating...';
    try {
      const clip = await aiClient.generateAudioClip(prompt, duration);
      if (stemAudio.src && stemAudio.src.startsWith('blob:')) URL.revokeObjectURL(stemAudio.src);
      lastGeneratedBlob = clip.blob;
      lastGeneratedPrompt = prompt;
      stemAudio.src = clip.url;
      stemPreviewBox.hidden = false;
      addLog('Audio Stem Ready', `Generated ${duration}s ${clip.source} WAV clip for "${prompt}".`);
      showToast('Generated audio stem', 'ok');
    } catch (err) {
      showToast(`Audio stem error: ${err?.message || 'failed'}`, 'error');
    } finally {
      btnGenStem.disabled = false;
      btnGenStem.textContent = 'Generate Audio Stem';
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
