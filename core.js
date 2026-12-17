// core.js
import * as T from './vendor/three.js';

// 1. 场景
const scene = new T.Scene();
scene.background = new T.Color("#25463f");        // 原项目背景色（比 #2A493F 略深）
scene.fog = new T.FogExp2("#294a43", 0.008);       // 指数雾：让远处融入背景，产生纵深感

// 2. 相机（透视相机：视野、宽高比、近平面、远平面）
// 严格照抄原项目 cameraPlace()：视线目标在书页上方 cy 高度，带方位角/俯仰角
const camera = new T.PerspectiveCamera(33, 1, 0.1, 175);
const yaw = 0.10, tilt = 0.37, zoom = 1;
function cameraPlace() {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  camera.aspect = aspect;
  const span = 14.38;                                   // 原项目桌面宽度
  const height = Math.max(7.4, span / aspect);          // 视口高度（保证书页完整入镜）
  const dist = height / (2 * Math.tan(camera.fov * Math.PI / 360)) / zoom;
  const cy = 1.65;                                      // 视线目标高度（书页上方）
  camera.position.set(
    dist * Math.sin(yaw) * Math.cos(tilt),
    cy + dist * Math.sin(tilt),
    dist * Math.cos(yaw) * Math.cos(tilt)
  );
  camera.lookAt(0, cy, 0);
  camera.updateProjectionMatrix();
}
cameraPlace();

// 3. 渲染器（挂到 canvas）
const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true });
renderer.outputColorSpace = T.SRGBColorSpace;   // 关键：开启 sRGB 色彩空间，否则颜色发灰偏白
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; // 开启阴影计算
renderer.shadowMap.type = T.PCFSoftShadowMap;   // 柔和阴影（对齐原项目）

// 灯光（对齐原项目：半球光 + 暖色平行光 + 冷色补光）
scene.add(new T.HemisphereLight(0xfff7e5, 0xc8b797, 2.38));  // 半球光：天空暖白、地面暖褐
const light = new T.DirectionalLight(0xffe9c9, 2.57);         // 暖色主光
light.position.set(-6, 10, 6);
light.castShadow = true;
light.shadow.mapSize.set(2048, 2048);
scene.add(light);
const fill = new T.DirectionalLight(0xc3e5ed, 0.83);          // 冷色补光
fill.position.set(5, 5, -5);
scene.add(fill);

// 桌面（对齐原项目：灰绿色大平面地面，沉到书页下方）
const table = new T.Mesh(
  new T.PlaneGeometry(360, 360),
  new T.MeshStandardMaterial({ color: "#889b8e" })  // 原项目灰绿色，与深绿背景协调
);
table.rotation.x = -Math.PI / 2;  // 平躺成地面
table.position.y = -0.40;         // 原项目：沉到书页下方
table.receiveShadow = true;
scene.add(table);

// 纸张尺寸常量
const W = 5.90, D = 6.88, Y = .036, PI = Math.PI;
// 占位：今天不实现拱起，最终要对齐原项目 camber(r)=.17*(1-exp(-r*2.9))*(1-.73*(r/W)**1.5)
function camber(r) { return 0; }

function bent(r, z, p) {
  const k = .60 * Math.sin(PI * p); //弯曲强度
  const a = PI * p + Math.sin(PI * p) * (-.29 + .17 * z / D); //基准转角
  const phi = a + k * r / W; //实际转角

  let x = r * Math.cos(a), y = r * Math.sin(a);
  if (Math.abs(k) > .00001) {
    x = W * (Math.sin(phi) - Math.sin(a)) / k;
    y = W * (Math.cos(a) - Math.cos(phi)) / k;
  }
  return { x, y: Y + y, phi };

}

function leaf(side, reverse = false) {
  const nx = 26, nz = 6;
  const geo = new T.BufferGeometry();
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const uv = [];
  const inds = [];

  // ① 填 uv 和索引（注意 side<0 时索引绕序要反向，保证左页法线朝上）
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      uv.push(reverse || side < 0 ? 1 - i / nx : i / nx, 1 - j / nz);
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        inds.push(...(side < 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
      }
    }
  }

  // ② 设置 position / uv / index
  const attr = new T.BufferAttribute(pos, 3);
  attr.setUsage(T.DynamicDrawUsage);        // 动态更新的提示
  geo.setAttribute('position', attr);
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(inds);

  // ③ 材质：Lambert，reverse 时用 BackSide（背页朝下看）
  const mat = new T.MeshLambertMaterial({ side: reverse ? T.BackSide : T.FrontSide });
  const mesh = new T.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.frustumCulled = false;   // 关闭剔除（后面会说为什么）

  // ④ 每张纸自己的更新函数：p=局部翻页进度, isTurn=是否正在翻
  function update(p, isTurn) {
    let idx = 0;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const r = W * i / nx;
        const z = D * (j / nz - 0.5);
        const q = bent(r, z, isTurn ? p : 0);   // 翻页时弯曲，平摊时 p=0 平直
        pos[idx++] = side * q.x;                 // ← 关键：side 决定左右镜像
        pos[idx++] = q.y + (isTurn ? 0.022 : 0); // 翻页时抬高一点点避免和桌面打架
        pos[idx++] = z;
      }
    }
    attr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  update(0, false);   // 先初始化成平直
  return { mesh, update };
}


//创建动态网格mesh
const geo = buildSheet();
const page = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xf4ecd8, side: T.DoubleSide }));
page.castShadow = true;
page.receiveShadow = true;
scene.add(page);

//pos翻动
let pos = 0; //当前进度
let target = 0; //目标进度
let totalPages = 5; //总页数(设置五页)

