const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// ==================== 商品目录与成长配置 ====================
const FOODS = {
  kibble: {
    id: 'kibble',
    name: '日常狗粮',
    desc: '管饱基础粮，免费无限量供应',
    icon: '🥣',
    price: 0,
    free: true,
    hunger: 20,
    happiness: 3,
    exp: 3
  },
  biscuit: {
    id: 'biscuit',
    name: '奶香小饼干',
    desc: '酥脆奶香，开心加倍',
    icon: '🍪',
    price: 15,
    free: false,
    hunger: 30,
    happiness: 10,
    exp: 8
  },
  salmon: {
    id: 'salmon',
    name: '三文鱼冻干',
    desc: '营养美毛，大口炫肉',
    icon: '🐟',
    price: 30,
    free: false,
    hunger: 45,
    happiness: 18,
    exp: 15
  },
  cake: {
    id: 'cake',
    name: '草莓小蛋糕',
    desc: '甜蜜加满心情与亲密度',
    icon: '🍰',
    price: 50,
    free: false,
    hunger: 35,
    happiness: 35,
    exp: 25
  }
};

const ACCESSORIES = {
  orange_harness: {
    id: 'orange_harness',
    name: '招牌橘色背带',
    desc: '照片同款元气背带',
    icon: '🧡',
    price: 0,
    slot: 'accessory'
  },
  strawberry_clip: {
    id: 'strawberry_clip',
    name: '草莓发夹',
    desc: '甜系头顶小草莓发夹',
    icon: '🍓',
    price: 60,
    slot: 'accessory'
  },
  plaid_scarf: {
    id: 'plaid_scarf',
    name: '暖绒格子围巾',
    desc: '温柔针织保暖小围巾',
    icon: '🧣',
    price: 90,
    slot: 'accessory'
  },
  flower_wreath: {
    id: 'flower_wreath',
    name: '春日小花环',
    desc: '清新雏菊环绕头顶',
    icon: '🌸',
    price: 120,
    slot: 'accessory'
  },
  cool_sunglasses: {
    id: 'cool_sunglasses',
    name: '酷酷小墨镜',
    desc: '外出散步最靓的仔',
    icon: '🕶️',
    price: 150,
    slot: 'accessory'
  },
  gold_crown: {
    id: 'gold_crown',
    name: '小金皇冠',
    desc: '默契满级小甜心王冠',
    icon: '👑',
    price: 260,
    slot: 'accessory'
  }
};

const BEDS = {
  cream_round: {
    id: 'cream_round',
    name: '奶油亚麻软垫',
    desc: '松软舒适窗边原木垫',
    icon: '🛏️',
    price: 0,
    slot: 'bed'
  },
  sakura_cushion: {
    id: 'sakura_cushion',
    name: '樱花花瓣窝',
    desc: '粉嫩花瓣包裹睡眠区',
    icon: '🌺',
    price: 100,
    slot: 'bed'
  },
  star_rug: {
    id: 'star_rug',
    name: '星光云朵毯',
    desc: '软绵云朵与点点星光',
    icon: '☁️',
    price: 160,
    slot: 'bed'
  }
};

const CATALOG = {
  foods: Object.values(FOODS),
  accessories: Object.values(ACCESSORIES),
  beds: Object.values(BEDS)
};

// 前 9 级经验阈值（对应 Lv.1 ~ Lv.9 起步门槛），10 级起每级 +250 XP
const LEVEL_THRESHOLDS = [0, 50, 120, 220, 350, 500, 680, 880, 1100];

/**
 * 根据总经验值计算当前等级、成长阶段称号及当前级别进度
 * @param {number} exp
 */
function computeLevelInfo(exp) {
  const safeExp = Math.max(0, Math.floor(Number(exp) || 0));
  let level = 1;
  let currentLevelStart = 0;
  let nextLevelStart = LEVEL_THRESHOLDS[1];

  for (let i = 1; i < LEVEL_THRESHOLDS.length; i++) {
    if (safeExp >= LEVEL_THRESHOLDS[i]) {
      level = i + 1;
      currentLevelStart = LEVEL_THRESHOLDS[i];
      nextLevelStart = i + 1 < LEVEL_THRESHOLDS.length
        ? LEVEL_THRESHOLDS[i + 1]
        : LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1] + 250;
    } else {
      nextLevelStart = LEVEL_THRESHOLDS[i];
      break;
    }
  }

  // 处理 Lv.9 以上每级 +250 XP 的高阶成长
  if (safeExp >= LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1]) {
    const baseMax = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
    const extraLevels = Math.floor((safeExp - baseMax) / 250);
    level = LEVEL_THRESHOLDS.length + extraLevels;
    currentLevelStart = baseMax + extraLevels * 250;
    nextLevelStart = currentLevelStart + 250;
  }

  let stageTitle = '奶团期';
  if (level >= 10) {
    stageTitle = '默契满分级';
  } else if (level >= 6) {
    stageTitle = '黏人贴贴期';
  } else if (level >= 3) {
    stageTitle = '活力幼犬期';
  }

  const span = Math.max(1, nextLevelStart - currentLevelStart);
  const progressPct = Math.min(100, Math.max(0, Math.round(((safeExp - currentLevelStart) / span) * 100)));

  return {
    level,
    stageTitle,
    currentLevelExp: safeExp - currentLevelStart,
    nextLevelExp: span,
    progressPct
  };
}

