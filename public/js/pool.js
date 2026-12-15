// 星际霓虹台球 // POOL_UNIT.05 前端渲染、交互与联机同步逻辑
const socket = io();
const PE = window.PoolEngine;

// ==================== DOM 引用 ====================
const landscapeRoot = document.getElementById('landscapeRoot');
const sysPoolStatus = document.getElementById('sysPoolStatus');
const roomCopyBtn = document.getElementById('roomCopyBtn');
const roomNameDisplay = document.getElementById('roomNameDisplay');

const seat0Slot = document.getElementById('seat0Slot');
const seat0Avatar = document.getElementById('seat0Avatar');
const seat0Name = document.getElementById('seat0Name');
const seat0Group = document.getElementById('seat0Group');
const seat0Balls = document.getElementById('seat0Balls');

const seat1Slot = document.getElementById('seat1Slot');
const seat1Avatar = document.getElementById('seat1Avatar');
const seat1Name = document.getElementById('seat1Name');
const seat1Group = document.getElementById('seat1Group');
const seat1Balls = document.getElementById('seat1Balls');

const turnLedPill = document.getElementById('turnLedPill');
const scoreReadout = document.getElementById('scoreReadout');
const modeBadge = document.getElementById('modeBadge');
const modeBadgeIcon = document.getElementById('modeBadgeIcon');
const modeBadgeText = document.getElementById('modeBadgeText');
const soundBtn = document.getElementById('soundBtn');
const soundBtnIcon = document.getElementById('soundBtnIcon');

const poolNoticeBar = document.getElementById('poolNoticeBar');
const poolNoticeText = document.getElementById('poolNoticeText');
const reactionLayer = document.getElementById('reactionLayer');

const poolTableStage = document.querySelector('.pool-table-stage');
const poolTableFrame = document.querySelector('.pool-table-frame');
const canvas = document.getElementById('poolCanvas');
const ctx = canvas.getContext('2d');

const spinPad = document.getElementById('spinPad');
const spinDot = document.getElementById('spinDot');
const spinReadout = document.getElementById('spinReadout');
const nudgeLeftBtn = document.getElementById('nudgeLeftBtn');
const nudgeRightBtn = document.getElementById('nudgeRightBtn');

const powerHousing = document.querySelector('.power-housing');
const powerTrack = document.getElementById('powerTrack');
const powerFill = document.getElementById('powerFill');
const powerKnob = document.getElementById('powerKnob');
const powerPctText = document.getElementById('powerPctText');
const powerHintText = document.getElementById('powerHintText');

const reactionToggleBtn = document.getElementById('reactionToggleBtn');
const reactionPopover = document.getElementById('reactionPopover');

const lobbyModal = document.getElementById('modal-pool-lobby');
const closePoolLobbyBtn = document.getElementById('closePoolLobbyBtn');
const poolReadyList = document.getElementById('poolReadyList');
const poolLobbyTip = document.getElementById('poolLobbyTip');
const poolModePvpBtn = document.getElementById('poolModePvpBtn');
const poolModeAiBtn = document.getElementById('poolModeAiBtn');
const aiDiffRow = document.getElementById('aiDiffRow');
const diffCasualBtn = document.getElementById('diffCasualBtn');
const diffProBtn = document.getElementById('diffProBtn');
const poolReadyBtn = document.getElementById('poolReadyBtn');
const poolReadyBtnText = document.getElementById('poolReadyBtnText');

const endModal = document.getElementById('modal-pool-end');
const poolEndEmoji = document.getElementById('poolEndEmoji');
const poolEndTitle = document.getElementById('poolEndTitle');
const poolEndReason = document.getElementById('poolEndReason');
const poolCoinPill = document.getElementById('poolCoinPill');
const poolEndScores = document.getElementById('poolEndScores');
const poolSwitchModeBtn = document.getElementById('poolSwitchModeBtn');
const poolRestartBtn = document.getElementById('poolRestartBtn');

const loginModal = document.getElementById('modal-pool-login');
const poolAvatarGrid = document.getElementById('poolAvatarGrid');
const poolNameInput = document.getElementById('poolNameInput');
const poolConfirmLoginBtn = document.getElementById('poolConfirmLoginBtn');

// ==================== 状态变量 ====================
let roomName = 'sweet520';
let playerName = '';
let selectedAvatar = '🦌';
let poolState = null;

let localBalls = PE.createInitialBalls();
let animBalls = null;
let animSpinState = null;
let pendingFinalBalls = null;
let isAnimating = false;
let shotInFlight = false;
let lastTurnKey = '';
let animAccumulator = 0;
let lastFrameTime = 0;
let animStartTs = 0;
let animExpectedMs = 0;
let particles = [];
let railPulses = [];

let aimAngle = 0;
let aimPower = 0;
let isDraggingPower = false;
let isAimDragging = false;
let isMovingCueBall = false;
let cuePreviewPos = null;
let spinX = 0;
let spinY = 0;
let lastAimSyncTs = 0;

let remoteAim = null; // 对手实时瞄准镜像 { angle, power, spinY, spinX, pulling, updatedAt }

