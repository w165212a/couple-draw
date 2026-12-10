const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_RENDER_URL = 'https://couple-draw.onrender.com/api/admin/export-all';
const REQUEST_TIMEOUT_MS = 90000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 5000;

function extractKeyFromEnvObj(envObj) {
  if (!envObj || typeof envObj !== 'object') return '';
  const candidates = [
    envObj.MIGRATION_KEY,
    envObj.SUPABASE_SERVICE_KEY,
    envObj.SUPABASE_SERVICE_ROLE_KEY
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function discoverMigrationKey() {
  const direct = extractKeyFromEnvObj(process.env);
  if (direct) return direct;

  // 若用户已执行过 pm2 save，直接从 ~/.pm2/dump.pm2 中读取已保存的密钥，无需手动重粘
  const dumpPath = path.join(os.homedir(), '.pm2', 'dump.pm2');
  try {
    if (!fs.existsSync(dumpPath)) return '';
    const parsed = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));
    if (!Array.isArray(parsed)) return '';

    const prioritized = [
      ...parsed.filter(item => item && item.name === 'couple-draw'),
      ...parsed.filter(item => item && item.name !== 'couple-draw')
    ];

    for (const item of prioritized) {
      const key =
        extractKeyFromEnvObj(item && item.env) ||
        extractKeyFromEnvObj(item && item.pm2_env && item.pm2_env.env) ||
        extractKeyFromEnvObj(item && item.pm2_env);
      if (key) return key;
    }
  } catch (err) {
    console.warn('⚠️ 读取 PM2 存档配置时出现异常，将改用环境变量检查:', err.message);
  }
  return '';
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchExportSnapshot(url, migrationKey) {
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      console.log(`🚚 正在从旧站打包全部数据（第 ${attempt}/${MAX_ATTEMPTS} 次尝试，如旧站刚唤醒可能需要十几秒）...`);
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          'x-migration-key': migrationKey,
          'accept': 'application/json'
        },
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!resp.ok) {
        let errText = '';
        try {
          errText = await resp.text();
        } catch (_) {}
        const msg = `HTTP ${resp.status}${errText ? ` (${errText.slice(0, 160)})` : ''}`;
        if (resp.status >= 500 && attempt < MAX_ATTEMPTS) {
          lastError = new Error(msg);
          console.warn(`⏳ 旧站可能正在唤醒或暂时繁忙（${msg}），${RETRY_DELAY_MS / 1000} 秒后重试...`);
          await sleep(RETRY_DELAY_MS);
          continue;
        }
        throw new Error(msg);
      }

      const data = await resp.json();
      if (!data || data.ok !== true || !data.snapshot || typeof data.snapshot.pets !== 'object') {
        throw new Error('旧站返回的数据格式无效，未能获取完整快照');
      }
      return data.snapshot;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      const reason = err && err.name === 'AbortError' ? '请求超时（90秒）' : (err && err.message) || String(err);
      if (attempt < MAX_ATTEMPTS && (!String(reason).startsWith('HTTP 4'))) {
        console.warn(`⏳ 拉取遇到波动（${reason}），${RETRY_DELAY_MS / 1000} 秒后自动重试...`);
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      throw new Error(reason);
    }
  }

  throw lastError || new Error('搬家请求失败');
}

function computeStats(snapshot) {
  const petsObj = snapshot.pets || {};
  const logsObj = snapshot.logs || {};
  const galleryObj = snapshot.gallery || {};
  const stats = snapshot.stats || {};

  const petRooms = Number.isFinite(stats.petRooms)
    ? stats.petRooms
    : Object.keys(petsObj).filter(k => !k.startsWith('__meta__:')).length;
  const metaRooms = Number.isFinite(stats.metaRooms)
    ? stats.metaRooms
    : Object.keys(petsObj).filter(k => k.startsWith('__meta__:')).length;
  const logCount = Number.isFinite(stats.logCount)
    ? stats.logCount
    : Object.values(logsObj).reduce((s, list) => s + (Array.isArray(list) ? list.length : 0), 0);
  const galleryCount = Number.isFinite(stats.galleryCount)
    ? stats.galleryCount
    : Object.values(galleryObj).reduce((s, list) => s + (Array.isArray(list) ? list.length : 0), 0);

  return { petRooms, metaRooms, logCount, galleryCount };
}

function writeStoreAtomically(dataFilePath, snapshot) {
  const dir = path.dirname(dataFilePath);
  fs.mkdirSync(dir, { recursive: true });

  if (fs.existsSync(dataFilePath)) {
    const backupPath = `${dataFilePath}.before-migrate.${Date.now()}`;
    fs.copyFileSync(dataFilePath, backupPath);
    console.log(`📦 已将原有本地存档备份至: ${backupPath}`);
  }

  const cleanStore = {
    version: 1,
    seq: Number.isFinite(Number(snapshot.seq)) && Number(snapshot.seq) >= 1 ? Number(snapshot.seq) : 1,
    pets: snapshot.pets && typeof snapshot.pets === 'object' ? snapshot.pets : {},
    logs: snapshot.logs && typeof snapshot.logs === 'object' ? snapshot.logs : {},
    gallery: snapshot.gallery && typeof snapshot.gallery === 'object' ? snapshot.gallery : {}
  };

  const tmpPath = `${dataFilePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cleanStore), 'utf8');
  fs.renameSync(tmpPath, dataFilePath);
}

async function main() {
  const migrationKey = discoverMigrationKey();
  if (!migrationKey) {
    console.error('❌ 未检测到搬家所需密钥！请使用以下格式重新运行：');
    console.error('   SUPABASE_SERVICE_KEY="你的密钥" node scripts/migrate_from_render.js');
    process.exit(1);
  }

  const targetUrl = (process.env.RENDER_URL || '').trim() || DEFAULT_RENDER_URL;
  const dataFilePath = (process.env.DATA_FILE || '').trim() || path.join(__dirname, '..', 'data', 'store.json');

  const snapshot = await fetchExportSnapshot(targetUrl, migrationKey);
  writeStoreAtomically(dataFilePath, snapshot);

  const stats = computeStats(snapshot);
  console.log('');
  console.log('✅ 搬家完成！旧站全部数据已安全写入新服务器硬盘：');
  console.log(`   📁 存档路径: ${dataFilePath}`);
  console.log(`   🐶 小比熊存档数: ${stats.petRooms} 个房间`);
  console.log(`   🎨 云端共享画册作品数: ${stats.galleryCount} 幅`);
  console.log(`   ⚙️ 房间自定义配置数（专属词库/惩罚转盘）: ${stats.metaRooms} 个房间`);
  console.log(`   📝 照顾与互动日志: ${stats.logCount} 条`);
  console.log('');
}

main().catch((err) => {
  console.error('❌ 搬家失败:', err && err.message ? err.message : err);
  process.exit(1);
});
