// core.js —— 第 5.5 步：从单页升级为「真正的书」
import * as T from './vendor/three.js';

// 1. 场景
const scene = new T.Scene();
scene.background = new T.Color("#25463f");
scene.fog = new T.FogExp2("#294a43", 0.008);

// 2. 相机（改读 canvas 实际尺寸，为响应式做铺垫）
const camera = new T.PerspectiveCamera(33, 1, 0.1, 175);
// 相机参数改为可变量：yaw=水平环绕角、tilt=俯仰角、zoom=缩放
// 拖拽鼠标改 yaw/tilt（环绕观察），滚轮改 zoom（拉远/推进）
let yaw = 0.10, tilt = 0.37, zoom = 1;
const canvas = document.querySelector('canvas');
function cameraPlace() {
  const w = canvas.clientWidth, h = canvas.clientHeight, aspect = w / h;
  camera.aspect = aspect;
  const span = 14.38;
  const height = Math.max(7.4, span / aspect);
  const dist = height / (2 * Math.tan(camera.fov * Math.PI / 360)) / zoom;
  const cy = 1.65;
  camera.position.set(
    dist * Math.sin(yaw) * Math.cos(tilt),
    cy + dist * Math.sin(tilt),
    dist * Math.cos(yaw) * Math.cos(tilt)
  );
  camera.lookAt(0, cy, 0);
  camera.updateProjectionMatrix();
}
cameraPlace();

// 3. 渲染器
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;

// 灯光
scene.add(new T.HemisphereLight(0xfff7e5, 0xc8b797, 2.38));
const light = new T.DirectionalLight(0xffe9c9, 2.57);
light.position.set(-6, 10, 6);
light.castShadow = true;
light.shadow.mapSize.set(2048, 2048);
Object.assign(light.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 29 });
scene.add(light);
const fill = new T.DirectionalLight(0xc3e5ed, 0.83);
fill.position.set(5, 5, -5);
scene.add(fill);

// 桌面
const table = new T.Mesh(
  new T.PlaneGeometry(360, 360),
  new T.MeshLambertMaterial({ color: "#889b8e" })
);
table.rotation.x = -Math.PI / 2;
table.position.y = -0.40;
table.receiveShadow = true;
scene.add(table);

// 纸张尺寸常量
const W = 5.90, D = 6.88, Y = .036, PI = Math.PI;

// camber：纸张浅拱形修正（对齐原项目）
function camber(r) {
  return .17 * (1 - Math.exp(-r * 2.9)) * (1 - .73 * (r / W) ** 1.5);
}

// smooth：smoothstep 区间映射（对齐原项目 theatre.js 第 10 行）
const bound = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const u = bound((x - a) / (b - a)); return u * u * (3 - 2 * u); };

// bent：纸张弯曲核心（对齐原项目，含 camber）
function bent(r, z, p) {
  const k = .60 * Math.sin(PI * p);
  const a = PI * p + Math.sin(PI * p) * (-.29 + .17 * z / D);
  const phi = a + k * r / W;
  let x = r * Math.cos(a), y = r * Math.sin(a);
  if (Math.abs(k) > .00001) {
    x = W * (Math.sin(phi) - Math.sin(a)) / k;
    y = W * (Math.cos(a) - Math.cos(phi)) / k;
  }
  return { x: x - Math.sin(phi) * Math.cos(phi) * camber(r), y: Y + y + Math.cos(phi) ** 2 * camber(r), phi };
}

