// 首页大厅逻辑

document.addEventListener('DOMContentLoaded', () => {
  // 1. 兼容老链接：如果 URL 中包含 room 参数，直接自动重定向至对局页面
  const urlParams = new URLSearchParams(window.location.search);
  const directRoom = urlParams.get('room');
  if (directRoom) {
    window.location.replace(`/game.html?room=${encodeURIComponent(directRoom)}`);
    return;
  }

  // 2. 个人头像与昵称修改
  initProfileModal();

  // 3. 房间跳转逻辑
  initRoomNavigation();

  // 4. 筹备中卡片弹窗
  initUpcomingCards();

  // 5. 大厅云端共享画册弹窗
  initGalleryModal();

  // 6. 随机情侣每日甜甜寄语
  initDailyQuote();
});

// 修改全局个人头像与昵称
function initProfileModal() {
  const openProfileBtn = document.getElementById('openProfileBtn');
  const profileBtnAvatar = document.getElementById('profileBtnAvatar');
  const profileBtnName = document.getElementById('profileBtnName');
  const profileModal = document.getElementById('profileModal');
  const profileAvatarGrid = document.getElementById('profileAvatarGrid');
  const profileNameInput = document.getElementById('profileNameInput');
  const cancelProfileBtn = document.getElementById('cancelProfileBtn');
  const saveProfileBtn = document.getElementById('saveProfileBtn');

  if (!openProfileBtn || !profileModal) return;

  let currentAvatar = localStorage.getItem('couple_player_avatar') || '🐱';

  function refreshHeaderBadge() {
    const savedName = localStorage.getItem('couple_player_name') || '';
    const savedAvatar = localStorage.getItem('couple_player_avatar') || '🐱';
    currentAvatar = savedAvatar;
    if (profileBtnAvatar) profileBtnAvatar.textContent = savedAvatar;
    if (profileBtnName) profileBtnName.textContent = savedName || '改昵称';
  }
  refreshHeaderBadge();

  const avatarButtons = profileAvatarGrid ? profileAvatarGrid.querySelectorAll('.avatar-option') : [];
  function syncAvatarActive() {
    avatarButtons.forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-avatar') === currentAvatar);
    });
  }

  avatarButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      currentAvatar = btn.getAttribute('data-avatar') || '🐱';
      syncAvatarActive();
    });
  });

  openProfileBtn.addEventListener('click', () => {
    currentAvatar = localStorage.getItem('couple_player_avatar') || '🐱';
    profileNameInput.value = localStorage.getItem('couple_player_name') || '';
    syncAvatarActive();
    profileModal.style.display = 'flex';
    setTimeout(() => profileNameInput.focus(), 100);
  });

  cancelProfileBtn.addEventListener('click', () => {
    profileModal.style.display = 'none';
  });

  saveProfileBtn.addEventListener('click', () => {
    const nameVal = profileNameInput.value.trim();
    if (!nameVal) {
      alert('请输入你的昵称哦~');
      return;
    }
    localStorage.setItem('couple_player_name', nameVal);
    localStorage.setItem('couple_player_avatar', currentAvatar);
    refreshHeaderBadge();
    profileModal.style.display = 'none';
    showHomeToast(`✨ 已更新资料为 ${currentAvatar} ${nameVal}`);
  });

  profileNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveProfileBtn.click();
  });

  profileModal.addEventListener('click', (e) => {
    if (e.target === profileModal) profileModal.style.display = 'none';
  });
}