// ==================== Web Audio 台球合成音效 ====================
const PoolAudio = (() => {
  let enabled = localStorage.getItem('pool_sound_enabled') !== 'false';
  let ctxAudio = null;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctxAudio) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctxAudio = new AC();
    }
    if (ctxAudio && ctxAudio.state === 'suspended') {
      ctxAudio.resume().catch(() => {});
    }
    return ctxAudio;
  }

  function playBallHit(strength = 0.6) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    const baseFreq = 920 + strength * 480;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
    gain.gain.setValueAtTime(Math.max(0.05, Math.min(0.45, strength * 0.45)), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  function playCueStrike(power = 0.6) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340 + power * 240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.06);
    gain.gain.setValueAtTime(0.16 + power * 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  function playRailHit(strength = 0.5) {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const vol = Math.max(0.05, Math.min(0.32, strength * 0.3));

    // 低频橡胶弹库闷响
    const oscLow = ac.createOscillator();
    const gainLow = ac.createGain();
    oscLow.type = 'sine';
    oscLow.frequency.setValueAtTime(145 + strength * 75, now);
    oscLow.frequency.exponentialRampToValueAtTime(52, now + 0.085);
    gainLow.gain.setValueAtTime(vol, now);
    gainLow.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    oscLow.connect(gainLow);
    gainLow.connect(ac.destination);
    oscLow.start(now);
    oscLow.stop(now + 0.095);

    // 中频库边木框弹性共鸣
    const oscMid = ac.createOscillator();
    const gainMid = ac.createGain();
    oscMid.type = 'triangle';
    oscMid.frequency.setValueAtTime(360 + strength * 140, now);
    oscMid.frequency.exponentialRampToValueAtTime(150, now + 0.045);
    gainMid.gain.setValueAtTime(vol * 0.45, now);
    gainMid.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    oscMid.connect(gainMid);
    gainMid.connect(ac.destination);
    oscMid.start(now);
    oscMid.stop(now + 0.055);
  }

  function playPocket() {
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  function playWin(isWin) {
    const ac = ensureCtx();
    if (!ac) return;
    const notes = isWin ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13];
    notes.forEach((freq, idx) => {
      const start = ac.currentTime + idx * 0.09;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  function syncBtnUI() {
    if (soundBtnIcon) soundBtnIcon.textContent = enabled ? '🔊' : '🔇';
  }

  function toggle() {
    enabled = !enabled;
    localStorage.setItem('pool_sound_enabled', String(enabled));
    syncBtnUI();
    if (enabled) playCueStrike(0.4);
  }

  return { playBallHit, playCueStrike, playRailHit, playPocket, playWin, syncBtnUI, toggle };
})();

// ==================== 横屏与坐标换算（精确兼容手机竖屏自动 90° 横置） ====================
function isLandscapeRotated() {
  if (!landscapeRoot) return false;
  const tr = window.getComputedStyle(landscapeRoot).transform;
  return tr && tr !== 'none';
}

function clientToTableCoords(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: 230, y: 250 };
  if (isLandscapeRotated()) {
    // 顺时针旋转 90°：元素 +X 映射为视口向下 (+Y)，元素 +Y 映射为视口向左 (-X)
    const nx = (clientY - rect.top) / rect.height;
    const ny = (rect.right - clientX) / rect.width;
    return {
      x: Math.max(0, Math.min(PE.TABLE_W, nx * PE.TABLE_W)),
      y: Math.max(0, Math.min(PE.TABLE_H, ny * PE.TABLE_H))
    };
  }
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  return {
    x: Math.max(0, Math.min(PE.TABLE_W, nx * PE.TABLE_W)),
    y: Math.max(0, Math.min(PE.TABLE_H, ny * PE.TABLE_H))
  };
}

function getTrackRatio(el, clientX, clientY) {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return 0;
  if (isLandscapeRotated()) {
    return Math.max(0, Math.min(1, (rect.right - clientX) / rect.width));
  }
  return Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
}

function getSpinPadNorm(el, clientX, clientY) {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { sx: 0, sy: 0 };
  let nx, ny;
  if (isLandscapeRotated()) {
    nx = ((clientY - rect.top) / rect.height) * 2 - 1;
    ny = ((rect.right - clientX) / rect.width) * 2 - 1;
  } else {
    nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    ny = ((clientY - rect.top) / rect.height) * 2 - 1;
  }
  const len = Math.hypot(nx, ny);
  if (len > 0.85) {
    nx = (nx / len) * 0.85;
    ny = (ny / len) * 0.85;
  }
  // 向上为高杆（正 spinY），向下为低杆（负 spinY）
  return { sx: Number(nx.toFixed(2)), sy: Number((-ny).toFixed(2)) };
}

function fitTableBox() {
  if (!poolTableStage || !poolTableFrame) return;
  const sw = poolTableStage.clientWidth;
  const sh = poolTableStage.clientHeight;
  if (sw <= 0 || sh <= 0) return;

  // 给金属边框+边距留出精确余量并保持画布严格 2:1
  const pad = window.innerHeight <= 450 ? 18 : 30;
  const maxContentW = Math.max(180, sw - pad);
  const maxContentH = Math.max(90, sh - pad);
  let targetContentW = maxContentW;
  let targetContentH = targetContentW / 2;
  if (targetContentH > maxContentH) {
    targetContentH = maxContentH;
    targetContentW = targetContentH * 2;
  }
  poolTableFrame.style.width = `${Math.floor(targetContentW + pad)}px`;
  poolTableFrame.style.height = `${Math.floor(targetContentH + pad)}px`;
}

// ==================== 初始化 ====================
window.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  roomName = (params.get('room') || 'sweet520').trim() || 'sweet520';
  if (roomNameDisplay) roomNameDisplay.textContent = roomName;

  PoolAudio.syncBtnUI();
  bindUIEvents();
  fitTableBox();
  window.addEventListener('resize', fitTableBox);

  const savedName = (params.get('name') || localStorage.getItem('couple_player_name') || '').trim();
  const savedAvatar = (params.get('avatar') || localStorage.getItem('couple_player_avatar') || '🦌').trim();
  if (savedName) {
    playerName = savedName;
    selectedAvatar = savedAvatar;
    joinPoolRoom();
  } else {
    setupLoginModal();
    loginModal.classList.add('open');
  }

  requestAnimationFrame(mainRenderLoop);
});

function setupLoginModal() {
  const btns = poolAvatarGrid.querySelectorAll('.avatar-btn');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedAvatar = btn.getAttribute('data-avatar') || '🦌';
    });
  });

  poolConfirmLoginBtn.addEventListener('click', () => {
    const val = poolNameInput.value.trim();
    if (!val) { alert('请输入你的昵称哦~'); return; }
    playerName = val;
    localStorage.setItem('couple_player_name', playerName);
    localStorage.setItem('couple_player_avatar', selectedAvatar);
    loginModal.classList.remove('open');
    joinPoolRoom();
  });

  poolNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') poolConfirmLoginBtn.click();
  });
}

