/**
 * BeYou Studio — Floating 3D Max AI Assistant (Draggable Around Entire Screen)
 * Always-accessible studio co-pilot with 3D beat-reactive canvas orb, full DAW control,
 * BeYou Studio manual, 53k+ Music Tag recommendations, and 3,700+ production Q&A entries.
 */
import { showToast } from './utils.js';

const POS_STORAGE_KEY = 'beyou_max_float_pos_v1';

export function initFloatingMaxUI({ store, engine, exporter, aiClient, onSelectTab }) {
  const toolbarBtn = document.getElementById('btn-toggle-max-float');

  const root = document.createElement('div');
  root.id = 'max-float-widget';
  root.className = 'max-float-widget';
  root.setAttribute('aria-label', 'Floating Max AI Assistant');

  // Speech callout above Max orb
  const callout = document.createElement('div');
  callout.id = 'max-float-callout';
  callout.className = 'max-float-callout';
  callout.hidden = true;
  const calloutText = document.createElement('span');
  calloutText.id = 'max-float-callout-text';
  const calloutClose = document.createElement('button');
  calloutClose.type = 'button';
  calloutClose.className = 'max-float-callout-x';
  calloutClose.setAttribute('aria-label', 'Dismiss Max message');
  calloutClose.textContent = 'x';
  callout.append(calloutText, calloutClose);

  // Floating Max Portal Window
  const portal = document.createElement('section');
  portal.id = 'max-float-portal';
  portal.className = 'max-float-portal';
  portal.setAttribute('aria-label', 'Max AI Assistant Panel');
  portal.hidden = true;

  const pHead = document.createElement('div');
  pHead.id = 'max-float-portal-head';
  pHead.className = 'max-float-portal-head';
  pHead.title = 'Drag header to move Max anywhere on screen';

  const pTitleWrap = document.createElement('div');
  pTitleWrap.className = 'max-title-wrap';
  const led = document.createElement('span');
  led.className = 'hw-led-dot';
  led.setAttribute('aria-hidden', 'true');
  const pTitle = document.createElement('strong');
  pTitle.textContent = 'MAX AI // CO-PILOT';
  const kbPill = document.createElement('span');
  kbPill.id = 'max-float-kb-pill';
  kbPill.className = 'hw-badge';
  kbPill.textContent = 'LOADING KB';
  pTitleWrap.append(led, pTitle, kbPill);

  const pHeadBtns = document.createElement('div');
  pHeadBtns.className = 'pane-actions';
  const dockBtn = document.createElement('button');
  dockBtn.type = 'button';
  dockBtn.id = 'max-float-reset-pos';
  dockBtn.className = 'pane-action-btn';
  dockBtn.title = 'Reset floating position to bottom-right';
  dockBtn.textContent = 'Dock';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'max-float-close';
  closeBtn.className = 'pane-action-btn';
  closeBtn.setAttribute('aria-label', 'Close Max AI');
  closeBtn.textContent = 'x';
  pHeadBtns.append(dockBtn, closeBtn);
  pHead.append(pTitleWrap, pHeadBtns);

  const logBox = document.createElement('div');
  logBox.id = 'max-float-log';
  logBox.className = 'max-float-log';
  logBox.setAttribute('aria-live', 'polite');

  const chipsWrap = document.createElement('div');
  chipsWrap.className = 'max-float-chips';
  const QUICK_CHIPS = [
    { label: 'Shortcuts',    cmd: 'what are keyboard shortcuts?' },
    { label: 'Era Racks',    cmd: 'tell me about era racks' },
    { label: 'Mix Guide',    cmd: 'eq cheat sheet' },
    { label: 'Chord Theory', cmd: 'explain chord formulas and ii-v-i' },
    { label: 'Session Info', cmd: 'what is my current session status?' },
    { label: 'AI Melody',    cmd: 'write a catchy trap melody' },
    { label: 'Auto Mix',     cmd: 'auto mix' },
    { label: 'Audit Mix',    cmd: 'audit session' },
    { label: 'Export WAV',   cmd: 'export wav' },
  ];
  QUICK_CHIPS.forEach((chip) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'max-float-chip';
    b.textContent = chip.label;
    b.addEventListener('click', () => submitQuery(chip.cmd));
    chipsWrap.appendChild(b);
  });

  const form = document.createElement('form');
  form.className = 'max-float-form';
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'max-float-input';
  input.className = 'studio-input max-float-input';
  input.placeholder = 'Ask Max anything or give a studio command...';
  input.setAttribute('aria-label', 'Ask Max AI or enter studio command');
  const sendBtn = document.createElement('button');
  sendBtn.type = 'submit';
  sendBtn.id = 'max-float-send';
  sendBtn.className = 'tb-btn tb-accent';
  sendBtn.textContent = 'Ask / Run';
  form.append(input, sendBtn);

  portal.append(pHead, logBox, chipsWrap, form);

  // Floating Draggable 3D Max Avatar Button
  const avatarBtn = document.createElement('button');
  avatarBtn.type = 'button';
  avatarBtn.id = 'max-float-avatar-btn';
  avatarBtn.className = 'max-float-avatar-btn';
  avatarBtn.title = 'Drag Max anywhere | Click to open Floating Max AI';
  avatarBtn.setAttribute('aria-expanded', 'false');
  avatarBtn.setAttribute('aria-controls', 'max-float-portal');

  const canvas = document.createElement('canvas');
  canvas.id = 'max-float-canvas';
  canvas.className = 'max-float-canvas';
  const orbSize = 72;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = orbSize * dpr;
  canvas.height = orbSize * dpr;

  const badgeTag = document.createElement('span');
  badgeTag.className = 'max-float-tag';
  badgeTag.textContent = 'MAX AI';

  avatarBtn.append(canvas, badgeTag);
  root.append(callout, portal, avatarBtn);
  document.body.appendChild(root);

  // ── Log & Speech Callout Helpers ────────────────────────────
  let calloutTimer = null;
  function appendMessage(sender, topic, body) {
    const item = document.createElement('div');
    item.className = `ai-log-entry${sender === 'YOU' ? ' user-entry' : ''}`;
    const strong = document.createElement('strong');
    strong.textContent = topic ? `${sender} // ${topic}` : sender;
    const p = document.createElement('p');
    p.textContent = body;
    item.append(strong, p);
    logBox.appendChild(item);
    while (logBox.children.length > 30) {
      logBox.firstElementChild?.remove();
    }
    logBox.scrollTop = logBox.scrollHeight;
  }

  function speak(msg, ms = 4500) {
    if (!msg) return;
    calloutText.textContent = msg.length > 120 ? `${msg.slice(0, 117)}...` : msg;
    callout.hidden = false;
    clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => { callout.hidden = true; }, ms);
  }

  calloutClose.addEventListener('click', (e) => {
    e.stopPropagation();
    callout.hidden = true;
  });

  appendMessage(
    'MAX',
    'ONLINE',
    'Drag me anywhere around the screen. I know BeYou Studio controls, 18 Old-to-New Era Racks, 14 scales/ragas, chord formulas, EQ/mixing/mastering LUFS targets, and can run commands directly (load baroque rack, load indian rack, bpm 142, auto mix, audit session, export wav).'
  );

  aiClient.initKnowledge().then((ok) => {
    if (ok) {
      const stats = aiClient.kb.getStats();
      kbPill.textContent = `${stats.entries}+ KB | ${stats.genres} GENRES`;
    } else {
      kbPill.textContent = 'STUDIO GUIDE';
    }
  });

  // ── Floating Positioning & Screen Clamping ──────────────────
  let isCustomPos = false;
  let customLeft = 0;
  let customTop = 0;

  function updatePortalAnchor() {
    const r = root.getBoundingClientRect();
    const openRight = r.left < window.innerWidth * 0.42;
    const openBelow = r.top < window.innerHeight * 0.42;
    portal.classList.toggle('align-left', openRight);
    portal.classList.toggle('open-below', openBelow);
  }

  function applyFloatingPosition(left, top) {
    const maxL = Math.max(8, window.innerWidth - 84);
    const maxT = Math.max(8, window.innerHeight - 92);
    customLeft = Math.max(8, Math.min(maxL, Math.round(left)));
    customTop = Math.max(8, Math.min(maxT, Math.round(top)));
    isCustomPos = true;
    root.style.left = `${customLeft}px`;
    root.style.top = `${customTop}px`;
    root.style.right = 'auto';
    root.style.bottom = 'auto';
    updatePortalAnchor();
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ left: customLeft, top: customTop }));
    } catch (_) {}
  }

  function resetFloatingPosition() {
    isCustomPos = false;
    root.style.left = '';
    root.style.top = '';
    root.style.right = '';
    root.style.bottom = '';
    updatePortalAnchor();
    try { localStorage.removeItem(POS_STORAGE_KEY); } catch (_) {}
  }

  try {
    const savedRaw = localStorage.getItem(POS_STORAGE_KEY);
    if (savedRaw) {
      const saved = JSON.parse(savedRaw);
      if (Number.isFinite(saved?.left) && Number.isFinite(saved?.top)) {
        applyFloatingPosition(saved.left, saved.top);
      }
    }
  } catch (_) {}

  window.addEventListener('resize', () => {
    if (isCustomPos) applyFloatingPosition(customLeft, customTop);
    else updatePortalAnchor();
  });

  dockBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    resetFloatingPosition();
    showToast('Max AI docked to bottom-right');
  });

  // ── Pointer Drag Around Entire Screen ───────────────────────
  let drag = null;
  function startDrag(event, isAvatar) {
    if (event.button && event.button !== 0) return;
    if (isAvatar === false && event.target.closest('button')) return;
    const rect = root.getBoundingClientRect();
    drag = {
      pointerId: event.pointerId,
      isAvatar,
      startX: event.clientX,
      startY: event.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false,
      el: event.currentTarget,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      drag.moved = true;
      root.classList.add('dragging');
    }
    if (drag.moved) {
      applyFloatingPosition(drag.origLeft + dx, drag.origTop + dy);
    }
  }

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const wasAvatar = drag.isAvatar;
    const didMove = drag.moved;
    drag.el?.releasePointerCapture?.(event.pointerId);
    drag = null;
    root.classList.remove('dragging');
    if (wasAvatar && !didMove) {
      togglePortal();
    }
  }

  avatarBtn.addEventListener('pointerdown', (e) => startDrag(e, true));
  avatarBtn.addEventListener('pointermove', moveDrag);
  avatarBtn.addEventListener('pointerup', endDrag);
  avatarBtn.addEventListener('pointercancel', endDrag);

  pHead.addEventListener('pointerdown', (e) => startDrag(e, false));
  pHead.addEventListener('pointermove', moveDrag);
  pHead.addEventListener('pointerup', endDrag);
  pHead.addEventListener('pointercancel', endDrag);

  // Keyboard support on avatar button
  avatarBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      togglePortal();
    }
  });

  function togglePortal(forceState = null) {
    const nextOpen = forceState !== null ? Boolean(forceState) : portal.hidden;
    portal.hidden = !nextOpen;
    avatarBtn.setAttribute('aria-expanded', String(nextOpen));
    if (nextOpen) {
      callout.hidden = true;
      updatePortalAnchor();
      requestAnimationFrame(() => input.focus());
    }
  }

  closeBtn.addEventListener('click', () => togglePortal(false));
  toolbarBtn?.addEventListener('click', () => togglePortal(true));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !portal.hidden) {
      togglePortal(false);
    }
  });

  // ── Command & Q&A Execution ─────────────────────────────────
  async function submitQuery(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return;
    appendMessage('YOU', '', text);
    sendBtn.disabled = true;
    try {
      const modelSel = document.getElementById('ai-model-select');
      const ollamaModel = modelSel?.value || null;
      const key = document.getElementById('max-key')?.value || 'C';
      const scale = document.getElementById('max-scale')?.value || 'minor';
      const style = document.getElementById('max-style')?.value || 'trap';

      const res = await aiClient.executeCommand(text, {
        ollamaModel,
        key,
        scale,
        style,
        onSelectTab,
        exporter,
      });

      const cleanTitle = (res.title || 'MAX').replace(/^MAX\s*\/\/\s*/i, '').replace(/^MAX\s*/i, '') || 'RESPONSE';
      appendMessage('MAX', cleanTitle, res.body);
      speak(res.body);
    } catch (err) {
      appendMessage('MAX', 'ERROR', err?.message || 'Command failed cleanly.');
    } finally {
      sendBtn.disabled = false;
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    submitQuery(q);
  });

  // ── 3D Beat-Reactive Floating Max Orb Animation ─────────────
  const ctx = canvas.getContext('2d');
  let mouseNX = 0;
  let mouseNY = 0;
  let curNX = 0;
  let curNY = 0;
  let rafId = null;

  const particles = Array.from({ length: 14 }, (_, i) => ({
    angle: (i / 14) * Math.PI * 2,
    radius: 0.34 + (i % 3) * 0.06,
    speed: 0.015 + (i % 4) * 0.005,
  }));

  window.addEventListener('pointermove', (e) => {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    mouseNX = Math.max(-1, Math.min(1, (e.clientX / w - 0.5) * 2));
    mouseNY = Math.max(-1, Math.min(1, (e.clientY / h - 0.5) * 2));
  }, { passive: true });

  function drawAvatarFrame() {
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const t = performance.now() * 0.0028;

    curNX += (mouseNX - curNX) * 0.1;
    curNY += (mouseNY - curNY) * 0.1;

    const peak = engine.isPlaying ? engine.getTrackPeak('master') / 100 : 0;
    const pulse = 1 + peak * 0.14;
    const bobY = Math.sin(t * 2.1) * (2.5 * dpr);
    const radius = w * 0.255 * pulse;

    ctx.clearRect(0, 0, w, h);

    // Orbiting studio sparks
    particles.forEach((p, idx) => {
      p.angle += p.speed;
      const px = cx + Math.cos(p.angle) * (w * p.radius);
      const py = cy + bobY + Math.sin(p.angle * 1.3) * (h * p.radius * 0.55);
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(255, 136, 26, 0.72)' : 'rgba(236, 239, 244, 0.55)';
      ctx.beginPath();
      ctx.arc(px, py, 1.3 * dpr, 0, Math.PI * 2);
      ctx.fill();
    });

    // Gyroscopic Ring 1
    ctx.save();
    ctx.translate(cx, cy + bobY);
    ctx.rotate(t * 0.8);
    ctx.scale(1, 0.34);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.48, 0, Math.PI * 2);
    ctx.strokeStyle = engine.isPlaying ? 'rgba(255, 136, 26, 0.85)' : 'rgba(220, 226, 236, 0.65)';
    ctx.lineWidth = 1.6 * dpr;
    ctx.stroke();
    ctx.restore();

    // Gyroscopic Ring 2
    ctx.save();
    ctx.translate(cx, cy + bobY);
    ctx.rotate(-t * 1.1);
    ctx.scale(0.34, 1);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.62, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(173, 181, 194, 0.5)';
    ctx.lineWidth = 1.2 * dpr;
    ctx.stroke();
    ctx.restore();

    // Metallic Dark Steel Head
    const hx = cx + curNX * (w * 0.055);
    const hy = cy + bobY + curNY * (h * 0.055);
    const lx = hx - radius * 0.32 - curNX * (radius * 0.18);
    const ly = hy - radius * 0.32 - curNY * (radius * 0.18);

    const grad = ctx.createRadialGradient(lx, ly, Math.max(1, radius * 0.08), hx, hy, Math.max(2, radius));
    grad.addColorStop(0, '#eef2f7');
    grad.addColorStop(0.22, '#a8b2c1');
    grad.addColorStop(0.58, '#2b303a');
    grad.addColorStop(1, '#121418');

    ctx.beginPath();
    ctx.arc(hx, hy, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.2 * dpr;
    ctx.stroke();

    // Studio Headphone Earcups
    const earR = radius * 0.25;
    [-1, 1].forEach((side) => {
      const ex = hx + side * radius * 0.94;
      const ey = hy + curNY * dpr;
      ctx.beginPath();
      ctx.arc(ex, ey, earR, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1f26';
      ctx.fill();
      ctx.strokeStyle = '#ff881a';
      ctx.lineWidth = 1.2 * dpr;
      ctx.stroke();
    });

    // Cyber Visor + Reactive Scanner
    const vw = radius * 1.24;
    const vh = Math.max(6 * dpr, radius * 0.36);
    const vx = hx - vw / 2 + curNX * (3 * dpr);
    const vy = hy - vh / 2 + curNY * (2.5 * dpr);

    ctx.fillStyle = '#0b0d10';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(vx, vy, vw, vh, 3 * dpr);
    else ctx.rect(vx, vy, vw, vh);
    ctx.fill();
    ctx.strokeStyle = '#ff881a';
    ctx.lineWidth = 1 * dpr;
    ctx.stroke();

    const eyeH = Math.max(2 * dpr, vh * 0.38);
    const eyeY = vy + (vh - eyeH) / 2;
    const pad = 3 * dpr;
    const eyeW = vw - pad * 2;
    const sweep = (Math.sin(t * 3.5) + 1) * 0.5;
    ctx.fillStyle = '#ffb830';
    ctx.fillRect(vx + pad, eyeY, eyeW, eyeH);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(vx + pad + sweep * Math.max(1, eyeW - 5 * dpr), eyeY - 0.5 * dpr, 5 * dpr, eyeH + dpr);

    rafId = requestAnimationFrame(drawAvatarFrame);
  }

  if (ctx) {
    rafId = requestAnimationFrame(drawAvatarFrame);
  }

  return {
    togglePortal,
    submitQuery,
    resetFloatingPosition,
    destroy: () => { if (rafId) cancelAnimationFrame(rafId); },
  };
}
