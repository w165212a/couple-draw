// 星际物件叠叠乐 // STACK_UNIT.06 前端物理渲染、双模式交互与联机同步
(function () {
  'use strict';

  const socket = io();
  const SC = window.StackCatalog;
  const Matter = window.Matter;

  // ==================== DOM 引用 ====================
  const stackShell = document.getElementById('stackShell');
  const sysStackStatus = document.getElementById('sysStackStatus');
  const roomCopyBtn = document.getElementById('roomCopyBtn');
  const roomNameDisplay = document.getElementById('roomNameDisplay');
  const modeBadge = document.getElementById('modeBadge');
  const modeBadgeIcon = document.getElementById('modeBadgeIcon');
  const modeBadgeText = document.getElementById('modeBadgeText');
  const soundBtn = document.getElementById('soundBtn');
  const soundBtnIcon = document.getElementById('soundBtnIcon');

  const seat0Slot = document.getElementById('seat0Slot');
  const seat0Avatar = document.getElementById('seat0Avatar');
  const seat0Name = document.getElementById('seat0Name');
  const seat0Stat = document.getElementById('seat0Stat');
  const seat0TurnTag = document.getElementById('seat0TurnTag');

  const seat1Slot = document.getElementById('seat1Slot');
  const seat1Avatar = document.getElementById('seat1Avatar');
  const seat1Name = document.getElementById('seat1Name');
  const seat1Stat = document.getElementById('seat1Stat');
  const seat1TurnTag = document.getElementById('seat1TurnTag');

  const turnLedPill = document.getElementById('turnLedPill');
  const centerMetricMain = document.getElementById('centerMetricMain');

  const noticeModePill = document.getElementById('noticeModePill');
  const stackNoticeText = document.getElementById('stackNoticeText');
  const stabilityChip = document.getElementById('stabilityChip');

  const mainCanvas = document.getElementById('stackCanvas');
  const mainCtx = mainCanvas.getContext('2d');
  const peerStagePanel = document.getElementById('peerStagePanel');
  const peerBoardTitle = document.getElementById('peerBoardTitle');
  const peerHeightVal = document.getElementById('peerHeightVal');
  const peerCountVal = document.getElementById('peerCountVal');
  const peerCanvas = document.getElementById('peerStackCanvas');
  const peerCtx = peerCanvas.getContext('2d');

  const pipPeerCard = document.getElementById('pipPeerCard');
  const pipPeerName = document.getElementById('pipPeerName');
  const pipPeerHeight = document.getElementById('pipPeerHeight');
  const pipPeerCanvas = document.getElementById('pipPeerCanvas');
  const pipPeerCtx = pipPeerCanvas.getContext('2d');

  const mobileNextCanvas = document.getElementById('mobileNextCanvas');
  const mobileNextCtx = mobileNextCanvas.getContext('2d');
  const sideNextCanvas = document.getElementById('sideNextCanvas');
  const sideNextCtx = sideNextCanvas.getContext('2d');

  const hudHeightVal = document.getElementById('hudHeightVal');
  const hudCountVal = document.getElementById('hudCountVal');
  const bestRecordLabel = document.getElementById('bestRecordLabel');
  const nextItemName = document.getElementById('nextItemName');
  const nextItemTip = document.getElementById('nextItemTip');
  const sideStabilityVal = document.getElementById('sideStabilityVal');
  const sideStabilityBar = document.getElementById('sideStabilityBar');
  const reactionLayer = document.getElementById('reactionLayer');

  const btnRotateLeft = document.getElementById('btnRotateLeft');
  const btnResetAngle = document.getElementById('btnResetAngle');
  const btnDrop = document.getElementById('btnDrop');
  const btnRotateRight = document.getElementById('btnRotateRight');

  const lobbyModal = document.getElementById('modal-stack-lobby');
  const closeStackLobbyBtn = document.getElementById('closeStackLobbyBtn');
  const stackReadyList = document.getElementById('stackReadyList');
  const stackLobbyTip = document.getElementById('stackLobbyTip');
  const stackModeSharedBtn = document.getElementById('stackModeSharedBtn');
  const stackModeRaceBtn = document.getElementById('stackModeRaceBtn');
  const ruleBattleBtn = document.getElementById('ruleBattleBtn');
  const ruleCoopBtn = document.getElementById('ruleCoopBtn');
  const oppPvpBtn = document.getElementById('oppPvpBtn');
  const oppAiBtn = document.getElementById('oppAiBtn');
  const stackReadyBtn = document.getElementById('stackReadyBtn');
  const stackReadyBtnText = document.getElementById('stackReadyBtnText');

  const endModal = document.getElementById('modal-stack-end');
  const stackEndEmoji = document.getElementById('stackEndEmoji');
  const stackEndTitle = document.getElementById('stackEndTitle');
  const stackEndReason = document.getElementById('stackEndReason');
  const stackCoinPill = document.getElementById('stackCoinPill');
  const stackEndScores = document.getElementById('stackEndScores');
  const stackPunishmentBox = document.getElementById('stackPunishmentBox');
  const stackPunishmentText = document.getElementById('stackPunishmentText');
  const rerollPunishBtn = document.getElementById('rerollPunishBtn');
  const stackSwitchModeBtn = document.getElementById('stackSwitchModeBtn');
  const stackRestartBtn = document.getElementById('stackRestartBtn');

  const loginModal = document.getElementById('modal-stack-login');
  const stackAvatarGrid = document.getElementById('stackAvatarGrid');
  const stackNameInput = document.getElementById('stackNameInput');
  const stackConfirmLoginBtn = document.getElementById('stackConfirmLoginBtn');

  // ==================== 房间参数与个人档案 ====================
  const urlParams = new URLSearchParams(window.location.search);
  const roomId = (urlParams.get('room') || 'sweet520').trim() || 'sweet520';
  if (roomNameDisplay) roomNameDisplay.textContent = `房间: ${roomId}`;

  let playerName = localStorage.getItem('couple_player_name') || '';
  let playerAvatar = localStorage.getItem('couple_player_avatar') || '🦌';

  // ==================== 音效引擎 ====================
  let soundEnabled = localStorage.getItem('stack_sound_enabled') !== '0';
  let audioCtx = null;

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, dur, type, vol, slideTo) {
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(vol || 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  const SFX = {
    click: () => playTone(640, 0.05, 'sine', 0.09, 780),
    rotate: () => playTone(460, 0.06, 'triangle', 0.08, 540),
    drop: () => playTone(520, 0.16, 'sine', 0.12, 240),
    settle: () => {
      playTone(587, 0.09, 'triangle', 0.12);
      setTimeout(() => playTone(880, 0.13, 'triangle', 0.12), 70);
    },
    collapse: () => {
      playTone(190, 0.36, 'sawtooth', 0.18, 65);
      setTimeout(() => playTone(120, 0.35, 'square', 0.13, 45), 110);
    },
    win: () => {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => playTone(f, 0.16, 'triangle', 0.14), i * 85);
      });
    }
  };

  function syncSoundBtn() {
    if (soundBtnIcon) soundBtnIcon.textContent = soundEnabled ? '🔊' : '🔇';
  }
  syncSoundBtn();

  // ==================== 游戏客户端状态 ====================
  let serverState = null;
  let myAimX = SC.PLATFORM_X;
  let myAimAngle = 0;
  let lastAimEmitTs = 0;

  // 模式一实时渲染状态（服务器权威帧驱动）
  let sharedBodies = [];
  let sharedCameraY = 0;

  // 模式二本地 60fps 物理引擎状态
  let raceEngine = null;
  let raceBodies = [];
  let raceUid = 1;
  let raceQueue = [];
  let raceCursor = 0;
  let raceCanDrop = true;
  let raceDropCooldownTimer = null;
  let raceCollapsing = false;
  let raceCollapsedCount = 0;
  let raceCameraY = 0;
  let lastRaceSyncTs = 0;
  let peerRaceData = { heightM: 0, count: 0, stability: 100, collapsedCount: 0, bodies: [] };
  let peerCameraY = 0;

  // 通用粒子特效列表
  const fxParticles = [];

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < (count || 10); i++) {
      const a = (Math.PI * 2 * i) / (count || 10) + Math.random() * 0.4;
      const spd = 1.5 + Math.random() * 3.2;
      fxParticles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.2,
        life: 1,
        color: color || '#38bdf8',
        size: 2.2 + Math.random() * 2.5
      });
    }
  }

  // ==================== 初始化登录 / 联机 ====================
  const avatarBtns = stackAvatarGrid ? stackAvatarGrid.querySelectorAll('.avatar-opt') : [];
  avatarBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      SFX.click();
      playerAvatar = btn.getAttribute('data-avatar') || '🦌';
      avatarBtns.forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  function joinStackRoom() {
    socket.emit('stack_join', {
      room: roomId,
      name: playerName,
      avatar: playerAvatar
    });
  }

  if (!playerName) {
    if (loginModal) loginModal.classList.add('open');
    if (lobbyModal) lobbyModal.classList.remove('open');
    if (stackNameInput) setTimeout(() => stackNameInput.focus(), 120);
  } else {
    joinStackRoom();
  }

  if (stackConfirmLoginBtn) {
    stackConfirmLoginBtn.addEventListener('click', () => {
      const val = (stackNameInput.value || '').trim();
      if (!val) {
        alert('请填写一个昵称哦~');
        return;
      }
      SFX.click();
      playerName = val;
      localStorage.setItem('couple_player_name', playerName);
      localStorage.setItem('couple_player_avatar', playerAvatar);
      loginModal.classList.remove('open');
      lobbyModal.classList.add('open');
      joinStackRoom();
    });
  }

  // ==================== 工具函数 ====================
  function showReactionToast(data) {
    if (!reactionLayer) return;
    const el = document.createElement('div');
    el.className = 'react-toast';
    el.textContent = `${data.emoji || '✨'} ${data.sender}: ${data.text || ''}`;
    reactionLayer.appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  function setSeatAvatar(el, avatar) {
    if (!el) return;
    if (avatar && avatar.startsWith('/')) {
      el.innerHTML = `<img src="${avatar}" alt="头像" />`;
    } else {
      el.textContent = avatar || '🐱';
    }
  }

  function isMyTurnShared() {
    if (!serverState || serverState.status !== 'playing' || serverState.mode !== 'shared') return false;
    if (serverState.phase !== 'aiming') return false;
    return serverState.turnId === serverState.myId;
  }

  function getActiveItemId() {
    if (!serverState) return 'cube';
    if (serverState.mode === 'race') {
      return raceQueue[raceCursor % Math.max(1, raceQueue.length)] || 'cube';
    }
    return serverState.currentItemId || 'cube';
  }

  function getPreviewItemId() {
    if (!serverState) return 'bichon';
    if (serverState.mode === 'race') {
      return raceQueue[(raceCursor + 1) % Math.max(1, raceQueue.length)] || 'bichon';
    }
    return serverState.nextItemId || 'bichon';
  }

  function drawPreviewBox(canvasEl, ctxEl, itemId) {
    if (!canvasEl || !ctxEl) return;
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctxEl.clearRect(0, 0, w, h);

    // 确保此 itemId 已初始化 renderOffset
    SC.resolveRenderOffset(Matter, itemId);
    const meta = SC.getItem(itemId);
    const maxDim = Math.max(meta.approxW, meta.approxH, 54);
    const scale = Math.min(w, h) * 0.72 / maxDim;

    ctxEl.save();
    ctxEl.translate(w / 2, h / 2);
    ctxEl.scale(scale, scale);
    SC.drawItemArt(ctxEl, itemId, { ignoreOffset: true });
    ctxEl.restore();
  }

  function refreshItemPreviewUI() {
    const nextId = getPreviewItemId();
    const meta = SC.getItem(nextId);
    if (nextItemName) nextItemName.textContent = meta.name;
    if (nextItemTip) nextItemTip.textContent = meta.tip;
    drawPreviewBox(mobileNextCanvas, mobileNextCtx, nextId);
    drawPreviewBox(sideNextCanvas, sideNextCtx, nextId);
  }

  function updateStabilityUI(stability) {
    const val = Math.max(0, Math.min(100, Math.round(stability)));
    if (stabilityChip) {
      stabilityChip.textContent = `稳定 ${val}%`;
      stabilityChip.classList.toggle('warn', val < 72 && val >= 45);
      stabilityChip.classList.toggle('danger', val < 45);
    }
    if (sideStabilityVal) sideStabilityVal.textContent = `${val}%`;
    if (sideStabilityBar) {
      sideStabilityBar.style.width = `${val}%`;
      sideStabilityBar.style.background = val >= 72
        ? 'linear-gradient(90deg, #10b981, #22d3ee)'
        : (val >= 45 ? 'linear-gradient(90deg, #f59e0b, #fbbf24)' : 'linear-gradient(90deg, #e11d48, #fb7185)');
    }
  }

  function updateControlsEnabled() {
    if (!serverState || serverState.status !== 'playing') {
      [btnRotateLeft, btnResetAngle, btnDrop, btnRotateRight].forEach(b => { if (b) b.disabled = true; });
      return;
    }
    const canAct = serverState.mode === 'race' ? (raceCanDrop && !raceCollapsing) : isMyTurnShared();
    [btnRotateLeft, btnResetAngle, btnDrop, btnRotateRight].forEach(b => { if (b) b.disabled = !canAct; });
  }

  // ==================== 模式二（本地 60fps 物理初始化） ====================
  function initLocalRaceEngine() {
    raceEngine = SC.createEngine(Matter);
    Matter.World.add(raceEngine.world, SC.createPlatformBody(Matter));
    raceBodies = [];
    raceUid = 1;
    raceCursor = 0;
    raceCanDrop = true;
    raceCollapsing = false;
    raceCollapsedCount = 0;
    raceCameraY = 0;
    myAimX = SC.PLATFORM_X;
    myAimAngle = 0;
    if (raceDropCooldownTimer) { clearTimeout(raceDropCooldownTimer); raceDropCooldownTimer = null; }
  }

  function resetLocalRaceAfterCollapse() {
    if (!raceEngine) return;
    raceEngine = SC.createEngine(Matter);
    Matter.World.add(raceEngine.world, SC.createPlatformBody(Matter));
    raceBodies = [];
    raceCameraY = 0;
    raceCollapsing = false;
    raceCanDrop = true;
    myAimX = SC.PLATFORM_X;
    myAimAngle = 0;
    updateControlsEnabled();
    if (stackNoticeText) stackNoticeText.textContent = '💥 刚才重心倒啦！底座已重启，抓紧时间继续冲刺！';
  }

  function emitRaceSync(force) {
    if (!serverState || serverState.status !== 'playing' || serverState.mode !== 'race') return;
    const now = performance.now();
    if (!force && now - lastRaceSyncTs < 115) return;
    lastRaceSyncTs = now;

    const m = SC.computeTowerMetrics(raceBodies, SC.PLATFORM_TOP_Y);
    const compactBodies = raceBodies.slice(0, 75).map(b => ({
      uid: b.uid,
      itemId: b.itemId,
      ownerIndex: 0,
      x: Number(b.position.x.toFixed(1)),
      y: Number(b.position.y.toFixed(1)),
      a: Number(b.angle.toFixed(3))
    }));

    socket.emit('stack_race_sync', {
      heightM: m.heightM,
      count: m.count,
      stability: m.stability,
      collapsedCount: raceCollapsedCount,
      bodies: compactBodies
    });

    // 更新自己槽位显示
    const myIdx = (serverState.seats || []).findIndex(s => s.id === serverState.myId);
    const myStatEl = myIdx === 1 ? seat1Stat : seat0Stat;
    if (myStatEl) myStatEl.textContent = `${m.heightM.toFixed(2)}m · ${m.count}件`;
    if (hudHeightVal) hudHeightVal.textContent = `${m.heightM.toFixed(2)}m`;
    if (hudCountVal) hudCountVal.textContent = `${m.count} 件`;
    updateStabilityUI(m.stability);
  }

  // ==================== 投放 / 移动 / 旋转控制 ====================
  function emitAimUpdate() {
    if (!isMyTurnShared()) return;
    const now = performance.now();
    if (now - lastAimEmitTs < 45) return;
    lastAimEmitTs = now;
    socket.emit('stack_aim', { x: myAimX, angle: myAimAngle });
  }

  function nudgeAngle(deltaDeg) {
    if (serverState && serverState.status === 'playing') {
      if (serverState.mode === 'shared' && !isMyTurnShared()) return;
      if (serverState.mode === 'race' && (!raceCanDrop || raceCollapsing)) return;
      SFX.rotate();
      myAimAngle += (deltaDeg * Math.PI) / 180;
      emitAimUpdate();
    }
  }

  function resetAngle() {
    if (serverState && serverState.status === 'playing') {
      if (serverState.mode === 'shared' && !isMyTurnShared()) return;
      SFX.click();
      myAimAngle = 0;
      emitAimUpdate();
    }
  }

  function triggerDrop() {
    if (!serverState || serverState.status !== 'playing') return;

    if (serverState.mode === 'shared') {
      if (!isMyTurnShared()) return;
      SFX.drop();
      socket.emit('stack_drop', { x: myAimX, angle: myAimAngle });
      return;
    }

    // 模式二：本地即时投放
    if (!raceCanDrop || raceCollapsing || !raceEngine) return;
    const itemId = getActiveItemId();
    const m = SC.computeTowerMetrics(raceBodies, SC.PLATFORM_TOP_Y);
    const spawnY = Math.min(350, m.topY - 120);
    const body = SC.createMatterBody(Matter, itemId, myAimX, spawnY, myAimAngle);
    body.uid = raceUid++;
    body.ownerIndex = 0;
    body.hasCollided = false;
    if (!raceEngine._collisionHooked) {
      raceEngine._collisionHooked = true;
      Matter.Events.on(raceEngine, 'collisionStart', (ev) => {
        for (const pair of ev.pairs) {
          if (pair.bodyA && pair.bodyA.parent) pair.bodyA.parent.hasCollided = true;
          if (pair.bodyB && pair.bodyB.parent) pair.bodyB.parent.hasCollided = true;
        }
      });
    }
    raceBodies.push(body);
    Matter.World.add(raceEngine.world, body);

    SFX.drop();
    spawnParticles(myAimX, spawnY + 12, SC.getItem(itemId).accent, 8);
    raceCursor++;
    myAimAngle = 0;
    refreshItemPreviewUI();
    emitRaceSync(true);

    // 防止连点误叠在同一个位置，给 0.55 秒短暂缓冲
    raceCanDrop = false;
    updateControlsEnabled();
    if (raceDropCooldownTimer) clearTimeout(raceDropCooldownTimer);
    raceDropCooldownTimer = setTimeout(() => {
      raceCanDrop = true;
      updateControlsEnabled();
    }, 520);
  }

  if (btnRotateLeft) btnRotateLeft.addEventListener('click', () => nudgeAngle(-15));
  if (btnRotateRight) btnRotateRight.addEventListener('click', () => nudgeAngle(15));
  if (btnResetAngle) btnResetAngle.addEventListener('click', resetAngle);
  if (btnDrop) btnDrop.addEventListener('click', triggerDrop);

  // 画布拖动瞄准（只调位置，松手绝对不误投！双击投放）
  let isDragging = false;
  let lastTapTs = 0;

  function clientXToWorldX(clientX) {
    const rect = mainCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return myAimX;
    // 渲染时按 contain 居中缩放 WORLD_W x WORLD_H
    const scale = Math.min(rect.width / SC.WORLD_W, rect.height / SC.WORLD_H);
    const drawW = SC.WORLD_W * scale;
    const offsetX = (rect.width - drawW) / 2;
    const wx = (clientX - rect.left - offsetX) / scale;
    return Math.max(60, Math.min(SC.WORLD_W - 60, wx));
  }

  if (mainCanvas) {
    mainCanvas.addEventListener('pointerdown', (e) => {
      ensureAudio();
      if (!serverState || serverState.status !== 'playing') return;
      if (serverState.mode === 'shared' && !isMyTurnShared()) return;
      isDragging = true;
      myAimX = clientXToWorldX(e.clientX);
      emitAimUpdate();

      const now = performance.now();
      if (now - lastTapTs < 260) {
        triggerDrop();
        lastTapTs = 0;
        isDragging = false;
      } else {
        lastTapTs = now;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      if (!serverState || serverState.status !== 'playing') return;
      if (serverState.mode === 'shared' && !isMyTurnShared()) return;
      myAimX = clientXToWorldX(e.clientX);
      emitAimUpdate();
    });

    window.addEventListener('pointerup', () => {
      isDragging = false;
    });
  }

  // 键盘快捷支持（电脑端极佳手感）
  window.addEventListener('keydown', (e) => {
    if (!serverState || serverState.status !== 'playing') return;
    if (lobbyModal.classList.contains('open') || endModal.classList.contains('open') || loginModal.classList.contains('open')) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      myAimX = Math.max(60, myAimX - 10);
      emitAimUpdate();
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      myAimX = Math.min(SC.WORLD_W - 60, myAimX + 10);
      emitAimUpdate();
    } else if (e.key === 'q' || e.key === 'Q' || e.key === 'ArrowUp') {
      e.preventDefault();
      nudgeAngle(-15);
    } else if (e.key === 'e' || e.key === 'E' || e.key === 'ArrowDown') {
      e.preventDefault();
      nudgeAngle(15);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      resetAngle();
    } else if (e.key === ' ') {
      e.preventDefault();
      triggerDrop();
    }
  });

  // ==================== Canvas 高精渲染核心 ====================
  function resizeCanvasIfNeeded(canvasEl) {
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (Math.abs(canvasEl.width - targetW) > 2 || Math.abs(canvasEl.height - targetH) > 2) {
      canvasEl.width = targetW;
      canvasEl.height = targetH;
    }
  }

  function renderTowerScene(canvasEl, ctxEl, opts) {
    if (!canvasEl || !ctxEl) return;
    resizeCanvasIfNeeded(canvasEl);
    const cw = canvasEl.width;
    const ch = canvasEl.height;
    if (!cw || !ch) return;

    ctxEl.clearRect(0, 0, cw, ch);

    // 1. 深空科幻底纹（全画布覆盖）
    const bgGrad = ctxEl.createRadialGradient(cw * 0.5, ch * 0.25, 10, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.8);
    bgGrad.addColorStop(0, '#1e293b');
    bgGrad.addColorStop(0.65, '#0f172a');
    bgGrad.addColorStop(1, '#020617');
    ctxEl.fillStyle = bgGrad;
    ctxEl.fillRect(0, 0, cw, ch);

    const scale = Math.min(cw / SC.WORLD_W, ch / SC.WORLD_H);
    const ox = (cw - SC.WORLD_W * scale) / 2;
    const oy = (ch - SC.WORLD_H * scale) / 2;
    const camY = opts.cameraY || 0;

    ctxEl.save();
    ctxEl.translate(ox, oy);
    ctxEl.scale(scale, scale);

    // 2. 工业坐标网格 + 海拔标尺（随 camY 滚动）
    ctxEl.save();
    ctxEl.beginPath();
    ctxEl.rect(-400, -400, SC.WORLD_W + 800, SC.WORLD_H + 800);
    ctxEl.clip();

    const gridStartY = Math.floor(-camY / 40) * 40;
    ctxEl.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctxEl.lineWidth = 1;
    for (let x = 20; x < SC.WORLD_W; x += 40) {
      ctxEl.beginPath();
      ctxEl.moveTo(x, 0);
      ctxEl.lineTo(x, SC.WORLD_H);
      ctxEl.stroke();
    }
    for (let y = gridStartY; y < SC.WORLD_H - camY + 40; y += 40) {
      const sy = y + camY;
      ctxEl.beginPath();
      ctxEl.moveTo(0, sy);
      ctxEl.lineTo(SC.WORLD_W, sy);
      ctxEl.stroke();
    }

    // 海拔高度线（0m / 1m / 2m / 3m ...）
    ctxEl.font = 'bold 10px "SF Mono", Menlo, monospace';
    ctxEl.textAlign = 'right';
    for (let m = 1; m <= 20; m++) {
      const worldY = SC.PLATFORM_TOP_Y - m * SC.PX_PER_METER;
      const sy = worldY + camY;
      if (sy < -20 || sy > SC.WORLD_H) continue;
      ctxEl.strokeStyle = m % 5 === 0 ? 'rgba(250, 204, 21, 0.28)' : 'rgba(148, 163, 184, 0.16)';
      ctxEl.setLineDash([4, 6]);
      ctxEl.beginPath();
      ctxEl.moveTo(14, sy);
      ctxEl.lineTo(SC.WORLD_W - 14, sy);
      ctxEl.stroke();
      ctxEl.setLineDash([]);
      ctxEl.fillStyle = m % 5 === 0 ? '#fde047' : 'rgba(148, 163, 184, 0.72)';
      ctxEl.fillText(`${m}m`, SC.WORLD_W - 14, sy - 3);
    }

    // 3. 相机平滑偏置
    ctxEl.translate(0, camY);

    // 4. 反重力悬浮底座（固定在 PLATFORM_X, PLATFORM_Y）
    ctxEl.save();
    ctxEl.translate(SC.PLATFORM_X, SC.PLATFORM_Y);
    // 底部蓝色反重力推进光柱
    const beamG = ctxEl.createLinearGradient(0, 10, 0, 56);
    beamG.addColorStop(0, 'rgba(34, 211, 238, 0.48)');
    beamG.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctxEl.fillStyle = beamG;
    ctxEl.beginPath();
    ctxEl.moveTo(-88, 12);
    ctxEl.lineTo(88, 12);
    ctxEl.lineTo(66, 56);
    ctxEl.lineTo(-66, 56);
    ctxEl.closePath();
    ctxEl.fill();

    // 悬浮平台本体
    const pW = SC.PLATFORM_W;
    const pH = SC.PLATFORM_H;
    const platG = ctxEl.createLinearGradient(0, -pH / 2, 0, pH / 2);
    platG.addColorStop(0, '#f8fafc');
    platG.addColorStop(0.55, '#cbd5e1');
    platG.addColorStop(1, '#64748b');
    ctxEl.fillStyle = platG;
    ctxEl.strokeStyle = '#38bdf8';
    ctxEl.lineWidth = 2.5;
    ctxEl.beginPath();
    ctxEl.roundRect(-pW / 2, -pH / 2, pW, pH, 9);
    ctxEl.fill();
    ctxEl.stroke();

    // 平台顶部青色停机标线与中心准星
    ctxEl.fillStyle = '#06b6d4';
    ctxEl.fillRect(-pW / 2 + 16, -pH / 2 + 2, pW - 32, 3);
    ctxEl.fillStyle = '#ff5e00';
    ctxEl.fillRect(-10, -pH / 2 + 1, 20, 4);
    ctxEl.restore();

    // 5. 绘制所有已落下的刚体物件
    const bodies = opts.bodies || [];
    for (const b of bodies) {
      const bx = b.position ? b.position.x : b.x;
      const by = b.position ? b.position.y : b.y;
      const ba = b.angle !== undefined ? b.angle : (b.a || 0);
      SC.resolveRenderOffset(Matter, b.itemId);
      ctxEl.save();
      ctxEl.translate(bx, by);
      ctxEl.rotate(ba);
      SC.drawItemArt(ctxEl, b.itemId);
      ctxEl.restore();
    }

    // 6. 待投放悬浮物件与激光瞄准引导线
    if (opts.aim && opts.aim.visible) {
      const ax = opts.aim.x;
      const ay = opts.aim.y;
      const aa = opts.aim.angle || 0;
      const itemId = opts.aim.itemId || 'cube';
      SC.resolveRenderOffset(Matter, itemId);

      // 垂直激光引导虚线
      ctxEl.save();
      ctxEl.strokeStyle = opts.aim.isMine ? 'rgba(34, 211, 238, 0.58)' : 'rgba(255, 112, 26, 0.45)';
      ctxEl.lineWidth = 1.6;
      ctxEl.setLineDash([5, 5]);
      ctxEl.beginPath();
      ctxEl.moveTo(ax, ay + 14);
      ctxEl.lineTo(ax, SC.PLATFORM_TOP_Y);
      ctxEl.stroke();
      ctxEl.setLineDash([]);

      // 顶部激光十字准星
      ctxEl.fillStyle = opts.aim.isMine ? '#22d3ee' : '#ff701a';
      ctxEl.beginPath();
      ctxEl.arc(ax, ay, 4, 0, Math.PI * 2);
      ctxEl.fill();

      // 待落物件实体预览
      ctxEl.globalAlpha = opts.aim.isMine ? 0.96 : 0.72;
      ctxEl.translate(ax, ay);
      ctxEl.rotate(aa);
      SC.drawItemArt(ctxEl, itemId);
      ctxEl.restore();
    }

    // 7. 粒子特效（仅主视窗）
    if (opts.drawParticles) {
      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const p = fxParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.12;
        p.life -= 0.032;
        if (p.life <= 0) {
          fxParticles.splice(i, 1);
          continue;
        }
        ctxEl.save();
        ctxEl.globalAlpha = p.life;
        ctxEl.fillStyle = p.color;
        ctxEl.beginPath();
        ctxEl.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctxEl.fill();
        ctxEl.restore();
      }
    }

    ctxEl.restore();
    ctxEl.restore();
  }

  // ==================== 60fps 主循环 ====================
  function animFrame() {
    requestAnimationFrame(animFrame);

    if (!serverState) {
      renderTowerScene(mainCanvas, mainCtx, { bodies: [], cameraY: 0 });
      return;
    }

    if (serverState.mode === 'shared') {
      const m = serverState.metrics || { topY: SC.PLATFORM_TOP_Y };
      const targetCam = Math.max(0, 315 - (m.topY || SC.PLATFORM_TOP_Y));
      sharedCameraY += (targetCam - sharedCameraY) * 0.12;

      const showAim = serverState.status === 'playing' && serverState.phase === 'aiming';
      const isMine = isMyTurnShared();
      const aimPosX = isMine ? myAimX : (serverState.aimX || SC.PLATFORM_X);
      const aimAng = isMine ? myAimAngle : (serverState.aimAngle || 0);
      const spawnY = Math.min(350, (m.topY || SC.PLATFORM_TOP_Y) - 135);

      renderTowerScene(mainCanvas, mainCtx, {
        bodies: sharedBodies,
        cameraY: sharedCameraY,
        drawParticles: true,
        aim: {
          visible: showAim,
          x: aimPosX,
          y: spawnY,
          angle: aimAng,
          itemId: serverState.currentItemId || 'cube',
          isMine
        }
      });
    } else {
      // 模式二：本地 60fps 物理引擎步进
      if (serverState.status === 'playing' && raceEngine && !raceCollapsing) {
        Matter.Engine.update(raceEngine, 1000 / 60);

        let fell = false;
        for (const b of raceBodies) {
          if (b.position.y > SC.FALL_Y || Math.abs(b.position.x - SC.PLATFORM_X) > SC.FALL_MAX_DX) {
            fell = true;
            break;
          }
        }
        if (fell) {
          raceCollapsing = true;
          raceCollapsedCount++;
          SFX.collapse();
          updateControlsEnabled();
          if (stackNoticeText) stackNoticeText.textContent = '💥 哎呀！塔倒了，正在清理反重力底座重整旗鼓...';
          emitRaceSync(true);
          setTimeout(resetLocalRaceAfterCollapse, 950);
        } else {
          emitRaceSync(false);
        }
      }

      const myMetrics = SC.computeTowerMetrics(raceBodies, SC.PLATFORM_TOP_Y);
      const targetCam = Math.max(0, 315 - myMetrics.topY);
      raceCameraY += (targetCam - raceCameraY) * 0.14;

      const spawnY = Math.min(350, myMetrics.topY - 120);
      renderTowerScene(mainCanvas, mainCtx, {
        bodies: raceBodies,
        cameraY: raceCameraY,
        drawParticles: true,
        aim: {
          visible: serverState.status === 'playing' && raceCanDrop && !raceCollapsing,
          x: myAimX,
          y: spawnY,
          angle: myAimAngle,
          itemId: getActiveItemId(),
          isMine: true
        }
      });

      // 渲染对手高塔（大屏侧栏 + 手机右上画中画）
      const pBodies = peerRaceData.bodies || [];
      let peerTop = SC.PLATFORM_TOP_Y;
      for (const pb of pBodies) {
        if (pb.y - 24 < peerTop) peerTop = pb.y - 24;
      }
      const targetPeerCam = Math.max(0, 315 - peerTop);
      peerCameraY += (targetPeerCam - peerCameraY) * 0.14;

      if (peerStagePanel && peerStagePanel.style.display !== 'none') {
        renderTowerScene(peerCanvas, peerCtx, {
          bodies: pBodies,
          cameraY: peerCameraY,
          drawParticles: false
        });
      }
      if (pipPeerCard && pipPeerCard.style.display !== 'none') {
        renderTowerScene(pipPeerCanvas, pipPeerCtx, {
          bodies: pBodies,
          cameraY: peerCameraY,
          drawParticles: false
        });
      }
    }
  }
  requestAnimationFrame(animFrame);

  // ==================== 房间状态同步与 UI 刷新 ====================
  function renderStateToUI() {
    if (!serverState) return;

    const isRace = serverState.mode === 'race';
    const isCoop = serverState.sharedRule === 'coop';
    if (stackShell) stackShell.setAttribute('data-mode', serverState.mode);

    if (sysStackStatus) {
      sysStackStatus.textContent = `MODE: ${isRace ? 'TWIN_RACE' : (isCoop ? 'COOP_TOWER' : 'BATTLE_TOWER')} // ${serverState.opponentType === 'ai' ? 'AI' : 'PVP'}`;
    }

    if (modeBadgeIcon) modeBadgeIcon.textContent = isRace ? '⏱️' : (isCoop ? '🏗️' : '🧱');
    if (modeBadgeText) modeBadgeText.textContent = isRace ? '双塔竞速' : (isCoop ? '合筑纪录' : '轮流对抗');
    if (noticeModePill) noticeModePill.textContent = isRace ? '60s 竞速' : (isCoop ? '双人合筑' : '轮流对抗');

    // 双方座位
    const s0 = serverState.seats[0];
    const s1 = serverState.seats[1];
    if (s0) {
      setSeatAvatar(seat0Avatar, s0.avatar);
      seat0Name.textContent = s0.name + (s0.id === serverState.myId ? ' (我)' : '');
      if (isRace) {
        const st0 = (serverState.raceStates && serverState.raceStates[s0.id]) || { heightM: 0, count: 0 };
        seat0Stat.textContent = `${Number(st0.heightM || 0).toFixed(2)}m · ${st0.count || 0}件`;
      } else {
        seat0Stat.textContent = isCoop ? `搭档` : `${s0.score || 0} 胜`;
      }
      seat0Slot.classList.toggle('active-turn', !isRace && serverState.status === 'playing' && serverState.turnIndex === 0);
      seat0TurnTag.style.display = !isRace && serverState.status === 'playing' && serverState.turnIndex === 0 ? 'inline-block' : 'none';
    }

    if (s1) {
      setSeatAvatar(seat1Avatar, s1.avatar);
      seat1Name.textContent = s1.name + (s1.id === serverState.myId ? ' (我)' : '');
      if (isRace) {
        const st1 = (serverState.raceStates && serverState.raceStates[s1.id]) || { heightM: 0, count: 0 };
        seat1Stat.textContent = `${Number(st1.heightM || 0).toFixed(2)}m · ${st1.count || 0}件`;
      } else {
        seat1Stat.textContent = isCoop ? `搭档` : `${s1.score || 0} 胜`;
      }
      seat1Slot.classList.toggle('active-turn', !isRace && serverState.status === 'playing' && serverState.turnIndex === 1);
      seat1TurnTag.style.display = !isRace && serverState.status === 'playing' && serverState.turnIndex === 1 ? 'inline-block' : 'none';
    } else {
      setSeatAvatar(seat1Avatar, '⏳');
      seat1Name.textContent = serverState.opponentType === 'ai' ? 'AI小比熊' : '等待加入...';
      seat1Stat.textContent = '空缺';
      seat1Slot.classList.remove('active-turn');
      seat1TurnTag.style.display = 'none';
    }

    // 中央比分/倒计时区
    if (isRace) {
      const rem = serverState.raceRemaining !== undefined ? serverState.raceRemaining : 60;
      turnLedPill.textContent = serverState.status === 'playing' ? '竞速倒计时' : '双塔竞速';
      turnLedPill.classList.toggle('urgent', serverState.status === 'playing' && rem <= 10);
      centerMetricMain.textContent = `${rem}s`;
    } else {
      turnLedPill.classList.remove('urgent');
      if (isCoop) {
        const best = serverState.bestCoopRecord || { count: 0, heightM: 0 };
        turnLedPill.textContent = '合筑冲纪录';
        centerMetricMain.textContent = `${(serverState.metrics?.heightM || 0).toFixed(2)}m`;
        if (bestRecordLabel) bestRecordLabel.textContent = `合筑纪录: ${Number(best.heightM || 0).toFixed(2)}m (${best.count || 0}件)`;
      } else {
        const curSeat = serverState.seats[serverState.turnIndex];
        turnLedPill.textContent = serverState.status === 'playing'
          ? (serverState.phase === 'dropping' ? '物理稳定中…' : `${curSeat ? curSeat.name : '玩家'}回合`)
          : '等待开局';
        centerMetricMain.textContent = `${s0 ? s0.score : 0} : ${s1 ? s1.score : 0}`;
        if (bestRecordLabel) bestRecordLabel.textContent = `当前高度: ${(serverState.metrics?.heightM || 0).toFixed(2)}m`;
      }
    }

    // 模式二对手视窗可见性
    const showPeer = isRace && serverState.status === 'playing';
    if (peerStagePanel) peerStagePanel.style.display = isRace ? 'flex' : 'none';
    if (pipPeerCard) pipPeerCard.style.display = showPeer ? 'block' : 'none';

    const peerSeat = (serverState.seats || []).find(s => s.id !== serverState.myId) || serverState.seats[1];
    if (peerSeat) {
      if (peerBoardTitle) peerBoardTitle.textContent = `${peerSeat.name}的高塔`;
      if (pipPeerName) pipPeerName.textContent = peerSeat.name;
    }

    // 主塔高度 HUD 与提示文本
    if (!isRace) {
      const m = serverState.metrics || { heightM: 0, count: 0, stability: 100 };
      if (hudHeightVal) hudHeightVal.textContent = `${Number(m.heightM || 0).toFixed(2)}m`;
      if (hudCountVal) hudCountVal.textContent = `${m.count || 0} 件`;
      updateStabilityUI(m.stability ?? 100);

      if (serverState.status === 'playing') {
        const itemMeta = SC.getItem(serverState.currentItemId || 'cube');
        if (isMyTurnShared()) {
          stackNoticeText.textContent = `轮到你啦！拖动画布选位，将【${itemMeta.name}】稳稳放下！`;
        } else {
          const curSeat = serverState.seats[serverState.turnIndex];
          stackNoticeText.textContent = serverState.phase === 'dropping'
            ? '⏳ 物理结算中，屏住呼吸看它稳不稳...'
            : `👀 正在等待 ${curSeat ? curSeat.name : '对方'} 投放【${itemMeta.name}】...`;
        }
      }
    } else if (serverState.status === 'playing' && !raceCollapsing) {
      const itemMeta = SC.getItem(getActiveItemId());
      stackNoticeText.textContent = `🔥 60s 极速叠塔中！当前物件：【${itemMeta.name}】`;
    }

    refreshItemPreviewUI();
    updateControlsEnabled();
    syncLobbyModalUI();
  }

  function syncLobbyModalUI() {
    if (!serverState) return;
    const isShared = serverState.mode === 'shared';
    const isBattle = serverState.sharedRule === 'battle';
    const isAi = serverState.opponentType === 'ai';

    if (stackModeSharedBtn) {
      stackModeSharedBtn.classList.toggle('active', isShared);
      const pill = stackModeSharedBtn.querySelector('.mode-pill-tag');
      if (pill) {
        pill.classList.toggle('is-active', isShared);
        pill.textContent = isShared ? 'ACTIVE // 选中' : 'SELECTABLE';
      }
    }
    if (stackModeRaceBtn) {
      stackModeRaceBtn.classList.toggle('active', !isShared);
      const pill = stackModeRaceBtn.querySelector('.mode-pill-tag');
      if (pill) {
        pill.classList.toggle('is-active', !isShared);
        pill.textContent = !isShared ? 'ACTIVE // 选中' : 'SELECTABLE';
      }
    }

    if (ruleBattleBtn) ruleBattleBtn.classList.toggle('active', isBattle);
    if (ruleCoopBtn) ruleCoopBtn.classList.toggle('active', !isBattle);
    if (oppPvpBtn) oppPvpBtn.classList.toggle('active', !isAi);
    if (oppAiBtn) oppAiBtn.classList.toggle('active', isAi);

    if (stackReadyList) {
      stackReadyList.innerHTML = '';
      (serverState.seats || []).forEach(s => {
        const chip = document.createElement('span');
        chip.className = `ready-chip${s.isReady ? ' is-ready' : ''}`;
        chip.textContent = `${s.name} ${s.isReady ? '✅' : '⏳'}`;
        stackReadyList.appendChild(chip);
      });
    }

    const me = (serverState.seats || []).find(s => s.id === serverState.myId);
    if (isAi) {
      stackReadyBtnText.textContent = '🐶 立即开局对战小比熊 →';
      stackLobbyTip.textContent = isShared
        ? '单人可与 AI 小比熊轮流叠同一座高塔，随时开玩不用等！'
        : '60 秒极限竞速！看看是你叠得更高，还是 AI 小比熊手更稳！';
    } else if ((serverState.humanCount || 0) < 2) {
      stackReadyBtnText.textContent = me && me.isReady ? '⏳ 已准备，等待对方加入...' : '🧱 我准备好了（等待对方加入）';
      stackLobbyTip.textContent = `点右上角【分享房间】把链接发给对方，或者下方切换成【🐶 单人/AI小比熊】立即先玩！`;
    } else {
      stackReadyBtnText.textContent = me && me.isReady ? '✅ 已准备，等待对方点击准备...' : '🧱 我准备好了 // READY →';
      stackLobbyTip.textContent = '双方均点击准备后立刻开启星际叠叠乐物理舞台！';
    }

    if (closeStackLobbyBtn) {
      closeStackLobbyBtn.style.display = serverState.status === 'playing' ? 'inline-flex' : 'none';
    }
  }

  function openEndModal() {
    if (!serverState || serverState.status !== 'ended') return;
    const isCoop = serverState.mode === 'shared' && serverState.sharedRule === 'coop';
    const isWinner = serverState.winnerId === serverState.myId;
    const isTie = serverState.winnerId === 'tie';

    if (isCoop) {
      stackEndEmoji.textContent = serverState.isNewRecord ? '🏆' : '🏗️';
      stackEndTitle.textContent = serverState.isNewRecord ? '默契合筑刷新纪录！' : '双人合筑圆满完成！';
    } else if (isTie) {
      stackEndEmoji.textContent = '💞';
      stackEndTitle.textContent = '势均力敌，平分秋色！';
    } else if (isWinner) {
      stackEndEmoji.textContent = '🏆';
      stackEndTitle.textContent = '稳如泰山！漂亮拿下这一局！';
    } else {
      stackEndEmoji.textContent = '💥';
      stackEndTitle.textContent = '哎呀差一点，塔倒啦~';
    }

    stackEndReason.textContent = serverState.endReason || '本局结束';
    stackCoinPill.textContent = `🦴 已为小比熊赚取 +${serverState.lastWinCoins || 25} 骨头币！`;

    if (stackEndScores) {
      stackEndScores.innerHTML = '';
      (serverState.seats || []).forEach(s => {
        const row = document.createElement('div');
        row.className = 'end-score-row';
        let rightTxt = `${s.score || 0} 胜`;
        if (serverState.mode === 'race' && serverState.raceStates && serverState.raceStates[s.id]) {
          const st = serverState.raceStates[s.id];
          rightTxt = `${Number(st.heightM || 0).toFixed(2)}m · ${st.count || 0}件`;
        } else if (isCoop) {
          rightTxt = `合力 ${serverState.metrics?.count || 0} 件`;
        }
        row.innerHTML = `<span>${s.name}${s.id === serverState.myId ? ' (我)' : ''}</span><span>${rightTxt}</span>`;
        stackEndScores.appendChild(row);
      });
    }

    if (stackPunishmentBox) {
      if (!isCoop && !isTie && serverState.punishmentText) {
        stackPunishmentBox.style.display = 'block';
        stackPunishmentText.textContent = serverState.punishmentText;
      } else {
        stackPunishmentBox.style.display = 'none';
      }
    }

    if (lobbyModal) lobbyModal.classList.remove('open');
    if (endModal) endModal.classList.add('open');
    SFX.win();
  }

  // ==================== Socket.IO 事件监听 ====================
  socket.on('stack_state', (state) => {
    const prevStatus = serverState ? serverState.status : null;
    const prevMode = serverState ? serverState.mode : null;
    const prevTurn = serverState ? serverState.turnIndex : null;
    const prevBodiesCount = serverState && serverState.bodies ? serverState.bodies.length : 0;

    serverState = state;
    if (state.mode === 'shared') {
      sharedBodies = state.bodies || [];
    }

    // 刚开局：关闭弹窗
    if (state.status === 'playing' && prevStatus !== 'playing') {
      if (lobbyModal) lobbyModal.classList.remove('open');
      if (endModal) endModal.classList.remove('open');
      myAimX = SC.PLATFORM_X;
      myAimAngle = 0;

      if (state.mode === 'race') {
        raceQueue = state.raceQueue || SC.createSeededItemQueue(state.raceSeed || 202612, 80);
        initLocalRaceEngine();
        const peerSeat = (state.seats || []).find(s => s.id !== state.myId) || state.seats[1];
        peerRaceData = (peerSeat && state.raceStates && state.raceStates[peerSeat.id]) || {
          heightM: 0, count: 0, stability: 100, collapsedCount: 0, bodies: []
        };
      }
    } else if (state.mode === 'race' && prevMode !== 'race' && state.status === 'playing') {
      raceQueue = state.raceQueue || [];
      initLocalRaceEngine();
    }

    if (state.status === 'playing' && state.mode === 'shared' && prevStatus === 'playing' && prevTurn !== state.turnIndex) {
      myAimX = SC.PLATFORM_X;
      myAimAngle = 0;
      if (state.bodies && state.bodies.length > prevBodiesCount) {
        SFX.settle();
      }
    }

    if (state.status === 'ended') {
      openEndModal();
    } else if (state.status === 'waiting' && prevStatus === 'ended') {
      if (endModal) endModal.classList.remove('open');
      if (lobbyModal) lobbyModal.classList.add('open');
    }

    renderStateToUI();
  });

  socket.on('stack_aim_sync', ({ shooterId, x, angle }) => {
    if (!serverState || serverState.myId === shooterId) return;
    serverState.aimX = x;
    serverState.aimAngle = angle;
  });

  socket.on('stack_drop_start', () => {
    if (!serverState) return;
    serverState.phase = 'dropping';
    updateControlsEnabled();
    if (turnLedPill) turnLedPill.textContent = '下落物理结算中';
  });

  socket.on('stack_frame', ({ bodies, metrics, phase }) => {
    if (!serverState || serverState.mode !== 'shared') return;
    sharedBodies = bodies || [];
    if (metrics) serverState.metrics = metrics;
    if (phase) serverState.phase = phase;

    if (hudHeightVal && metrics) hudHeightVal.textContent = `${Number(metrics.heightM || 0).toFixed(2)}m`;
    if (hudCountVal && metrics) hudCountVal.textContent = `${metrics.count || 0} 件`;
    if (metrics) updateStabilityUI(metrics.stability ?? 100);
    if (serverState.sharedRule === 'coop' && centerMetricMain && metrics) {
      centerMetricMain.textContent = `${Number(metrics.heightM || 0).toFixed(2)}m`;
    }
  });

  socket.on('stack_collapse', ({ dropperName }) => {
    SFX.collapse();
    if (stackNoticeText) stackNoticeText.textContent = `💥 糟糕！${dropperName} 投放时高塔失去平衡坍塌啦！`;
  });

  socket.on('stack_settled', ({ metrics }) => {
    SFX.settle();
    if (metrics) {
      spawnParticles(SC.PLATFORM_X, metrics.topY || SC.PLATFORM_TOP_Y, '#22d3ee', 12);
    }
  });

  socket.on('stack_race_peer', ({ seatId, state }) => {
    if (!serverState || serverState.myId === seatId) return;
    peerRaceData = state || { heightM: 0, count: 0, stability: 100, bodies: [] };
    if (peerHeightVal) peerHeightVal.textContent = `${Number(peerRaceData.heightM || 0).toFixed(2)}m`;
    if (peerCountVal) peerCountVal.textContent = `${peerRaceData.count || 0} 件`;
    if (pipPeerHeight) pipPeerHeight.textContent = `${Number(peerRaceData.heightM || 0).toFixed(2)}m`;

    const peerIdx = (serverState.seats || []).findIndex(s => s.id === seatId);
    const statEl = peerIdx === 0 ? seat0Stat : seat1Stat;
    if (statEl) statEl.textContent = `${Number(peerRaceData.heightM || 0).toFixed(2)}m · ${peerRaceData.count || 0}件`;
  });

  socket.on('stack_race_tick', ({ remaining }) => {
    if (!serverState) return;
    serverState.raceRemaining = remaining;
    if (centerMetricMain) centerMetricMain.textContent = `${remaining}s`;
    if (turnLedPill) turnLedPill.classList.toggle('urgent', remaining <= 10);
  });

  socket.on('stack_reaction', (data) => {
    showReactionToast(data);
  });

  socket.on('stack_error', ({ msg }) => {
    if (stackNoticeText && msg) stackNoticeText.textContent = `⚠️ ${msg}`;
  });

  socket.on('stack_partner_status', ({ name, online }) => {
    showReactionToast({
      emoji: online ? '💚' : '📡',
      sender: '系统',
      text: `${name} ${online ? '重新连线回到高塔' : '暂时掉线，等待重连...'}`
    });
  });

  // ==================== 按钮与弹窗交互绑定 ====================
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      soundEnabled = !soundEnabled;
      localStorage.setItem('stack_sound_enabled', soundEnabled ? '1' : '0');
      syncSoundBtn();
      if (soundEnabled) SFX.click();
    });
  }

  if (roomCopyBtn) {
    roomCopyBtn.addEventListener('click', async () => {
      SFX.click();
      const url = `${window.location.origin}/stack.html?room=${encodeURIComponent(roomId)}`;
      try {
        await navigator.clipboard.writeText(url);
        showReactionToast({ emoji: '🔗', sender: '邀请链接', text: '已复制！发给对方一起叠高高~' });
      } catch (_) {
        prompt('复制下面链接邀请对方一起叠高高：', url);
      }
    });
  }

  if (modeBadge) {
    modeBadge.addEventListener('click', () => {
      SFX.click();
      if (lobbyModal) lobbyModal.classList.add('open');
      syncLobbyModalUI();
    });
  }

  if (closeStackLobbyBtn) {
    closeStackLobbyBtn.addEventListener('click', () => {
      SFX.click();
      if (lobbyModal) lobbyModal.classList.remove('open');
    });
  }

  if (stackModeSharedBtn) {
    stackModeSharedBtn.addEventListener('click', (e) => {
      if (e.target && e.target.classList.contains('subrule-chip')) return;
      SFX.click();
      socket.emit('stack_set_mode', { mode: 'shared' });
    });
  }
  if (stackModeRaceBtn) {
    stackModeRaceBtn.addEventListener('click', () => {
      SFX.click();
      socket.emit('stack_set_mode', { mode: 'race' });
    });
  }
  if (ruleBattleBtn) {
    ruleBattleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      SFX.click();
      socket.emit('stack_set_mode', { mode: 'shared', sharedRule: 'battle' });
    });
  }
  if (ruleCoopBtn) {
    ruleCoopBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      SFX.click();
      socket.emit('stack_set_mode', { mode: 'shared', sharedRule: 'coop' });
    });
  }
  if (oppPvpBtn) {
    oppPvpBtn.addEventListener('click', () => {
      SFX.click();
      socket.emit('stack_set_mode', { opponentType: 'pvp' });
    });
  }
  if (oppAiBtn) {
    oppAiBtn.addEventListener('click', () => {
      SFX.click();
      socket.emit('stack_set_mode', { opponentType: 'ai' });
    });
  }

  if (stackReadyBtn) {
    stackReadyBtn.addEventListener('click', () => {
      ensureAudio();
      SFX.click();
      socket.emit('stack_ready');
    });
  }

  if (stackSwitchModeBtn) {
    stackSwitchModeBtn.addEventListener('click', () => {
      SFX.click();
      if (endModal) endModal.classList.remove('open');
      if (lobbyModal) lobbyModal.classList.add('open');
    });
  }

  if (stackRestartBtn) {
    stackRestartBtn.addEventListener('click', () => {
      ensureAudio();
      SFX.click();
      socket.emit('stack_restart');
    });
  }

  if (rerollPunishBtn) {
    const localPunishments = [
      '🎤 对着镜头清唱两句甜甜的情歌~',
      '🐱 学小比熊撒娇“汪呜~”连叫三声！',
      '💕 认真夸奖对方今天最可爱的三个地方！',
      '🫶 比心拍照发给对方保存一张专属表情包~',
      '🍫 下次见面必须投喂对方一颗小零食！',
      '💌 说一句只属于你们俩的土味情话~'
    ];
    rerollPunishBtn.addEventListener('click', () => {
      SFX.click();
      const pick = localPunishments[Math.floor(Math.random() * localPunishments.length)];
      if (stackPunishmentText) stackPunishmentText.textContent = pick;
    });
  }

  document.querySelectorAll('.react-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      SFX.click();
      const emoji = btn.getAttribute('data-emoji') || '👏';
      const text = btn.getAttribute('data-text') || '';
      socket.emit('stack_reaction', { emoji, text });
    });
  });
})();
