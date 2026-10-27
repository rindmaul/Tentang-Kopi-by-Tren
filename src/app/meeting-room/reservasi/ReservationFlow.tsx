"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  bookingWindow,
  emptyDraft,
  isoDate,
  readStorage,
  saveBooking,
  subscribeStorage,
  validateDetails,
  type Booking,
  type DetailField,
  type Draft,
  type Step,
} from "./booking";
import { StepDetails } from "./StepDetails";
import { StepDone } from "./StepDone";
import { StepReview } from "./StepReview";
import { StepSchedule } from "./StepSchedule";

const noopSubscribe = () => () => {};
const detailOrder: DetailField[] = [
  "name",
  "phone",
  "platters",
  "rice",
  "drinks",
];

export function ReservationFlow() {
  const [step, setStep] = useState<Step>("schedule");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [scheduleError, setScheduleError] = useState(false);
  const [detailErrors, setDetailErrors] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [hasAutoRestored, setHasAutoRestored] = useState(false);

  // Tanggal hari ini dibaca di browser; halaman ini di-prerender saat build.
  const today = useSyncExternalStore(
    noopSubscribe,
    () => isoDate(new Date()),
    () => "",
  );
  const storedRaw = useSyncExternalStore(
    subscribeStorage,
    readStorage,
    () => null,
  );
  const lastBooking = useMemo(() => {
    try {
      const stored = storedRaw ? (JSON.parse(storedRaw) as Booking) : null;
      return stored?.paidAt && today && stored.date >= today ? stored : null;
    } catch {
      return null;
    }
  }, [storedRaw, today]);

  // Pulihkan tampilan tiket setelah refresh. Tanpa ini, state wizard
  // reset ke awal dan pengguna harus klik "Lihat tiket" lagi.
  useEffect(() => {
    if (hasAutoRestored || !lastBooking) return;
    // Pulihkan tiket hanya saat refresh halaman yang sama, bukan saat
    // pengguna datang dari halaman lain (mis. beranda) via tautan.
    let isReload = false;
    try {
      const nav = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      isReload = nav?.type === "reload";
    } catch {}
    // Pulihkan tiket hanya jika URL halaman ini memang menandai tiket
    // (mis. setelah pembayaran atau refresh halaman konfirmasi).
    let hasDoneParam = false;
    try {
      hasDoneParam = new URLSearchParams(window.location.search).has("done");
    } catch {}
    if (!(isReload && hasDoneParam)) return;
    setBooking(lastBooking);
    setStep("done");
    setHasAutoRestored(true);
  }, [lastBooking, hasAutoRestored]);
  // Pindah langkah: kembali ke atas dan fokuskan judul langkah untuk pembaca layar.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    document.getElementById("reservasi-step")?.focus({ preventScroll: true });
  }, [step]);

  const update = (patch: Partial<Draft>) =>
    setDraft((d) => ({ ...d, ...patch }));
  const scheduleReady = (d: Draft) =>
    !!today &&
    d.start !== null &&
    d.date >= bookingWindow(today).min &&
    d.date <= bookingWindow(today).max;

  if (step === "done" && booking)
    return (
      <StepDone
        booking={booking}
        onRestart={() => {
          try {
            window.history.replaceState(null, "", window.location.pathname);
          } catch {}
          setHasAutoRestored(true);
          setDraft(emptyDraft);
          setScheduleError(false);
          setDetailErrors(false);
          setBooking(null);
          setStep("schedule");
        }}
      />
    );

  if (step === "review" && scheduleReady(draft))
    return (
      <StepReview
        draft={draft}
        onEdit={setStep}
        onPaid={(paid) => {
          saveBooking(paid);
          try {
            window.history.replaceState(null, "", "?done=1");
          } catch {}
          setBooking(paid);
          setStep("done");
          setHasAutoRestored(true);
        }}
      />
    );

  if (step === "details" && scheduleReady(draft)) {
    const errors = detailErrors ? validateDetails(draft) : {};
    return (
      <StepDetails
        draft={draft}
        update={update}
        errors={errors}
        onBack={() => setStep("schedule")}
        onNext={() => {
          const found = validateDetails(draft);
          const first = detailOrder.find((key) => found[key]);
          if (first) {
            setDetailErrors(true);
            document.getElementById(`res-${first}`)?.focus();
            return;
          }
          setStep("review");
        }}
      />
    );
  }

  return (
    <StepSchedule
      draft={draft}
      update={update}
      today={today}
      showError={scheduleError}
      lastBooking={lastBooking}
      onShowLast={() => {
        try {
          window.history.replaceState(null, "", "?done=1");
        } catch {}
        setBooking(lastBooking);
        setStep("done");
        setHasAutoRestored(true);
      }}
      onNext={() => {
        if (!scheduleReady(draft)) {
          setScheduleError(true);
          return;
        }
        setStep("details");
      }}
    />
  );
}