function joinPoolRoom() {
  if (!playerName) return;
  socket.emit('pool_join', { room: roomName, name: playerName, avatar: selectedAvatar });
}

socket.on('connect', () => {
  if (playerName) joinPoolRoom();
});

function isMyTurn() {
  return Boolean(
    poolState &&
    poolState.status === 'playing' &&
    !isAnimating &&
    !shotInFlight &&
    poolState.currentTurnId === poolState.myId
  );
}

function emitAimThrottled(force = false) {
  if (!isMyTurn()) return;
  const now = performance.now();
  if (!force && now - lastAimSyncTs < 65) return;
  lastAimSyncTs = now;
  socket.emit('pool_aim', {
    angle: aimAngle,
    power: aimPower,
    spinY,
    spinX,
    pulling: isDraggingPower
  });
}

function updatePowerUI(pct) {
  const clamped = Math.max(0, Math.min(1, pct));
  aimPower = clamped;
  const percentInt = Math.round(clamped * 100);
  if (powerPctText) powerPctText.textContent = `${percentInt}%`;
  if (powerFill) powerFill.style.height = `${percentInt}%`;
  if (powerKnob && powerTrack) {
    const maxOffset = Math.max(10, (isLandscapeRotated() ? powerTrack.clientWidth : powerTrack.clientHeight) - 34);
    powerKnob.style.top = `${4 + clamped * maxOffset}px`;
  }
  if (powerHintText) {
    powerHintText.textContent = clamped >= 0.06 ? '松手立即出杆' : '下滑拉杆';
  }
}

function updateSpinUI() {
  if (spinDot) {
    spinDot.style.left = `${50 + spinX * 42}%`;
    spinDot.style.top = `${50 - spinY * 42}%`;
  }
  if (spinReadout) {
    if (spinY > 0.25) spinReadout.textContent = '高杆';
    else if (spinY < -0.25) spinReadout.textContent = '低杆';
    else if (Math.abs(spinX) > 0.25) spinReadout.textContent = spinX < 0 ? '左塞' : '右塞';
    else spinReadout.textContent = '中杆';
  }
}

