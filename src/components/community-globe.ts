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
      opacity: 0,
    }),
  );
  const silverArcMaterial = own(
    new T.MeshBasicMaterial({
      color: SILVER,
      toneMapped: false,
      transparent: true,
      opacity: 0,
    }),
  );
  const nodeGeometry = own(new T.SphereGeometry(0.027, 8, 6));
  const goldNodeMaterial = own(
    new T.MeshBasicMaterial({
      color: GOLD,
      toneMapped: false,
      transparent: true,
      opacity: 0,
    }),
  );
  const silverNodeMaterial = own(
    new T.MeshBasicMaterial({
      color: SILVER,
      toneMapped: false,
      transparent: true,
      opacity: 0,
    }),
  );

  const pulseMaterial = own(
    new T.SpriteMaterial({
      map: dotSprite,
      color: GOLD,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }),
  );

  type ArcData = {
    geometry: T.TubeGeometry;
    indexCount: number;
    delay: number;
    duration: number;
    startNode: T.Mesh;
    endNode: T.Mesh;
    head: T.Sprite | null;
    drawn: boolean;
    curve: T.CatmullRomCurve3;
  };
  const arcsData: ArcData[] = [];
  const pulses: Array<{
    sprite: T.Sprite;
    curve: T.CatmullRomCurve3;
    offset: number;
    speed: number;
    arc: ArcData;
  }> = [];

  // Busur jaringan adalah aksen hover: bola partikel tetap menjadi dasar,
  // busur digambar berurutan saat kartu di-hover/focus, lalu memudar.
  let arcReveal = 0;
  let arcTarget = 0;
  let hovering = false;
  let arcStart = 0;
  const applyArcReveal = () => {
    goldArcMaterial.opacity = 0.82 * arcReveal;
    silverArcMaterial.opacity = 0.3 * arcReveal;
    goldNodeMaterial.opacity = arcReveal;
    silverNodeMaterial.opacity = arcReveal;
    pulseMaterial.opacity = arcReveal;
  };
  applyArcReveal();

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
        point.multiplyScalar(GLOBE_RADIUS * (1 + 0.16 * Math.sin(Math.PI * f))),
      );
    }
    const curve = new T.CatmullRomCurve3(path);
    const geometry = own(new T.TubeGeometry(curve, 48, 0.016, 4, false));
    const indexCount = geometry.index?.count ?? 0;
    geometry.setDrawRange(0, 0);
    const isSilver = built % 3 === 2;
    arcs.add(
      new T.Mesh(geometry, isSilver ? silverArcMaterial : goldArcMaterial),
    );

    const startNode = new T.Mesh(
      nodeGeometry,
      isSilver ? silverNodeMaterial : goldNodeMaterial,
    );
    startNode.position.copy(from).multiplyScalar(GLOBE_RADIUS);
    startNode.visible = false;
    arcs.add(startNode);

    const endNode = new T.Mesh(
      nodeGeometry,
      isSilver ? silverNodeMaterial : goldNodeMaterial,
    );
    endNode.position.copy(to).multiplyScalar(GLOBE_RADIUS);
    endNode.visible = false;
    arcs.add(endNode);

    let head: T.Sprite | null = null;
    if (!isSilver) {
      head = new T.Sprite(pulseMaterial);
      head.scale.set(0.09, 0.09, 1);
      head.visible = false;
      arcs.add(head);
    }

    const arc: ArcData = {
      geometry,
      indexCount,
      delay: built * 0.16,
      duration: 0.7 + (built % 3) * 0.12,
      startNode,
      endNode,
      head,
      drawn: false,
      curve,
    };
    arcsData.push(arc);

    if (!isSilver) {
      const pulse = new T.Sprite(pulseMaterial);
      pulse.scale.set(0.13, 0.13, 1);
      pulse.visible = false;
      arcs.add(pulse);
      pulses.push({
        sprite: pulse,
        curve,
        offset: random(),
        speed: 0.22 + random() * 0.16,
        arc,
      });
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
  const touchMode = window.matchMedia("(hover: none)").matches;
  const card = host.closest("[data-globe-hover]") as HTMLElement | null;
  const alwaysShow = !card || touchMode;
  let frame = 0;
  let running = false;
  let visible = true;

  const draw = () => {
    const time = reduced ? 0.9 : clock.getElapsedTime();
    arcReveal += (arcTarget - arcReveal) * (reduced ? 1 : 0.1);
    if (Math.abs(arcTarget - arcReveal) < 0.001) arcReveal = arcTarget;
    applyArcReveal();

    if (hovering && !reduced && !alwaysShow) {
      const elapsed = time - arcStart;
      for (const arc of arcsData) {
        const raw = Math.max(
          0,
          Math.min(1, (elapsed - arc.delay) / arc.duration),
        );
        const eased = 1 - Math.pow(1 - raw, 3);
        arc.geometry.setDrawRange(0, Math.floor(arc.indexCount * eased));
        arc.startNode.visible = eased > 0.02;
        arc.endNode.visible = eased > 0.96;
        arc.drawn = eased >= 1;
        if (arc.head) {
          arc.head.visible = eased > 0.02 && eased < 0.995;
          if (arc.head.visible) {
            arc.head.position
              .copy(arc.curve.getPointAt(eased))
              .multiplyScalar(1.02);
          }
        }
      }
    }

    for (const pulse of pulses) {
      const active = hovering && !reduced && !alwaysShow && pulse.arc.drawn;
      pulse.sprite.visible = active;
      if (active) {
        const t = (time * pulse.speed + pulse.offset) % 1;
        pulse.sprite.position
          .copy(pulse.curve.getPointAt(t))
          .multiplyScalar(1.02);
      }
    }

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

  const showArcs = () => {
    if (hovering) return;
    hovering = true;
    arcTarget = 1;
    arcStart = clock.getElapsedTime();
    const full = alwaysShow || reduced;
    arcReveal = full ? 1 : 0;

    for (const arc of arcsData) {
      arc.geometry.setDrawRange(0, full ? arc.indexCount : 0);
      arc.startNode.visible = full;
      arc.endNode.visible = full;
      arc.drawn = full;
      if (arc.head) arc.head.visible = false;
    }

    if (reduced) draw();
  };

  const hideArcs = () => {
    hovering = false;
    arcTarget = 0;
    for (const arc of arcsData) {
      if (arc.head) arc.head.visible = false;
    }
    if (reduced) {
      arcReveal = 0;
      draw();
    }
  };

  let pointerActive = false;
  let focusActive = false;
  const syncArcs = () => {
    if (pointerActive || focusActive) showArcs();
    else hideArcs();
  };
  const onPointerEnter = () => {
    pointerActive = true;
    syncArcs();
  };
  const onPointerLeave = () => {
    pointerActive = false;
    syncArcs();
  };
  const onFocusIn = () => {
    focusActive = true;
    syncArcs();
  };
  const onFocusOut = () => {
    focusActive = false;
    syncArcs();
  };

  if (alwaysShow) {
    showArcs();
  } else if (card) {
    pointerActive = card.matches(":hover");
    focusActive = card.matches(":focus-within");
    syncArcs();
    card.addEventListener("pointerenter", onPointerEnter);
    card.addEventListener("pointerleave", onPointerLeave);
    card.addEventListener("focusin", onFocusIn);
    card.addEventListener("focusout", onFocusOut);
  }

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
    if (card && !alwaysShow) {
      card.removeEventListener("pointerenter", onPointerEnter);
      card.removeEventListener("pointerleave", onPointerLeave);
      card.removeEventListener("focusin", onFocusIn);
      card.removeEventListener("focusout", onFocusOut);
    }
    owned.forEach((item) => item.dispose());
    renderer.forceContextLoss();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
