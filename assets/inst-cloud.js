/* 研究所页背景：可交互的飞机点云
   ────────────────────────────────────────────────────────────────
   交互：左键（或单指）拖动旋转 · 滚轮缩放 · 双击回到初始视角
   实现：纯 Canvas 2D + 手写透视投影，点云由程序化生成，
        不下载模型文件、不依赖任何第三方库（双击本地 HTML 也能看）。
   只在页面存在 #instCloud 时运行；其他页面引用本文件不会有任何动作。
   ════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';
  const canvas = document.getElementById('instCloud');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  /* ── 一、生成一架飞机的点云 ─────────────────────────────────────
     尺寸按窄体客机比例（机身长 36 m，翼展 32 m）。
     机身沿轴线打「环形扫描线」，翼面随机撒点并在前后缘加密——
     这样看起来像真实的结构光 / 激光扫描数据，而不是均匀噪声球。 */

  // 固定种子的伪随机：每次刷新都是同一架飞机，不会看着像数据在乱跳
  let seed = 20261123;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const raw = [];                       // 平铺存放 [x,y,z, x,y,z, ...]
  const put = (x, y, z) => { raw.push(x, y, z); };

  // 触屏设备（基本都是手机）算力和电池弱一档：点数整体减半，转动照样流畅
  const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const DENS = COARSE ? 0.5 : 1;

  // 机身半径与轴线高度：机头椭球收口 → 等直段 → 尾锥收口并上翘
  const fusR = x => {
    if (x > 13.8) {
      const k = Math.min(1, (x - 13.8) / 4.3);
      return 1.95 * Math.sqrt(Math.max(0, 1 - k * k));
    }
    if (x > -9) return 1.95;
    const k = Math.min(1, (-9 - x) / 9);
    return 1.95 * (1 - 0.8 * Math.pow(k, 0.75));
  };
  const fusY = x => (x < -9 ? 1.5 * Math.pow((-9 - x) / 9, 2) : 0);

  // 机身：64 道环，半径大处点更密（和扫描仪的采样密度一致）
  for (let i = 0; i <= 64 * DENS; i++) {
    const x = 17.6 - 35.4 * (i / 64) + (rnd() - 0.5) * 0.22;
    const r = fusR(x), baseY = fusY(x);
    if (r < 0.1) { put(x, baseY, 0); continue; }
    const n = Math.round((16 + 52 * (r / 1.95)) * DENS);
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + (rnd() - 0.5) * 0.05;
      const rr = r * (0.995 + (rnd() - 0.5) * 0.02);
      put(x + (rnd() - 0.5) * 0.16, baseY + rr * Math.cos(a), rr * Math.sin(a));
    }
  }

  /* 主翼：后掠 + 上反 + 翼型厚度。
     s = 0 翼根 → 1 翼尖，c = 0 前缘 → 1 后缘。 */
  const wing = side => {
    for (let i = 0; i < 760 * DENS; i++) {
      const s = Math.pow(rnd(), 0.75);
      const c = rnd();
      const chord = 8.4 - 6.4 * s;
      const x = (4.4 - 15.6 * s) - c * chord;
      const half = (0.52 - 0.37 * s) * Math.sin(Math.PI * Math.pow(c, 0.62));
      const y = (-1.5 + 2.25 * s) + (rnd() < 0.55 ? half : -half);
      put(x, y, side * (0.4 + s * 15.2) + (rnd() - 0.5) * 0.12);
    }
    // 前缘 / 后缘各补一条加密线，让翼型轮廓清楚
    for (let i = 0; i < 200 * DENS; i++) {
      const s = rnd(), c = i % 2 ? 0.004 : 0.994;
      const chord = 8.4 - 6.4 * s;
      const x = (4.4 - 15.6 * s) - c * chord;
      const half = (0.52 - 0.37 * s) * Math.sin(Math.PI * Math.pow(c, 0.62));
      put(x, (-1.5 + 2.25 * s) + (rnd() < 0.5 ? half : -half),
        side * (0.4 + s * 15.2) + (rnd() - 0.5) * 0.08);
    }
  };
  wing(1);
  wing(-1);

  // 平尾：安装在尾锥两侧
  const stab = side => {
    for (let i = 0; i < 220 * DENS; i++) {
      const s = rnd();
      const c = rnd();
      const chord = 4.5 - 2.6 * s;
      const x = (-10.6 - 3.4 * s) - c * chord;
      const half = (0.19 - 0.1 * s) * Math.sin(Math.PI * Math.pow(c, 0.62));
      put(x, (0.95 + 0.45 * s) + (rnd() < 0.5 ? half : -half), side * (0.1 + s * 6.2));
    }
  };
  stab(1);
  stab(-1);

  // 垂尾：薄片，沿 z 方向给一点厚度
  for (let i = 0; i < 320 * DENS; i++) {
    const s = Math.pow(rnd(), 0.85);
    const c = rnd();
    const chord = 5.9 - 3.1 * s;
    const x = (-11.6 - 5.6 * s) - c * chord;
    const half = 0.06 * Math.sin(Math.PI * Math.pow(c, 0.62)) + 0.02;
    put(x, 1.1 + s * 7.1, (rnd() < 0.5 ? half : -half));
  }

  // 两台翼吊发动机：短舱外表面
  [1, -1].forEach(side => {
    const zc = side * 6.6, yc = -2.5;
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const x = 2.7 - 5.0 * t;
      const r = 1.28 + 0.26 * Math.sin(Math.PI * t);     // 进气道略粗
      for (let j = 0; j < 21 * DENS; j++) {
        const a = (j / 21) * Math.PI * 2 + rnd() * 0.05;
        put(x + (rnd() - 0.5) * 0.08, yc + r * Math.cos(a), zc + r * Math.sin(a));
      }
    }
  });

  /* ── 二、归一化：最长边缩到 1，渲染时只和缩放系数打交道 ── */
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (let i = 0; i < raw.length; i += 3) {
    const x = raw[i], y = raw[i + 1], z = raw[i + 2];
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
    if (y < by0) by0 = y; if (y > by1) by1 = y;
    if (z < bz0) bz0 = z; if (z > bz1) bz1 = z;
  }
  const midX = (bx0 + bx1) / 2, midY = (by0 + by1) / 2, midZ = (bz0 + bz1) / 2;
  const norm = 1 / Math.max(bx1 - bx0, by1 - by0, bz1 - bz0);
  const N = raw.length / 3;
  const P = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i += 3) {
    P[i] = (raw[i] - midX) * norm;
    P[i + 1] = (raw[i + 1] - midY) * norm;
    P[i + 2] = (raw[i + 2] - midZ) * norm;
  }

  /* ── 三、视角状态与交互 ── */
  const HOME = { yaw: -0.52, pitch: 0.34, zoom: 1 };
  let yaw = HOME.yaw, pitch = HOME.pitch, zoom = HOME.zoom;
  let dragging = false, spin = !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  let w = 0, h = 0, dpr = 1;
  const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);

  const resize = () => {
    const box = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(box.width));
    h = Math.max(1, Math.round(box.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);     // 2 倍封顶，省点显存
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    draw();
  };

  /* ── 四、绘制：手写透视投影，按深度分 10 档透明度 ── */
  const draw = () => {
    if (!w || !h) return;
    const wide = w >= 880;
    // unit 决定飞机在屏幕上的大小；窄屏改为居中、按宽度撑满
    const unit = wide ? Math.min(w * 0.68, h * 1.15) : Math.min(w * 1.55, h * 0.9);
    const ox = w * (wide ? 0.67 : 0.5);
    const oy = h * (wide ? 0.5 : 0.38);
    const dist = 2.45;                       // 相机距离（模型最长边 = 1）
    const focal = unit * 1.32 * zoom;

    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const cpt = Math.cos(pitch), spt = Math.sin(pitch);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    let n = 0;
    for (let i = 0, p = 0; i < N; i++, p += 3) {
      const x = P[p], y = P[p + 1], z = P[p + 2];
      const rx = x * cyw + z * syw;              // 绕 Y 轴：左右旋转
      const rz = z * cyw - x * syw;
      const ry = y * cpt - rz * spt;             // 绕 X 轴：俯仰
      const zz = y * spt + rz * cpt;
      const zc = dist - zz;                      // 到相机的距离
      if (zc < 0.5) continue;
      const k = focal / zc;
      const sx = ox + rx * k, sy = oy - ry * k;
      if (sx < -8 || sx > w + 8 || sy < -8 || sy > h + 8) continue;
      px[n] = sx; py[n] = sy;
      let t = (dist + 0.5 - zc);                 // 0 最远 .. 1 最近
      pz[n] = t < 0 ? 0 : t > 1 ? 1 : t;
      n++;
    }

    // 分 10 档：只切换 10 次 fillStyle，几千个点也不掉帧
    for (let b = 0; b < 10; b++) {
      const lo = b / 10, hi = (b + 1) / 10;
      const t = (lo + hi) / 2;
      const a = (0.3 + 0.62 * t).toFixed(3);
      const r = Math.round(126 + 60 * t), g = Math.round(202 + 46 * t), bl = Math.round(230 + 25 * t);
      ctx.fillStyle = `rgba(${r},${g},${bl},${a})`;
      const size = 0.9 + 1.15 * t;
      for (let i = 0; i < n; i++) {
        const d = pz[i];
        if (d < lo || d >= hi) continue;
        ctx.fillRect(px[i], py[i], size, size);
      }
    }
  };

  /* ── 五、动画：默认缓慢自转，用户一动手就停（交还控制权） ── */
  let rafId = 0, ticking = false;
  const tick = () => {
    if (spin) yaw += 0.0022;
    draw();
    if (spin || dragging) rafId = requestAnimationFrame(tick);
    else { ticking = false; rafId = 0; }
  };
  const kick = () => { if (!ticking) { ticking = true; rafId = requestAnimationFrame(tick); } };

  /* ── 六、鼠标 / 触摸交互 ── */
  let lastX = 0, lastY = 0, pointerId = null;

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;   // 只认左键
    dragging = true;
    spin = false;
    pointerId = e.pointerId;
    lastX = e.clientX; lastY = e.clientY;
    canvas.classList.add('is-dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 老浏览器忽略 */ }
    e.preventDefault();
    kick();
  });

  canvas.addEventListener('pointermove', e => {
    if (!dragging || e.pointerId !== pointerId) return;
    yaw += (e.clientX - lastX) * 0.0075;
    pitch = Math.max(-1.15, Math.min(1.15, pitch + (e.clientY - lastY) * 0.006));
    lastX = e.clientX; lastY = e.clientY;
    if (!ticking) { ticking = true; tick(); }   // 手动拖动时自己驱动重绘
  });

  const endDrag = e => {
    if (!dragging || (e && e.pointerId !== pointerId)) return;
    dragging = false;
    canvas.classList.remove('is-dragging');
    if (e && e.pointerId !== undefined) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* 已自动释放 */ }
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    spin = false;
    zoom = Math.max(0.45, Math.min(3.4, zoom * Math.exp(-e.deltaY * 0.0014)));
    if (!ticking) { ticking = true; tick(); }
  }, { passive: false });

  canvas.addEventListener('dblclick', () => {
    yaw = HOME.yaw; pitch = HOME.pitch; zoom = HOME.zoom;
    if (!ticking) { ticking = true; tick(); }
  });

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(rafId); ticking = false; rafId = 0; }
    else { resize(); kick(); }
  });

  // 触屏没有滚轮：提示文案换成拖动
  const hint = document.querySelector('.inst-hint');
  if (hint && window.matchMedia && matchMedia('(pointer: coarse)').matches) {
    hint.textContent = '拖动旋转 · 双击复位';
  }

  resize();
  kick();
})();
