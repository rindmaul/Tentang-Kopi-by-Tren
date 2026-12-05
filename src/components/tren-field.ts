import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { TREN_STEPS as STEPS } from "./tren-field-steps";

/**
 * Adegan 3D panggung TREN ("medan sinyal"): bidang titik yang beriak di
 * sekitar perangkat, sinar emas yang berpindah antar menara (auto-switch),
 * lalu bidang menggulung menjadi bola dunia. Seluruh gerak ditentukan oleh
 * satu angka progres (0–1) dari scroll; lihat tren-field-steps.ts.
 */
export type TrenField = {
  setProgress: (progress: number) => void;
  dispose: () => void;
};
type Options = {
  /** Label "Sinyal terkuat" yang mengikuti menara aktif. */
  tag?: HTMLElement | null;
  /** Satu frame diam, tanpa loop animasi (prefers-reduced-motion). */
  still?: boolean;
};
type Tower = {
  node: T.Mesh<T.OctahedronGeometry, T.MeshBasicMaterial>;
  beam: T.Mesh<T.TubeGeometry, T.MeshBasicMaterial> | null;
  window: readonly number[] | null;
};

const GOLD = 0xe6b54c;
const SILVER = 0xc9cdd4;
/** Lebar (px) di bawah ini memakai komposisi potret. */
const NARROW = 880;
const GRID = 156;
const FIELD_SIZE = 16;
const GLOBE_RADIUS = 1.9;
const GLOBE_Y = 2.25;
const DEVICE_SCALE = 4.3;

/** Posisi menara [x, z, tinggi]. Tiga pertama mendapat sinar emas bergiliran. */
const TOWERS_WIDE: ReadonlyArray<readonly [number, number, number]> = [
  [0.9, -2.6, 1.1],
  [-1.5, -3.5, 1.2],
  [0.5, -5.2, 1.25],
  [-4.3, -1.7, 1.15],
  [4.6, -3.2, 1.2],
  [-3.5, 1.9, 1.0],
];
const TOWERS_NARROW: ReadonlyArray<readonly [number, number, number]> = [
  [1.25, -2.4, 1.1],
  [-1.3, -3.6, 1.2],
  [0.95, -5.0, 1.3],
  [-2.3, -1.2, 1.0],
  [2.5, -4.4, 1.15],
];

const DEVICE_MODEL = "/models/tren/tren-mobile-red.glb";
/** Tinggi model sebelum dikalikan DEVICE_SCALE. */
const DEVICE_HEIGHT = 0.23;

function disposeObject(root: T.Object3D) {
  root.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    object.geometry.dispose();
    for (const material of Array.isArray(object.material)
      ? object.material
      : [object.material]) {
      for (const value of Object.values(material))
        if (value instanceof T.Texture) value.dispose();
      material.dispose();
    }
  });
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (a: number, b: number, x: number) => clamp01((x - a) / (b - a));
const smooth = (a: number, b: number, x: number) => {
  const t = ramp(a, b, x);
  return t * t * (3 - 2 * t);
};
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const bell = (w: readonly number[], x: number) =>
  smooth(w[0], w[1], x) * (1 - smooth(w[2], w[3], x));

