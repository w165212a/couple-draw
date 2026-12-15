/* ============================================================================
 * 星际霓虹台球 // POOL_UNIT.05 确定性物理与美式 8 球规则引擎
 * 同时兼容 Node.js (require) 与浏览器环境 (window.PoolEngine)
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoolEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TABLE_W = 1000;
  const TABLE_H = 500;
  const BALL_R = 15;
  const KITCHEN_X = 250;

  const MIN_X = 28;
  const MAX_X = 972;
  const MIN_Y = 28;
  const MAX_Y = 472;

  const POCKET_R = 28;
  const SIDE_POCKET_R = 25;

  const POCKETS = [
    { id: 0, x: 18, y: 18, r: POCKET_R, isSide: false },
    { id: 1, x: 500, y: 12, r: SIDE_POCKET_R, isSide: true },
    { id: 2, x: 982, y: 18, r: POCKET_R, isSide: false },
    { id: 3, x: 18, y: 482, r: POCKET_R, isSide: false },
    { id: 4, x: 500, y: 488, r: SIDE_POCKET_R, isSide: true },
    { id: 5, x: 982, y: 482, r: POCKET_R, isSide: false }
  ];

  // 袋口圆角护库柱（防止球擦边进入袋口时穿库或卡死）
  const JAW_R = 6;
  const JAW_POSTS = [
    // 左上角袋口
    { x: 64, y: 22, r: JAW_R },
    { x: 22, y: 64, r: JAW_R },
    // 上中袋口
    { x: 472, y: 20, r: JAW_R },
    { x: 528, y: 20, r: JAW_R },
    // 右上角袋口
    { x: 936, y: 22, r: JAW_R },
    { x: 978, y: 64, r: JAW_R },
    // 左下角袋口
    { x: 64, y: 478, r: JAW_R },
    { x: 22, y: 436, r: JAW_R },
    // 下中袋口
    { x: 472, y: 480, r: JAW_R },
    { x: 528, y: 480, r: JAW_R },
    // 右下角袋口
    { x: 936, y: 478, r: JAW_R },
    { x: 978, y: 436, r: JAW_R }
  ];

  const FIXED_DT = 1 / 120;
  const MAX_SPEED = 1480;
  const STOP_SPEED = 4;
  const RESTITUTION_BALL = 0.96;
  const RESTITUTION_RAIL = 0.84;
  const MAX_SIM_STEPS = 2400; // 最长模拟 20s

  // 球颜色映射（1~7 全色，8 黑八，9~15 花色）
  const BALL_COLORS = {
    0: '#f8fafc',
    1: '#facc15',
    2: '#2563eb',
    3: '#ef4444',
    4: '#7c3aed',
    5: '#f97316',
    6: '#10b981',
    7: '#b91c1c',
    8: '#111827',
    9: '#facc15',
    10: '#2563eb',
    11: '#ef4444',
    12: '#7c3aed',
    13: '#f97316',
    14: '#10b981',
    15: '#b91c1c'
  };

  function getBallGroup(id) {
    if (id === 0) return 'cue';
    if (id === 8) return 'eight';
    if (id >= 1 && id <= 7) return 'solids';
    if (id >= 9 && id <= 15) return 'stripes';
    return null;
  }

  function cloneBalls(balls) {
    return (balls || []).map(b => ({
      id: b.id,
      x: Number(b.x),
      y: Number(b.y),
      vx: Number(b.vx || 0),
      vy: Number(b.vy || 0),
      pocketed: Boolean(b.pocketed)
    }));
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  // 创建标准 16 球开局（1 号在顶，8 号在三角中心，底边两角为一全一花）
  function createInitialBalls() {
    const balls = [{ id: 0, x: 230, y: 250, vx: 0, vy: 0, pocketed: false }];

    const solidsPool = shuffleInPlace([2, 3, 4, 5, 6, 7]);
    const stripesPool = shuffleInPlace([9, 10, 11, 12, 13, 14, 15]);

    const cornerSolid = solidsPool.pop();
    const cornerStripe = stripesPool.pop();
    const remaining = shuffleInPlace([...solidsPool, ...stripesPool]);

    // 15 个三角位置（行 0..4）
    const rackOrder = [];
    for (let idx = 0; idx < 15; idx++) {
      if (idx === 0) rackOrder.push(1);
      else if (idx === 4) rackOrder.push(8);
      else if (idx === 10) rackOrder.push(cornerSolid);
      else if (idx === 14) rackOrder.push(cornerStripe);
      else rackOrder.push(remaining.pop());
    }

    const spacing = BALL_R * 2 + 0.6;
    const dx = spacing * Math.sqrt(3) / 2;
    const dy = spacing / 2;
    const apexX = 725;
    const apexY = 250;

    let slot = 0;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= row; col++) {
        const id = rackOrder[slot++];
        const x = Number((apexX + row * dx).toFixed(3));
        const y = Number((apexY + (col * 2 - row) * dy).toFixed(3));
        balls.push({ id, x, y, vx: 0, vy: 0, pocketed: false });
      }
    }

    return balls;
  }

  function isInCornerCutoutX(x) {
    return x < 62 || x > TABLE_W - 62;
  }

  function isInCornerCutoutY(y) {
    return y < 62 || y > TABLE_H - 62;
  }

  function isInSideCutoutX(x) {
    return Math.abs(x - 500) < 26;
  }

  // 检查指定坐标是否适合安全放置母球
  function isCuePositionSafe(balls, x, y, breakOnly) {
    const maxAllowedX = breakOnly ? KITCHEN_X : (MAX_X - BALL_R);
    if (x < MIN_X + BALL_R || x > maxAllowedX || y < MIN_Y + BALL_R || y > MAX_Y - BALL_R) {
      return false;
    }
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b || b.id === 0 || b.pocketed) continue;
      const dx = x - b.x;
      const dy = y - b.y;
      if (dx * dx + dy * dy < (BALL_R * 2 + 1.5) * (BALL_R * 2 + 1.5)) {
        return false;
      }
    }
    return true;
  }

  // 寻找母球合法落点（默认靠近发球区 (230, 250)）
  function findSafeCuePosition(balls, preferX, preferY, breakOnly) {
    const startX = clamp(
      typeof preferX === 'number' && !Number.isNaN(preferX) ? preferX : 230,
      MIN_X + BALL_R,
      breakOnly ? KITCHEN_X : (MAX_X - BALL_R)
    );
    const startY = clamp(
      typeof preferY === 'number' && !Number.isNaN(preferY) ? preferY : 250,
      MIN_Y + BALL_R,
      MAX_Y - BALL_R
    );

    if (isCuePositionSafe(balls, startX, startY, breakOnly)) {
      return { x: Number(startX.toFixed(2)), y: Number(startY.toFixed(2)) };
    }

    // 螺旋搜索附近空位
    for (let radius = 12; radius <= 700; radius += 14) {
      const steps = Math.max(12, Math.floor((2 * Math.PI * radius) / 20));
      for (let k = 0; k < steps; k++) {
        const ang = (k / steps) * Math.PI * 2;
        const cx = startX + Math.cos(ang) * radius;
        const cy = startY + Math.sin(ang) * radius;
        if (isCuePositionSafe(balls, cx, cy, breakOnly)) {
          return { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)) };
        }
      }
    }

    // 全台网格兜底扫描
    const maxScanX = breakOnly ? KITCHEN_X : (MAX_X - BALL_R);
    for (let x = MIN_X + BALL_R; x <= maxScanX; x += 18) {
      for (let y = MIN_Y + BALL_R; y <= MAX_Y - BALL_R; y += 18) {
        if (isCuePositionSafe(balls, x, y, breakOnly)) {
          return { x, y };
        }
      }
    }
    return { x: 230, y: 250 };
  }

  // 单步物理积分（1/120 秒固定步长，供服务端模拟和客户端 60fps 渲染共用）
  function stepPhysics(balls, spinState) {
    const events = [];
    const activeCount = balls.length;

    // 1. 位置积分 + 滚动阻尼
    for (let i = 0; i < activeCount; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      b.x += b.vx * FIXED_DT;
      b.y += b.vy * FIXED_DT;

      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 0) {
        // 混合线性滚动摩擦与空气微阻：低速干脆停球，高速长滑翔有质感
        const decel = (118 + speed * 0.42) * FIXED_DT;
        const nextSpeed = speed - decel;
        if (nextSpeed <= STOP_SPEED) {
          b.vx = 0;
          b.vy = 0;
        } else {
          const ratio = nextSpeed / speed;
          b.vx *= ratio;
          b.vy *= ratio;
        }
      }
    }

    // 2. 落袋检测（先于墙壁反弹，让球顺利进入袋口）
    for (let i = 0; i < activeCount; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      for (let p = 0; p < POCKETS.length; p++) {
        const pk = POCKETS[p];
        const dx = b.x - pk.x;
        const dy = b.y - pk.y;
        const distSq = dx * dx + dy * dy;
        if (distSq <= pk.r * pk.r) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          b.x = pk.x;
          b.y = pk.y;
          events.push({ type: 'pocket', ballId: b.id, pocketId: pk.id, x: pk.x, y: pk.y });
          break;
        }
      }
    }

    // 3. 库边与袋口护柱碰撞
    for (let i = 0; i < activeCount; i++) {
      const b = balls[i];
      if (b.pocketed) continue;

      let hitRail = false;
      let railImpact = 0;

      // 护柱小圆碰撞
      for (let j = 0; j < JAW_POSTS.length; j++) {
        const post = JAW_POSTS[j];
        const dx = b.x - post.x;
        const dy = b.y - post.y;
        const minDist = BALL_R + post.r;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist && distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = post.x + nx * minDist;
          b.y = post.y + ny * minDist;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= (1 + RESTITUTION_RAIL) * vn * nx;
            b.vy -= (1 + RESTITUTION_RAIL) * vn * ny;
            hitRail = true;
            railImpact = Math.max(railImpact, Math.abs(vn));
          }
        }
      }

      // 左右直库（避开上下角袋切口）
      if (!isInCornerCutoutY(b.y)) {
        if (b.x - BALL_R < MIN_X) {
          b.x = MIN_X + BALL_R;
          if (b.vx < 0) {
            railImpact = Math.max(railImpact, Math.abs(b.vx));
            b.vx = -b.vx * RESTITUTION_RAIL;
            hitRail = true;
          }
        } else if (b.x + BALL_R > MAX_X) {
          b.x = MAX_X - BALL_R;
          if (b.vx > 0) {
            railImpact = Math.max(railImpact, Math.abs(b.vx));
            b.vx = -b.vx * RESTITUTION_RAIL;
            hitRail = true;
          }
        }
      }

      // 上下直库（避开角袋切口与中袋切口）
      if (!isInCornerCutoutX(b.x) && !isInSideCutoutX(b.x)) {
        if (b.y - BALL_R < MIN_Y) {
          b.y = MIN_Y + BALL_R;
          if (b.vy < 0) {
            railImpact = Math.max(railImpact, Math.abs(b.vy));
            b.vy = -b.vy * RESTITUTION_RAIL;
            hitRail = true;
          }
        } else if (b.y + BALL_R > MAX_Y) {
          b.y = MAX_Y - BALL_R;
          if (b.vy > 0) {
            railImpact = Math.max(railImpact, Math.abs(b.vy));
            b.vy = -b.vy * RESTITUTION_RAIL;
            hitRail = true;
          }
        }
      }

      // 极端速度防出界兜底（若落在袋口外圈直接判落袋，否则钳回边界）
      if (b.x < 4 || b.x > TABLE_W - 4 || b.y < 4 || b.y > TABLE_H - 4) {
        let nearestPk = POCKETS[0];
        let bestD = Infinity;
        for (let p = 0; p < POCKETS.length; p++) {
          const pk = POCKETS[p];
          const d = (b.x - pk.x) ** 2 + (b.y - pk.y) ** 2;
          if (d < bestD) { bestD = d; nearestPk = pk; }
        }
        if (bestD <= (nearestPk.r + 24) ** 2) {
          b.pocketed = true;
          b.vx = 0;
          b.vy = 0;
          b.x = nearestPk.x;
          b.y = nearestPk.y;
          events.push({ type: 'pocket', ballId: b.id, pocketId: nearestPk.id, x: nearestPk.x, y: nearestPk.y });
          continue;
        } else {
          b.x = clamp(b.x, MIN_X + BALL_R, MAX_X - BALL_R);
          b.y = clamp(b.y, MIN_Y + BALL_R, MAX_Y - BALL_R);
        }
      }

      if (hitRail) {
        // 首次碰库时叠加微弱侧旋效应
        if (spinState && b.id === 0 && Math.abs(spinState.spinX || 0) > 0.05) {
          const speed = Math.hypot(b.vx, b.vy);
          if (speed > 40) {
            const ang = Math.atan2(b.vy, b.vx) + spinState.spinX * 0.14;
            b.vx = Math.cos(ang) * speed;
            b.vy = Math.sin(ang) * speed;
            spinState.spinX *= 0.45;
          }
        }
        events.push({ type: 'rail', ballId: b.id, strength: Math.min(1, railImpact / 900) });
      }
    }

    // 4. 球-球弹性碰撞（2 次迭代分离保证开球密集堆不粘连重叠）
    const minBallDist = BALL_R * 2;
    const minBallDistSq = minBallDist * minBallDist;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < activeCount; i++) {
        const a = balls[i];
        if (a.pocketed) continue;
        for (let j = i + 1; j < activeCount; j++) {
          const b = balls[j];
          if (b.pocketed) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          if (distSq >= minBallDistSq) continue;

          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;

          // 位置分离
          const overlap = (minBallDist - dist) * 0.5 + 0.01;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          // 法向相对速度（仅处理相互靠近）
          const rvx = a.vx - b.vx;
          const rvy = a.vy - b.vy;
          const relNormal = rvx * nx + rvy * ny;
          if (relNormal > 0) {
            const impulse = (1 + RESTITUTION_BALL) * relNormal * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;

            // 记录母球首次击打并应用高低杆旋转（spinY: -1 低杆拉回 ~ +1 高杆跟进）
            if (spinState && (a.id === 0 || b.id === 0)) {
              const cue = a.id === 0 ? a : b;
              const obj = a.id === 0 ? b : a;
              const cnx = cue === a ? nx : -nx;
              const cny = cue === a ? ny : -ny;

              if (spinState.firstHitId === null) {
                spinState.firstHitId = obj.id;
              }
              if (!spinState.spinApplied) {
                spinState.spinApplied = true;
                const spinY = clamp(Number(spinState.spinY || 0), -1, 1);
                if (Math.abs(spinY) > 0.05) {
                  // 沿撞击前母球方向施加跟进/回拉冲量，形成清晰自然的高低杆效果
                  const followMag = spinY * Math.min(460, relNormal * 0.62);
                  cue.vx += cnx * followMag;
                  cue.vy += cny * followMag;
                }
              }
            }

            if (iter === 0) {
              events.push({
                type: 'ball',
                aId: a.id,
                bId: b.id,
                x: (a.x + b.x) * 0.5,
                y: (a.y + b.y) * 0.5,
                strength: Math.min(1, relNormal / 950)
              });
            }
          }
        }
      }
    }

    return events;
  }

  function hasMovingBalls(balls) {
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b.pocketed && (b.vx !== 0 || b.vy !== 0)) return true;
    }
    return false;
  }

  function createSpinState(shot) {
    return {
      spinY: clamp(Number(shot && shot.spinY) || 0, -1, 1),
      spinX: clamp(Number(shot && shot.spinX) || 0, -1, 1),
      spinApplied: false,
      firstHitId: null
    };
  }

  // 根据出杆参数施加母球初速
  function applyShotVelocity(balls, shot) {
    const cue = balls.find(b => b.id === 0);
    if (!cue) return;
    cue.pocketed = false;
    const angle = Number(shot && shot.angle) || 0;
    const power = clamp(Number(shot && shot.power) || 0.5, 0.06, 1);
    const speed = (0.14 + 0.86 * Math.pow(power, 1.15)) * MAX_SPEED;
    cue.vx = Math.cos(angle) * speed;
    cue.vy = Math.sin(angle) * speed;
  }

  // 完整模拟一次击球直到所有球静止（服务端权威裁判）
  function simulateShot(initialBalls, shot) {
    const balls = cloneBalls(initialBalls);
    applyShotVelocity(balls, shot);

    const spinState = createSpinState(shot);
    const pocketedOrder = [];
    let railHitAfterContact = false;
    let steps = 0;

    while (steps < MAX_SIM_STEPS) {
      const events = stepPhysics(balls, spinState);
      steps++;

      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.type === 'pocket') {
          if (!pocketedOrder.includes(ev.ballId)) {
            pocketedOrder.push(ev.ballId);
          }
        } else if (ev.type === 'rail' && spinState.firstHitId !== null) {
          railHitAfterContact = true;
        }
      }

      if (!hasMovingBalls(balls)) break;
    }

    // 兜底清零与四舍五入，保证网络传输干净确定
    for (let i = 0; i < balls.length; i++) {
      balls[i].vx = 0;
      balls[i].vy = 0;
      balls[i].x = Number(balls[i].x.toFixed(2));
      balls[i].y = Number(balls[i].y.toFixed(2));
    }

    return {
      finalBalls: balls,
      pocketedOrder,
      firstHitId: spinState.firstHitId,
      railHitAfterContact,
      steps
    };
  }

  function countRemainingInGroup(balls, group) {
    let count = 0;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b.pocketed && getBallGroup(b.id) === group) count++;
    }
    return count;
  }

  // 标准美式 8 球规则裁判
  function evaluateShotOutcome(prevState, simResult) {
    const ballsBefore = prevState.balls || [];
    const finalBalls = cloneBalls(simResult.finalBalls);
    const currentIdx = prevState.currentTurnIndex || 0;
    const otherIdx = 1 - currentIdx;
    const seats = prevState.seats || [{ group: null }, { group: null }];
    const currentGroup = seats[currentIdx] ? seats[currentIdx].group : null;
    const otherGroup = seats[otherIdx] ? seats[otherIdx].group : null;
    const isBreakShot = Boolean(prevState.isBreakShot);

    const pocketed = simResult.pocketedOrder || [];
    const cueScratched = pocketed.includes(0);
    const eightPocketed = pocketed.includes(8);
    const objectBallsPocketed = pocketed.filter(id => id !== 0 && id !== 8);

    // 开杆前己方目标花色是否已全部清空
    const clearedOwnBefore = currentGroup
      ? countRemainingInGroup(ballsBefore, currentGroup) === 0
      : false;

    let foulReason = '';
    if (cueScratched) {
      foulReason = '母球摔袋犯规';
    } else if (simResult.firstHitId === null) {
      foulReason = '未击中任何目标球犯规';
    } else {
      const firstGroup = getBallGroup(simResult.firstHitId);
      if (currentGroup === null) {
        // 尚未分组（自由台）：除黑8外任意花色均可；若台面只有黑8才允许先碰8
        if (firstGroup === 'eight' && !isBreakShot) {
          foulReason = '未分花色前不能先碰黑8';
        }
      } else if (!clearedOwnBefore) {
        if (firstGroup !== currentGroup) {
          foulReason = '先碰到了对方花色/黑8犯规';
        }
      } else {
        if (firstGroup !== 'eight') {
          foulReason = '清台后应优先击打黑8';
        }
      }

      if (!foulReason && pocketed.length === 0 && !simResult.railHitAfterContact && !isBreakShot) {
        // 击球后无任何球落袋且未碰库，按标准规则判犯规（提示清晰）
        foulReason = '击球后无球落袋且未碰库犯规';
      }
    }

    const isFoul = Boolean(foulReason);

    // 1. 黑8进袋：直接定胜负
    if (eightPocketed) {
      // 开球直接进黑8：若无摔袋按标准美式8球可直接获胜（或开球清袋绝杀），若摔袋则对手胜
      const legalEightWin = isBreakShot
        ? !cueScratched
        : (Boolean(currentGroup) && clearedOwnBefore && !isFoul && !cueScratched);

      if (cueScratched) {
        const cuePos = findSafeCuePosition(finalBalls, 230, 250, false);
        const cue = finalBalls.find(b => b.id === 0);
        if (cue) {
          cue.pocketed = false;
          cue.x = cuePos.x;
          cue.y = cuePos.y;
        }
      }

      const winnerIndex = legalEightWin ? currentIdx : otherIdx;
      const winReason = legalEightWin
        ? (isBreakShot ? '开球黑8直接进袋，霸气绝杀！' : '合法打进黑8，完美清台获胜！')
        : (cueScratched ? '打进黑8同时母球摔袋，对手获胜！' : '提前误进黑8犯规，对手获胜！');

      return {
        finalBalls,
        pocketedOrder: pocketed,
        isFoul,
        foulReason: isFoul ? foulReason : '',
        cueScratched,
        eightPocketed: true,
        gameOver: true,
        winnerIndex,
        winReason,
        assignedGroups: [currentGroup, otherGroup],
        keepTurn: false,
        nextTurnIndex: winnerIndex,
        ballInHand: false
      };
    }

    // 2. 若母球摔袋，复活母球并放至安全空位
    if (cueScratched) {
      const cuePos = findSafeCuePosition(finalBalls, 230, 250, false);
      const cue = finalBalls.find(b => b.id === 0);
      if (cue) {
        cue.pocketed = false;
        cue.x = cuePos.x;
        cue.y = cuePos.y;
        cue.vx = 0;
        cue.vy = 0;
      }
    }

    // 3. 花色分组判定（开球后若已有花色分组则保持；否则按本杆合法打进的第一颗目标球分配）
    let nextMyGroup = currentGroup;
    let nextOtherGroup = otherGroup;
    let newlyAssigned = false;

    if (!nextMyGroup && !isBreakShot && !isFoul && objectBallsPocketed.length > 0) {
      const firstInGroup = getBallGroup(objectBallsPocketed[0]);
      if (firstInGroup === 'solids' || firstInGroup === 'stripes') {
        nextMyGroup = firstInGroup;
        nextOtherGroup = firstInGroup === 'solids' ? 'stripes' : 'solids';
        newlyAssigned = true;
      }
    }

    // 若因某种原因台面某一方花色已经全空（例如开球直接打完某花色），自动锁定双方花色
    if (!nextMyGroup && !isBreakShot) {
      const remSolids = countRemainingInGroup(finalBalls, 'solids');
      const remStripes = countRemainingInGroup(finalBalls, 'stripes');
      if (remSolids === 0 && remStripes > 0) {
        nextMyGroup = 'solids';
        nextOtherGroup = 'stripes';
      } else if (remStripes === 0 && remSolids > 0) {
        nextMyGroup = 'stripes';
        nextOtherGroup = 'solids';
      }
    }

    const assignedGroups = currentIdx === 0
      ? [nextMyGroup, nextOtherGroup]
      : [nextOtherGroup, nextMyGroup];

    // 4. 连杆/换手判定
    let keepTurn = false;
    if (!isFoul) {
      if (isBreakShot) {
        keepTurn = objectBallsPocketed.length > 0;
      } else if (!currentGroup) {
        keepTurn = objectBallsPocketed.length > 0;
      } else {
        keepTurn = objectBallsPocketed.some(id => getBallGroup(id) === nextMyGroup);
      }
    }

    const nextTurnIndex = keepTurn ? currentIdx : otherIdx;

    return {
      finalBalls,
      pocketedOrder: pocketed,
      isFoul,
      foulReason: isFoul ? foulReason : '',
      cueScratched,
      eightPocketed: false,
      gameOver: false,
      winnerIndex: null,
      winReason: '',
      assignedGroups,
      newlyAssigned,
      keepTurn,
      nextTurnIndex,
      ballInHand: isFoul
    };
  }

  // 计算瞄准延长线与首个碰撞幽灵球预测
  function computeRayPreview(balls, angle) {
    const cue = (balls || []).find(b => b.id === 0);
    if (!cue || cue.pocketed) return null;

    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    // 1. 先算母球中心到达库边反弹界线（含球半径）的距离
    let tRail = Infinity;
    if (dx > 1e-6) tRail = Math.min(tRail, (MAX_X - BALL_R - cue.x) / dx);
    else if (dx < -1e-6) tRail = Math.min(tRail, (MIN_X + BALL_R - cue.x) / dx);
    if (dy > 1e-6) tRail = Math.min(tRail, (MAX_Y - BALL_R - cue.y) / dy);
    else if (dy < -1e-6) tRail = Math.min(tRail, (MIN_Y + BALL_R - cue.y) / dy);
    if (tRail < 0) tRail = 0;

    // 2. 检测与所有在台目标球（圆心距 2*BALL_R）的最近交点
    const combinedR = BALL_R * 2;
    const combinedRSq = combinedR * combinedR;
    let bestT = tRail;
    let hitBall = null;

    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b || b.id === 0 || b.pocketed) continue;
      const ocX = b.x - cue.x;
      const ocY = b.y - cue.y;
      const proj = ocX * dx + ocY * dy;
      if (proj <= 0) continue;

      const perpSq = (ocX * ocX + ocY * ocY) - proj * proj;
      if (perpSq >= combinedRSq) continue;

      const thc = Math.sqrt(combinedRSq - perpSq);
      const tHit = proj - thc;
      if (tHit > 0 && tHit < bestT) {
        bestT = tHit;
        hitBall = b;
      }
    }

    const ghostX = cue.x + dx * bestT;
    const ghostY = cue.y + dy * bestT;

    let targetGuide = null;
    let cueDeflect = null;
    if (hitBall) {
      const tx = hitBall.x - ghostX;
      const ty = hitBall.y - ghostY;
      const tLen = Math.hypot(tx, ty) || 1;
      const nx = tx / tLen;
      const ny = ty / tLen;
      targetGuide = {
        ballId: hitBall.id,
        x1: hitBall.x,
        y1: hitBall.y,
        x2: hitBall.x + nx * 125,
        y2: hitBall.y + ny * 125
      };

      // 母球切线分离方向提示
      const dot = dx * nx + dy * ny;
      const cx = dx - dot * nx;
      const cy = dy - dot * ny;
      const cLen = Math.hypot(cx, cy);
      if (cLen > 0.08) {
        cueDeflect = {
          x1: ghostX,
          y1: ghostY,
          x2: ghostX + (cx / cLen) * 58,
          y2: ghostY + (cy / cLen) * 58
        };
      }
    }

    return {
      startX: cue.x,
      startY: cue.y,
      ghostX,
      ghostY,
      hitBallId: hitBall ? hitBall.id : null,
      targetGuide,
      cueDeflect
    };
  }

  // 检测线段 (ax,ay)->(bx,by) 是否被某颗在台球遮挡（排除 ignoreIds）
  function isSegmentBlocked(balls, ax, ay, bx, by, ignoreIds) {
    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;
    if (abLenSq < 1e-4) return false;
    const clearanceSq = (BALL_R * 1.92) * (BALL_R * 1.92);

    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b || b.pocketed || ignoreIds.has(b.id)) continue;
      const apx = b.x - ax;
      const apy = b.y - ay;
      const t = clamp((apx * abx + apy * aby) / abLenSq, 0, 1);
      if (t <= 0.02 || t >= 0.98) continue;
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = b.x - cx;
      const dy = b.y - cy;
      if (dx * dx + dy * dy < clearanceSq) {
        return true;
      }
    }
    return false;
  }

  // AI 小比熊智能出杆计算
  function computeAIShot(balls, aiGroup, difficulty, isBreakShot) {
    const cue = (balls || []).find(b => b.id === 0);
    if (!cue || cue.pocketed) {
      return { angle: 0, power: 0.65, spinY: 0, spinX: 0 };
    }

    // 开球直接大力冲向三角堆中心附近
    if (isBreakShot) {
      const jitter = difficulty === 'pro' ? 0.015 : 0.04;
      const ang = Math.atan2(250 - cue.y, 725 - cue.x) + (Math.random() - 0.5) * jitter;
      return { angle: ang, power: 0.94, spinY: 0.25, spinX: 0 };
    }

    let targets = [];
    if (!aiGroup) {
      targets = balls.filter(b => !b.pocketed && b.id !== 0 && b.id !== 8);
    } else {
      const own = balls.filter(b => !b.pocketed && getBallGroup(b.id) === aiGroup);
      if (own.length > 0) {
        targets = own;
      } else {
        const eight = balls.find(b => b.id === 8 && !b.pocketed);
        targets = eight ? [eight] : [];
      }
    }

    if (targets.length === 0) {
      return { angle: 0, power: 0.5, spinY: 0, spinX: 0 };
    }

    let bestScore = -Infinity;
    let bestShot = null;

    for (let i = 0; i < targets.length; i++) {
      const tb = targets[i];
      for (let p = 0; p < POCKETS.length; p++) {
        const pk = POCKETS[p];
        const toPkX = pk.x - tb.x;
        const toPkY = pk.y - tb.y;
        const distTbPk = Math.hypot(toPkX, toPkY);
        if (distTbPk < 1) continue;

        const dirPkX = toPkX / distTbPk;
        const dirPkY = toPkY / distTbPk;

        // 幽灵球坐标
        const ghostX = tb.x - dirPkX * (BALL_R * 2);
        const ghostY = tb.y - dirPkY * (BALL_R * 2);
        if (ghostX < MIN_X + BALL_R || ghostX > MAX_X - BALL_R || ghostY < MIN_Y + BALL_R || ghostY > MAX_Y - BALL_R) {
          continue;
        }

        const toGhostX = ghostX - cue.x;
        const toGhostY = ghostY - cue.y;
        const distCueGhost = Math.hypot(toGhostX, toGhostY);
        if (distCueGhost < 1) continue;

        const dirCueX = toGhostX / distCueGhost;
        const dirCueY = toGhostY / distCueGhost;

        // 入射角余弦（越正越好打，切球角超过约 72° 放弃）
        const cutCos = dirCueX * dirPkX + dirCueY * dirPkY;
        if (cutCos <= 0.3) continue;

        const ignore = new Set([0, tb.id]);
        const cueBlocked = isSegmentBlocked(balls, cue.x, cue.y, ghostX, ghostY, ignore);
        const objBlocked = isSegmentBlocked(balls, tb.x, tb.y, pk.x, pk.y, ignore);
        if (cueBlocked || objBlocked) continue;

        const totalDist = distCueGhost + distTbPk;
        const score = cutCos * 120 - totalDist * 0.08 + (pk.isSide ? 6 : 0);

        if (score > bestScore) {
          bestScore = score;
          const power = clamp(0.34 + totalDist / 1650 + (1 - cutCos) * 0.22, 0.36, 0.92);
          bestShot = {
            angle: Math.atan2(dirCueY, dirCueX),
            power,
            spinY: 0,
            spinX: 0,
            targetBallId: tb.id
          };
        }
      }
    }

    // 兜底：找一颗不被遮挡且离母球最近的目标球轻推
    if (!bestShot) {
      let fallbackBall = targets[0];
      let minD = Infinity;
      for (let i = 0; i < targets.length; i++) {
        const tb = targets[i];
        const d = Math.hypot(tb.x - cue.x, tb.y - cue.y);
        const blocked = isSegmentBlocked(balls, cue.x, cue.y, tb.x, tb.y, new Set([0, tb.id]));
        const weighted = blocked ? d + 1200 : d;
        if (weighted < minD) {
          minD = weighted;
          fallbackBall = tb;
        }
      }
      bestShot = {
        angle: Math.atan2(fallbackBall.y - cue.y, fallbackBall.x - cue.x),
        power: clamp(0.45 + minD / 2200, 0.42, 0.78),
        spinY: 0,
        spinX: 0,
        targetBallId: fallbackBall.id
      };
    }

    // 按难度叠加轻量拟人角度误差（casual 略放松让情侣更易赢，pro 更准）
    const maxErr = difficulty === 'pro' ? 0.012 : 0.045;
    bestShot.angle += (Math.random() - 0.5) * 2 * maxErr;
    return bestShot;
  }

  return {
    TABLE_W,
    TABLE_H,
    BALL_R,
    KITCHEN_X,
    MIN_X,
    MAX_X,
    MIN_Y,
    MAX_Y,
    POCKET_R,
    SIDE_POCKET_R,
    POCKETS,
    JAW_POSTS,
    FIXED_DT,
    MAX_SPEED,
    BALL_COLORS,
    getBallGroup,
    cloneBalls,
    createInitialBalls,
    isCuePositionSafe,
    findSafeCuePosition,
    stepPhysics,
    hasMovingBalls,
    createSpinState,
    applyShotVelocity,
    simulateShot,
    evaluateShotOutcome,
    computeRayPreview,
    computeAIShot
  };
});