// leaf(side, reverse)：一张可复用的纸（第 5.5-A）
// side=1 右页 / -1 左页；reverse=true 背页（从反面被看到）
function leaf(side, reverse = false) {
  const nx = 26, nz = 6;
  const geo = new T.BufferGeometry();
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const uv = [];
  const inds = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      uv.push(reverse || side < 0 ? 1 - i / nx : i / nx, 1 - j / nz);
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        inds.push(...(side < 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
      }
    }
  }
  const attr = new T.BufferAttribute(pos, 3);
  attr.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(inds);

  const mat = new T.MeshLambertMaterial({ side: reverse ? T.BackSide : T.FrontSide });
  const mesh = new T.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  // setMap(tex)：给这张纸贴一张图（对齐原项目 setMap 的贴图部分）
  function setMap(tex) {
    if (mat.map !== tex) {
      mat.map = tex;
      mat.needsUpdate = true;
    }
  }

  function update(p, isTurn) {
    let idx = 0;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const r = W * i / nx;
        const z = D * (j / nz - 0.5);
        const q = bent(r, z, isTurn ? p : 0);
        pos[idx++] = side * q.x;
        pos[idx++] = q.y + (isTurn ? 0.022 : 0);
        pos[idx++] = z;
      }
    }
    attr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  update(0, false);
  return { mesh, update, setMap };
}

// 四张纸：左/右/前/背（第 5.5-B）
const left = leaf(-1), right = leaf(1), front = leaf(1), back = leaf(1, true);
[left, right, front, back].forEach(s => scene.add(s.mesh));

// 给纸页画一张「贴纸」（用 Canvas 画，含文字 + 方向箭头，方便观察翻转/镜像）
function makeSticker(label, bg, fg) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');

  // 底色（米白纸色，四周留一圈）
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // 对角线 + 边框，帮助观察「左右镜像」
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 464);
  ctx.beginPath();
  ctx.moveTo(24, 24); ctx.lineTo(488, 488);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(488, 24); ctx.lineTo(24, 488);
  ctx.stroke();

  // 左上角画一个实心三角箭头（方向锚点，能一眼看出是否被镜像）
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(70, 70); ctx.lineTo(70, 150); ctx.lineTo(150, 70);
  ctx.closePath();
  ctx.fill();

  // 中央大字标签
  ctx.fillStyle = fg;
  ctx.font = 'bold 180px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 256);

  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

// ===== 立体书「立起/贴平」道具（对齐原项目 plant + placeScene）=====
// 原项目模型：道具的 x 是「离书脊的有符号距离」（负=左页，正=右页），
// holder 独立加到 scene，每帧用 bent() 算位置；hinge.rotation.x 控制立起/贴平。
// popup(x, z, tex, color)：在书页 (x, z) 处种一块薄纸板（三层铰链 holder→hinge→art）
// 返回带 height/radius 测量值的锚点对象（对齐原项目 plant() 第 159-162 行）
function popup(x, z, tex, color) {
  const holder = new T.Group();   // 定位层：每帧贴到书页弯曲位置
  const hinge = new T.Group();    // 折缝层：立起/贴平
  const art = new T.Group();      // 内容层：薄纸板

  // 薄纸板：竖着的一块薄片，面朝相机(+z)，底面贴纸面（上移半个高度）
  const card = new T.Mesh(
    new T.PlaneGeometry(1.2, 1.2),
    new T.MeshLambertMaterial({ map: tex, color, side: T.DoubleSide })
  );
  card.position.y = 0.6;   // 上移半个高度，让底面贴纸面
  card.castShadow = true;
  card.receiveShadow = true;
  art.add(card);

  holder.add(hinge);
  hinge.add(art);
  scene.add(holder);

  // 测量道具的 height / radius（对齐原项目 plant() 第 161 行）
  // height：道具「立起」时占的高度（bounds.max.y）
  // radius：道具离书脊的距离（x + 宽度中心偏移），用于 lift 的 clearance 计算
  const bounds = new T.Box3().setFromObject(art);
  const height = bounds.isEmpty() ? 1 : bounds.max.y;
  const radius = Math.max(.30, Math.abs(x + (bounds.isEmpty() ? 0 : (bounds.min.x + bounds.max.x) * .5)));

  return { holder, hinge, art, x, z, y: .015, height, radius };
}