/** Studio gelap: softbox putih dan satu strip emas untuk pantulan logam. */
function studioEnvironment(renderer: T.WebGLRenderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new T.Scene();
  const owned: Array<T.BufferGeometry | T.Material> = [];
  const add = (geometry: T.BufferGeometry, material: T.MeshBasicMaterial) => {
    owned.push(geometry, material);
    const mesh = new T.Mesh(geometry, material);
    room.add(mesh);
    return mesh;
  };
  add(
    new T.SphereGeometry(60, 16, 8),
    new T.MeshBasicMaterial({ color: 0x020203, side: T.BackSide }),
  );
  const panel = (
    w: number,
    h: number,
    color: number,
    gain: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const material = new T.MeshBasicMaterial({ color, side: T.DoubleSide });
    material.color.multiplyScalar(gain);
    const mesh = add(new T.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
  };
  panel(16, 6, 0xffffff, 5.5, 0, 13, 3);
  panel(3, 16, 0xe2e9ff, 4.5, -13, 2, 5);
  panel(2.6, 14, 0xffc56a, 5, 13, 1, -4);
  panel(10, 2.5, 0xffffff, 2.2, 0, -4, 13);
  const target = pmrem.fromScene(room, 0.035);
  owned.forEach((item) => item.dispose());
  pmrem.dispose();
  return target;
}

const POINTS_VERTEX = /* glsl */ `
  uniform float uTime, uMorph, uSize, uMax, uSpin;
  attribute vec3 aSphere;
  varying float vGlow;
  varying float vFade;
  void main() {
    vec3 p = position;
    float d = length(p.xz);
    float wave = sin(d * 2.6 - uTime * 1.4);
    float env = exp(-d * 0.2);
    p.y += 0.2 * wave * env;
    float crest = smoothstep(0.5, 1.0, wave) * env;
    float c = cos(uSpin), s = sin(uSpin);
    vec3 q = aSphere;
    q.xz = vec2(q.x * c - q.z * s, q.x * s + q.z * c);
    // Titik dekat perangkat terangkat lebih dulu.
    float m = clamp(uMorph * 1.72 - d * 0.0625, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);
    vec3 r = mix(p, q, m);
    r.y += sin(m * 3.14159) * 0.5;
    vec4 mv = modelViewMatrix * vec4(r, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uSize * (1.0 + crest * 1.8 * (1.0 - m)) / -mv.z, 1.0, uMax);
    vGlow = crest * (1.0 - m);
    vFade = mix(smoothstep(8.0, 4.0, d), 1.0, m) * smoothstep(70.0, 9.0, -mv.z);
  }
`;
const POINTS_FRAGMENT = /* glsl */ `
  uniform float uAlpha;
  varying float vGlow;
  varying float vFade;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.12, r);
    float g = clamp(vGlow * 1.7, 0.0, 1.0);
    vec3 color = mix(vec3(0.72, 0.74, 0.78), vec3(0.96, 0.75, 0.33), g);
    gl_FragColor = vec4(color, a * vFade * uAlpha * mix(0.42, 1.0, g));
  }
`;

export function createTrenField(
  host: HTMLElement,
  { tag = null, still = false }: Options = {},
): TrenField {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const owned: Array<{ dispose: () => void }> = [];
  const own = <V extends { dispose: () => void }>(value: V) => {
    owned.push(value);
    return value;
  };
  const scene = new T.Scene();
  const environment = own(studioEnvironment(renderer));
  scene.environment = environment.texture;
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 140);

  /* --- titik: posisi awal di bidang, tujuan di bola (pemetaan luas-sama) --- */
  const plane = new Float32Array(GRID * GRID * 3);
  const sphere = new Float32Array(GRID * GRID * 3);
  for (let j = 0, k = 0; j < GRID; j += 1)
    for (let i = 0; i < GRID; i += 1, k += 3) {
      const u = i / (GRID - 1);
      const v = j / (GRID - 1);
      plane[k] = (u - 0.5) * FIELD_SIZE;
      plane[k + 2] = (v - 0.5) * FIELD_SIZE;
      const longitude = u * Math.PI * 2;
      const y = 1 - 2 * v;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      sphere[k] = GLOBE_RADIUS * ring * Math.cos(longitude);
      sphere[k + 1] = GLOBE_Y + GLOBE_RADIUS * y;
      sphere[k + 2] = GLOBE_RADIUS * ring * Math.sin(longitude);
    }
  const pointsGeometry = own(new T.BufferGeometry());
  pointsGeometry.setAttribute("position", new T.BufferAttribute(plane, 3));
  pointsGeometry.setAttribute("aSphere", new T.BufferAttribute(sphere, 3));
  const uniforms = {
    uTime: { value: 0 },
    uMorph: { value: 0 },
    uSize: { value: 30 },
    uMax: { value: 8 },
    uAlpha: { value: 1 },
    uSpin: { value: 0 },
  };
  const points = new T.Points(
    pointsGeometry,
    own(
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: POINTS_VERTEX,
        fragmentShader: POINTS_FRAGMENT,
      }),
    ),
  );
  points.frustumCulled = false;
  scene.add(points);

  /*
   * --- perangkat di pusat medan: TREN MOBILE merah (model GLB asli) ---
   * Tabung grafit di bawah ini hanya pengganti sementara selama model dimuat,
   * dan tetap dipakai bila model gagal dimuat.
   */
  const device = new T.Group();
  const placeholder = new T.Group();
  const body = new T.Mesh(
    own(new T.CylinderGeometry(1, 1, 0.2, 72, 1, true)),
    own(
      new T.MeshStandardMaterial({
        color: 0x474c54,
        metalness: 0.92,
        roughness: 0.33,
        envMapIntensity: 1.35,
      }),
    ),
  );
  body.scale.set(0.05, 1, 0.04);
  body.position.y = 0.1;
  const darkMaterial = own(
    new T.MeshStandardMaterial({
      color: 0x07080a,
      metalness: 0.4,
      roughness: 0.42,
    }),
  );
  const cap = new T.Mesh(own(new T.CircleGeometry(1, 72)), darkMaterial);
  cap.rotation.x = -Math.PI / 2;
  cap.scale.set(0.05, 0.04, 1);
  cap.position.y = 0.2;
  const badge = new T.Mesh(own(new T.CircleGeometry(0.011, 32)), darkMaterial);
  badge.position.set(0, 0.078, 0.0402);
  const lamp = new T.Mesh(
    own(new T.CircleGeometry(0.0022, 16)),
    own(new T.MeshBasicMaterial({ color: GOLD, toneMapped: false })),
  );
  lamp.position.set(0, 0.052, 0.0403);
  placeholder.add(body, cap, badge, lamp);
  device.add(placeholder);
  scene.add(device);
  let deviceModel: T.Object3D | null = null;
  new GLTFLoader()
    .loadAsync(DEVICE_MODEL)
    .then((gltf) => {
      const model = gltf.scene;
      if (destroyed) return disposeObject(model);
      // Berdiri di y = 0 dengan tinggi DEVICE_HEIGHT.
      const bounds = new T.Box3().setFromObject(model);
      const size = bounds.getSize(new T.Vector3());
      const center = bounds.getCenter(new T.Vector3());
      const fit = DEVICE_HEIGHT / size.y;
      model.scale.setScalar(fit);
      model.position.set(-center.x * fit, -bounds.min.y * fit, -center.z * fit);
      deviceModel = model;
      device.remove(placeholder);
      device.add(model);
      wake();
    })
    .catch(() => {
      // Pengganti tetap tampil.
    });

  /* --- menara jaringan + sinar emas ke menara terkuat --- */
  const towerGroup = new T.Group();
  scene.add(towerGroup);
  const stemMaterial = own(
    new T.MeshBasicMaterial({
      color: SILVER,
      toneMapped: false,
      transparent: true,
      opacity: 0.5,
    }),
  );
  const nodeGeometry = own(new T.OctahedronGeometry(0.07));
  const silver = new T.Color(SILVER);
  const gold = new T.Color(GOLD);
  let towers: Tower[] = [];
  let towerAssets: Array<{ dispose: () => void }> = [];
  const buildTowers = (narrow: boolean) => {
    towerGroup.clear();
    towerAssets.forEach((item) => item.dispose());
    towerAssets = [];
    const keep = <V extends { dispose: () => void }>(value: V) => {
      towerAssets.push(value);
      return value;
    };
    towers = (narrow ? TOWERS_NARROW : TOWERS_WIDE).map(([x, z, h], index) => {
      const stem = new T.Mesh(
        keep(new T.BoxGeometry(0.014, h, 0.014)),
        stemMaterial,
      );
      stem.position.set(x, h / 2, z);
      const node = new T.Mesh(
        nodeGeometry,
        keep(
          new T.MeshBasicMaterial({
            color: SILVER,
            toneMapped: false,
            transparent: true,
          }),
        ),
      );
      node.position.set(x, h + 0.07, z);
      towerGroup.add(stem, node);
      const window = STEPS.beams[index] ?? null;
      let beam: Tower["beam"] = null;
      if (window) {
        const from = new T.Vector3(0, DEVICE_HEIGHT * DEVICE_SCALE + 0.06, 0);
        const to = node.position.clone();
        const mid = from.clone().lerp(to, 0.5);
        mid.y += 1.15;
        beam = new T.Mesh(
          keep(
            new T.TubeGeometry(
              new T.QuadraticBezierCurve3(from, mid, to),
              56,
              0.011,
              6,
            ),
          ),
          keep(
            new T.MeshBasicMaterial({
              color: GOLD,
              toneMapped: false,
              transparent: true,
              opacity: 0,
            }),
          ),
        );
        towerGroup.add(beam);
      }
      return { node, beam, window };
    });
  };

  /* --- busur emas antar titik pada bola --- */
  const arcs = new T.Group();
  arcs.position.set(0, GLOBE_Y, 0);
  scene.add(arcs);
  const arcMaterial = own(
    new T.MeshBasicMaterial({
      color: GOLD,
      toneMapped: false,
      transparent: true,
    }),
  );
  const dotMaterial = own(
    new T.MeshBasicMaterial({
      color: GOLD,
      toneMapped: false,
      transparent: true,
    }),
  );
  const dotGeometry = own(new T.SphereGeometry(0.03, 10, 8));
  const ARC_SEGMENTS = 56;
  const ARC_SIDES = 5;
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const randomUnit = () => {
    const y = random() * 1.3 - 0.65;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    return new T.Vector3(ring * Math.cos(angle), y, ring * Math.sin(angle));
  };
  const arcMeshes: Array<T.Mesh<T.TubeGeometry, T.MeshBasicMaterial>> = [];
  while (arcMeshes.length < 9) {
    const a = randomUnit();
    const b = randomUnit();
    const angle = a.angleTo(b);
    if (angle < 0.6 || angle > 2) continue;
    const path: T.Vector3[] = [];
    for (let step = 0; step <= 24; step += 1) {
      const f = step / 24;
      const point = a
        .clone()
        .multiplyScalar(Math.sin((1 - f) * angle) / Math.sin(angle))
        .add(b.clone().multiplyScalar(Math.sin(f * angle) / Math.sin(angle)));
      path.push(
        point.multiplyScalar(GLOBE_RADIUS * (1 + 0.2 * Math.sin(Math.PI * f))),
      );
    }
    const arc = new T.Mesh(
      own(
        new T.TubeGeometry(
          new T.CatmullRomCurve3(path),
          ARC_SEGMENTS,
          0.0075,
          ARC_SIDES,
        ),
      ),
      arcMaterial,
    );
    arcs.add(arc);
    arcMeshes.push(arc);
    for (const end of [a, b]) {
      const dot = new T.Mesh(dotGeometry, dotMaterial);
      dot.position.copy(end).multiplyScalar(GLOBE_RADIUS);
      arcs.add(dot);
    }
  }

  const key = new T.DirectionalLight(0xffffff, 2.6);
  key.position.set(-3, 5, 6);
  const rim = new T.DirectionalLight(0xffc56a, 6);
  rim.position.set(4, 2, -5);
  scene.add(key, rim, new T.AmbientLight(0xffffff, 0.6));

  /* --- keadaan --- */
  let progress = 0;
  let width = 0;
  let height = 0;
  let narrow = false;
  let frame = 0;
  let visible = false;
  let destroyed = false;
  let contextLost = false;
  const projected = new T.Vector3();
  const look = new T.Vector3();

  const draw = (now: number) => {
    if (!width || !height) return;
    const time = still ? 2 : now / 1000;
    const p = progress;
    const morph = smooth(STEPS.morph[0], STEPS.morph[1], p);
    const eased = easeInOut(morph);

    uniforms.uTime.value = time;
    uniforms.uMorph.value = morph;
    uniforms.uSize.value = height * pixelRatio * (narrow ? 0.02 : 0.026);
    uniforms.uMax.value = 7 * pixelRatio;
    uniforms.uSpin.value = (still ? 0 : time * 0.06) + p * 1.6;
    arcs.rotation.y = -uniforms.uSpin.value;

    // Kamera: rendah di atas medan, lalu mundur membingkai bola.
    const orbit = ramp(0.14, 0.54, p);
    const settle = smooth(0.1, 0.3, p);
    const fieldX = Math.sin(orbit * 0.9) * (narrow ? 1.1 : 2.4);
    const fieldY = lerp(1.25, 2.2, orbit);
    const fieldZ = lerp(narrow ? 8.4 : 7.4, narrow ? 7.6 : 6.3, orbit);
    const globeZ = narrow ? 10.2 : 7.9;
    camera.position.set(
      lerp(fieldX, 0, eased),
      lerp(fieldY, GLOBE_Y + 0.25, eased),
      lerp(fieldZ, globeZ, eased),
    );
    // Di layar lebar adegan digeser ke kanan supaya teks di kiri tetap bersih.
    const fieldLookX = narrow ? 0 : -1.35 * settle;
    const globeLookX = narrow ? 0 : -1.55;
    const fieldLookY = lerp(narrow ? 2.5 : 2.15, narrow ? 1.25 : 0.7, settle);
    const globeLookY = narrow ? GLOBE_Y - 1.5 : GLOBE_Y;
    look.set(
      lerp(fieldLookX, globeLookX, eased),
      lerp(fieldLookY, globeLookY, eased),
      0,
    );
    camera.lookAt(look);

    // Perangkat naik ke pusat bola.
    const scale = lerp(DEVICE_SCALE, 2.1, eased);
    device.scale.setScalar(scale);
    device.position.y = lerp(0, GLOBE_Y - (DEVICE_HEIGHT / 2) * scale, eased);
    // Sisi belakang yang merah menghadap kamera; hanya mengayun pelan.
    device.rotation.y =
      Math.PI - 0.35 + (still ? 0 : Math.sin(time * 0.35) * 0.6);

    // Menara dan sinar.
    const shown = 1 - smooth(0.5, 0.58, p);
    towerGroup.visible = shown > 0.01;
    stemMaterial.opacity = 0.5 * shown;
    let strongest: Tower | null = null;
    let strength = 0;
    for (const tower of towers) {
      const weight = tower.window ? bell(tower.window, p) : 0;
      tower.node.material.color.copy(silver).lerp(gold, weight);
      tower.node.material.opacity = shown;
      tower.node.scale.setScalar(1 + weight * 0.7);
      tower.node.rotation.y = time * 0.6;
      if (tower.beam) {
        tower.beam.material.opacity = weight * shown;
        tower.beam.visible = weight > 0.01;
      }
      if (weight > strength) {
        strength = weight;
        strongest = tower;
      }
    }
    if (tag) {
      if (strongest && strength > 0.03) {
        camera.updateMatrixWorld();
        projected.copy(device.position).project(camera);
        const deviceX = (projected.x * 0.5 + 0.5) * width;
        projected.copy(strongest.node.position).project(camera);
        const nodeX = (projected.x * 0.5 + 0.5) * width;
        const tagWidth = tag.offsetWidth;
        const fitsRight = nodeX + 16 + tagWidth < width - 12;
        const fitsLeft = nodeX - 16 - tagWidth > 12;
        const before = fitsLeft && (nodeX < deviceX || !fitsRight);
        const x = before ? nodeX - 16 - tagWidth : nodeX + 16;
        // Sinar datang dari arah perangkat; kalau label terpaksa di sisi itu,
        // turunkan sedikit supaya tidak menimpa sinar.
        const towardDevice = before ? nodeX > deviceX : nodeX < deviceX;
        const y =
          (-projected.y * 0.5 + 0.5) * height - 9 + (towardDevice ? 26 : 0);
        tag.dataset.side = before ? "before" : "after";
        tag.style.opacity = (strength * shown).toFixed(2);
        tag.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      } else tag.style.opacity = "0";
    }

    // Busur muncul bertahap setelah bola terbentuk.
    arcs.visible = morph > 0.75;
    dotMaterial.opacity = smooth(0.72, 0.8, p);
    arcMeshes.forEach((arc, index) => {
      const grown = smooth(0.7 + index * 0.016, 0.76 + index * 0.016, p);
      arc.geometry.setDrawRange(
        0,
        Math.round(grown * ARC_SEGMENTS) * ARC_SIDES * 6,
      );
    });

    renderer.render(scene, camera);
  };

  const loop = (now: number) => {
    frame = 0;
    if (destroyed || contextLost) return;
    draw(now);
    if (!still && visible && !document.hidden)
      frame = requestAnimationFrame(loop);
  };
  const wake = () => {
    if (!frame && !destroyed && !contextLost)
      frame = requestAnimationFrame(loop);
  };

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    const nextNarrow = w < NARROW;
    if (nextNarrow !== narrow || !towers.length) buildTowers(nextNarrow);
    narrow = nextNarrow;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = narrow ? 50 : 36;
    camera.updateProjectionMatrix();
    wake();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });
  visibility.observe(host);
  const onDocument = () => {
    if (!document.hidden && visible) wake();
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
  };
  const onRestored = () => {
    contextLost = false;
    wake();
  };
  document.addEventListener("visibilitychange", onDocument);
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  resize();

  return {
    setProgress(next) {
      progress = clamp01(next);
      if (still) wake();
    },
    dispose() {
      destroyed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", onDocument);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      towerAssets.forEach((item) => item.dispose());
      if (deviceModel) disposeObject(deviceModel);
      owned.forEach((item) => item.dispose());
      renderer.dispose();
      canvas.remove();
      if (tag) tag.style.opacity = "0";
    },
  };
}