// ==================== UI 事件绑定 ====================
function bindUIEvents() {
  roomCopyBtn.addEventListener('click', () => {
    const url = `${window.location.origin}/pool.html?room=${encodeURIComponent(roomName)}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('🔗 球桌邀请链接已复制，发给另一半即可双人开杆！');
    }).catch(() => {
      prompt('复制此链接发给对方：', url);
    });
  });

  soundBtn.addEventListener('click', () => PoolAudio.toggle());

  modeBadge.addEventListener('click', () => {
    if (!poolState) return;
    if (poolState.status === 'waiting' || poolState.status === 'ended') {
      lobbyModal.classList.add('open');
    } else {
      showToast('🎱 对局进行中，本局结束后可切换双人 / AI 模式~');
    }
  });

  closePoolLobbyBtn.addEventListener('click', () => lobbyModal.classList.remove('open'));
  poolModePvpBtn.addEventListener('click', () => socket.emit('pool_set_mode', { mode: 'pvp' }));
  poolModeAiBtn.addEventListener('click', () => socket.emit('pool_set_mode', { mode: 'ai' }));
  diffCasualBtn.addEventListener('click', () => socket.emit('pool_set_mode', { mode: 'ai', aiDifficulty: 'casual' }));
  diffProBtn.addEventListener('click', () => socket.emit('pool_set_mode', { mode: 'ai', aiDifficulty: 'pro' }));
  poolReadyBtn.addEventListener('click', () => socket.emit('pool_ready'));

  poolSwitchModeBtn.addEventListener('click', () => {
    endModal.classList.remove('open');
    const nextMode = poolState && poolState.mode === 'ai' ? 'pvp' : 'ai';
    socket.emit('pool_set_mode', { mode: nextMode });
    lobbyModal.classList.add('open');
  });

  poolRestartBtn.addEventListener('click', () => {
    endModal.classList.remove('open');
    socket.emit('pool_restart');
  });

  // 微调瞄准角度按钮
  nudgeLeftBtn.addEventListener('click', () => {
    if (!isMyTurn()) return;
    aimAngle -= 0.007; // 约 -0.4°
    emitAimThrottled(true);
  });
  nudgeRightBtn.addEventListener('click', () => {
    if (!isMyTurn()) return;
    aimAngle += 0.007; // 约 +0.4°
    emitAimThrottled(true);
  });

  // 母球击点（高低杆 + 偏杆）
  let spinDragging = false;
  const applySpinEvent = (e) => {
    if (!isMyTurn()) return;
    const { sx, sy } = getSpinPadNorm(spinPad, e.clientX, e.clientY);
    spinX = sx;
    spinY = sy;
    updateSpinUI();
    emitAimThrottled(true);
  };
  spinPad.addEventListener('pointerdown', (e) => {
    spinDragging = true;
    try { spinPad.setPointerCapture(e.pointerId); } catch (_) {}
    applySpinEvent(e);
  });
  spinPad.addEventListener('pointermove', (e) => {
    if (!spinDragging) return;
    applySpinEvent(e);
  });
  const endSpinDrag = () => { spinDragging = false; };
  spinPad.addEventListener('pointerup', endSpinDrag);
  spinPad.addEventListener('pointercancel', endSpinDrag);
  spinPad.addEventListener('dblclick', () => {
    spinX = 0; spinY = 0;
    updateSpinUI();
    emitAimThrottled(true);
  });

  // 球台 Canvas 交互（摆放自由球 + 触屏/鼠标滑动瞄准）
  canvas.addEventListener('pointerdown', (e) => {
    if (!isMyTurn()) return;
    const pt = clientToTableCoords(e.clientX, e.clientY);
    const cue = localBalls.find(b => b.id === 0);
    if (!cue || cue.pocketed) return;

    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

    if (poolState.ballInHand && Math.hypot(pt.x - cue.x, pt.y - cue.y) <= 34) {
      isMovingCueBall = true;
      cuePreviewPos = { x: pt.x, y: pt.y, valid: PE.isCuePositionSafe(localBalls, pt.x, pt.y, poolState.isBreakShot) };
      return;
    }

    isAimDragging = true;
    if (Math.hypot(pt.x - cue.x, pt.y - cue.y) > 8) {
      aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
      emitAimThrottled(true);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isMyTurn()) return;
    const pt = clientToTableCoords(e.clientX, e.clientY);
    const cue = localBalls.find(b => b.id === 0);
    if (!cue || cue.pocketed) return;

    if (isMovingCueBall) {
      const clampedX = Math.max(
        PE.MIN_X + PE.BALL_R,
        Math.min(poolState.isBreakShot ? PE.KITCHEN_X : (PE.MAX_X - PE.BALL_R), pt.x)
      );
      const clampedY = Math.max(PE.MIN_Y + PE.BALL_R, Math.min(PE.MAX_Y - PE.BALL_R, pt.y));
      cuePreviewPos = {
        x: clampedX,
        y: clampedY,
        valid: PE.isCuePositionSafe(localBalls, clampedX, clampedY, poolState.isBreakShot)
      };
      return;
    }

    if (isAimDragging) {
      if (Math.hypot(pt.x - cue.x, pt.y - cue.y) > 8) {
        aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
        emitAimThrottled(false);
      }
    }
  });

  const endCanvasPointer = () => {
    if (isMovingCueBall && cuePreviewPos) {
      const safe = PE.findSafeCuePosition(localBalls, cuePreviewPos.x, cuePreviewPos.y, poolState.isBreakShot);
      const cue = localBalls.find(b => b.id === 0);
      if (cue) {
        cue.x = safe.x;
        cue.y = safe.y;
      }
      socket.emit('pool_place_cue', safe);
      isMovingCueBall = false;
      cuePreviewPos = null;
      return;
    }
    if (isAimDragging) {
      isAimDragging = false;
      emitAimThrottled(true);
    }
  };
  canvas.addEventListener('pointerup', endCanvasPointer);
  canvas.addEventListener('pointercancel', endCanvasPointer);

  // 右侧硬件蓄力拉杆槽
  powerTrack.addEventListener('pointerdown', (e) => {
    if (!isMyTurn()) {
      showToast('⏳ 还没轮到你出杆哦~');
      return;
    }
    isDraggingPower = true;
    try { powerTrack.setPointerCapture(e.pointerId); } catch (_) {}
    const ratio = getTrackRatio(powerTrack, e.clientX, e.clientY);
    updatePowerUI(ratio);
    emitAimThrottled(true);
  });

  powerTrack.addEventListener('pointermove', (e) => {
    if (!isDraggingPower) return;
    const ratio = getTrackRatio(powerTrack, e.clientX, e.clientY);
    updatePowerUI(ratio);
    emitAimThrottled(false);
  });

  const releasePowerShot = () => {
    if (!isDraggingPower) return;
    isDraggingPower = false;
    const shotPower = aimPower;
    updatePowerUI(0);

    if (shotPower >= 0.06 && isMyTurn()) {
      shotInFlight = true;
      renderNoticeAndControls(poolState);
      socket.emit('pool_shoot', {
        angle: aimAngle,
        power: shotPower,
        spinY,
        spinX
      });
    } else {
      emitAimThrottled(true);
    }
  };
  powerTrack.addEventListener('pointerup', releasePowerShot);
  powerTrack.addEventListener('pointercancel', releasePowerShot);

  // 快捷互动表情
  reactionToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    reactionPopover.style.display = reactionPopover.style.display === 'none' ? 'flex' : 'none';
  });
  document.addEventListener('click', (e) => {
    if (reactionPopover.style.display !== 'none' && !reactionPopover.contains(e.target) && e.target !== reactionToggleBtn) {
      reactionPopover.style.display = 'none';
    }
  });
  reactionPopover.querySelectorAll('.react-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      socket.emit('pool_reaction', {
        emoji: btn.getAttribute('data-emoji') || '🎱',
        text: btn.getAttribute('data-text') || ''
      });
      reactionPopover.style.display = 'none';
    });
  });
}

function suggestDefaultAimAngle(balls, state) {
  const cue = (balls || []).find(b => b.id === 0);
  if (!cue || cue.pocketed || !state || !Array.isArray(state.seats)) return;
  const me = state.seats.find(s => s.id === state.myId);
  const myGroup = me ? me.group : null;
  let candidates = [];
  if (!myGroup) {
    candidates = balls.filter(b => !b.pocketed && b.id !== 0 && b.id !== 8);
  } else {
    const own = balls.filter(b => !b.pocketed && PE.getBallGroup(b.id) === myGroup);
    candidates = own.length > 0 ? own : balls.filter(b => !b.pocketed && b.id === 8);
  }
  if (candidates.length === 0) return;
  let nearest = candidates[0];
  let bestD = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const d = Math.hypot(candidates[i].x - cue.x, candidates[i].y - cue.y);
    if (d < bestD) { bestD = d; nearest = candidates[i]; }
  }
  aimAngle = Math.atan2(nearest.y - cue.y, nearest.x - cue.x);
}

// ==================== Socket 事件接收 ====================
socket.on('pool_state', (state) => {
  poolState = state;
  remoteAim = null;
  shotInFlight = false;

  // 服务端在动画完成后才下发 status !== 'animating' 的权威状态，立即平滑收尾交接回合
  if (isAnimating && state.status !== 'animating') {
    isAnimating = false;
    animBalls = null;
  }
  pendingFinalBalls = null;

  if (!isAnimating && Array.isArray(state.balls) && state.balls.length === 16) {
    localBalls = PE.cloneBalls(state.balls);
  }

  // 当轮到我的新回合到来时，自动将球杆温和指向最近的可打目标球
  const turnKey = `${state.status}:${state.currentTurnId}:${state.balls ? state.balls.map(b => b.x).join(',') : ''}`;
  if (state.status === 'playing' && state.currentTurnId === state.myId && turnKey !== lastTurnKey) {
    lastTurnKey = turnKey;
    if (!state.isBreakShot) {
      suggestDefaultAimAngle(localBalls, state);
    } else {
      aimAngle = 0;
    }
  } else if (state.status !== 'playing') {
    lastTurnKey = '';
  }

  renderDashboard(state);
  renderNoticeAndControls(state);
  renderLobbyModal(state);
  renderEndModal(state);
});

socket.on('pool_aim_sync', (data) => {
  if (!poolState || data.shooterId === poolState.myId) return;
  remoteAim = { ...data, updatedAt: performance.now() };
});

socket.on('pool_shot_played', (payload) => {
  if (!payload || !Array.isArray(payload.startBalls)) return;
  remoteAim = null;
  shotInFlight = false;
  updatePowerUI(0);
  if (poolState) poolState.status = 'animating';

  animBalls = PE.cloneBalls(payload.startBalls);
  pendingFinalBalls = Array.isArray(payload.finalBalls) ? PE.cloneBalls(payload.finalBalls) : null;
  PE.applyShotVelocity(animBalls, payload.shot);
  animSpinState = PE.createSpinState(payload.shot);
  animAccumulator = 0;
  lastFrameTime = performance.now();
  animStartTs = lastFrameTime;
  animExpectedMs = Math.max(240, Number(payload.estimatedDurationMs) || 1200);
  isAnimating = true;

  PoolAudio.playCueStrike(payload.shot ? payload.shot.power : 0.6);
});

socket.on('pool_reaction', ({ sender, avatar, isAI, emoji, text }) => {
  const bubble = document.createElement('div');
  bubble.className = 'reaction-bubble';
  const avHtml = isAI
    ? '<img src="/images/space-pet/pet-idle.png" style="width:15px;height:15px;border-radius:50%;vertical-align:-3px;object-fit:cover;">'
    : escapeHtml(avatar || '🐱');
  bubble.innerHTML = `${avHtml} <strong>${escapeHtml(sender)}:</strong> ${escapeHtml(emoji || '')} ${escapeHtml(text || '')}`;
  bubble.style.left = `${26 + Math.random() * 48}%`;
  reactionLayer.appendChild(bubble);
  setTimeout(() => bubble.remove(), 2700);
});

socket.on('pool_partner_status', ({ name, online }) => {
  showToast(online ? `💕 ${name} 已重新连线回到球桌！` : `⚠️ ${name} 暂时断线，正在等待重连...`);
});

socket.on('pool_error', ({ msg }) => {
  showToast(msg || '操作无效哦~');
});

// ==================== HUD 与弹窗渲染 ====================
function renderGroupBadge(el, group) {
  if (!el) return;
  if (group === 'solids') {
    el.className = 'group-pill solids';
    el.textContent = '全色 1-7';
  } else if (group === 'stripes') {
    el.className = 'group-pill stripes';
    el.textContent = '花色 9-15';
  } else {
    el.className = 'group-pill open';
    el.textContent = '自由台';
  }
}

function renderMiniBallDots(container, group, balls) {
  if (!container) return;
  container.innerHTML = '';
  if (!group || !Array.isArray(balls) || balls.length === 0) return;

  const ids = group === 'solids' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  const remaining = ids.filter(id => {
    const b = balls.find(item => item.id === id);
    return b && !b.pocketed;
  });

  if (remaining.length === 0) {
    // 已清完己方花色，显示黑8目标球
    const dot = document.createElement('span');
    dot.className = 'mini-ball-dot';
    dot.style.backgroundColor = PE.BALL_COLORS[8];
    dot.title = '目标球：黑 8';
    container.appendChild(dot);
    return;
  }

  remaining.forEach(id => {
    const dot = document.createElement('span');
    dot.className = `mini-ball-dot ${id >= 9 ? 'is-stripe' : ''}`;
    dot.style.backgroundColor = PE.BALL_COLORS[id];
    container.appendChild(dot);
  });
}

function renderSeatSlot(slotEl, avatarEl, nameEl, groupEl, ballsEl, seat, state) {
  if (!seat) {
    slotEl.classList.remove('is-turn');
    avatarEl.textContent = '⏳';
    nameEl.textContent = '等待加入';
    renderGroupBadge(groupEl, null);
    ballsEl.innerHTML = '';
    return;
  }

  const isTurn = (state.status === 'playing' || state.status === 'animating') && state.currentTurnId === seat.id;
  slotEl.classList.toggle('is-turn', isTurn);

  if (seat.isAI) {
    avatarEl.innerHTML = '<img src="/images/space-pet/pet-idle.png" alt="AI小比熊">';
  } else {
    avatarEl.textContent = seat.avatar || '🐱';
  }
  nameEl.textContent = seat.name;
  renderGroupBadge(groupEl, seat.group);
  renderMiniBallDots(ballsEl, seat.group, state.balls);
}

function renderDashboard(state) {
  const seats = state.seats || [];
  renderSeatSlot(seat0Slot, seat0Avatar, seat0Name, seat0Group, seat0Balls, seats[0], state);
  renderSeatSlot(seat1Slot, seat1Avatar, seat1Name, seat1Group, seat1Balls, seats[1], state);

  const s0 = seats[0] ? (seats[0].score || 0) : 0;
  const s1 = seats[1] ? (seats[1].score || 0) : 0;
  scoreReadout.textContent = `${s0} : ${s1}`;

  const mine = state.status === 'playing' && state.currentTurnId === state.myId;
  turnLedPill.classList.toggle('is-mine', mine);
  if (state.status === 'waiting') turnLedPill.textContent = '等待开球';
  else if (state.status === 'ended') turnLedPill.textContent = '本局结束';
  else if (mine) turnLedPill.textContent = state.ballInHand ? '我的自由球' : '轮到我出杆';
  else {
    const cur = seats.find(s => s.id === state.currentTurnId);
    turnLedPill.textContent = cur && cur.isAI ? '小比熊思考中' : '对方出杆';
  }

  if (modeBadgeIcon && modeBadgeText) {
    modeBadgeIcon.textContent = state.mode === 'ai' ? '🤖' : '👥';
    modeBadgeText.textContent = state.mode === 'ai' ? 'AI 小比熊' : '双人联机';
  }
  if (sysPoolStatus) {
    const m = state.mode === 'ai' ? `AI_${(state.aiDifficulty || 'casual').toUpperCase()}` : 'PVP_ONLINE';
    sysPoolStatus.textContent = `MODE: ${m} // ${(state.status || 'waiting').toUpperCase()}`;
  }
}

function renderNoticeAndControls(state) {
  if (poolNoticeText && poolNoticeBar) {
    poolNoticeText.textContent = state.lastShotNotice || '🎱 拖动球台瞄准，下滑右侧拉杆蓄力击球！';
    poolNoticeBar.classList.toggle('is-foul', Boolean(state.lastFoulMsg));
  }
  if (powerHousing) {
    powerHousing.classList.toggle('is-disabled', !isMyTurn());
  }
}

function renderLobbyModal(state) {
  if (state.status !== 'waiting') {
    lobbyModal.classList.remove('open');
    return;
  }
  if (!loginModal.classList.contains('open')) {
    lobbyModal.classList.add('open');
  }
  endModal.classList.remove('open');

  const isAi = state.mode === 'ai';
  poolModePvpBtn.classList.toggle('active', !isAi);
  poolModeAiBtn.classList.toggle('active', isAi);

  const pvpTag = poolModePvpBtn.querySelector('.mode-pill-tag');
  const aiTag = poolModeAiBtn.querySelector('.mode-pill-tag');
  if (pvpTag) pvpTag.textContent = !isAi ? 'ACTIVE // 选中' : 'SELECTABLE';
  if (aiTag) aiTag.textContent = isAi ? 'ACTIVE // 选中' : 'SELECTABLE';

  aiDiffRow.style.display = isAi ? 'flex' : 'none';
  diffCasualBtn.classList.toggle('active', state.aiDifficulty !== 'pro');
  diffProBtn.classList.toggle('active', state.aiDifficulty === 'pro');

  poolReadyList.innerHTML = '';
  (state.seats || []).filter(s => !s.isAI).forEach(p => {
    const chip = document.createElement('span');
    chip.className = `ready-chip ${p.isReady ? 'ok' : ''}`;
    chip.textContent = `${p.avatar || '🐱'} ${p.name} · ${p.isReady ? '已准备' : '等待'}`;
    poolReadyList.appendChild(chip);
  });

  if (isAi) {
    poolLobbyTip.textContent = '单人挑战 AI 小比熊：点击下方按钮 1 秒即可直接开球！';
    poolReadyBtn.disabled = false;
    poolReadyBtn.classList.remove('is-ready');
    poolReadyBtnText.textContent = '🎱 立即开球 // START VS AI →';
  } else {
    const mySeat = (state.seats || []).find(s => s.id === state.myId);
    const myReady = !!(mySeat && mySeat.isReady);
    if ((state.humanCount || 0) < 2) {
      poolLobbyTip.textContent = '点击左上角「分享球桌」发给另一半，双方入座并准备后即可开球~';
      poolReadyBtn.disabled = true;
    } else {
      poolLobbyTip.textContent = '双人已就位！双方都点击准备后自动摆球开杆~';
      poolReadyBtn.disabled = false;
    }
    poolReadyBtn.classList.toggle('is-ready', myReady);
    poolReadyBtnText.textContent = myReady ? '✅ 已准备（点击取消）// READY' : '❤️ 我准备好了 // READY →';
  }
}

function renderEndModal(state) {
  if (state.status !== 'ended') {
    endModal.classList.remove('open');
    return;
  }

  const iWon = state.winnerId === state.myId;
  poolEndEmoji.textContent = iWon ? '🏆' : '😅';
  poolEndTitle.textContent = iWon
    ? '完美清台！精彩获胜！'
    : `${state.winnerName || '对手'} 拿下了这一局！`;
  poolEndReason.textContent = state.winnerReason || '本局结束';
  poolCoinPill.textContent = `🦴 已为小比熊赚取 +${state.lastWinCoins || 25} 骨头币！`;

  poolEndScores.innerHTML = '';
  (state.seats || []).forEach(s => {
    const row = document.createElement('div');
    row.className = 'end-score-row';
    const isWin = s.id === state.winnerId;
    row.innerHTML = `
      <span>${s.isAI ? '🐶' : escapeHtml(s.avatar || '🐱')} ${escapeHtml(s.name)}</span>
      <span style="color:${isWin ? '#059669' : '#e11d48'};">${isWin ? '🏆 胜场 +1' : '本局惜败'} · 总胜 ${s.score || 0}</span>
    `;
    poolEndScores.appendChild(row);
  });

  PoolAudio.playWin(iWon);
  endModal.classList.add('open');
}

// ==================== 物理动画与 60fps Canvas 高精绘制 ====================
function spawnParticles(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const spd = 40 + Math.random() * 140;
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 1,
      color
    });
  }
}