// ===== 分章场景组结构（对齐原项目 makeSet + placeScene）=====
// 每个章节 n 有自己的一组道具 anchors；道具「带一个有符号 x 坐标」，
// 翻页时通过 onLeaf = partial && (incoming ? a.x<0 : a.x>0) 判断它是否在翻起的纸上。
// 当前是「分章占位」：每章放 1~2 块贴纸牌，用颜色/字母区分，将来替换为原项目
// 的 gate/bridge/library/mill/beacon 等真实场景道具（学习占位 → 对齐实现）。

// 章节总数（对齐原项目 chapters 数组长度 = 5）
const CHAPTERS = 5;

// 5 章占位道具：每章在左页放一块、右页放一块，用不同颜色/字母区分章节
// 颜色取自原项目调色板 C 的一部分，字母 = 章节首字母
const chapterDefs = [
  { id: 'Valley Post',   color: '#c65138', label: 'V' },  // 山谷驿站
  { id: 'Ribbon Ferry',  color: '#477b78', label: 'R' },  // 丝带渡口
  { id: 'The Archive',   color: '#e7b959', label: 'A' },  // 档案馆
  { id: 'Signal Mill',   color: '#548461', label: 'S' },  // 信号磨坊
  { id: 'Gull Point',    color: '#647e87', label: 'G' },  // 鸥岬
];

// 每个章节一个场景组（对齐原项目 groups[n]）：组内含该章所有道具的 holder，
// 组本身控制整章可见性；翻页时「离开的章」和「到达的章」两组同时存在。
const sets = chapterDefs.map((def, n) => {
  const anchors = [];
  // 左页道具（x<0）：属于「到达页」时 incoming=true 才贴到翻起的纸
  const leftAnchor = popup(-3.0, -1.2, makeSticker(def.label, '#f4ecd8', def.color), 0xffffff);
  // 右页道具（x>0）：属于「离开页」时 outgoing 才贴到翻起的纸
  const rightAnchor = popup(3.0, 1.2, makeSticker(def.label, '#efe3c6', def.color), 0xffffff);
  anchors.push(leftAnchor, rightAnchor);

  // 场景组：把该章所有道具 holder 装进一个 group，控制整章显隐
  const group = new T.Group();
  anchors.forEach(a => group.add(a.holder));
  group.visible = (n === 0);  // 初始只有第 0 章可见
  scene.add(group);
  return { anchors, group };
});

// 每帧更新道具：①用 bent() 贴到所属纸页的弯曲位置 ②停页立起、翻页收拢
// 严格对齐原项目 placeScene（theatre.js 第 134-148 行）：
//   - onLeaf 判断道具是否在翻起的纸上（incoming 方向区分离开页/到达页）
//   - 位置用 space + 旋转矩阵修正（道具立起占据的高度空间随纸页切线旋转）
//   - lift 是「分层避让」算法：clearance + smooth + hinge.scale 压缩防穿插
//   - 关键：lift 对所有道具生效（不分 onLeaf），翻页时离开章全部倒下、到达章全部立起
function placeScene(n, rise, p, incoming, partial) {
  const set = sets[n];
  set.group.visible = true;

  for (const a of set.anchors) {
    // 是否在「正在翻起的那张纸」上：
    //   incoming（正在到达的章）：左页道具（x<0）在翻起的纸上
    //   !incoming（正在离开的章）：右页道具（x>0）在翻起的纸上
    const onLeaf = partial && (incoming ? a.x < 0 : a.x > 0);

    // ① 位置：在翻起的纸上 → 用 bent(p) 算弯曲位置；否则平摊在纸面
    const loc = onLeaf ? bent(Math.abs(a.x), a.z, p) : { x: a.x, y: Y + camber(Math.abs(a.x)), phi: 0 };
    const rotation = onLeaf ? loc.phi - (incoming ? PI : 0) : 0;
    const space = a.y + 0.017;  // 道具底面抬升 + 安全间隙
    a.holder.position.set(
      loc.x - Math.sin(rotation) * space,
      loc.y + (onLeaf ? 0.022 : 0) + Math.cos(rotation) * space,
      a.z
    );
    a.holder.rotation.z = rotation;

    // ② lift：道具立起量（0=倒下贴平，1=完全立起）
    //    翻页时：离开章（incoming=false）随 p 从立起→倒下（lift 1→0）
    //            到达章（incoming=true）随 p 从倒下→立起（lift 0→1）
    //    用 smoothstep 让「倒下→立起」铰链翻转平滑且明显
    let lift;
    if (partial) {
      const open = incoming ? p : 1 - p;   // 纸页开合进度：离开章 1→0，到达章 0→1
      lift = smooth(0.05, 0.95, open);      // 全程平滑过渡，倒下/立起更连贯
    } else {
      lift = rise;                          // 静止：立起（rise=1）
    }
    a.lift = lift;

    // ③ 立起/贴平：hinge.rotation.x 从 -88.5°（贴平纸面、牌面朝上）→ 0°（竖直立起）
    //    牌默认法线朝 +z（正对相机），绕 x 轴转 -90° 让法线朝 +y（牌面朝上平贴纸面）
    //    这是原项目道具「倒下收拢」的真实姿态：贴平纸面，让翻起的纸页能从上面盖过
    a.hinge.rotation.x = -1 * (1 - lift) * PI * 0.492;

    // ④ 高度压缩防穿插（对齐原项目第 146-147 行）
    const run = D / 2 + Math.abs(a.z) - 0.23;
    const packed = Math.min(1, run / Math.max(0.01, a.height));
    a.hinge.scale.set(1, packed + (1 - packed) * lift, 0.014 + 0.986 * lift);
  }
}