let animating = false; //是否正在翻页
let animStart = 0; //动画开始时间
let startPos = 0; //动画开始时的pos值(记住翻页前的pos值，避免出现指数循环无法到达重点)

const DURATION = 1000; //翻页动画持续时间(ms)

//翻页设置目标值，以及改变动画开始状态
function setTarget(t) {
  target = Math.max(0, Math.min(totalPages - 1, t)); //限制目标值在0~(总页数-1)之间，防止越界
  startPos = pos; //记录翻页前的pos值
  animStart = performance.now();//记录开始时间
  animating = true; //开始动画

}

function updateSheet() {
  const arr = geo.attributes.position.array;
  const nx = 26, nz = 6;
  let i = 0;
  for (let iz = 0; iz <= nz; iz++) {
    const z = (iz / nz - 0.5) * D;      // z 从 -D/2 到 +D/2
    for (let ix = 0; ix <= nx; ix++) {
      const r = (ix / nx) * W;          // r 从 0 到 W（离书脊距离）
      const b = bent(r, z, pos);
      arr[i++] = b.x;
      arr[i++] = b.y;
      arr[i++] = z;                      // ← 注意：z 用这里的变量，不是 b.z
    }
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
}

// ===== 第 5 步：纸片道具（三层铰链 holder→hinge→art）=====
// 说明：道具是「薄纸板」（薄片，厚度极薄），不是厚方块；材质对齐原项目用 Lambert+flatShading+DoubleSide

// 道具材质：Lambert（哑光卡纸）+ flatShading（棱角分明）+ 双面
function propMat(color) {
  return new T.MeshLambertMaterial({ color, flatShading: true, side: T.DoubleSide });
}

// plant(r, z, buildArt)：种一个道具在书页的 (r, z) 位置（r=离书脊距离，z=书脊方向）
// 注意：这里存的是「书页坐标 (r, z)」，不是世界坐标；每帧由 updateProps 用 bent() 算世界位置
function plant(r, z, buildArt) {
  const holder = new T.Group();   // 定位层：每帧更新到书页弯曲后的世界位置
  const hinge = new T.Group();    // 折缝层：负责「立起/倒下」的旋转
  const art = new T.Group();      // 内容层：道具长什么样
  holder.add(hinge);
  hinge.add(art);
  buildArt(art);                  // 在 art 里搭几何（薄纸板）
  scene.add(holder);
  return { holder, hinge, art, r, z };
}

// 搭一个山坡：绿色薄纸板（厚度 0.04，像一片竖着的硬纸板）
function buildHill(art) {
  const hill = new T.Mesh(
    new T.BoxGeometry(1.2, 0.6, 0.04),   // 深(厚度)只有 0.04，是薄片
    propMat(0x6c9892)
  );
  hill.position.y = 0.3;          // 抬高一半高度，让底边贴书页
  hill.castShadow = true;
  hill.receiveShadow = true;
  art.add(hill);
}

// 搭一个房子：房体 + 屋顶（都是薄纸板，厚度 0.04）
function buildHouse(art) {
  const body = new T.Mesh(
    new T.BoxGeometry(1.0, 0.7, 0.04),   // 薄片
    propMat(0xe7c58b)
  );
  body.position.y = 0.35;
  body.castShadow = true;
  body.receiveShadow = true;
  art.add(body);

  const roof = new T.Mesh(
    new T.BoxGeometry(1.2, 0.5, 0.04),   // 薄片
    propMat(0x9d6541)
  );
  roof.position.y = 0.9;
  roof.rotation.z = Math.PI / 4;   // 旋转 45°，变成尖顶
  roof.castShadow = true;
  roof.receiveShadow = true;
  art.add(roof);
}

// 种两个道具在书页上（r=离书脊距离 0~5.9，z=书脊方向 -3.44~+3.44）
const hill = plant(2.2, -1.5, buildHill);
const house = plant(3.5, 1.2, buildHouse);
const props = [hill, house];     // 存起来，每帧更新位置和立起状态

// 每帧更新：①用 bent() 把道具贴到书页弯曲后的位置 ②旋转 hinge 让道具立起/倒下
function updateProps() {
  // lift：翻开程度。pos 是整数（平躺）时=0，翻到一半=1
  const lift = Math.sin(Math.PI * (pos % 1));
  for (const a of props) {
    // ① 贴书页：算道具在书页弯曲状态下的实际位置
    const b = bent(a.r, a.z, pos);
    a.holder.position.set(b.x, b.y, a.z);
    a.holder.rotation.z = b.phi;   // 让道具跟着书页倾斜

    // ② 立起/倒下：lift=0 时 rotation.x=±88.5°(平贴)，lift=1 时=0(立起)
    a.hinge.rotation.x = (a.z < -0.10 ? 1 : -1) * (1 - lift) * PI * 0.492;
  }
}

// 4. 渲染循环
function tick() {
  if (animating) {
    const now = performance.now();
    const t = Math.min(1, (now - animStart) / DURATION);//t从0到1，超时截断为1

    const eased = t * t * (3 - 2 * t); //缓动效果
    pos = startPos + (target - startPos) * eased; //精确插值

    if (t >= 1) {
      animating = false; //动画结束
      pos = target; //确保最终值精确到目标值
    }
  }




  updateSheet();   // 每帧重算顶点，让纸弯曲
  updateProps();   // 每帧更新道具立起/倒下
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

document.querySelector('#next')?.addEventListener('click', () => setTarget(target + 1));
document.querySelector('#prev')?.addEventListener('click', () => setTarget(target - 1));