function spawnRailPulse(x, y, strength = 0.5) {
  railPulses.push({
    x,
    y,
    radius: 5,
    maxRadius: 20 + strength * 18,
    life: 1
  });
}

function mainRenderLoop(now) {
  const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
  lastFrameTime = now;

  if (isAnimating && animBalls) {
    // 严格按 1x 真实流速步进，仅当切后台超期才加速收尾，彻底杜绝闪跳与回放感
    const elapsedAnim = now - animStartTs;
    const speedUp = elapsedAnim > animExpectedMs + 350 ? 3 : 1;
    animAccumulator += dt * speedUp;
    let stepsThisFrame = 0;
    const maxSteps = speedUp > 1 ? 36 : 24;
    while (animAccumulator >= PE.FIXED_DT && stepsThisFrame < maxSteps) {
      const events = PE.stepPhysics(animBalls, animSpinState);
      animAccumulator -= PE.FIXED_DT;
      stepsThisFrame++;

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.type === 'ball' && ev.strength > 0.08) {
          PoolAudio.playBallHit(ev.strength);
          if (ev.strength > 0.35) spawnParticles(ev.x, ev.y, '#38bdf8', 5);
        } else if (ev.type === 'rail' && ev.strength > 0.1) {
          PoolAudio.playRailHit(ev.strength);
          if (typeof ev.x === 'number' && typeof ev.y === 'number') {
            spawnRailPulse(ev.x, ev.y, ev.strength);
          }
        } else if (ev.type === 'pocket') {
          PoolAudio.playPocket();
          spawnParticles(ev.x, ev.y, ev.ballId === 0 ? '#ef4444' : '#20df9e', 12);
        }
      }

      if (!PE.hasMovingBalls(animBalls)) {
        isAnimating = false;
        // 停球瞬间使用随 pool_shot_played 下发的权威 finalBalls，绝不退回开杆前旧状态
        localBalls = pendingFinalBalls ? PE.cloneBalls(pendingFinalBalls) : PE.cloneBalls(animBalls);
        animBalls = null;
        break;
      }
    }
  }

  // 更新霓虹撞击粒子
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 2.4;
    if (p.life <= 0) particles.splice(i, 1);
  }

  // 更新库边弹性波纹
  for (let i = railPulses.length - 1; i >= 0; i--) {
    const rp = railPulses[i];
    rp.radius += (rp.maxRadius - rp.radius) * Math.min(1, dt * 14);
    rp.life -= dt * 3.2;
    if (rp.life <= 0) railPulses.splice(i, 1);
  }

  drawPoolScene(isAnimating && animBalls ? animBalls : localBalls);
  requestAnimationFrame(mainRenderLoop);
}

