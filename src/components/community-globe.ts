import * as T from "three";

const GOLD = 0xe6b54c;
const SILVER = 0xc9cdd4;
const GLOBE_RADIUS = 1;

function makeDotTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.4, "rgba(255,255,255,0.85)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function makeHaloTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.1,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, "rgba(230,181,76,0.55)");
    gradient.addColorStop(0.35, "rgba(230,181,76,0.18)");
    gradient.addColorStop(1, "rgba(230,181,76,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

/**
 * Globe kecil untuk kartu komunitas GROW.
 *
 * Bahasa visualnya mengikuti globe "160+ negara" di panggung TREN: bola
 * partikel perak dengan aksen emas, busur jaringan di permukaan bola, dan
 * rotasi yang lambat. Ukurannya sengaja kecil supaya ringan, tetapi tetap
 * memakai WebGL agar geraknya halus.
 */
export function createCommunityGlobe(host: HTMLElement): (() => void) | null {
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
  } catch {
    return null;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 20);
  camera.position.set(0, 0, 3.4);

  const owned: Array<{ dispose: () => void }> = [];
  const own = <V extends { dispose: () => void }>(value: V) => {
    owned.push(value);
    return value;
  };

  const globe = new T.Group();
  globe.rotation.set(-0.16, 0.35, -0.08);
  scene.add(globe);

  /* Bola partikel: titik halus perak dengan aksen emas. */
  const count = 560;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const gold = new T.Color(GOLD);
  const silver = new T.Color(SILVER);
  for (let index = 0; index < count; index += 1) {
    const y = 1 - (index / (count - 1)) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = index * 2.399963229728653;
    positions[index * 3] = Math.cos(angle) * ring * GLOBE_RADIUS;
    positions[index * 3 + 1] = y * GLOBE_RADIUS;
    positions[index * 3 + 2] = Math.sin(angle) * ring * GLOBE_RADIUS;
    const color = index % 11 === 0 ? gold : silver;
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  const pointsGeometry = own(new T.BufferGeometry());
  pointsGeometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  pointsGeometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  const dotSprite = own(makeDotTexture());
  const pointsMaterial = own(
    new T.PointsMaterial({
      size: 0.06,
      map: dotSprite,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      vertexColors: true,
      blending: T.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  globe.add(new T.Points(pointsGeometry, pointsMaterial));

  /* Busur jaringan emas di permukaan bola. */
  const arcs = new T.Group();
  globe.add(arcs);
  const goldArcMaterial = own(
    new T.MeshBasicMaterial({
      color: GOLD,
      toneMapped: false,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const silverArcMaterial = own(
    new T.MeshBasicMaterial({
      color: SILVER,
      toneMapped: false,
      transparent: true,
      opacity: 0.3,
    }),
  );
  const nodeGeometry = own(new T.SphereGeometry(0.027, 8, 6));
  const goldNodeMaterial = own(
    new T.MeshBasicMaterial({ color: GOLD, toneMapped: false }),
  );
  const silverNodeMaterial = own(
    new T.MeshBasicMaterial({ color: SILVER, toneMapped: false }),
  );

  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const randomUnit = () => {
    const y = random() * 1.4 - 0.7;
    const angle = random() * Math.PI * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    return new T.Vector3(ring * Math.cos(angle), y, ring * Math.sin(angle));
  };

  let built = 0;
  let attempts = 0;
  while (built < 7 && attempts < 120) {
    attempts += 1;
    const from = randomUnit();
    const to = randomUnit();
    const angle = from.angleTo(to);
    if (angle < 0.65 || angle > 2.05) continue;
    const path: T.Vector3[] = [];
    for (let step = 0; step <= 24; step += 1) {
      const f = step / 24;
      const point = from
        .clone()
        .multiplyScalar(Math.sin((1 - f) * angle) / Math.sin(angle))
        .add(to.clone().multiplyScalar(Math.sin(f * angle) / Math.sin(angle)));
      path.push(
        point.multiplyScalar(
          GLOBE_RADIUS * (1 + 0.16 * Math.sin(Math.PI * f)),
        ),
      );
    }
    const curve = new T.CatmullRomCurve3(path);
    const geometry = own(new T.TubeGeometry(curve, 48, 0.016, 4, false));
    const isSilver = built % 3 === 2;
    arcs.add(
      new T.Mesh(geometry, isSilver ? silverArcMaterial : goldArcMaterial),
    );
    for (const endpoint of [from, to]) {
      const node = new T.Mesh(
        nodeGeometry,
        isSilver ? silverNodeMaterial : goldNodeMaterial,
      );
      node.position.copy(endpoint).multiplyScalar(GLOBE_RADIUS);
      arcs.add(node);
    }
    built += 1;
  }

  /* Cahaya lembut di belakang bola. */
  const haloMaterial = own(
    new T.SpriteMaterial({
      map: own(makeHaloTexture()),
      color: GOLD,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  const halo = new T.Sprite(haloMaterial);
  halo.scale.set(3.4, 3.4, 1);
  halo.position.z = -1.2;
  scene.add(halo);

  const clock = new T.Clock();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;
  let running = false;
  let visible = true;

  const draw = () => {
    const time = reduced ? 0.9 : clock.getElapsedTime();
    globe.rotation.y = 0.35 + time * 0.16;
    globe.rotation.x = -0.16 + Math.sin(time * 0.35) * 0.03;
    globe.position.y = Math.sin(time * 0.6) * 0.018;
    arcs.rotation.y = time * 0.06;
    haloMaterial.opacity = 0.14 + Math.sin(time * 0.5) * 0.03;
    renderer.render(scene, camera);
  };

  const loop = () => {
    frame = 0;
    if (!running) return;
    draw();
    frame = requestAnimationFrame(loop);
  };

  const start = () => {
    if (reduced) {
      draw();
      return;
    }
    if (running || !visible || document.hidden) return;
    running = true;
    if (!frame) frame = requestAnimationFrame(loop);
  };

  const stop = () => {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (reduced) draw();
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();

  const intersection = new IntersectionObserver(
    (entries) => {
      visible = entries[0]?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    },
    { threshold: 0.15 },
  );
  intersection.observe(host);

  const onVisibility = () => {
    if (document.hidden) stop();
    else start();
  };
  document.addEventListener("visibilitychange", onVisibility);
  start();

  return () => {
    stop();
    resizeObserver.disconnect();
    intersection.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    owned.forEach((item) => item.dispose());
    renderer.forceContextLoss();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
