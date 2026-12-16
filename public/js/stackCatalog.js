/* ============================================================================
 * 星际物件叠叠乐 // STACK_UNIT.06 前后端共用物件库与 Matter.js 物理配置
 * 同时兼容 Node.js (require) 与浏览器环境 (window.StackCatalog)
 * ============================================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.StackCatalog = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 世界基准尺寸（逻辑像素）
  const WORLD_W = 460;
  const WORLD_H = 620;
  const PLATFORM_X = 230;
  const PLATFORM_Y = 548;
  const PLATFORM_W = 224;
  const PLATFORM_H = 26;
  const PLATFORM_TOP_Y = PLATFORM_Y - PLATFORM_H / 2; // 535
  const FALL_Y = 670;
  const FALL_MAX_DX = 295;
  const PX_PER_METER = 48;

  // 通用物理防滑防穿模材质参数
  const BASE_PHYSICS = {
    friction: 0.78,
    frictionStatic: 0.94,
    restitution: 0.05,
    frictionAir: 0.018,
    slop: 0.014,
    density: 0.0022
  };

  // 10 种星际情侣可爱小物件定义
  const ITEMS = [
    {
      id: 'bichon',
      name: '星际比熊崽',
      tag: 'BICHON',
      approxW: 66,
      approxH: 60,
      accent: '#ff701a',
      tip: '软萌稳重，宇航背带底部宽阔好站脚',
      renderOffset: null
    },
    {
      id: 'bone',
      name: '能量骨头',
      tag: 'BONE',
      approxW: 92,
      approxH: 34,
      accent: '#f59e0b',
      tip: '横向跨度大，适合用来锁住两边的塔身',
      renderOffset: null
    },
    {
      id: 'cube',
      name: '机甲魔方',
      tag: 'CUBE',
      approxW: 54,
      approxH: 54,
      accent: '#1565ff',
      tip: '方正稳固，最佳黄金承重地基块',
      renderOffset: null
    },
    {
      id: 'beam',
      name: '霓虹能量条',
      tag: 'BEAM',
      approxW: 112,
      approxH: 26,
      accent: '#ff5e00',
      tip: '超长搭桥利器，小心两端重心失衡',
      renderOffset: null
    },
    {
      id: 'donut',
      name: '星尘甜甜圈',
      tag: 'DONUT',
      approxW: 58,
      approxH: 58,
      accent: '#ff2a85',
      tip: '八角糖霜外形，偏一点就容易滚跑哦',
      renderOffset: null
    },
    {
      id: 'cupcake',
      name: '奶油纸杯蛋糕',
      tag: 'CAKE',
      approxW: 58,
      approxH: 62,
      accent: '#ec4899',
      tip: '底座平坦但顶部奶油呈圆弧状，慎用作地基',
      renderOffset: null
    },
    {
      id: 'ufo',
      name: '反重力飞碟',
      tag: 'UFO',
      approxW: 86,
      approxH: 46,
      accent: '#06b6d4',
      tip: '下宽上凸，能稳定承接横向小件',
      renderOffset: null
    },
    {
      id: 'capsule',
      name: '太空胶囊舱',
      tag: 'CAPSULE',
      approxW: 78,
      approxH: 42,
      accent: '#10b981',
      tip: '圆润胶囊舱，微倾角度容易产生滑移',
      renderOffset: null
    },
    {
      id: 'prism',
      name: '三角棱镜核',
      tag: 'PRISM',
      approxW: 64,
      approxH: 54,
      accent: '#ffd60a',
      tip: '尖顶三角高难挑战！尽量斜放或作塔尖',
      renderOffset: null
    },
    {
      id: 'heart_crate',
      name: '爱心配重箱',
      tag: 'HEART',
      approxW: 64,
      approxH: 48,
      accent: '#f43f5e',
      tip: '高密度配重箱，能稳稳压住下方晃动积木',
      renderOffset: null
    }
  ];

  const ITEM_MAP = {};
  ITEMS.forEach((it) => {
    ITEM_MAP[it.id] = it;
  });

  function getItem(itemId) {
    return ITEM_MAP[itemId] || ITEMS[0];
  }

  /**
   * 统一配置 Matter.js 物理引擎，提高堆叠迭代次数防止高塔穿模抖动
   */
  function createEngine(Matter) {
    const engine = Matter.Engine.create({
      positionIterations: 12,
      velocityIterations: 10,
      constraintIterations: 4
    });
    engine.gravity.x = 0;
    engine.gravity.y = 1.05;
    engine.gravity.scale = 0.001;
    return engine;
  }

  /**
   * 创建静态反重力悬浮平台刚体
   */
  function createPlatformBody(Matter) {
    const plat = Matter.Bodies.rectangle(PLATFORM_X, PLATFORM_Y, PLATFORM_W, PLATFORM_H, {
      isStatic: true,
      chamfer: { radius: 8 },
      friction: 0.92,
      frictionStatic: 1.0,
      restitution: 0.04,
      label: 'stack_platform'
    });
    plat.itemId = 'platform';
    return plat;
  }

  /**
   * 构造各物件的 Matter.Body（保证几何原心与物理质心偏移可计算且前后端一致）
   */
  function buildRawBodyAtOrigin(Matter, itemId) {
    const common = Object.assign({}, BASE_PHYSICS, { label: 'stack_item' });

    switch (itemId) {
      case 'cube': {
        return {
          body: Matter.Bodies.rectangle(0, 0, 54, 54, Object.assign({}, common, { chamfer: { radius: 6 } })),
          offset: { x: 0, y: 0 }
        };
      }
      case 'beam': {
        return {
          body: Matter.Bodies.rectangle(0, 0, 112, 26, Object.assign({}, common, { chamfer: { radius: 5 } })),
          offset: { x: 0, y: 0 }
        };
      }
      case 'heart_crate': {
        return {
          body: Matter.Bodies.rectangle(0, 0, 64, 48, Object.assign({}, common, { chamfer: { radius: 8 }, density: 0.0028 })),
          offset: { x: 0, y: 0 }
        };
      }
      case 'capsule': {
        return {
          body: Matter.Bodies.rectangle(0, 0, 78, 40, Object.assign({}, common, { chamfer: { radius: 16 } })),
          offset: { x: 0, y: 0 }
        };
      }
      case 'donut': {
        return {
          body: Matter.Bodies.polygon(0, 0, 8, 29, Object.assign({}, common, { chamfer: { radius: 4 } })),
          offset: { x: 0, y: 0 }
        };
      }
      case 'prism': {
        // 等腰三角形：底边宽 64，高 54，重心位于底边上方 h/3
        const verts = [
          { x: 0, y: -34 },
          { x: 32, y: 20 },
          { x: -32, y: 20 }
        ];
        const b = Matter.Bodies.fromVertices(0, 0, [verts], common);
        // fromVertices 会自动将其内部质心置为 (0,0)，记录与原图中心(0,0)的偏移
        const minY = b.bounds.min.y;
        const maxY = b.bounds.max.y;
        // 期望图元底边在 +20 处，因此偏移 = -(b.bounds.max.y - 20) 方向对齐
        const offsetY = 20 - maxY; // 这样绘制时使用 offsetY 使视觉三角底边与物理底边重合
        return { body: b, offset: { x: 0, y: -offsetY - 14 + (maxY - minY) * 0 } };
      }
      case 'bone': {
        // 对称复合刚体（中间杆 + 左右双耳圆头），质心精确在 (0,0)
        const shaft = Matter.Bodies.rectangle(0, 0, 72, 16, common);
        const lTop = Matter.Bodies.circle(-35, -8, 10, common);
        const lBot = Matter.Bodies.circle(-35, 8, 10, common);
        const rTop = Matter.Bodies.circle(35, -8, 10, common);
        const rBot = Matter.Bodies.circle(35, 8, 10, common);
        const b = Matter.Body.create({
          parts: [shaft, lTop, lBot, rTop, rBot],
          friction: common.friction,
          frictionStatic: common.frictionStatic,
          restitution: common.restitution,
          frictionAir: common.frictionAir,
          slop: common.slop,
          density: common.density,
          label: 'stack_item'
        });
        return { body: b, offset: { x: -b.position.x, y: -b.position.y } };
      }
      case 'bichon': {
        // 宇航比熊：宽厚下身坐垫 + 圆润大头（带轻微扁平头顶，正中对齐可承接下一件，偏心仍会倾倒）
        const bodyPart = Matter.Bodies.rectangle(0, 14, 52, 28, Object.assign({}, common, { chamfer: { radius: 8 } }));
        const headPart = Matter.Bodies.rectangle(0, -11, 44, 38, Object.assign({}, common, { chamfer: { radius: 13 } }));
        const b = Matter.Body.create({
          parts: [bodyPart, headPart],
          friction: common.friction,
          frictionStatic: common.frictionStatic,
          restitution: common.restitution,
          frictionAir: common.frictionAir,
          slop: common.slop,
          density: common.density,
          label: 'stack_item'
        });
        return { body: b, offset: { x: -b.position.x, y: -b.position.y } };
      }
      case 'cupcake': {
        const cup = Matter.Bodies.trapezoid(0, 14, 52, 28, 0.18, common);
        const cream = Matter.Bodies.rectangle(0, -9, 44, 34, Object.assign({}, common, { chamfer: { radius: 13 } }));
        const b = Matter.Body.create({
          parts: [cup, cream],
          friction: common.friction,
          frictionStatic: common.frictionStatic,
          restitution: common.restitution,
          frictionAir: common.frictionAir,
          slop: common.slop,
          density: common.density,
          label: 'stack_item'
        });
        return { body: b, offset: { x: -b.position.x, y: -b.position.y } };
      }
      case 'ufo': {
        const saucer = Matter.Bodies.rectangle(0, 9, 86, 18, Object.assign({}, common, { chamfer: { radius: 8 } }));
        const dome = Matter.Bodies.rectangle(0, -5, 38, 24, Object.assign({}, common, { chamfer: { radius: 11 } }));
        const b = Matter.Body.create({
          parts: [saucer, dome],
          friction: common.friction,
          frictionStatic: common.frictionStatic,
          restitution: common.restitution,
          frictionAir: common.frictionAir,
          slop: common.slop,
          density: common.density,
          label: 'stack_item'
        });
        return { body: b, offset: { x: -b.position.x, y: -b.position.y } };
      }
      default: {
        return {
          body: Matter.Bodies.rectangle(0, 0, 54, 54, Object.assign({}, common, { chamfer: { radius: 6 } })),
          offset: { x: 0, y: 0 }
        };
      }
    }
  }

  /**
   * 针对 prism 重新用精确顶点重心对齐 offset
   */
  function resolveRenderOffset(Matter, itemId) {
    const item = getItem(itemId);
    if (item.renderOffset) return item.renderOffset;
    if (itemId === 'prism') {
      // 等腰三角顶点：[(0, -36), (32, 18), (-32, 18)]，几何重心 y = (-36 + 18 + 18)/3 = 0!
      // 因为重心本就在 (0,0)，直接把顶点设为重心为 0 即可 100% 精确
      item.renderOffset = { x: 0, y: 0 };
      return item.renderOffset;
    }
    const built = buildRawBodyAtOrigin(Matter, itemId);
    item.renderOffset = built.offset;
    return item.renderOffset;
  }

  /**
   * 创建指定位置和角度的 Matter 刚体
   */
  function createMatterBody(Matter, itemId, x, y, angle) {
    let built;
    if (itemId === 'prism') {
      const common = Object.assign({}, BASE_PHYSICS, { label: 'stack_item' });
      // 顶点重心恰好等于 (0, 0): y = (-36 + 18 + 18)/3 = 0
      const verts = [
        { x: 0, y: -36 },
        { x: 32, y: 18 },
        { x: -32, y: 18 }
      ];
      const b = Matter.Bodies.fromVertices(0, 0, [verts], common);
      built = { body: b, offset: { x: 0, y: 0 } };
    } else {
      built = buildRawBodyAtOrigin(Matter, itemId);
    }

    const body = built.body;
    const meta = getItem(itemId);
    if (!meta.renderOffset) {
      meta.renderOffset = built.offset;
    }

    body.itemId = itemId;
    Matter.Body.setPosition(body, { x: Number(x) || PLATFORM_X, y: Number(y) || 200 });
    Matter.Body.setAngle(body, Number(angle) || 0);
    return body;
  }

  /**
   * 使用线性同余伪随机数生成器生成确定性物件序列
   */
  function createSeededItemQueue(seed, count) {
    let s = (Number(seed) || 202612) >>> 0;
    const nextRand = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const out = [];
    // 前 2 块尽量给好叠稳固的基础物件提升前几手手感
    const starters = ['cube', 'beam', 'heart_crate', 'bichon', 'ufo'];
    let lastId = '';
    for (let i = 0; i < count; i++) {
      let pick;
      if (i === 0) {
        pick = starters[Math.floor(nextRand() * starters.length)];
      } else {
        let guard = 0;
        do {
          pick = ITEMS[Math.floor(nextRand() * ITEMS.length)].id;
          guard++;
        } while (pick === lastId && guard < 5);
      }
      lastId = pick;
      out.push(pick);
    }
    return out;
  }

  /**
   * 实时统计当前塔身高度、重心偏移和稳定度 (0~100)
   */
  function computeTowerMetrics(bodies, platformTopY) {
    const topBase = Number.isFinite(platformTopY) ? platformTopY : PLATFORM_TOP_Y;
    const valid = (bodies || []).filter((b) => b && !b.isStatic && b.hasCollided !== false && b.position && b.position.y < FALL_Y);
    if (valid.length === 0) {
      return {
        count: 0,
        heightPx: 0,
        heightM: 0,
        topY: topBase,
        stability: 100,
        comOffset: 0
      };
    }

    let minTopY = topBase;
    let sumX = 0;
    let maxSpeed = 0;
    let maxAng = 0;

    for (const b of valid) {
      const bMinY = b.bounds ? b.bounds.min.y : (b.position.y - 20);
      if (bMinY < minTopY) minTopY = bMinY;
      sumX += b.position.x;
      const spd = Math.hypot(b.velocity ? b.velocity.x : 0, b.velocity ? b.velocity.y : 0);
      if (spd > maxSpeed) maxSpeed = spd;
      const ang = Math.abs(b.angularVelocity || 0);
      if (ang > maxAng) maxAng = ang;
    }

    const heightPx = Math.max(0, Math.round(topBase - minTopY));
    const heightM = Number((heightPx / PX_PER_METER).toFixed(2));
    const avgX = sumX / valid.length;
    const comOffset = Number((avgX - PLATFORM_X).toFixed(1));

    // 根据重心偏离 + 当前晃动速度评估稳定度 (0~100)
    const comPenalty = Math.min(55, Math.abs(comOffset) * 0.55);
    const motionPenalty = Math.min(45, maxSpeed * 14 + maxAng * 260);
    const stability = Math.max(5, Math.min(100, Math.round(100 - comPenalty - motionPenalty)));

    return {
      count: valid.length,
      heightPx,
      heightM,
      topY: Math.round(minTopY),
      stability,
      comOffset
    };
  }

  /**
   * 辅助：圆角矩形路径
   */
  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  /**
   * 高精潮玩风 2D 矢量绘制每个星际小物件
   * 调用前已 translate(body.x, body.y) 并 rotate(body.angle)
   * 若需要与复合刚体质心精准对齐，会自动应用 renderOffset
   */
  function drawItemArt(ctx, itemId, options) {
    const opts = options || {};
    const meta = getItem(itemId);
    const offset = opts.ignoreOffset ? { x: 0, y: 0 } : (meta.renderOffset || { x: 0, y: 0 });

    ctx.save();
    ctx.translate(offset.x, offset.y);

    switch (itemId) {
      case 'cube': {
        // 钴蓝机甲魔方（54x54）
        const g = ctx.createLinearGradient(-27, -27, 27, 27);
        g.addColorStop(0, '#3b82f6');
        g.addColorStop(1, '#1d4ed8');
        roundRectPath(ctx, -27, -27, 54, 54, 8);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        // 内框凹槽
        roundRectPath(ctx, -20, -20, 40, 40, 5);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // 中心发光青核
        ctx.save();
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ecfeff';
        ctx.beginPath();
        ctx.arc(-2, -2, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 四角银螺丝
        ctx.fillStyle = '#e2e8f0';
        [[-18, -18], [18, -18], [-18, 18], [18, 18]].forEach(([sx, sy]) => {
          ctx.beginPath();
          ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      }

      case 'beam': {
        // 霓虹能量条（112x26）
        const g = ctx.createLinearGradient(-56, -13, 56, 13);
        g.addColorStop(0, '#f8fafc');
        g.addColorStop(0.5, '#cbd5e1');
        g.addColorStop(1, '#94a3b8');
        roundRectPath(ctx, -56, -13, 112, 26, 6);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#1e293b';
        ctx.stroke();

        // 橙色能量核灯窗
        roundRectPath(ctx, -38, -7, 76, 14, 4);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        const barG = ctx.createLinearGradient(-34, 0, 34, 0);
        barG.addColorStop(0, '#ff5e00');
        barG.addColorStop(0.5, '#ffd60a');
        barG.addColorStop(1, '#ff5e00');
        roundRectPath(ctx, -34, -4, 68, 8, 3);
        ctx.fillStyle = barG;
        ctx.fill();

        // 两端橙色封帽
        ctx.fillStyle = '#ff5e00';
        roundRectPath(ctx, -54, -10, 10, 20, 3);
        ctx.fill();
        roundRectPath(ctx, 44, -10, 10, 20, 3);
        ctx.fill();
        break;
      }

      case 'heart_crate': {
        // 爱心配重箱（64x48）
        const g = ctx.createLinearGradient(-32, -24, 32, 24);
        g.addColorStop(0, '#ff6b8b');
        g.addColorStop(1, '#e11d48');
        roundRectPath(ctx, -32, -24, 64, 48, 9);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#1e293b';
        ctx.stroke();

        // 金属加固腰带
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(-31, -4, 62, 8);

        // 中心纯白爱心徽章
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.bezierCurveTo(-15, 2, -16, -12, -6, -12);
        ctx.bezierCurveTo(-1, -12, 0, -6, 0, -6);
        ctx.bezierCurveTo(0, -6, 1, -12, 6, -12);
        ctx.bezierCurveTo(16, -12, 15, 2, 0, 12);
        ctx.fill();

        // 螺丝点缀
        ctx.fillStyle = '#ffe4e6';
        [[-23, -16], [23, -16], [-23, 16], [23, 16]].forEach(([sx, sy]) => {
          ctx.beginPath();
          ctx.arc(sx, sy, 2, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      }

      case 'capsule': {
        // 薄荷绿太空胶囊舱（78x40）
        const g = ctx.createLinearGradient(-39, -20, 39, 20);
        g.addColorStop(0, '#4ade80');
        g.addColorStop(0.5, '#10b981');
        g.addColorStop(1, '#059669');
        roundRectPath(ctx, -39, -20, 78, 40, 18);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        // 舱窗玻璃
        roundRectPath(ctx, -20, -11, 40, 22, 10);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        roundRectPath(ctx, -17, -8, 34, 16, 8);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();

        // 玻璃高光与星星
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.ellipse(-7, -3, 7, 2.5, -0.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'donut': {
        // 星尘甜甜圈（外半径 29，八边形近似）
        const r = 29;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI * 2) / 8 + Math.PI / 8;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#f5cfa0';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#1e293b';
        ctx.stroke();

        // 玫红糖霜圈
        ctx.beginPath();
        ctx.arc(0, -1, 22, 0, Math.PI * 2);
        ctx.fillStyle = '#ff4796';
        ctx.fill();

        // 彩针糖粒
        const sprinkles = [
          [-11, -11, '#fde047', 0.5],
          [10, -12, '#38bdf8', -0.4],
          [-14, 5, '#ffffff', 1.1],
          [13, 6, '#a3e635', -0.8],
          [1, 14, '#fde047', 0.2]
        ];
        sprinkles.forEach(([sx, sy, col, rot]) => {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(rot);
          ctx.fillStyle = col;
          roundRectPath(ctx, -3.5, -1.5, 7, 3, 1.5);
          ctx.fill();
          ctx.restore();
        });

        // 中间镂空圈
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        ctx.strokeStyle = '#fcd34d';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }

      case 'prism': {
        // 亮黄三角棱镜核（重心 (0,0)，顶点 (0,-36),(32,18),(-32,18)）
        const g = ctx.createLinearGradient(0, -36, 0, 18);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.55, '#ffd60a');
        g.addColorStop(1, '#f59e0b');
        ctx.beginPath();
        ctx.moveTo(0, -36);
        ctx.lineTo(32, 18);
        ctx.lineTo(-32, 18);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#111317';
        ctx.stroke();

        // 内部棱镜折射三角
        ctx.beginPath();
        ctx.moveTo(0, -19);
        ctx.lineTo(15, 10);
        ctx.lineTo(-15, 10);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fill();
        ctx.strokeStyle = '#111317';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 中心发光核心
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(0, 1, 4.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'bone': {
        // 能量骨头（对称）
        const drawKnob = (kx, ky) => {
          ctx.beginPath();
          ctx.arc(kx, ky, 10, 0, Math.PI * 2);
          ctx.fillStyle = '#fffbeb';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#1e293b';
          ctx.stroke();
        };
        drawKnob(-35, -8);
        drawKnob(-35, 8);
        drawKnob(35, -8);
        drawKnob(35, 8);

        roundRectPath(ctx, -37, -8, 74, 16, 4);
        ctx.fillStyle = '#fef3c7';
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 擦除内接缝并用柔和米白覆盖
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(-35, -6, 70, 12);

        // 中央橙色能量环
        roundRectPath(ctx, -10, -9, 20, 18, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'cupcake': {
        // 奶油纸杯蛋糕
        // 下半杯体
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(26, 0);
        ctx.lineTo(20, 28);
        ctx.lineTo(-20, 28);
        ctx.closePath();
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        // 纸杯竖褶纹
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.5;
        [-10, 0, 10].forEach((lx) => {
          ctx.beginPath();
          ctx.moveTo(lx * 1.1, 2);
          ctx.lineTo(lx * 0.85, 26);
          ctx.stroke();
        });

        // 顶部草莓奶油圆顶
        ctx.beginPath();
        ctx.arc(0, -8, 22, 0, Math.PI * 2);
        ctx.fillStyle = '#fbcfe8';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        // 奶油褶皱高光
        ctx.fillStyle = '#fdf2f8';
        ctx.beginPath();
        ctx.ellipse(-6, -15, 9, 5, -0.3, 0, Math.PI * 2);
        ctx.fill();

        // 顶上小樱桃
        ctx.beginPath();
        ctx.arc(0, -25, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ef4444';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }

      case 'ufo': {
        // 反重力飞碟
        // 上玻璃穹顶
        ctx.beginPath();
        ctx.arc(0, -5, 19, Math.PI, 0);
        ctx.closePath();
        const domeG = ctx.createLinearGradient(0, -24, 0, -4);
        domeG.addColorStop(0, '#bae6fd');
        domeG.addColorStop(1, '#06b6d4');
        ctx.fillStyle = domeG;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        // 穹顶高光
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.beginPath();
        ctx.ellipse(-6, -14, 5, 2.5, -0.5, 0, Math.PI * 2);
        ctx.fill();

        // 宽金属飞碟底座
        const discG = ctx.createLinearGradient(0, 0, 0, 18);
        discG.addColorStop(0, '#f8fafc');
        discG.addColorStop(1, '#94a3b8');
        roundRectPath(ctx, -43, 0, 86, 18, 9);
        ctx.fillStyle = discG;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        // 飞碟指示灯珠
        [-26, -13, 0, 13, 26].forEach((lx, idx) => {
          ctx.fillStyle = idx % 2 === 0 ? '#ffd60a' : '#22d3ee';
          ctx.beginPath();
          ctx.arc(lx, 9, 2.6, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      }

      case 'bichon': {
        // 星际小比熊崽：宇航背带身体 + 蓬松大头 + 发光蓝项圈
        // 下身坐垫部分
        roundRectPath(ctx, -24, 2, 48, 26, 9);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#3f2e26';
        ctx.stroke();

        // 橙白宇航背带
        roundRectPath(ctx, -20, 6, 40, 18, 6);
        ctx.fillStyle = '#ff6b1a';
        ctx.fill();
        roundRectPath(ctx, -13, 9, 26, 12, 4);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();

        // 项圈与冰蓝核心挂坠
        ctx.fillStyle = '#ff5e00';
        ctx.fillRect(-16, 3, 32, 5);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 左右毛茸茸垂耳
        ctx.fillStyle = '#fffdf8';
        ctx.strokeStyle = '#3f2e26';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(-20, -8, 7, 11, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(20, -8, 7, 11, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 圆滚滚白色狗头
        ctx.beginPath();
        ctx.arc(0, -10, 21, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#3f2e26';
        ctx.stroke();

        // 腮红
        ctx.fillStyle = 'rgba(255, 130, 160, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-10, -5, 4, 2.3, 0, 0, Math.PI * 2);
        ctx.ellipse(10, -5, 4, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // 圆亮黑眼睛
        ctx.fillStyle = '#1f1612';
        ctx.beginPath();
        ctx.arc(-7, -11, 2.6, 0, Math.PI * 2);
        ctx.arc(7, -11, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-7.8, -11.9, 0.9, 0, Math.PI * 2);
        ctx.arc(6.2, -11.9, 0.9, 0, Math.PI * 2);
        ctx.fill();

        // 黑鼻子 + 小甜嘴
        ctx.fillStyle = '#1f1612';
        ctx.beginPath();
        ctx.ellipse(0, -6.5, 3, 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1f1612';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(-2, -3.5, 2, 0.1, Math.PI - 0.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(2, -3.5, 2, 0.1, Math.PI - 0.1);
        ctx.stroke();
        break;
      }

      default: {
        roundRectPath(ctx, -24, -24, 48, 48, 8);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  return {
    WORLD_W,
    WORLD_H,
    PLATFORM_X,
    PLATFORM_Y,
    PLATFORM_W,
    PLATFORM_H,
    PLATFORM_TOP_Y,
    FALL_Y,
    FALL_MAX_DX,
    PX_PER_METER,
    BASE_PHYSICS,
    ITEMS,
    getItem,
    createEngine,
    createPlatformBody,
    createMatterBody,
    resolveRenderOffset,
    createSeededItemQueue,
    computeTowerMetrics,
    drawItemArt
  };
});
