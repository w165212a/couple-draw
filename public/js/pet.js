// 清透水彩小比熊 · 双人合养交互核心逻辑

const socket = io();

// ==================== DOM 引用 ====================
const roomCopyBtn = document.getElementById('roomCopyBtn');
const roomNameDisplay = document.getElementById('roomNameDisplay');
const renameBtn = document.getElementById('renameBtn');
const petNameDisplay = document.getElementById('petNameDisplay');
const coinsCount = document.getElementById('coinsCount');
const soundToggleBtn = document.getElementById('soundToggleBtn');

const levelBadge = document.getElementById('levelBadge');
const expBarFill = document.getElementById('expBarFill');
const expText = document.getElementById('expText');

const hungerVal = document.getElementById('hungerVal');
const hungerBar = document.getElementById('hungerBar');
const statHungerBox = document.getElementById('statHungerBox');
const happyVal = document.getElementById('happyVal');
const happyBar = document.getElementById('happyBar');
const statHappyBox = document.getElementById('statHappyBox');
const cleanVal = document.getElementById('cleanVal');
const cleanBar = document.getElementById('cleanBar');
const statCleanBox = document.getElementById('statCleanBox');
const energyVal = document.getElementById('energyVal');
const energyBar = document.getElementById('energyBar');
const statEnergyBox = document.getElementById('statEnergyBox');

const petStageCard = document.getElementById('petStageCard');
const presenceDot = document.getElementById('presenceDot');
const presenceText = document.getElementById('presenceText');
const daytimePill = document.getElementById('daytimePill');
const speechBubble = document.getElementById('speechBubble');
const particlesLayer = document.getElementById('particlesLayer');

const bichonClickable = document.getElementById('bichonClickable');
const bichonCharacter = document.getElementById('bichonCharacter');
const petMainSprite = document.getElementById('petMainSprite');
const petPropsLayer = document.getElementById('petPropsLayer');
const propFoodDrop = document.getElementById('propFoodDrop');
const dirtSpots = document.getElementById('dirtSpots');

const feedDrawer = document.getElementById('feedDrawer');
const closeFeedDrawerBtn = document.getElementById('closeFeedDrawerBtn');
const feedOptionsGrid = document.getElementById('feedOptionsGrid');

const btnFeedToggle = document.getElementById('btnFeedToggle');
const btnPat = document.getElementById('btnPat');
const btnBath = document.getElementById('btnBath');
const btnPlay = document.getElementById('btnPlay');
const btnSleep = document.getElementById('btnSleep');
const sleepBtnIcon = document.getElementById('sleepBtnIcon');
const sleepBtnLabel = document.getElementById('sleepBtnLabel');
const sleepBtnSub = document.getElementById('sleepBtnSub');

const tabBtns = document.querySelectorAll('.tab-btn');
const tabLogs = document.getElementById('tabLogs');
const tabShop = document.getElementById('tabShop');
const noteForm = document.getElementById('noteForm');
const noteInput = document.getElementById('noteInput');
const logsList = document.getElementById('logsList');

const subTabBtns = document.querySelectorAll('.sub-tab-btn');
const shopItemsGrid = document.getElementById('shopItemsGrid');

const renameModal = document.getElementById('renameModal');
const renameInput = document.getElementById('renameInput');
const cancelRenameBtn = document.getElementById('cancelRenameBtn');
const confirmRenameBtn = document.getElementById('confirmRenameBtn');

const playerModal = document.getElementById('playerModal');
const avatarGrid = document.getElementById('avatarGrid');
const playerNameInput = document.getElementById('playerNameInput');
const confirmPlayerBtn = document.getElementById('confirmPlayerBtn');

// ==================== 状态变量 ====================
let roomName = 'sweet520';
let playerName = '';
let selectedAvatar = '🐱';
let currentPet = null;
let currentCatalog = null;
let activeShopCat = 'foods';
let soundEnabled = localStorage.getItem('pet_sound_enabled') !== 'false';
let speechTimer = null;
let activeActionTimer = null;
let walkSettleTimer = null;
let isPlayingAction = false;
let currentPetX = 0;
let lastZoneTouched = 'head';
let lastFedIcon = '🍪';