// 房间快捷进入与自定义
function initRoomNavigation() {
  const quickEnterBtn = document.getElementById('quickEnterBtn');
  const customRoomBtn = document.getElementById('customRoomBtn');
  const quickGomokuBtn = document.getElementById('quickGomokuBtn');
  const customGomokuBtn = document.getElementById('customGomokuBtn');
  const quickPetBtn = document.getElementById('quickPetBtn');
  const customPetBtn = document.getElementById('customPetBtn');
  const quickDdzBtn = document.getElementById('quickDdzBtn');
  const customDdzBtn = document.getElementById('customDdzBtn');

  const roomModal = document.getElementById('roomModal');
  const roomInput = document.getElementById('roomInput');
  const enterRoomConfirmBtn = document.getElementById('enterRoomConfirmBtn');
  const cancelRoomBtn = document.getElementById('cancelRoomBtn');

  let activeGameTarget = 'game'; // 'game' | 'gomoku' | 'pet' | 'doudizhu'

  // 你画我猜
  if (quickEnterBtn) {
    quickEnterBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/game.html?room=sweet520';
    });
  }

  if (customRoomBtn) {
    customRoomBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeGameTarget = 'game';
      roomInput.value = '';
      roomModal.style.display = 'flex';
      setTimeout(() => roomInput.focus(), 150);
    });
  }

  // 五子棋
  if (quickGomokuBtn) {
    quickGomokuBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/gomoku.html?room=sweet520';
    });
  }

  if (customGomokuBtn) {
    customGomokuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeGameTarget = 'gomoku';
      roomInput.value = '';
      roomModal.style.display = 'flex';
      setTimeout(() => roomInput.focus(), 150);
    });
  }

  // 电子宠物 · 小比熊小窝
  if (quickPetBtn) {
    quickPetBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/pet.html?room=sweet520';
    });
  }

  if (customPetBtn) {
    customPetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeGameTarget = 'pet';
      roomInput.value = '';
      roomModal.style.display = 'flex';
      setTimeout(() => roomInput.focus(), 150);
    });
  }

  // 欢乐斗地主
  if (quickDdzBtn) {
    quickDdzBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/doudizhu.html?room=sweet520';
    });
  }

  if (customDdzBtn) {
    customDdzBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      activeGameTarget = 'doudizhu';
      roomInput.value = '';
      roomModal.style.display = 'flex';
      setTimeout(() => roomInput.focus(), 150);
    });
  }

  // 私人放映厅（SyncTV 80 端口，适配域名或 IP 访问）
  const openCinemaBtn = document.getElementById('openCinemaBtn');
  const cinemaGuideBtn = document.getElementById('cinemaGuideBtn');
  const cinemaGuideModal = document.getElementById('cinemaGuideModal');
  const closeCinemaGuideBtn = document.getElementById('closeCinemaGuideBtn');
  const goCinemaFromGuideBtn = document.getElementById('goCinemaFromGuideBtn');

  const navigateToCinema = () => {
    const host = window.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    const targetUrl = isLocal
      ? 'http://43.142.177.96'
      : `${window.location.protocol}//${host}`;
    window.location.href = targetUrl;
  };

  if (openCinemaBtn) {
    openCinemaBtn.addEventListener('click', (e) => {
      e.preventDefault();
      navigateToCinema();
    });
  }

  if (cinemaGuideBtn && cinemaGuideModal) {
    cinemaGuideBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      cinemaGuideModal.style.display = 'flex';
    });
  }

  if (closeCinemaGuideBtn && cinemaGuideModal) {
    closeCinemaGuideBtn.addEventListener('click', () => {
      cinemaGuideModal.style.display = 'none';
    });
  }

  if (goCinemaFromGuideBtn) {
    goCinemaFromGuideBtn.addEventListener('click', () => {
      navigateToCinema();
    });
  }

  if (cinemaGuideModal) {
    cinemaGuideModal.addEventListener('click', (e) => {
      if (e.target === cinemaGuideModal) cinemaGuideModal.style.display = 'none';
    });
  }

  if (roomModal) {
    cancelRoomBtn.addEventListener('click', () => {
      roomModal.style.display = 'none';
    });

    enterRoomConfirmBtn.addEventListener('click', () => {
      const room = roomInput.value.trim();
      if (!room) {
        alert('请输入房间名哦~');
        return;
      }
      let targetPage = '/game.html';
      if (activeGameTarget === 'gomoku') targetPage = '/gomoku.html';
      if (activeGameTarget === 'pet') targetPage = '/pet.html';
      if (activeGameTarget === 'doudizhu') targetPage = '/doudizhu.html';
      window.location.href = `${targetPage}?room=${encodeURIComponent(room)}`;
    });

    roomInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') enterRoomConfirmBtn.click();
    });

    roomModal.addEventListener('click', (e) => {
      if (e.target === roomModal) roomModal.style.display = 'none';
    });
  }
}