// ==================== Supabase 与本地硬盘持久化初始化 ====================
const storageModeEnv = (process.env.STORAGE_MODE || '').trim().toLowerCase();
const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseKey = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const useSupabase = storageModeEnv !== 'file' && Boolean(supabaseUrl && supabaseKey);
const dataFilePath = (process.env.DATA_FILE || '').trim() || path.join(__dirname, 'data', 'store.json');

// 本地内存缓存（当启用本地硬盘存档时与 store.json 双向同步）
const memoryPets = new Map();
const memoryLogs = new Map();
const memoryGallery = new Map();
let memoryLogSeq = 1;
let persistQueue = Promise.resolve();

function loadFileStore() {
  try {
    fs.mkdirSync(path.dirname(dataFilePath), { recursive: true });
    if (fs.existsSync(dataFilePath)) {
      const raw = fs.readFileSync(dataFilePath, 'utf8');
      if (raw && raw.trim()) {
        const parsed = JSON.parse(raw);
        let maxId = 0;

        if (parsed && parsed.pets && typeof parsed.pets === 'object') {
          for (const [roomId, row] of Object.entries(parsed.pets)) {
            if (row && typeof row === 'object') {
              memoryPets.set(roomId, row);
            }
          }
        }
        if (parsed && parsed.logs && typeof parsed.logs === 'object') {
          for (const [roomId, list] of Object.entries(parsed.logs)) {
            if (Array.isArray(list)) {
              memoryLogs.set(roomId, list);
              for (const item of list) {
                const n = Number(item && item.id);
                if (Number.isFinite(n) && n > maxId) maxId = n;
              }
            }
          }
        }
        if (parsed && parsed.gallery && typeof parsed.gallery === 'object') {
          for (const [roomId, list] of Object.entries(parsed.gallery)) {
            if (Array.isArray(list)) {
              memoryGallery.set(roomId, list);
              for (const item of list) {
                const n = Number(item && item.id);
                if (Number.isFinite(n) && n > maxId) maxId = n;
              }
            }
          }
        }

        const parsedSeq = Number(parsed && parsed.seq);
        memoryLogSeq = Math.max(1, Number.isFinite(parsedSeq) ? parsedSeq : 1, maxId + 1);
      }
    }
  } catch (err) {
    console.error('❌ 读取本地存档失败，将备份损坏文件后重新初始化:', err.message);
    try {
      if (fs.existsSync(dataFilePath)) {
        fs.renameSync(dataFilePath, `${dataFilePath}.bak.${Date.now()}`);
      }
    } catch (_) {}
  }
  console.log(`💾 电子宠物与画册已启用本地硬盘永久存档: ${dataFilePath} (已加载 ${memoryPets.size} 个房间)`);
}

function persistFileStore() {
  if (useSupabase) return Promise.resolve();
  const runWrite = async () => {
    await fs.promises.mkdir(path.dirname(dataFilePath), { recursive: true });
    const snapshot = {
      version: 1,
      seq: memoryLogSeq,
      pets: Object.fromEntries(memoryPets),
      logs: Object.fromEntries(memoryLogs),
      gallery: Object.fromEntries(memoryGallery)
    };
    const tmpPath = `${dataFilePath}.tmp`;
    await fs.promises.writeFile(tmpPath, JSON.stringify(snapshot), 'utf8');
    await fs.promises.rename(tmpPath, dataFilePath);
  };
  const next = persistQueue.then(runWrite, runWrite);
  persistQueue = next.catch(() => {});
  return next;
}

let supabase = null;
if (useSupabase) {
  supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
  console.log('☁️ 电子宠物已启用 Supabase 云端永久存档');
} else {
  loadFileStore();
}

// 按 roomId 进行轻量异步互斥锁，避免双人并发操作互相覆盖
const roomQueues = new Map();
function withRoomLock(roomId, taskFn) {
  const prev = roomQueues.get(roomId) || Promise.resolve();
  const next = prev.then(taskFn, taskFn);
  roomQueues.set(roomId, next.catch(() => {}));
  return next;
}

// 摸头防刷冷却记录（5秒内重复点只播动画，不刷经验日志）
const lastPatCooldown = new Map();

function clampStat(val, min = 0, max = 100) {
  return Math.min(max, Math.max(min, Math.round(Number(val) || 0)));
}