// 每帧更新：把 position 拆成 n + p，驱动四张纸 + 分章场景组
function updateBook() {
  const n = Math.max(0, Math.min(CHAPTERS - 1, Math.floor(position)));
  const p = position - n;
  const partial = p > 0.00002 && n < CHAPTERS - 1;   // 是否正在翻页

  if (partial) {
    // 翻页中：front/back 临时出现，实现三页同现
    front.mesh.visible = true;
    back.mesh.visible = true;
    front.update(p, true);
    back.update(p, true);
    left.update(0, false);
    right.update(0, false);

    // 同时处理两个章节：离开的章 n（incoming=false）+ 到达的章 n+1（incoming=true）
    sets.forEach(s => s.group.visible = false);
    const rise = smooth(.09, .85, 1 - p);
    if (rise > 0.001) placeScene(n, rise, p, false, true);
    const arriving = smooth(.09, .85, p);
    if (arriving > 0.001) placeScene(n + 1, arriving, p, true, true);
  } else {
    // 静止：只有当前章节显示，front/back 隐藏
    front.mesh.visible = false;
    back.mesh.visible = false;
    left.update(0, false);
    right.update(0, false);
    sets.forEach((s, i) => s.group.visible = (i === n));
    placeScene(n, 1, 0, false, false);
  }
}

// board()：书壳的每一块（第 5.5-C，对齐原项目 board）
function board(x, y, w, h, d, col) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: col }));
  m.position.set(x, y, 0);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// 左右两块书壳：封面 + 内层 + 书页侧边 9 层
for (const s of [-1, 1]) {
  board(s * (W / 2 + .01), -.319, W + .21, .105, D + .31, '#904b36');  // 封面
  board(s * (W / 2 + .01), -.267, W + .23, .035, D + .33, '#cd8859');  // 封面内层
  for (let i = 0; i < 9; i++) {  // 9 层薄片，模拟一叠纸的厚度
    const extra = Math.sin(i * 2) * .011;
    board(s * (W / 2 + .016), -.24 + i * .029, W + .018 + extra, .029, D + .048 + extra,
      i % 3 === 0 ? '#c7ad83' : i % 3 === 1 ? '#e8d1a4' : '#f7e3b9');
  }
}