// 规划中模块温馨提示
function initUpcomingCards() {
  const upcomingCards = document.querySelectorAll('.card-upcoming-trigger');
  const upcomingModal = document.getElementById('upcomingModal');
  const upcomingModalTitle = document.getElementById('upcomingModalTitle');
  const upcomingModalDesc = document.getElementById('upcomingModalDesc');
  const closeUpcomingBtn = document.getElementById('closeUpcomingBtn');

  upcomingCards.forEach(card => {
    card.addEventListener('click', (e) => {
      e.preventDefault();
      const title = card.getAttribute('data-feature') || '心动功能';
      const desc = card.getAttribute('data-desc') || '正在精心烘焙中，马上与你们见面 💕';
      if (upcomingModalTitle) upcomingModalTitle.textContent = title;
      if (upcomingModalDesc) upcomingModalDesc.textContent = desc;
      if (upcomingModal) upcomingModal.style.display = 'flex';
    });
  });

  if (closeUpcomingBtn && upcomingModal) {
    closeUpcomingBtn.addEventListener('click', () => {
      upcomingModal.style.display = 'none';
    });
    upcomingModal.addEventListener('click', (e) => {
      if (e.target === upcomingModal) upcomingModal.style.display = 'none';
    });
  }
}

// 大厅云端共享画册预览（优先读取 Supabase 云端画册，兼容老本地缓存）
function initGalleryModal() {
  const openLobbyGalleryBtn = document.getElementById('openLobbyGalleryBtn');
  const lobbyGalleryModal = document.getElementById('lobbyGalleryModal');
  const closeLobbyGalleryBtn = document.getElementById('closeLobbyGalleryBtn');
  const lobbyGalleryGrid = document.getElementById('lobbyGalleryGrid');
  const emptyGalleryTip = document.getElementById('emptyGalleryTip');

  const lobbyPreviewModal = document.getElementById('lobbyPreviewModal');
  const closeLobbyPreviewBtn = document.getElementById('closeLobbyPreviewBtn');
  const deleteLobbyPhotoBtn = document.getElementById('deleteLobbyPhotoBtn');
  const lobbyPreviewImg = document.getElementById('lobbyPreviewImg');
  const lobbyPreviewTitle = document.getElementById('lobbyPreviewTitle');

  if (!openLobbyGalleryBtn || !lobbyGalleryModal) return;

  let currentPreviewItem = null;

  openLobbyGalleryBtn.addEventListener('click', () => {
    loadLobbyGallery();
    lobbyGalleryModal.style.display = 'flex';
  });

  closeLobbyGalleryBtn.addEventListener('click', () => {
    lobbyGalleryModal.style.display = 'none';
  });

  lobbyGalleryModal.addEventListener('click', (e) => {
    if (e.target === lobbyGalleryModal) lobbyGalleryModal.style.display = 'none';
  });

  if (closeLobbyPreviewBtn && lobbyPreviewModal) {
    closeLobbyPreviewBtn.addEventListener('click', () => {
      lobbyPreviewModal.style.display = 'none';
    });
    lobbyPreviewModal.addEventListener('click', (e) => {
      if (e.target === lobbyPreviewModal) lobbyPreviewModal.style.display = 'none';
    });
  }

  if (deleteLobbyPhotoBtn) {
    deleteLobbyPhotoBtn.addEventListener('click', async () => {
      if (!currentPreviewItem) return;
      if (!confirm('确定从共享画册中删除这幅画作吗？')) return;

      if (currentPreviewItem.source === 'cloud' && currentPreviewItem.id) {
        try {
          await fetch(`/api/gallery/${encodeURIComponent(currentPreviewItem.id)}?room=sweet520`, {
            method: 'DELETE'
          });
        } catch (err) {}
      } else if (typeof currentPreviewItem.localIndex === 'number') {
        try {
          const localList = JSON.parse(localStorage.getItem('couple_draw_gallery') || '[]');
          localList.splice(currentPreviewItem.localIndex, 1);
          localStorage.setItem('couple_draw_gallery', JSON.stringify(localList));
        } catch (e) {}
      }

      lobbyPreviewModal.style.display = 'none';
      showHomeToast('🗑️ 已删除该幅画作');
      loadLobbyGallery();
    });
  }

  async function loadLobbyGallery() {
    lobbyGalleryGrid.innerHTML = '<div style="grid-column:1/-1; color:#9CA3AF; padding:18px 0; font-size:13px;">正在打开共享画册...</div>';
    if (emptyGalleryTip) emptyGalleryTip.style.display = 'none';

    let cloudItems = [];
    try {
      const resp = await fetch('/api/gallery?room=sweet520');
      const data = await resp.json();
      if (data && data.ok && Array.isArray(data.items)) {
        cloudItems = data.items.map(it => ({ ...it, source: 'cloud' }));
      }
    } catch (e) {}

    let localItems = [];
    try {
      const rawLocal = JSON.parse(localStorage.getItem('couple_draw_gallery') || '[]');
      localItems = rawLocal.map((it, idx) => ({ ...it, source: 'local', localIndex: idx }));
    } catch (e) {}

    // 合并云端 + 本地未上云旧画作（按前80字符+词去重）
    const seenKeys = new Set(cloudItems.map(it => `${it.word}::${(it.img || '').slice(0, 80)}`));
    const merged = [...cloudItems];
    for (const loc of localItems) {
      const key = `${loc.word}::${(loc.img || '').slice(0, 80)}`;
      if (loc.img && !seenKeys.has(key)) {
        seenKeys.add(key);
        merged.push(loc);
      }
    }

    lobbyGalleryGrid.innerHTML = '';
    if (merged.length === 0) {
      if (emptyGalleryTip) emptyGalleryTip.style.display = 'block';
      return;
    }

    merged.forEach(item => {
      const card = document.createElement('div');
      card.className = 'polaroid-card';
      card.innerHTML = `
        <img src="${item.img}" alt="${escapeHtml(item.word)}">
        <div class="word-title">《${escapeHtml(item.word)}》</div>
        <div style="font-size:10px; color:#9CA3AF; margin-top:2px;">${escapeHtml(item.date || '')}</div>
      `;
      card.addEventListener('click', () => {
        currentPreviewItem = item;
        if (lobbyPreviewImg) lobbyPreviewImg.src = item.img;
        if (lobbyPreviewTitle) lobbyPreviewTitle.textContent = `《${item.word}》`;
        if (lobbyPreviewModal) lobbyPreviewModal.style.display = 'flex';
      });
      lobbyGalleryGrid.appendChild(card);
    });
  }
}

function showHomeToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'home-toast';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2400);
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"'`=/]/g, (s) => ({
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

// 随机每日温馨情话
function initDailyQuote() {
  const quoteText = document.getElementById('quoteText');
  if (!quoteText) return;

  const quotes = [
    "每一次下笔，都是属于我们两人的心有灵犀 🐾",
    "今天也超级超级喜欢你呀 💕",
    "世界很大，但这里只有我们两个人 ✨",
    "和你在一起的每一天，都闪闪发光 🌸",
    "所有的浪漫与温柔，都只想留给你 💌"
  ];
  const randomPick = quotes[Math.floor(Math.random() * quotes.length)];
  quoteText.textContent = randomPick;
}