function getBeijingDateStr() {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const bj = new Date(utcMs + 8 * 3600000);
  const y = bj.getFullYear();
  const m = String(bj.getMonth() + 1).padStart(2, '0');
  const d = String(bj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createDefaultPetRow(roomId) {
  const nowIso = new Date().toISOString();
  return {
    room_id: roomId,
    name: '小团子',
    hunger: 80,
    happiness: 85,
    cleanliness: 90,
    energy: 90,
    exp: 0,
    level: 1,
    coins: 100,
    is_sleeping: false,
    equipped_items: { accessory: 'orange_harness', bed: 'cream_round' },
    owned_items: ['orange_harness', 'cream_round'],
    inventory: { biscuit: 3, salmon: 1 },
    daily_checkins: {},
    last_updated_at: nowIso,
    created_at: nowIso
  };
}

function normalizePetRow(row) {
  const base = createDefaultPetRow(row.room_id);
  const merged = {
    ...base,
    ...row,
    equipped_items: {
      ...base.equipped_items,
      ...(row.equipped_items && typeof row.equipped_items === 'object' ? row.equipped_items : {})
    },
    owned_items: Array.isArray(row.owned_items) ? row.owned_items : base.owned_items,
    inventory: row.inventory && typeof row.inventory === 'object' ? { ...row.inventory } : base.inventory,
    daily_checkins: row.daily_checkins && typeof row.daily_checkins === 'object' ? { ...row.daily_checkins } : {}
  };
  const levelInfo = computeLevelInfo(merged.exp);
  merged.level = levelInfo.level;
  merged.levelInfo = levelInfo;
  return merged;
}

/**
 * 离线时间戳数值衰减与休息恢复结算（永不死亡机制：各项最低降至 10）
 */
function applyTimeDecay(pet) {
  const lastMs = new Date(pet.last_updated_at).getTime();
  if (Number.isNaN(lastMs)) return { pet, changed: false };

  const elapsedHours = Math.max(0, (Date.now() - lastMs) / 3600000);
  if (elapsedHours < 0.02) {
    return { pet, changed: false };
  }

  const nextHunger = Math.max(10, Math.round(pet.hunger - elapsedHours * 4));
  const nextClean = Math.max(10, Math.round(pet.cleanliness - elapsedHours * 2.5));
  const moodRate = (nextHunger < 30 || nextClean < 30) ? 4 : 3;
  const nextHappy = Math.max(10, Math.round(pet.happiness - elapsedHours * moodRate));
  const energyGain = pet.is_sleeping ? 18 : 6;
  const nextEnergy = Math.min(100, Math.round(pet.energy + elapsedHours * energyGain));
  const nextSleeping = pet.is_sleeping && nextEnergy < 100;

  const updated = {
    ...pet,
    hunger: nextHunger,
    cleanliness: nextClean,
    happiness: nextHappy,
    energy: nextEnergy,
    is_sleeping: nextSleeping,
    last_updated_at: new Date().toISOString()
  };

  return { pet: updated, changed: true };
}

// ==================== 数据读写底层封装 ====================
async function dbFetchPet(roomId) {
  if (!useSupabase) {
    return memoryPets.get(roomId) || null;
  }
  const { data, error } = await supabase
    .from('pets')
    .select('*')
    .eq('room_id', roomId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function dbInsertPet(petRow) {
  if (!useSupabase) {
    memoryPets.set(petRow.room_id, { ...petRow });
    await persistFileStore();
    return memoryPets.get(petRow.room_id);
  }
  const { data, error } = await supabase
    .from('pets')
    .insert(petRow)
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function dbUpdatePet(roomId, patch) {
  const cleanPatch = { ...patch };
  delete cleanPatch.levelInfo;
  delete cleanPatch.room_id;
  delete cleanPatch.created_at;

  if (!useSupabase) {
    const existing = memoryPets.get(roomId) || createDefaultPetRow(roomId);
    const updated = { ...existing, ...cleanPatch };
    memoryPets.set(roomId, updated);
    await persistFileStore();
    return updated;
  }

  const { data, error } = await supabase
    .from('pets')
    .update(cleanPatch)
    .eq('room_id', roomId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

async function dbFetchLogs(roomId, limit = 25) {
  if (!useSupabase) {
    const list = memoryLogs.get(roomId) || [];
    return list.filter(item => item.action_type !== 'gallery_item').slice(0, limit);
  }
  const { data, error } = await supabase
    .from('pet_logs')
    .select('*')
    .eq('room_id', roomId)
    .neq('action_type', 'gallery_item')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

async function dbInsertLog(roomId, actorName, actorAvatar, actionType, message) {
  const entry = {
    room_id: roomId,
    actor_name: actorName || '神秘主人',
    actor_avatar: actorAvatar || '🐱',
    action_type: actionType,
    message,
    created_at: new Date().toISOString()
  };

  if (!useSupabase) {
    const list = memoryLogs.get(roomId) || [];
    const saved = { id: memoryLogSeq++, ...entry };
    list.unshift(saved);
    if (list.length > 50) list.length = 50;
    memoryLogs.set(roomId, list);
    await persistFileStore();
    return saved;
  }

  const { data, error } = await supabase
    .from('pet_logs')
    .insert({
      room_id: entry.room_id,
      actor_name: entry.actor_name,
      actor_avatar: entry.actor_avatar,
      action_type: entry.action_type,
      message: entry.message
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ==================== 对外业务接口 ====================

/**
 * 获取或创建指定房间的小比熊档案，自动结算离线时间衰减
 */
async function getOrCreatePet(roomId) {
  const safeRoom = (roomId || 'sweet520').trim() || 'sweet520';

  return withRoomLock(safeRoom, async () => {
    let rawPet = await dbFetchPet(safeRoom);
    let isNew = false;

    if (!rawPet) {
      isNew = true;
      const initialRow = createDefaultPetRow(safeRoom);
      rawPet = await dbInsertPet(initialRow);
      await dbInsertLog(
        safeRoom,
        '小比熊',
        '🐶',
        'reward',
        '摇着小尾巴来到新家啦！快点击顶部名字给它起个专属昵称吧~'
      );
    }

    let pet = normalizePetRow(rawPet);
    if (!isNew) {
      const decayed = applyTimeDecay(pet);
      if (decayed.changed) {
        const saved = await dbUpdatePet(safeRoom, decayed.pet);
        pet = normalizePetRow(saved);
      }
    }

    const logs = await dbFetchLogs(safeRoom, 25);
    return { pet, logs };
  });
}

/**
 * 查找商店物品
 */
function findCatalogItem(itemId) {
  return FOODS[itemId] || ACCESSORIES[itemId] || BEDS[itemId] || null;
}

/**
 * 处理电子宠物的所有互动行为、商店购买、改名、打卡与留纸条
 */
async function performAction(roomId, actorName, actorAvatar, action, payload = {}) {
  const safeRoom = (roomId || 'sweet520').trim() || 'sweet520';
  const safeActor = (actorName || '神秘主人').trim();
  const safeAvatar = actorAvatar || '🐱';

  return withRoomLock(safeRoom, async () => {
    let rawPet = await dbFetchPet(safeRoom);
    if (!rawPet) {
      rawPet = await dbInsertPet(createDefaultPetRow(safeRoom));
    }

    let pet = normalizePetRow(rawPet);
    const decayed = applyTimeDecay(pet);
    if (decayed.changed) {
      pet = normalizePetRow(decayed.pet);
    }

    const prevLevel = pet.level;
    let feedback = {
      ok: true,
      animation: action,
      message: '',
      leveledUp: false,
      newLevel: prevLevel,
      awardedCoins: 0
    };
    let shouldLog = false;
    let logType = action;
    let logMsg = '';
    let shouldSave = decayed.changed;

    switch (action) {
      case 'feed': {
        const foodId = payload.foodId || 'kibble';
        const food = FOODS[foodId];
        if (!food) {
          return { pet, logs: await dbFetchLogs(safeRoom, 25), feedback: { ok: false, message: '找不到这款零食哦~' } };
        }

        const nextInventory = { ...pet.inventory };
        if (!food.free) {
          const count = Number(nextInventory[foodId] || 0);
          if (count <= 0) {
            return {
              pet,
              logs: await dbFetchLogs(safeRoom, 25),
              feedback: { ok: false, message: `${food.name}吃光啦，快去小商店买一点吧~` }
            };
          }
          nextInventory[foodId] = count - 1;
        }

        pet.hunger = clampStat(pet.hunger + food.hunger);
        pet.happiness = clampStat(pet.happiness + food.happiness);
        pet.exp = pet.exp + food.exp;
        pet.is_sleeping = false;
        pet.inventory = nextInventory;
        pet.last_updated_at = new Date().toISOString();

        shouldSave = true;
        shouldLog = true;
        logType = 'feed';
        logMsg = `喂了「${food.name}」，饱食+${food.hunger} 亲密+${food.exp}`;
        feedback.animation = 'eat';
        feedback.message = `${safeActor} 喂了${food.name}，小比熊吃得超开心！`;
        break;
      }

      case 'pet': {
        const cooldownKey = `${safeRoom}:${safeActor}`;
        const lastPat = lastPatCooldown.get(cooldownKey) || 0;
        const nowMs = Date.now();

        if (nowMs - lastPat < 5000) {
          // 冷却期内只触发双端同步动画，不重复加数值和日志
          feedback.animation = 'pat';
          feedback.cooledDown = true;
          feedback.message = `${safeActor} 温柔地揉了揉小比熊的毛毛~`;
          break;
        }

        lastPatCooldown.set(cooldownKey, nowMs);
        pet.happiness = clampStat(pet.happiness + 8);
        pet.exp = pet.exp + 5;
        pet.last_updated_at = new Date().toISOString();

        shouldSave = true;
        shouldLog = true;
        logType = 'pet';
        logMsg = `摸了摸小比熊的头，心情+8 亲密+5`;
        feedback.animation = 'pat';
        feedback.message = `${safeActor} 摸摸小比熊，尾巴摇得像小螺旋桨！`;
        break;
      }

      case 'bath': {
        pet.cleanliness = 100;
        pet.happiness = clampStat(pet.happiness + 10);
        pet.exp = pet.exp + 8;
        pet.is_sleeping = false;
        pet.last_updated_at = new Date().toISOString();

        shouldSave = true;
        shouldLog = true;
        logType = 'bath';
        logMsg = `帮小比熊洗了个香香泡泡澡，清洁100% 亲密+8`;
        feedback.animation = 'bath';
        feedback.message = `${safeActor} 帮它洗了香香澡，变得像刚晒过的棉花糖！`;
        break;
      }

      case 'play': {
        if (pet.energy < 15) {
          return {
            pet,
            logs: await dbFetchLogs(safeRoom, 25),
            feedback: { ok: false, animation: 'sleepy', message: '小家伙困啦（活力不足15），先哄它睡会儿觉吧~' }
          };
        }

        pet.energy = clampStat(pet.energy - 15);
        pet.hunger = clampStat(pet.hunger - 8, 10, 100);
        pet.cleanliness = clampStat(pet.cleanliness - 6, 10, 100);
        pet.happiness = clampStat(pet.happiness + 18);
        pet.exp = pet.exp + 12;
        pet.is_sleeping = false;
        pet.last_updated_at = new Date().toISOString();

        shouldSave = true;
        shouldLog = true;
        logType = 'play';
        logMsg = `陪小比熊玩抛球游戏，心情+18 亲密+12`;
        feedback.animation = 'play';
        feedback.message = `${safeActor} 和它丢球球玩疯了，活力满满！`;
        break;
      }

      case 'toggle_sleep': {
        pet.is_sleeping = !pet.is_sleeping;
        pet.last_updated_at = new Date().toISOString();
        shouldSave = true;
        shouldLog = true;
        logType = 'sleep';
        logMsg = pet.is_sleeping ? `把小比熊哄进被窝睡觉啦 🌙` : `叫醒了小比熊伸个懒腰 ☀️`;
        feedback.animation = pet.is_sleeping ? 'sleep' : 'wake';
        feedback.message = pet.is_sleeping ? `${safeActor} 轻声哄睡了小比熊 💤` : `${safeActor} 叫醒了小比熊，精神抖擞！`;
        break;
      }

      case 'rename': {
        const newName = String(payload.name || '').trim();
        if (!newName || newName.length > 12) {
          return {
            pet,
            logs: await dbFetchLogs(safeRoom, 25),
            feedback: { ok: false, message: '名字需要 1~12 个字哦~' }
          };
        }
        const oldName = pet.name;
        pet.name = newName;
        pet.last_updated_at = new Date().toISOString();
        shouldSave = true;
        shouldLog = true;
        logType = 'rename';
        logMsg = `把小比熊的名字从「${oldName}」改成了「${newName}」✨`;
        feedback.animation = 'pat';
        feedback.message = `名字已更新为「${newName}」🐾`;
        break;
      }

      case 'buy_item': {
        const itemId = payload.itemId;
        const item = findCatalogItem(itemId);
        if (!item || item.free) {
          return { pet, logs: await dbFetchLogs(safeRoom, 25), feedback: { ok: false, message: '该商品不存在哦~' } };
        }

        if (pet.coins < item.price) {
          return {
            pet,
            logs: await dbFetchLogs(safeRoom, 25),
            feedback: { ok: false, message: `骨头币不够哦（需要 ${item.price} 🦴），去玩你画我猜或五子棋赚取吧！` }
          };
        }

        if (FOODS[itemId]) {
          pet.coins -= item.price;
          const nextInventory = { ...pet.inventory };
          nextInventory[itemId] = Number(nextInventory[itemId] || 0) + 1;
          pet.inventory = nextInventory;
          pet.last_updated_at = new Date().toISOString();

          shouldSave = true;
          shouldLog = true;
          logType = 'shop';
          logMsg = `在商店买了 1 份「${item.name}」(${item.price} 🦴)`;
          feedback.animation = 'shop';
          feedback.message = `购买成功！背包里多了一盒 ${item.name} ${item.icon}`;
        } else {
          // 饰品或小窝（买断制，直接自动穿上）
          if (pet.owned_items.includes(itemId)) {
            return {
              pet,
              logs: await dbFetchLogs(safeRoom, 25),
              feedback: { ok: false, message: `你们已经拥有「${item.name}」啦，可直接点击换装~` }
            };
          }

          pet.coins -= item.price;
          pet.owned_items = [...pet.owned_items, itemId];
          pet.equipped_items = {
            ...pet.equipped_items,
            [item.slot]: itemId
          };
          pet.exp += 15;
          pet.happiness = clampStat(pet.happiness + 12);
          pet.last_updated_at = new Date().toISOString();

          shouldSave = true;
          shouldLog = true;
          logType = 'shop';
          logMsg = `给它买了新装扮「${item.name}」并穿戴上啦 ✨`;
          feedback.animation = 'equip';
          feedback.message = `新装扮「${item.name}」太可爱啦！已自动穿上 ${item.icon}`;
        }
        break;
      }

      case 'equip_item': {
        const itemId = payload.itemId;
        const item = ACCESSORIES[itemId] || BEDS[itemId];
        if (!item) {
          return { pet, logs: await dbFetchLogs(safeRoom, 25), feedback: { ok: false, message: '装扮不存在~' } };
        }
        if (!pet.owned_items.includes(itemId)) {
          return { pet, logs: await dbFetchLogs(safeRoom, 25), feedback: { ok: false, message: '还没有解锁这件装扮哦~' } };
        }

        pet.equipped_items = {
          ...pet.equipped_items,
          [item.slot]: itemId
        };
        pet.last_updated_at = new Date().toISOString();

        shouldSave = true;
        shouldLog = true;
        logType = 'shop';
        logMsg = `给小比熊换上了「${item.name}」${item.icon}`;
        feedback.animation = 'equip';
        feedback.message = `已换上「${item.name}」${item.icon}`;
        break;
      }

      case 'leave_note': {
        const text = String(payload.message || '').trim();
        if (!text || text.length > 60) {
          return {
            pet,
            logs: await dbFetchLogs(safeRoom, 25),
            feedback: { ok: false, message: '纸条内容需要 1~60 个字哦~' }
          };
        }
        shouldLog = true;
        logType = 'note';
        logMsg = `留下纸条：“${text}”`;
        feedback.animation = 'note';
        feedback.message = `${safeActor} 贴了一张小纸条 💌`;
        break;
      }

      case 'daily_checkin': {
        const today = getBeijingDateStr();
        const checkins = { ...pet.daily_checkins };
        const todayList = Array.isArray(checkins[today]) ? [...checkins[today]] : [];

        if (todayList.includes(safeActor)) {
          feedback.awardedCoins = 0;
          feedback.message = '';
          break;
        }

        todayList.push(safeActor);
        // 只保留最近 7 天的打卡记录，防止 JSONB 膨胀
        const sortedKeys = Object.keys(checkins).sort().slice(-6);
        const pruned = {};
        for (const k of sortedKeys) {
          pruned[k] = checkins[k];
        }
        pruned[today] = todayList;
        pet.daily_checkins = pruned;

        let coinGain = 20;
        let bonusTip = `今日首次探望小比熊，获得 +20 🦴`;
        if (todayList.length === 2) {
          coinGain += 30;
          bonusTip = `今日两人都来探望它啦！触发双人同心奖，合计 +50 🦴`;
        }

        pet.coins += coinGain;
        pet.exp += 10;
        pet.last_updated_at = new Date().toISOString();

        shouldSave = true;
        shouldLog = true;
        logType = 'reward';
        logMsg = bonusTip;
        feedback.awardedCoins = coinGain;
        feedback.animation = 'reward';
        feedback.message = bonusTip;
        break;
      }

      default:
        return { pet, logs: await dbFetchLogs(safeRoom, 25), feedback: { ok: false, message: '未知互动指令' } };
    }

    const newLevelInfo = computeLevelInfo(pet.exp);
    pet.level = newLevelInfo.level;
    pet.levelInfo = newLevelInfo;

    if (newLevelInfo.level > prevLevel) {
      feedback.leveledUp = true;
      feedback.newLevel = newLevelInfo.level;
      // 升级额外发 30 骨头币小红包
      pet.coins += 30;
      shouldSave = true;
    }

    if (shouldSave) {
      const saved = await dbUpdatePet(safeRoom, pet);
      pet = normalizePetRow(saved);
    }

    if (shouldLog && logMsg) {
      await dbInsertLog(safeRoom, safeActor, safeAvatar, logType, logMsg);
    }

    if (feedback.leveledUp) {
      await dbInsertLog(
        safeRoom,
        pet.name,
        '🎉',
        'reward',
        `升到 Lv.${newLevelInfo.level}（${newLevelInfo.stageTitle}）啦！系统奖励 +30 🦴`
      );
    }

    const logs = await dbFetchLogs(safeRoom, 25);
    return { pet, logs, feedback };
  });
}

/**
 * 跨游戏联动发奖接口（供你画我猜猜中、五子棋完赛调用）
 */
async function rewardCoins(roomId, amount, actorName, actorAvatar, reason) {
  const safeRoom = (roomId || 'sweet520').trim() || 'sweet520';
  const safeAmount = Math.max(1, Math.floor(Number(amount) || 0));

  try {
    return await withRoomLock(safeRoom, async () => {
      let rawPet = await dbFetchPet(safeRoom);
      if (!rawPet) {
        rawPet = await dbInsertPet(createDefaultPetRow(safeRoom));
      }

      let pet = normalizePetRow(rawPet);
      pet.coins += safeAmount;
      pet.exp += Math.max(2, Math.floor(safeAmount / 3));
      const lvl = computeLevelInfo(pet.exp);
      pet.level = lvl.level;
      pet.last_updated_at = new Date().toISOString();

      const saved = await dbUpdatePet(safeRoom, pet);
      await dbInsertLog(
        safeRoom,
        actorName || '神队友',
        actorAvatar || '🏆',
        'reward',
        `${reason}，为小比熊赚取 +${safeAmount} 🦴`
      );

      const logs = await dbFetchLogs(safeRoom, 25);
      return { pet: normalizePetRow(saved), logs };
    });
  } catch (err) {
    console.error('宠物发奖异常（已安全忽略，不影响主游戏）:', err.message);
    return null;
  }
}

// ==================== 云端共享画册 & 云端房间配置（复用 pets / pet_logs 表） ====================

const GALLERY_ACTION_TYPE = 'gallery_item';

function parseGalleryRow(row) {
  if (!row) return null;
  let parsed = {};
  try {
    parsed = JSON.parse(row.message || '{}');
  } catch (e) {
    parsed = {};
  }
  if (!parsed.img) return null;
  return {
    id: row.id,
    room_id: row.room_id,
    img: parsed.img,
    word: parsed.word || '未命名画作',
    date: parsed.date || '',
    drawer: parsed.drawer || row.actor_name || '画手',
    guesser: parsed.guesser || '',
    created_at: row.created_at
  };
}

/**
 * 保存一幅拍立得画作到双人云端共享画册
 */
async function saveGalleryItem(roomId, payload = {}) {
  const safeRoom = (roomId || 'sweet520').trim() || 'sweet520';
  const img = typeof payload.img === 'string' ? payload.img : '';
  if (!img.startsWith('data:image/')) {
    throw new Error('无效的图片格式');
  }

  const word = String(payload.word || '默契画作').trim().slice(0, 30);
  const date = String(payload.date || '').trim().slice(0, 30);
  const drawer = String(payload.drawer || '画手').trim().slice(0, 20);
  const guesser = String(payload.guesser || '').trim().slice(0, 20);

  return withRoomLock(safeRoom, async () => {
    // 满足 pet_logs.room_id 外键约束
    if (!(await dbFetchPet(safeRoom))) {
      await dbInsertPet(createDefaultPetRow(safeRoom));
    }

    const packedMsg = JSON.stringify({ img, word, date, drawer, guesser });

    if (!useSupabase) {
      const list = memoryGallery.get(safeRoom) || [];
      const row = {
        id: memoryLogSeq++,
        room_id: safeRoom,
        actor_name: drawer,
        actor_avatar: '🎨',
        action_type: GALLERY_ACTION_TYPE,
        message: packedMsg,
        created_at: new Date().toISOString()
      };
      list.unshift(row);
      if (list.length > 60) list.length = 60;
      memoryGallery.set(safeRoom, list);
      await persistFileStore();
      return parseGalleryRow(row);
    }

    const { data, error } = await supabase
      .from('pet_logs')
      .insert({
        room_id: safeRoom,
        actor_name: drawer,
        actor_avatar: '🎨',
        action_type: GALLERY_ACTION_TYPE,
        message: packedMsg
      })
      .select()
      .single();

    if (error) throw error;
    return parseGalleryRow(data);
  });
}

/**
 * 获取房间云端共享画册列表
 */
async function getGalleryItems(roomId, limit = 60) {
  const safeRoom = (roomId || 'sweet520').trim() || 'sweet520';
  if (!useSupabase) {
    const list = memoryGallery.get(safeRoom) || [];
    return list.slice(0, limit).map(parseGalleryRow).filter(Boolean);
  }

  const { data, error } = await supabase
    .from('pet_logs')
    .select('*')
    .eq('room_id', safeRoom)
    .eq('action_type', GALLERY_ACTION_TYPE)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data || []).map(parseGalleryRow).filter(Boolean);
}

/**
 * 删除云端共享画册中的单幅画作
 */
async function deleteGalleryItem(roomId, itemId) {
  const safeRoom = (roomId || 'sweet520').trim() || 'sweet520';
  const numericId = Number(itemId);
  if (!Number.isFinite(numericId)) {
    return false;
  }

  if (!useSupabase) {
    const list = memoryGallery.get(safeRoom) || [];
    const next = list.filter(item => Number(item.id) !== numericId);
    memoryGallery.set(safeRoom, next);
    const deleted = next.length < list.length;
    if (deleted) {
      await persistFileStore();
    }
    return deleted;
  }

  const { error } = await supabase
    .from('pet_logs')
    .delete()
    .eq('id', numericId)
    .eq('room_id', safeRoom)
    .eq('action_type', GALLERY_ACTION_TYPE);

  if (error) throw error;
  return true;
}

function getRoomMetaKey(roomId) {
  const safeRoom = (roomId || 'sweet520').trim() || 'sweet520';
  return `__meta__:${safeRoom}`;
}

function normalizeRoomMeta(metaObj) {
  const raw = metaObj && typeof metaObj === 'object' ? metaObj : {};
  const customWords = Array.isArray(raw.customWords)
    ? raw.customWords.filter(w => w && typeof w.word === 'string' && w.word.trim())
    : [];
  const gomokuPunishments = Array.isArray(raw.gomokuPunishments) && raw.gomokuPunishments.length >= 2
    ? raw.gomokuPunishments.map(s => String(s || '').trim()).filter(Boolean).slice(0, 12)
    : null;
  return { customWords, gomokuPunishments };
}

/**
 * 读取房间云端扩展配置（专属投喂词库、五子棋自定义惩罚转盘）
 */
async function getRoomMeta(roomId) {
  const metaKey = getRoomMetaKey(roomId);
  try {
    const row = await dbFetchPet(metaKey);
    if (!row) return { customWords: [], gomokuPunishments: null };
    return normalizeRoomMeta(row.equipped_items);
  } catch (err) {
    console.error('读取房间云端配置失败:', err.message);
    return { customWords: [], gomokuPunishments: null };
  }
}

async function saveRoomMeta(roomId, updater) {
  const metaKey = getRoomMetaKey(roomId);
  return withRoomLock(metaKey, async () => {
    const existing = await dbFetchPet(metaKey);
    const currentMeta = existing
      ? normalizeRoomMeta(existing.equipped_items)
      : { customWords: [], gomokuPunishments: null };
    const nextMeta = normalizeRoomMeta(updater(currentMeta));

    if (!existing) {
      const row = createDefaultPetRow(metaKey);
      row.name = '房间配置';
      row.equipped_items = nextMeta;
      await dbInsertPet(row);
    } else {
      await dbUpdatePet(metaKey, {
        equipped_items: nextMeta,
        last_updated_at: new Date().toISOString()
      });
    }
    return nextMeta;
  });
}

/**
 * 添加房间专属投喂词到云端，避免 Render 重启丢失
 */
async function addCloudCustomWord(roomId, word) {
  const cleanWord = String(word || '').trim();
  if (!cleanWord || cleanWord.length > 20) {
    return { added: false, customWords: [] };
  }

  let added = false;
  const meta = await saveRoomMeta(roomId, (cur) => {
    const exists = cur.customWords.some(w => w.word === cleanWord);
    if (exists) return cur;
    added = true;
    const nextWords = [
      ...cur.customWords,
      {
        word: cleanWord,
        hint1: '两人的专属回忆',
        hint2: '仔细回忆一下发生过的事'
      }
    ];
    return { ...cur, customWords: nextWords };
  });

  return { added, customWords: meta.customWords };
}

/**
 * 保存五子棋房间自定义惩罚转盘文案到云端
 */
async function saveGomokuPunishments(roomId, list) {
  if (!Array.isArray(list)) {
    throw new Error('惩罚列表格式不正确');
  }
  const cleaned = list
    .map(item => String(item || '').trim().slice(0, 28))
    .filter(Boolean)
    .slice(0, 12);

  if (cleaned.length < 2) {
    throw new Error('转盘至少需要保留 2 项惩罚内容哦~');
  }

  const meta = await saveRoomMeta(roomId, (cur) => ({
    ...cur,
    gomokuPunishments: cleaned
  }));

  return meta.gomokuPunishments;
}

/**
 * 健康检查接口（同时可用作 Supabase 与 Render 保活探测）
 */
async function checkHealth() {
  if (!useSupabase) {
    return { storage: 'file', ok: true, count: memoryPets.size };
  }
  try {
    const { error } = await supabase
      .from('pets')
      .select('room_id', { count: 'exact', head: true });
    if (error) throw error;
    return { storage: 'supabase', ok: true };
  } catch (err) {
    return { storage: 'supabase', ok: false, error: err.message };
  }
}

function buildSnapshotStats(petsObj, logsObj, galleryObj) {
  const petKeys = Object.keys(petsObj || {});
  const petRooms = petKeys.filter(k => !k.startsWith('__meta__:')).length;
  const metaRooms = petKeys.filter(k => k.startsWith('__meta__:')).length;
  const logCount = Object.values(logsObj || {}).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );
  const galleryCount = Object.values(galleryObj || {}).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );
  return { petRooms, metaRooms, logCount, galleryCount };
}

/**
 * 分页拉取 Supabase 全量记录，避免单次上限导致截断
 */
async function fetchAllFromSupabase(table, orderColumn, ascending) {
  const pageSize = 500;
  const allRows = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order(orderColumn, { ascending })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    allRows.push(...rows);
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return allRows;
}

/**
 * 导出全部房间的宠物、日志、云端画册与自定义配置快照（用于整站搬家）
 */
async function exportAllSnapshot() {
  if (!useSupabase) {
    const pets = Object.fromEntries(memoryPets);
    const logs = Object.fromEntries(memoryLogs);
    const gallery = Object.fromEntries(memoryGallery);
    return {
      version: 1,
      seq: memoryLogSeq,
      pets,
      logs,
      gallery,
      stats: buildSnapshotStats(pets, logs, gallery)
    };
  }

  const [petRows, logRows] = await Promise.all([
    fetchAllFromSupabase('pets', 'created_at', true),
    fetchAllFromSupabase('pet_logs', 'created_at', false)
  ]);

  const pets = {};
  for (const row of petRows) {
    if (row && row.room_id) {
      pets[row.room_id] = row;
    }
  }

  const logs = {};
  const gallery = {};
  let maxId = 0;

  for (const row of logRows) {
    if (!row || !row.room_id) continue;
    const numId = Number(row.id);
    if (Number.isFinite(numId) && numId > maxId) {
      maxId = numId;
    }
    if (row.action_type === GALLERY_ACTION_TYPE) {
      if (!gallery[row.room_id]) gallery[row.room_id] = [];
      gallery[row.room_id].push(row);
    } else {
      if (!logs[row.room_id]) logs[row.room_id] = [];
      logs[row.room_id].push(row);
    }
  }

  return {
    version: 1,
    seq: Math.max(1, maxId + 1),
    pets,
    logs,
    gallery,
    stats: buildSnapshotStats(pets, logs, gallery)
  };
}

module.exports = {
  CATALOG,
  FOODS,
  ACCESSORIES,
  BEDS,
  computeLevelInfo,
  getOrCreatePet,
  performAction,
  rewardCoins,
  checkHealth,
  exportAllSnapshot,
  saveGalleryItem,
  getGalleryItems,
  deleteGalleryItem,
  getRoomMeta,
  addCloudCustomWord,
  saveGomokuPunishments
};