// 中缝 + 缝线
const seam = board(0, Y + .029, .038, .012, D, '#907754');
seam.receiveShadow = true;
for (let z = -D * .44; z < D * .48; z += .44) {
  const stitch = new T.Mesh(new T.BoxGeometry(.069, .018, .082), new T.MeshLambertMaterial({ color: '#a58b64' }));
  stitch.position.set(0, Y + .042, z);
  stitch.rotation.y = .4;
  scene.add(stitch);
}

// 书脊 + 丝带书签
const spine = board(0, -.29, .32, .16, D + .3, '#8f4d37');
spine.rotation.z = .018;
const bookmark = new T.Shape();
bookmark.moveTo(0, 0); bookmark.lineTo(.28, 0); bookmark.lineTo(.28, .91);
bookmark.lineTo(.14, .75); bookmark.lineTo(0, .91); bookmark.closePath();
const ribbon = new T.Mesh(new T.ShapeGeometry(bookmark), new T.MeshLambertMaterial({ color: '#bd563e', side: T.DoubleSide }));
ribbon.rotation.x = PI / 2; ribbon.rotation.z = -.10; ribbon.position.set(.41, -.225, D * .5 - .03);
scene.add(ribbon);

// ===== 第 5.5-D：position = n + p 状态拆分 + 翻页三页同现 =====
// position 是「全局翻页位置」，n=章节(0~4)，p=本章翻页进度(0~1)
let position = 0;
let target = 0;
let animating = false;
let animStart = 0;
let startPos = 0;
const DURATION = 1000;

function setTarget(t) {
  target = Math.max(0, Math.min(CHAPTERS - 1, t));
  startPos = position;
  animStart = performance.now();
  animating = true;
}

// 4. 渲染循环
function tick() {
  if (animating) {
    const now = performance.now();
    const t = Math.min(1, (now - animStart) / DURATION);
    const eased = t * t * (3 - 2 * t);
    position = startPos + (target - startPos) * eased;
    if (t >= 1) { animating = false; position = target; }
  }
  updateBook();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

document.querySelector('#next')?.addEventListener('click', () => setTarget(target + 1));
document.querySelector('#prev')?.addEventListener('click', () => setTarget(target - 1));

// ===== 相机调试交互：拖拽环绕 + 滚轮缩放 =====
// 目的：方便调试时从任意角度、任意距离观察书页和道具的立起/倒下状态。
// 实现：只改 yaw / tilt / zoom 三个参数，再调 cameraPlace() 重算相机位置。
//   - 拖拽（按住左键移动）：水平移动改 yaw（环绕），垂直移动改 tilt（俯仰）
//   - 滚轮：改 zoom（拉远 / 推进），限制在合理区间内避免穿模或飞出
const TILT_MIN = 0.05, TILT_MAX = 1.35;   // 俯仰角范围（避免翻到书底下或头顶）
const ZOOM_MIN = 0.35, ZOOM_MAX = 4.0;    // 缩放范围

let dragging = false;
let lastX = 0, lastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);   // 捕获指针，拖出 canvas 也能持续接收事件
  canvas.style.cursor = 'grabbing';
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  // 水平拖动 → 环绕（yaw）；垂直拖动 → 俯仰（tilt）
  // 系数：拖满约一个 canvas 宽度 ≈ 环绕半圈，手感适中
  yaw += dx * 0.006;
  tilt = bound(tilt + dy * 0.004, TILT_MIN, TILT_MAX);
  cameraPlace();
});

canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  canvas.releasePointerCapture(e.pointerId);
  canvas.style.cursor = 'grab';
});

canvas.addEventListener('pointercancel', () => {
  dragging = false;
  canvas.style.cursor = 'grab';
});

// 滚轮缩放：向下滚 = 拉远，向上滚 = 推进
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = Math.exp(-e.deltaY * 0.0012);  // 指数缩放，手感平滑
  zoom = bound(zoom * factor, ZOOM_MIN, ZOOM_MAX);
  cameraPlace();
}, { passive: false });

canvas.style.cursor = 'grab';   // 提示可拖拽
