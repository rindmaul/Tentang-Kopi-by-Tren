import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const trenModels = [
  {
    file: "/models/tren/tren-lite.glb",
    poster: "/images/tren-3d/lite-poster.png",
    name: "TREN LITE",
  },
  {
    file: "/models/tren/tren-mobile.glb",
    poster: "/images/tren-3d/mobile-poster.png",
    name: "TREN MOBILE",
  },
  {
    file: "/models/tren/tren-mobile-red.glb",
    poster: "/images/tren-3d/mobile-poster.png",
    name: "TREN MOBILE",
  },
  {
    file: "/models/tren/tren-router.glb",
    poster: "/images/tren-3d/router-poster.png",
    name: "TREN HOME",
  },
  {
    file: "/models/tren/tren-router-orange.glb",
    poster: "/images/tren-3d/router-poster.png",
    name: "TREN HOME",
  },
] as const;

export type TrenViewer = {
  select: (index: number) => void;
  view: (direction: "front" | "back") => void;
  reset: () => void;
  dispose: () => void;
};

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

export function createTrenViewer(
  host: HTMLDivElement,
  initial: number,
  onStatus: (status: "loading" | "ready" | "error") => void = () => {},
  onDisplay: (index: number) => void = () => {},
): TrenViewer {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 1, 0.001, 10);
  const controls = new OrbitControls(camera, renderer.domElement);
  renderer.domElement.style.touchAction = "pan-y";
  controls.enableZoom = false;
  controls.enableDamping = false;
  controls.enablePan = false;
  controls.minPolarAngle = 0.65;
  controls.maxPolarAngle = 2.45;
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();
  const key = new T.DirectionalLight(0xffffff, 2.2);
  key.position.set(0.3, 0.5, 0.4);
  const fill = new T.DirectionalLight(0xe9c98d, 0.45);
  fill.position.set(-0.3, 0.12, -0.2);
  scene.add(key, fill);
  let model: T.Object3D | null = null;
  let distance = 0.35;
  let request = 0;
  let destroyed = false;
  let contextLost = false;
  const cached = new Map<number, Promise<T.Object3D>>();
  let transition: Promise<void> = Promise.resolve();
  let animations: Animation[] = [];
  let outgoing: HTMLCanvasElement | null = null;
  let selected = -1;
  const status = (value: "loading" | "ready" | "error") => {
    controls.enabled = value === "ready";
    host.dataset.ready =
      value === "ready" || (value === "loading" && model && !contextLost)
        ? "true"
        : value === "error"
          ? "false"
          : "loading";
    onStatus(value);
  };
  const draw = () => {
    if (destroyed || contextLost || document.hidden) return;
    renderer.render(scene, camera);
    host.dataset.rotation = `${controls.getAzimuthalAngle().toFixed(3)},${controls.getPolarAngle().toFixed(3)}`;
  };
  const view = (direction: "front" | "back") => {
    const side = direction === "front" ? 1 : -1;
    camera.position
      .copy(controls.target)
      .add(new T.Vector3(0, 0, distance * side));
    controls.update();
    draw();
  };
  const reset = () => {
    camera.position
      .copy(controls.target)
      .add(new T.Vector3(distance * 0.4, distance * 0.22, distance));
    controls.update();
    draw();
  };
  const fit = () => {
    if (!model) return;
    const bounds = new T.Box3().setFromObject(model);
    const size = bounds.getSize(new T.Vector3());
    const largest = Math.max(size.y, size.x / camera.aspect, size.z);
    distance =
      (largest / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)))) * 1.35;
    controls.target.copy(bounds.getCenter(new T.Vector3()));
    controls.minDistance = distance * 0.56;
    controls.maxDistance = distance * 2.3;
    reset();
  };
  const resize = () => {
    if (!host.clientWidth || !host.clientHeight) return;
    camera.aspect = host.clientWidth / host.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    fit();
    draw();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  controls.addEventListener("change", draw);
  async function select(next: number) {
    if (selected === next) return;
    selected = next;
    const currentRequest = ++request;
    status("loading");
    try {
      let pending = cached.get(next);
      if (!pending) {
        pending = new GLTFLoader()
          .loadAsync(trenModels[next].file)
          .then((gltf) => gltf.scene);
        cached.set(next, pending);
      }
      const loaded = await pending;
      // Finish the visible blend before accepting the latest requested product.
      // This keeps rapid clicks from cutting an animation halfway through.
      await transition;
      if (destroyed || currentRequest !== request) return;
      const animate =
        model &&
        !contextLost &&
        !document.hidden &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (animate) {
        draw();
        outgoing = document.createElement("canvas");
        outgoing.width = renderer.domElement.width;
        outgoing.height = renderer.domElement.height;
        outgoing.setAttribute("aria-hidden", "true");
        outgoing.style.pointerEvents = "none";
        outgoing.getContext("2d")?.drawImage(renderer.domElement, 0, 0);
        host.appendChild(outgoing);
      }
      if (model) {
        scene.remove(model);
      }
      model = loaded;
      scene.add(model);
      fit();
      onDisplay(next);
      if (outgoing) {
        const options = { duration: 360, easing: "ease-in-out" };
        animations = [
          outgoing.animate([{ opacity: 1 }, { opacity: 0 }], options),
          renderer.domElement.animate(
            [{ opacity: 0 }, { opacity: 1 }],
            options,
          ),
        ];
        transition = Promise.all(
          animations.map((animation) => animation.finished.catch(() => {})),
        ).then(() => {
          outgoing?.remove();
          outgoing = null;
          animations = [];
        });
        await transition;
      }
      if (!destroyed && currentRequest === request)
        status(contextLost ? "error" : "ready");
    } catch {
      cached.delete(next);
      if (currentRequest === request) selected = -1;
      if (!destroyed && currentRequest === request) status("error");
    }
  }
  const loseContext = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    status("error");
  };
  const restored = () => {
    contextLost = false;
    if (model) {
      status("ready");
      draw();
    }
  };
  const keyboard = (event: KeyboardEvent) => {
    if (
      !controls.enabled ||
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(
        event.key,
      )
    )
      return;
    event.preventDefault();
    if (event.key === "Home") return reset();
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new T.Spherical().setFromVector3(offset);
    spherical.theta +=
      event.key === "ArrowLeft" ? -0.18 : event.key === "ArrowRight" ? 0.18 : 0;
    spherical.phi = T.MathUtils.clamp(
      spherical.phi +
        (event.key === "ArrowUp"
          ? -0.12
          : event.key === "ArrowDown"
            ? 0.12
            : 0),
      controls.minPolarAngle,
      controls.maxPolarAngle,
    );
    camera.position
      .copy(controls.target)
      .add(offset.setFromSpherical(spherical));
    controls.update();
  };
  host.addEventListener("keydown", keyboard);
  document.addEventListener("visibilitychange", draw);
  renderer.domElement.addEventListener("webglcontextlost", loseContext);
  renderer.domElement.addEventListener("webglcontextrestored", restored);
  select(initial);
  resize();
  return {
    select,
    view,
    reset,
    dispose() {
      destroyed = true;
      request += 1;
      resizeObserver.disconnect();
      controls.removeEventListener("change", draw);
      controls.dispose();
      host.removeEventListener("keydown", keyboard);
      document.removeEventListener("visibilitychange", draw);
      renderer.domElement.removeEventListener("webglcontextlost", loseContext);
      renderer.domElement.removeEventListener("webglcontextrestored", restored);
      animations.forEach((animation) => animation.cancel());
      outgoing?.remove();
      for (const pending of cached.values())
        pending.then(disposeObject).catch(() => {});
      cached.clear();
      environment.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      delete host.dataset.ready;
    },
  };
}