function drawPoolScene(balls) {
  const W = PE.TABLE_W;
  const H = PE.TABLE_H;
  ctx.clearRect(0, 0, W, H);

  // 1. 深邃星际赛博台呢
  const feltGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, W * 0.65);
  feltGrad.addColorStop(0, '#104e68');
  feltGrad.addColorStop(0.65, '#0b384d');
  feltGrad.addColorStop(1, '#072434');
  ctx.fillStyle = feltGrad;
  ctx.fillRect(0, 0, W, H);

  // 台呢工程微网格纹
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
  ctx.lineWidth = 1;
  for (let x = 50; x < W; x += 50) {
    ctx.beginPath(); ctx.moveTo(x, PE.MIN_Y); ctx.lineTo(x, PE.MAX_Y); ctx.stroke();
  }
  for (let y = 50; y < H; y += 50) {
    ctx.beginPath(); ctx.moveTo(PE.MIN_X, y); ctx.lineTo(PE.MAX_X, y); ctx.stroke();
  }

  // 发球线（开球区）与置球点星芒
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(PE.KITCHEN_X, PE.MIN_Y);
  ctx.lineTo(PE.KITCHEN_X, PE.MAX_Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 自由球可摆区轻微高亮提示
  if (isMyTurn() && poolState.ballInHand) {
    ctx.fillStyle = 'rgba(32, 223, 158, 0.06)';
    ctx.fillRect(
      PE.MIN_X,
      PE.MIN_Y,
      (poolState.isBreakShot ? PE.KITCHEN_X : PE.MAX_X) - PE.MIN_X,
      PE.MAX_Y - PE.MIN_Y
    );
  }

  // 置球点微标
  ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.beginPath(); ctx.arc(725, 250, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 2. 金属拉丝库边（留出 6 处袋口）
  const railGrad = ctx.createLinearGradient(0, 0, 0, H);
  railGrad.addColorStop(0, '#334155');
  railGrad.addColorStop(0.5, '#1e293b');
  railGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = railGrad;

  // 四条外框库边底
  ctx.fillRect(0, 0, W, PE.MIN_Y);
  ctx.fillRect(0, PE.MAX_Y, W, H - PE.MAX_Y);
  ctx.fillRect(0, 0, PE.MIN_X, H);
  ctx.fillRect(PE.MAX_X, 0, W - PE.MAX_X, H);

  // 库边霓虹内导光条
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  // 上库两段
  ctx.moveTo(64, PE.MIN_Y); ctx.lineTo(472, PE.MIN_Y);
  ctx.moveTo(528, PE.MIN_Y); ctx.lineTo(936, PE.MIN_Y);
  // 下库两段
  ctx.moveTo(64, PE.MAX_Y); ctx.lineTo(472, PE.MAX_Y);
  ctx.moveTo(528, PE.MAX_Y); ctx.lineTo(936, PE.MAX_Y);
  // 左/右库
  ctx.moveTo(PE.MIN_X, 64); ctx.lineTo(PE.MIN_X, 436);
  ctx.moveTo(PE.MAX_X, 64); ctx.lineTo(PE.MAX_X, 436);
  ctx.stroke();

  // 库边定位钻石星点
  const diamondsX = [148, 260, 372, 628, 740, 852];
  ctx.fillStyle = '#94a3b8';
  diamondsX.forEach(dx => {
    ctx.beginPath(); ctx.arc(dx, 14, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(dx, H - 14, 3, 0, Math.PI * 2); ctx.fill();
  });
  [140, 250, 360].forEach(dy => {
    ctx.beginPath(); ctx.arc(14, dy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(W - 14, dy, 3, 0, Math.PI * 2); ctx.fill();
  });

  // 3. 6 个发光袋口
  PE.POCKETS.forEach(pk => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(pk.x, pk.y, pk.r + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(pk.x, pk.y, pk.r - 1, 0, Math.PI * 2);
    ctx.fillStyle = '#020617';
    ctx.fill();
    ctx.restore();
  });

  // 4. 瞄准辅助线（轮到我方且非移动母球中，或对手正在同步瞄准）
  const cue = balls.find(b => b.id === 0);
  const showMyAim = isMyTurn() && cue && !cue.pocketed && !isMovingCueBall;
  const showRemoteAim = !isAnimating && remoteAim && (performance.now() - remoteAim.updatedAt < 4000) && cue && !cue.pocketed;

  if (showMyAim) {
    drawAimingGuide(balls, aimAngle, true);
  } else if (showRemoteAim) {
    drawAimingGuide(balls, remoteAim.angle, false);
  }

  // 5. 自由球拖拽虚影预览
  if (isMovingCueBall && cuePreviewPos) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cuePreviewPos.x, cuePreviewPos.y, PE.BALL_R + 5, 0, Math.PI * 2);
    ctx.strokeStyle = cuePreviewPos.valid ? '#20df9e' : '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.globalAlpha = 0.7;
    drawBall(0, cuePreviewPos.x, cuePreviewPos.y);
    ctx.restore();
  }

  // 6. 所有在台台球
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.pocketed) continue;
    if (isMovingCueBall && b.id === 0) continue;
    drawBall(b.id, b.x, b.y);
  }

  // 自由球可拖动呼吸光环提示
  if (isMyTurn() && poolState.ballInHand && !isMovingCueBall && cue && !cue.pocketed) {
    ctx.save();
    ctx.strokeStyle = '#20df9e';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cue.x, cue.y, PE.BALL_R + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 7. 科幻碳纤维球杆（随蓄力后撤）
  if (showMyAim) {
    drawCueStick(cue.x, cue.y, aimAngle, aimPower, true);
  } else if (showRemoteAim) {
    drawCueStick(cue.x, cue.y, remoteAim.angle, remoteAim.power || 0, false);
  }

  // 8. 撞击、进袋粒子与库边弹性光波
  railPulses.forEach(rp => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, rp.life * 0.85);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  particles.forEach(p => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2 * p.life, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawAimingGuide(balls, angle, isMine) {
  const ray = PE.computeRayPreview(balls, angle);
  if (!ray) return;

  ctx.save();
  ctx.strokeStyle = isMine ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 214, 10, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(ray.startX, ray.startY);
  ctx.lineTo(ray.ghostX, ray.ghostY);
  ctx.stroke();

  // 幽灵碰撞圆圈
  ctx.setLineDash([]);
  ctx.strokeStyle = isMine ? 'rgba(56, 189, 248, 0.85)' : 'rgba(255, 214, 10, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(ray.ghostX, ray.ghostY, PE.BALL_R, 0, Math.PI * 2);
  ctx.stroke();

  // 目标球预测出射向量
  if (ray.targetGuide) {
    const isTargetBad = isMine && poolState && poolState.seats && (() => {
      const me = poolState.seats.find(s => s.id === poolState.myId);
      if (!me || !me.group) return false;
      const g = PE.getBallGroup(ray.targetGuide.ballId);
      const ownLeft = balls.some(b => !b.pocketed && PE.getBallGroup(b.id) === me.group);
      return ownLeft ? g !== me.group : g !== 'eight';
    })();

    ctx.strokeStyle = isTargetBad ? 'rgba(239, 68, 68, 0.9)' : 'rgba(32, 223, 158, 0.88)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ray.targetGuide.x1, ray.targetGuide.y1);
    ctx.lineTo(ray.targetGuide.x2, ray.targetGuide.y2);
    ctx.stroke();

    if (ray.cueDeflect && isMine) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ray.cueDeflect.x1, ray.cueDeflect.y1);
      ctx.lineTo(ray.cueDeflect.x2, ray.cueDeflect.y2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCueStick(cx, cy, angle, power, isMine) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  const pullback = PE.BALL_R + 10 + (power || 0) * 86;
  const stickLen = 290;

  // 球杆阴影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-pullback - stickLen, 2, stickLen, 6);

  // 杆身渐变
  const grad = ctx.createLinearGradient(-pullback, 0, -pullback - stickLen, 0);
  grad.addColorStop(0, '#38bdf8'); // 冰蓝皮头
  grad.addColorStop(0.03, '#f8fafc'); // 先角
  grad.addColorStop(0.45, '#e2b679'); // 枫木前节
  grad.addColorStop(0.48, isMine ? '#1565ff' : '#ff5e00'); // 金属科技环
  grad.addColorStop(1, '#1e293b'); // 碳纤维握把

  ctx.beginPath();
  ctx.moveTo(-pullback, -2.5);
  ctx.lineTo(-pullback - stickLen, -5.2);
  ctx.lineTo(-pullback - stickLen, 5.2);
  ctx.lineTo(-pullback, 2.5);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function drawBall(id, x, y) {
  const r = PE.BALL_R;
  const color = PE.BALL_COLORS[id] || '#f8fafc';
  ctx.save();

  // 投影
  ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
  ctx.beginPath();
  ctx.arc(x + 2.5, y + 3.2, r, 0, Math.PI * 2);
  ctx.fill();

  if (id === 0) {
    // 母球：纯白微立体 + 击点微标
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.7, '#f1f5f9');
    g.addColorStop(1, '#94a3b8');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  } else if (id >= 9) {
    // 9~15 花色球：象牙白底 + 中央彩色条纹带
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(x - r, y - r * 0.56, r * 2, r * 1.12);
    ctx.restore();

    // 立体明暗遮罩
    const shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
    shade.addColorStop(0, 'rgba(255,255,255,0.22)');
    shade.addColorStop(0.7, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();
  } else {
    // 1~8 全色球 & 黑8
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.12, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.22, color);
    g.addColorStop(1, id === 8 ? '#020617' : shadeHex(color, -0.35));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }

  // 数字白圆圈（1~15）
  if (id > 0) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 9.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(id), x, y + 0.6);
  }

  // 顶部玻璃高光点
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, y - r * 0.35, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.fill();

  ctx.restore();
}

function shadeHex(hex, percent) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * (1 + percent))));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * (1 + percent))));
  const b = Math.max(0, Math.min(255, Math.round((num & 255) * (1 + percent))));
  return `rgb(${r},${g},${b})`;
}

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'pool-toast';
  el.textContent = msg;
  (landscapeRoot || document.body).appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"'`=/]/g, (s) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    "'": '&#39;', '/': '&#x2F;', '`': '&#x60;', '=': '&#x3D;'
  }[s]));
}