// ==================== Web Audio API 轻量治愈音效 ====================
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playCuteSound(type) {
  if (!soundEnabled) return;
  try {
    const ac = getAudioCtx();
    if (!ac) return;
    const now = ac.currentTime;

    if (type === 'pat') {
      // 柔和叮咚双音
      [523.25, 659.25].forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.18, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.18);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.2);
      });
    } else if (type === 'eat') {
      // 可爱咀嚼叮声
      [440, 587.3, 659.2].forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(0.22, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.12);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.14);
      });
    } else if (type === 'bath') {
      // 泡泡滑音
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'reward' || type === 'levelup') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.2, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.28);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.3);
      });
    }
  } catch (e) {}
}

// ==================== 晚安星环灯与星际昼夜氛围 ====================
let isNightLampOn = false;

function applyNightLamp(on) {
  isNightLampOn = Boolean(on);
  document.body.classList.remove('theme-day', 'theme-sunset', 'theme-night');
  document.body.classList.add(isNightLampOn ? 'theme-night' : 'theme-day');
  if (petStageCard) {
    petStageCard.classList.toggle('night-mode', isNightLampOn);
  }
  if (daytimePill) {
    daytimePill.classList.toggle('is-on', isNightLampOn);
  }
}

function updateDaytimeTheme() {
  const savedPref = localStorage.getItem('pet_star_lamp');
  if (savedPref === 'on' || savedPref === 'off') {
    applyNightLamp(savedPref === 'on');
    return;
  }
  const hour = new Date().getHours();
  applyNightLamp(hour < 6 || hour >= 20);
}

function initNightLampToggle() {
  if (!daytimePill) return;
  daytimePill.addEventListener('click', () => {
    const nextState = !isNightLampOn;
    localStorage.setItem('pet_star_lamp', nextState ? 'on' : 'off');
    applyNightLamp(nextState);
    showToast(nextState ? '🌙 晚安星环灯已点亮，进入柔暗星空模式' : '☀️ 晚安星环灯已关闭，恢复明亮观景舱');
  });
}

// ==================== 初始化与连接 ====================
window.addEventListener('DOMContentLoaded', () => {
  updateDaytimeTheme();
  setInterval(updateDaytimeTheme, 60000);

  initNightLampToggle();
  initSoundToggle();
  initTabs();
  initInteractions();
  initPlayerAndRoom();
  preloadPetSprites();
  startAutonomousBehavior();
});

function initSoundToggle() {
  const refreshIcon = () => {
    soundToggleBtn.innerHTML = soundEnabled ? '<span>🔊</span>' : '<span>🔇</span>';
  };
  refreshIcon();

  soundToggleBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('pet_sound_enabled', String(soundEnabled));
    refreshIcon();
    showToast(soundEnabled ? '🔊 治愈音效已开启' : '🔇 音效已静音');
  });
}

function initPlayerAndRoom() {
  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room');
  if (roomParam && roomParam.trim()) {
    roomName = roomParam.trim();
  }
  roomNameDisplay.textContent = roomName === 'sweet520' ? '分享小窝' : roomName;

  const savedName = localStorage.getItem('couple_player_name');
  const savedAvatar = localStorage.getItem('couple_player_avatar');

  if (savedName) {
    playerName = savedName;
    selectedAvatar = savedAvatar || '🐱';
    joinPetRoom();
  } else {
    setupPlayerModal();
    playerModal.style.display = 'flex';
  }
}

function setupPlayerModal() {
  const avatarBtns = avatarGrid.querySelectorAll('.avatar-btn');
  avatarBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      avatarBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedAvatar = btn.getAttribute('data-avatar');
    });
  });

  confirmPlayerBtn.addEventListener('click', () => {
    const val = playerNameInput.value.trim();
    if (!val) {
      alert('请输入你的昵称哦~');
      return;
    }
    playerName = val;
    localStorage.setItem('couple_player_name', playerName);
    localStorage.setItem('couple_player_avatar', selectedAvatar);
    playerModal.style.display = 'none';
    joinPetRoom();
  });

  playerNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmPlayerBtn.click();
  });
}

function joinPetRoom() {
  if (!playerName) return;
  socket.emit('pet_join', {
    room: roomName,
    name: playerName,
    avatar: selectedAvatar
  });
}

socket.on('connect', () => {
  if (playerName) {
    joinPetRoom();
  }
});

