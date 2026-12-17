// core.js —— 第 5.5 步：从单页升级为「真正的书」
import * as T from './vendor/three.js';

// 1. 场景
const scene = new T.Scene();
scene.background = new T.Color("#25463f");
scene.fog = new T.FogExp2("#294a43", 0.008);

// 2. 相机（改读 canvas 实际尺寸，为响应式做铺垫）
const camera = new T.PerspectiveCamera(33, 1, 0.1, 175);
const yaw = 0.10, tilt = 0.37, zoom = 1;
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
function popup(x, z, tex, color) {
  const holder = new T.Group();   // 定位层：每帧贴到书页弯曲位置
  const hinge = new T.Group();    // 折缝层：立起/贴平
  const art = new T.Group();      // 内容层：薄纸板

  // 薄纸板：竖着的一块薄片。PlaneGeometry 默认朝 +z（法线朝 +z），
  // 把网格竖起来（绕 x 轴转 -90°，让法线朝 +y 即朝上？不——）
  // 关键：道具要「立」在纸面上，即卡片平面垂直于纸面、面朝相机(+z)。
  // PlaneGeometry 默认法线朝 +z，正是我们要的（面朝相机），所以直接竖立即可。
  // 但要让「底面」贴纸面，卡片整体上移半个高度。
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
  return { holder, hinge, art, x, z };
}

// 四块贴纸牌：左页 L（x 负）、右页 R（x 正）、前页 F、背页 B
// 关键（对齐原项目）：道具不是「挂到某张纸」，而是带一个「有符号 x 坐标」，
// 翻页时通过 x 正负自动判断它当前是否在「正在翻起的那张纸」上。
//   - F 卡：贴在 front 正面（正在离开的右页，x>0 侧），随 front 从右翻到左；
//   - B 卡：贴在 back 背面（同一张纸的反面），随 back 从右翻到左；
//   - L 卡：左页（x<0），静止时立起，翻页时收拢；
//   - R 卡：右页（x>0），静止时立起，翻页时收拢。
const L_card = popup(-3.0, -1.2, makeSticker('L', '#f4ecd8', '#c65138'), 0xffffff);
const R_card = popup(3.0, 1.2, makeSticker('R', '#f4ecd8', '#315e53'), 0xffffff);
const F_card = popup(3.0, -1.2, makeSticker('F', '#efe3c6', '#477b78'), 0xffffff);
const B_card = popup(3.0, 1.2, makeSticker('B', '#e7d9b0', '#9d6541'), 0xffffff);

// 道具列表。每个道具标记它在「翻页瞬间」属于哪一侧：
//   face='front' → 跟随 front 纸页（正在离开的右页，从 +x 翻到 -x）
//   face='back'  → 跟随 back 纸页（同一张纸的背面，从 +x 翻到 -x）
//   face='left'/'right' → 底层平摊页，翻页时收拢但不翻转
const popups = [
  { card: L_card, face: 'left',  x: -3.0, z: -1.2 },
  { card: R_card, face: 'right', x: 3.0,  z: 1.2 },
  { card: F_card, face: 'front', x: 3.0,  z: -1.2 },
  { card: B_card, face: 'back',  x: 3.0,  z: 1.2 },
];

// 每帧更新道具：①用 bent() 贴到所属纸页的弯曲位置 ②停页立起、翻页收拢
// 严格对齐原项目 placeScene 的机制（theatre.js 第 134-148 行）：
//   onLeaf 判断道具是否在翻起的纸上；在则跟随 bent(p)，不在则平摊。
function updatePopups() {
  const n = Math.max(0, Math.min(CHAPTERS - 1, Math.floor(position)));
  const p = position - n;
  const partial = p > 0.00002 && n < CHAPTERS - 1;

  for (const s of popups) {
    const card = s.card;

    if (s.face === 'front' || s.face === 'back') {
      // ===== F / B 卡：绑定到正在翻起的纸（front/back 从 +x 翻到 -x）=====
      if (!partial) {
        // 静止时 front/back 不可见，F/B 卡隐藏
        card.holder.visible = false;
        continue;
      }
      card.holder.visible = true;

      // 跟随翻起的纸：bent 用「正的 x」，因为 front/back 顶点都是 side=1（正 x）
      // p 从 0→1，b.x 从 +r 走到 -r，卡从右翻到左（这正是你要求的「从 right 向 left 移动」）
      const b = bent(Math.abs(s.x), s.z, p);
      card.holder.position.set(b.x, b.y + 0.022, s.z);
      // 跟随纸面切线：front/back 都是 side=1，phi 直接用正
      // 但 back 是背面（reverse），它的朝向要反向（翻面后切线角相差 PI）
      const rot = s.face === 'back' ? b.phi - PI : b.phi;
      card.holder.rotation.z = rot;

      // 翻页时 F/B 卡收拢（贴平到纸面），lift=0
      const sign = s.z < -0.10 ? 1 : -1;
      card.hinge.rotation.x = sign * (1 - 0) * PI * 0.492;
    } else {
      // ===== L / R 卡：底层平摊页 =====
      card.holder.visible = true;

      // 静止时立起；翻页时收拢（rise 从 1 降到 0，给翻页让路）
      const lift = partial ? 0 : 1;

      // 位置：静止/翻页都平摊在纸面（左页 x<0，右页 x>0）
      const b = bent(Math.abs(s.x), s.z, 0);  // p=0 平摊
      card.holder.position.set(s.x, b.y, s.z);
      card.holder.rotation.z = 0;  // 平摊无倾斜

      // 立起/贴平：lift=1 立起，lift=0 贴平（倒下）
      const sign = s.z < -0.10 ? 1 : -1;
      card.hinge.rotation.x = sign * (1 - lift) * PI * 0.492;
    }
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
const CHAPTERS = 5;

function setTarget(t) {
  target = Math.max(0, Math.min(CHAPTERS - 1, t));
  startPos = position;
  animStart = performance.now();
  animating = true;
}

// 每帧更新：把 position 拆成 n + p，驱动四张纸
function updateBook() {
  const n = Math.max(0, Math.min(CHAPTERS - 1, Math.floor(position)));
  const p = position - n;
  const partial = p > 0.00002 && n < CHAPTERS - 1;   // 是否正在翻页

  if (partial) {
    // 翻页中：front/back 临时出现（各用自己的贴纸 F / B）
    front.mesh.visible = true;
    back.mesh.visible = true;
    front.update(p, true);
    back.update(p, true);

    // 底层左右页平摊（各用自己的贴纸 L / R）
    left.update(0, false);
    right.update(0, false);
  } else {
    // 静止：只有左右页显示（贴纸 L / R），front/back 隐藏
    front.mesh.visible = false;
    back.mesh.visible = false;
    left.update(0, false);
    right.update(0, false);
  }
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
  updatePopups();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

document.querySelector('#next')?.addEventListener('click', () => setTarget(target + 1));
document.querySelector('#prev')?.addEventListener('click', () => setTarget(target - 1));
