"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Component,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  ArrowClockwiseIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CubeIcon,
} from "@phosphor-icons/react";

const Canvas = dynamic(() => import("./CoffeeCanvas"), {
  ssr: false,
  loading: () => <span className="canvas-loading">Menyiapkan cangkirmu…</span>,
});
function focusControl(node: HTMLButtonElement | null) {
  node?.focus({ preventScroll: true });
}
function subscribe(callback: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
export function CoffeeExperience() {
  const reduced = useSyncExternalStore(
    subscribe,
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [angle, setAngle] = useState(-0.2);
  const [active, setActive] = useState(true);
  const frame = useRef<HTMLDivElement>(null);
  const onError = () => setFailed(true);
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    let visible = true;
    const update = () => setActive(visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const poster = (
    <div className="coffee-poster">
      <Image
        src="/images/coffee-sky-v3.png"
        alt="Ilustrasi konseptual cangkir krom melayang di antara awan"
        fill
        sizes="(max-width: 700px) 90vw, 50vw"
      />
    </div>
  );
  const interactive = enabled && !failed && !reduced;
  return (
    <div className="coffee-experience" ref={frame}>
      <div className="coffee-canvas-frame">
        {interactive ? (
          <SceneBoundary fallback={poster} onError={onError}>
            <Canvas angle={angle} active={active} onError={onError} />
          </SceneBoundary>
        ) : (
          poster
        )}
      </div>
      <div className="coffee-controls">
        {!interactive && !reduced && !failed && (
          <button
            type="button"
            className="button button-primary"
            onClick={() => setEnabled(true)}
          >
            <CubeIcon size={19} />
            Jelajahi cangkir 3D
          </button>
        )}
        {interactive && (
          <>
            <button
              ref={focusControl}
              type="button"
              aria-label="Putar cangkir ke kiri"
              onClick={() => setAngle(angle - Math.PI / 6)}
            >
              <ArrowLeftIcon size={19} />
            </button>
            <button
              type="button"
              aria-label="Reset posisi cangkir"
              onClick={() => setAngle(-0.2)}
            >
              <ArrowClockwiseIcon size={19} />
            </button>
            <button
              type="button"
              aria-label="Putar cangkir ke kanan"
              onClick={() => setAngle(angle + Math.PI / 6)}
            >
              <ArrowRightIcon size={19} />
            </button>
          </>
        )}
        {failed && (
          <p role="status">Nikmati ilustrasi kopi dalam tampilan statis.</p>
        )}
      </div>
      <p className="concept-caption">Eksplorasi visual tentang kopi.</p>
    </div>
  );
}