// ==================== 互动按钮与弹窗逻辑 ====================
function initInteractions() {
  // 复制分享链接
  roomCopyBtn.addEventListener('click', () => {
    const shareUrl = `${window.location.origin}/pet.html?room=${encodeURIComponent(roomName)}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      showToast('🔗 小窝邀请链接已复制，发给对方一起来养它吧~');
    }).catch(() => {
      prompt('复制此链接发给对方：', shareUrl);
    });
  });

  // 改名弹窗
  renameBtn.addEventListener('click', () => {
    renameInput.value = currentPet ? currentPet.name : '';
    renameModal.style.display = 'flex';
    setTimeout(() => renameInput.focus(), 100);
  });

  cancelRenameBtn.addEventListener('click', () => {
    renameModal.style.display = 'none';
  });

  confirmRenameBtn.addEventListener('click', () => {
    const nextName = renameInput.value.trim();
    if (!nextName) {
      alert('请先输入名字哦~');
      return;
    }
    socket.emit('pet_action', { action: 'rename', payload: { name: nextName } });
    renameModal.style.display = 'none';
  });

  renameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmRenameBtn.click();
  });

  renameModal.addEventListener('click', (e) => {
    if (e.target === renameModal) renameModal.style.display = 'none';
  });

  // 点击小比熊不同部位（摸头 / 揉肚皮 / 握小爪）触发交互
  bichonClickable.addEventListener('click', (e) => {
    const zoneEl = e.target && e.target.closest ? e.target.closest('.touch-zone') : null;
    lastZoneTouched = zoneEl ? zoneEl.getAttribute('data-zone') : 'head';
    socket.emit('pet_action', { action: 'pet' });
  });

  // 5 大操作栏按钮
  btnFeedToggle.addEventListener('click', () => {
    feedDrawer.style.display = feedDrawer.style.display === 'none' ? 'block' : 'none';
  });
  closeFeedDrawerBtn.addEventListener('click', () => {
    feedDrawer.style.display = 'none';
  });

  btnPat.addEventListener('click', () => {
    feedDrawer.style.display = 'none';
    socket.emit('pet_action', { action: 'pet' });
  });

  btnBath.addEventListener('click', () => {
    feedDrawer.style.display = 'none';
    socket.emit('pet_action', { action: 'bath' });
  });

  btnPlay.addEventListener('click', () => {
    feedDrawer.style.display = 'none';
    socket.emit('pet_action', { action: 'play' });
  });

  btnSleep.addEventListener('click', () => {
    feedDrawer.style.display = 'none';
    socket.emit('pet_action', { action: 'toggle_sleep' });
  });

  // 留纸条
  noteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = noteInput.value.trim();
    if (!text) return;
    socket.emit('pet_action', { action: 'leave_note', payload: { message: text } });
    noteInput.value = '';
  });
}

function initTabs() {
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      tabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      tabLogs.classList.toggle('active', target === 'logs');
      tabShop.classList.toggle('active', target === 'shop');
    });
  });

  subTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      subTabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeShopCat = btn.getAttribute('data-cat');
      renderShop();
    });
  });
}

// ==================== Socket 同步事件接收 ====================
socket.on('pet_state', (data) => {
  if (!data || !data.pet) return;
  currentPet = data.pet;
  if (data.catalog) currentCatalog = data.catalog;

  renderPetStats(currentPet);
  renderBichonVisuals(currentPet);
  renderFeedOptions();
  renderLogs(data.logs || []);
  renderShop();
  renderOnlinePresence(data.onlineUsers || []);
});

socket.on('pet_online_update', ({ onlineUsers }) => {
  renderOnlinePresence(onlineUsers || []);
});

socket.on('pet_event', (evt) => {
  if (!evt) return;

  if (!evt.ok) {
    showToast(evt.message || '操作暂时不能进行哦~');
    return;
  }

  if (evt.message) {
    setSpeechBubble(evt.message);
  }

  if (evt.leveledUp) {
    playCuteSound('levelup');
    spawnParticles(['🎉', '✨', '👑', '💕'], 10);
    showToast(`🎉 升级到 Lv.${evt.newLevel} 啦！获得奖励 +30 🦴`);
  } else if (evt.animation === 'eat') {
    playCuteSound('eat');
    playTemporaryAction('eat', 'anim-eat', 3000, { mode: 'mode-eat', foodIcon: lastFedIcon || '🍪' });
    spawnParticles(['🍪', '💕', '✨', '😋'], 7);
  } else if (evt.animation === 'pat') {
    playCuteSound('pat');
    if (lastZoneTouched === 'belly') {
      setSpeechBubble('哈哈哈好痒好痒，最喜欢被揉软软的小肚皮啦~ 🐾💕');
    } else if (lastZoneTouched === 'paws') {
      setSpeechBubble('握握小爪子！约定好要一直陪着小比熊哦~ 🤝✨');
    }
    lastZoneTouched = 'head';
    playTemporaryAction('pat', 'anim-pat', 2400);
    spawnParticles(['❤️', '💖', '✨', '🐾'], 6);
  } else if (evt.animation === 'bath') {
    playCuteSound('bath');
    playTemporaryAction('bath', 'anim-bath', 3200, { mode: 'mode-bath' });
    spawnParticles(['✨', '💧', '⭐', '🧼'], 8);
  } else if (evt.animation === 'play') {
    playCuteSound('eat');
    playTemporaryAction('play', 'anim-play-chase', 3000, { mode: 'mode-play' });
    spawnParticles(['🟢', '⚡', '⭐', '🐾'], 8);
  } else if (evt.animation === 'sleep') {
    updateBasePose();
    spawnParticles(['💤', '🌙', '✨'], 5);
  } else if (evt.animation === 'reward') {
    playCuteSound('reward');
    spawnParticles(['🦴', '✨', '🎉'], 7);
    if (evt.message) showToast(evt.message);
  } else if (evt.animation === 'shop' || evt.animation === 'equip') {
    playCuteSound('pat');
    spawnParticles(['✨', '🎀', '💕'], 6);
    if (evt.message) showToast(evt.message);
  } else if (evt.animation === 'note') {
    playCuteSound('pat');
    spawnParticles(['💌', '💕'], 4);
  }
});

// ==================== 界面渲染方法 ====================
function renderPetStats(pet) {
  petNameDisplay.textContent = pet.name || '小团子';
  coinsCount.textContent = pet.coins ?? 0;

  const info = pet.levelInfo || {
    level: pet.level || 1,
    stageTitle: '奶团期',
    currentLevelExp: 0,
    nextLevelExp: 50,
    progressPct: 0
  };

  levelBadge.textContent = `Lv.${info.level} · ${info.stageTitle}`;
  expBarFill.style.width = `${info.progressPct}%`;
  expText.textContent = `${info.currentLevelExp}/${info.nextLevelExp} XP`;

  hungerVal.textContent = `${pet.hunger}%`;
  hungerBar.style.width = `${pet.hunger}%`;
  statHungerBox.classList.toggle('is-low', pet.hunger < 30);

  happyVal.textContent = `${pet.happiness}%`;
  happyBar.style.width = `${pet.happiness}%`;
  statHappyBox.classList.toggle('is-low', pet.happiness < 30);

  cleanVal.textContent = `${pet.cleanliness}%`;
  cleanBar.style.width = `${pet.cleanliness}%`;
  statCleanBox.classList.toggle('is-low', pet.cleanliness < 30);

  energyVal.textContent = `${pet.energy}%`;
  energyBar.style.width = `${pet.energy}%`;
  statEnergyBox.classList.toggle('is-low', pet.energy < 25);

  if (sleepBtnIcon) {
    sleepBtnIcon.innerHTML = pet.is_sleeping
      ? '<svg class="key-svg" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4.2" stroke="currentColor" stroke-width="2"/><path d="M12 3V5M12 19V21M3 12H5M19 12H21M5.6 5.6L7 7M17 17L18.4 18.4M5.6 18.4L7 17M17 7L18.4 5.6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>'
      : '<svg class="key-svg" viewBox="0 0 24 24" fill="none"><path d="M16.5 4.8A7.8 7.8 0 1 0 19.8 15.8A6.4 6.4 0 1 1 16.5 4.8Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  }
  sleepBtnLabel.textContent = pet.is_sleeping ? '叫醒' : '哄睡';
  if (sleepBtnSub) {
    sleepBtnSub.textContent = pet.is_sleeping ? '// WAKE' : '// SLEEP';
  }
}

function renderBichonVisuals(pet) {
  // 1. 情绪、清洁灰尘与基础姿态更新
  const isSleeping = Boolean(pet.is_sleeping);
  const isLowMood = !isSleeping && (pet.hunger < 30 || pet.happiness < 30 || pet.cleanliness < 30);

  bichonCharacter.classList.toggle('is-sleeping', isSleeping);
  bichonCharacter.classList.toggle('is-sad', isLowMood);
  dirtSpots.style.display = pet.cleanliness < 45 ? '' : 'none';

  if (isSleeping) {
    centerActor();
  }
  if (!isPlayingAction) {
    updateBasePose();
  }

  // 2. 小窝软垫图层切换
  const equippedBed = (pet.equipped_items && pet.equipped_items.bed) || 'cream_round';
  ['cream_round', 'sakura_cushion', 'star_rug'].forEach(bedId => {
    const el = document.getElementById(`bed_${bedId}`);
    if (el) el.style.display = (bedId === equippedBed) ? '' : 'none';
  });

  // 3. 身上饰品图层切换
  const equippedAcc = (pet.equipped_items && pet.equipped_items.accessory) || 'orange_harness';
  [
    'orange_harness',
    'strawberry_clip',
    'plaid_scarf',
    'flower_wreath',
    'cool_sunglasses',
    'gold_crown'
  ].forEach(accId => {
    const el = document.getElementById(`acc_${accId}`);
    if (el) el.style.display = (accId === equippedAcc) ? '' : 'none';
  });
}

function renderFeedOptions() {
  if (!currentCatalog || !currentPet) return;
  feedOptionsGrid.innerHTML = '';

  currentCatalog.foods.forEach(food => {
    const count = food.free ? '∞' : Number((currentPet.inventory && currentPet.inventory[food.id]) || 0);
    const isEmpty = !food.free && count <= 0;

    const btn = document.createElement('button');
    btn.className = `feed-option-btn ${isEmpty ? 'empty' : ''}`;
    btn.innerHTML = `
      <span class="feed-opt-icon">${food.icon}</span>
      <span class="feed-opt-name">${escapeHtml(food.name)}</span>
      <span class="feed-opt-qty">${food.free ? '免费管饱' : `剩 ${count} 份`}</span>
    `;

    btn.addEventListener('click', () => {
      if (isEmpty) {
        // 跳转到商店买零食页签
        feedDrawer.style.display = 'none';
        document.getElementById('tabBtnShop').click();
        activeShopCat = 'foods';
        subTabBtns.forEach(b => b.classList.toggle('active', b.getAttribute('data-cat') === 'foods'));
        renderShop();
        showToast(`${food.name}吃光啦，可以在右边小商店购买哦~`);
        return;
      }
      lastFedIcon = food.icon || '🍪';
      feedDrawer.style.display = 'none';
      socket.emit('pet_action', { action: 'feed', payload: { foodId: food.id } });
    });

    feedOptionsGrid.appendChild(btn);
  });
}

function renderShop() {
  if (!currentCatalog || !currentPet) return;
  shopItemsGrid.innerHTML = '';

  const list = currentCatalog[activeShopCat] || [];
  const owned = currentPet.owned_items || [];
  const equipped = currentPet.equipped_items || {};

  list.forEach(item => {
    if (item.free) return; // 免费狗粮无需进商店购买

    const isFood = activeShopCat === 'foods';
    const isOwned = !isFood && owned.includes(item.id);
    const isEquipped = !isFood && (equipped.accessory === item.id || equipped.bed === item.id);
    const invCount = isFood ? Number((currentPet.inventory && currentPet.inventory[item.id]) || 0) : 0;

    const card = document.createElement('div');
    card.className = `shop-item-card ${isEquipped ? 'equipped' : ''}`;

    let btnClass = '';
    let btnLabel = `购买 · ${item.price} 🦴`;
    if (isEquipped) {
      btnClass = 'equipped';
      btnLabel = '✓ 正在使用';
    } else if (isOwned) {
      btnClass = 'equip';
      btnLabel = '换上这件 ✨';
    }

    card.innerHTML = `
      <div>
        <div class="shop-item-head">
          <span class="shop-item-icon">${item.icon}</span>
          <span class="shop-item-name">${escapeHtml(item.name)}</span>
        </div>
        <div class="shop-item-desc">
          ${escapeHtml(item.desc)}${isFood ? `（背包现有 ${invCount}）` : ''}
        </div>
      </div>
      <button class="shop-item-btn ${btnClass}">${btnLabel}</button>
    `;

    const actionBtn = card.querySelector('.shop-item-btn');
    actionBtn.addEventListener('click', () => {
      if (isEquipped) return;
      if (isOwned) {
        socket.emit('pet_action', { action: 'equip_item', payload: { itemId: item.id } });
      } else {
        socket.emit('pet_action', { action: 'buy_item', payload: { itemId: item.id } });
      }
    });

    shopItemsGrid.appendChild(card);
  });
}

function renderLogs(logs) {
  logsList.innerHTML = '';
  if (!logs || logs.length === 0) {
    logsList.innerHTML = '<li class="log-empty">还没有照顾记录，快喂喂它或留张纸条吧~ 🐾</li>';
    return;
  }

  logs.forEach(log => {
    const li = document.createElement('li');
    const typeClass = log.action_type === 'note'
      ? 'log-note'
      : (log.action_type === 'reward' ? 'log-reward' : '');
    li.className = `log-item ${typeClass}`;

    li.innerHTML = `
      <span class="log-avatar">${escapeHtml(log.actor_avatar || '🐱')}</span>
      <div class="log-body">
        <div class="log-meta">
          <span class="log-actor">${escapeHtml(log.actor_name || '主人')}</span>
          <span class="log-time">${formatLogTime(log.created_at)}</span>
        </div>
        <div class="log-msg">${escapeHtml(log.message || '')}</div>
      </div>
    `;
    logsList.appendChild(li);
  });
}

function renderOnlinePresence(onlineUsers) {
  const others = onlineUsers.filter(u => u.name !== playerName);
  if (others.length > 0) {
    presenceDot.classList.add('duo');
    const partner = others[0];
    presenceText.textContent = `${partner.avatar || '💕'} ${partner.name} 正在一起陪伴它`;
  } else {
    presenceDot.classList.remove('duo');
    if (currentPet && currentPet.name === '小团子') {
      presenceText.textContent = '点左上角小笔 ✎ 给它起名字吧';
    } else {
      presenceText.textContent = '正在单人陪伴中';
    }
  }
}

// ==================== 多姿态切换、物理动效与自主生命循环 ====================
const ANIM_CLASSES = ['anim-pat', 'anim-eat', 'anim-bath', 'anim-play-chase', 'anim-walk', 'anim-tilt'];

const POSE_SRCS = {
  idle: '/images/pet/pet_idle.png',
  pat: '/images/pet/pet_pat.png',
  play: '/images/pet/pet_play.png',
  eat: '/images/pet/pet_eat.png',
  bath: '/images/pet/pet_bath.png',
  sleep: '/images/pet/pet_sleep.png',
  sad: '/images/pet/pet_sad.png',
  walk: '/images/pet/pet_walk.png'
};
const preloadedSprites = [];

function preloadPetSprites() {
  Object.values(POSE_SRCS).forEach(src => {
    const img = new Image();
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
    preloadedSprites.push(img);
  });
}

function setPetPose(poseName) {
  const nextPose = POSE_SRCS[poseName] ? poseName : 'idle';
  bichonCharacter.setAttribute('data-current-pose', nextPose);
  if (petMainSprite) {
    const targetSrc = POSE_SRCS[nextPose];
    if (!petMainSprite.src.endsWith(targetSrc)) {
      petMainSprite.src = targetSrc;
    }
  }
}

function centerActor() {
  currentPetX = 0;
  bichonCharacter.style.setProperty('--pet-x', '0px');
  bichonCharacter.style.setProperty('--pet-flip', '1');
}

function applyPropsMode(modeClass) {
  if (!petPropsLayer) return;
  petPropsLayer.classList.remove('mode-play', 'mode-eat', 'mode-bath', 'mode-sleep');
  if (modeClass) {
    void petPropsLayer.offsetWidth;
    petPropsLayer.classList.add(modeClass);
  }
}

function updateBasePose() {
  if (!currentPet) {
    setPetPose('idle');
    applyPropsMode('');
    return;
  }
  const isSleeping = Boolean(currentPet.is_sleeping);
  const isLowMood = !isSleeping && (
    currentPet.hunger < 30 ||
    currentPet.happiness < 30 ||
    currentPet.cleanliness < 30
  );
  if (isSleeping) {
    setPetPose('sleep');
    applyPropsMode('mode-sleep');
  } else if (isLowMood) {
    setPetPose('sad');
    applyPropsMode('');
  } else {
    setPetPose('idle');
    applyPropsMode('');
  }
}

function playTemporaryAction(poseName, animClass, durationMs, propOpt) {
  if (activeActionTimer) clearTimeout(activeActionTimer);
  if (walkSettleTimer) clearTimeout(walkSettleTimer);
  isPlayingAction = true;

  // 执行吃东西、洗澡、撒娇、追球时优雅回到中央舞台
  centerActor();

  bichonCharacter.classList.remove(...ANIM_CLASSES);
  void bichonCharacter.offsetWidth;
  if (animClass) bichonCharacter.classList.add(animClass);
  setPetPose(poseName);

  if (propOpt && propOpt.foodIcon && propFoodDrop) {
    propFoodDrop.textContent = propOpt.foodIcon;
  }
  applyPropsMode(propOpt && propOpt.mode ? propOpt.mode : '');

  activeActionTimer = setTimeout(() => {
    isPlayingAction = false;
    bichonCharacter.classList.remove(...ANIM_CLASSES);
    updateBasePose();
  }, durationMs || 2600);
}

function startAutonomousBehavior() {
  setInterval(() => {
    if (!currentPet || currentPet.is_sleeping || isPlayingAction || document.hidden) return;

    const roll = Math.random();
    if (roll < 0.48) {
      // 在小窝软垫范围内自然左右踱步
      const targetX = Math.round((Math.random() - 0.5) * 116); // -58px ~ +58px
      if (Math.abs(targetX - currentPetX) < 24) return;
      const facing = targetX < currentPetX ? -1 : 1;
      currentPetX = targetX;

      bichonCharacter.style.setProperty('--pet-flip', String(facing));
      bichonCharacter.style.setProperty('--pet-x', `${targetX}px`);
      bichonCharacter.classList.remove(...ANIM_CLASSES);
      void bichonCharacter.offsetWidth;
      bichonCharacter.classList.add('anim-walk');
      setPetPose('walk');

      if (walkSettleTimer) clearTimeout(walkSettleTimer);
      walkSettleTimer = setTimeout(() => {
        bichonCharacter.classList.remove('anim-walk');
        if (!isPlayingAction) {
          bichonCharacter.style.setProperty('--pet-flip', '1');
          updateBasePose();
        }
      }, 1520);
    } else if (roll < 0.78) {
      // 好奇歪歪小脑袋看主人
      bichonCharacter.classList.remove(...ANIM_CLASSES);
      void bichonCharacter.offsetWidth;
      bichonCharacter.classList.add('anim-tilt');
      setTimeout(() => bichonCharacter.classList.remove('anim-tilt'), 1700);
    } else if (currentPet.happiness >= 60) {
      // 心情好时偶尔朝你甜甜笑一下
      setPetPose('pat');
      bichonCharacter.classList.remove(...ANIM_CLASSES);
      void bichonCharacter.offsetWidth;
      bichonCharacter.classList.add('anim-pat');
      setTimeout(() => {
        bichonCharacter.classList.remove('anim-pat');
        if (!isPlayingAction) updateBasePose();
      }, 1500);
    }
  }, 8500);
}

function spawnParticles(emojis, count = 6) {
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const p = document.createElement('span');
      p.className = 'float-particle';
      p.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      const leftPct = 28 + Math.random() * 44;
      const topPct = 36 + Math.random() * 30;
      p.style.left = `${leftPct}%`;
      p.style.top = `${topPct}%`;
      particlesLayer.appendChild(p);
      setTimeout(() => p.remove(), 1650);
    }, i * 90);
  }
}

function setSpeechBubble(text) {
  speechBubble.textContent = text;
  if (speechTimer) clearTimeout(speechTimer);
  speechTimer = setTimeout(() => {
    if (!currentPet) return;
    if (currentPet.is_sleeping) {
      speechBubble.textContent = '呼噜呼噜... 正在做香甜的美梦 💤';
    } else if (currentPet.hunger < 30) {
      speechBubble.textContent = '肚子咕噜咕噜叫啦，想要好吃的~ 🥺';
    } else if (currentPet.cleanliness < 30) {
      speechBubble.textContent = '有点脏兮兮啦，想洗香香泡泡澡 🫧';
    } else {
      speechBubble.textContent = `今天也要开心呀，有你们陪着 ${currentPet.name} 超幸福 🐾`;
    }
  }, 4500);
}

function formatLogTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${mo}-${da} ${hh}:${mm}`;
}

function showToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'pet-toast';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2600);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"'`=/]/g, (s) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '/': '&#x2F;',
    '`': '&#x60;',
    '=': '&#x3D;'
  }[s]));
}
