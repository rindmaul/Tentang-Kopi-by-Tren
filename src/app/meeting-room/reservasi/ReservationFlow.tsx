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
import { StepDone, type EmailStatus } from "./StepDone";
import { StepReview } from "./StepReview";
import { StepSchedule } from "./StepSchedule";

const noopSubscribe = () => () => {};
const isReloadWithDone = () => {
  if (typeof window === "undefined") return false;
  try {
    const nav = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    return (
      nav?.type === "reload" &&
      new URLSearchParams(window.location.search).has("done")
    );
  } catch {
    return false;
  }
};
const detailOrder: DetailField[] = [
  "name",
  "phone",
  "email",
  "platters",
  "drinks",
];

export function ReservationFlow() {
  const [step, setStep] = useState<Step>("schedule");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [scheduleError, setScheduleError] = useState(false);
  const [detailErrors, setDetailErrors] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [restoreDismissed, setRestoreDismissed] = useState(false);
  const [emailStatus, setEmailStatus] = useState<EmailStatus | null>(null);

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

  // Pulihkan tampilan tiket setelah refresh tanpa setState di dalam effect.
  // Snapshot dibaca dari browser setelah hydration, jadi markup server tetap aman.
  const autoRestore = useSyncExternalStore(
    noopSubscribe,
    isReloadWithDone,
    () => false,
  );
  const restoredBooking = autoRestore && !restoreDismissed ? lastBooking : null;
  const activeBooking = booking ?? restoredBooking;
  const activeStep: Step = !booking && restoredBooking ? "done" : step;

  // Pindah langkah: kembali ke atas dan fokuskan judul langkah untuk pembaca layar.
  const shownStep = useRef(activeStep);
  useEffect(() => {
    if (shownStep.current === activeStep) return;
    shownStep.current = activeStep;
    window.scrollTo({ top: 0 });
    document.getElementById("reservasi-step")?.focus({ preventScroll: true });
  }, [activeStep]);

  const update = (patch: Partial<Draft>) =>
    setDraft((d) => ({ ...d, ...patch }));
  const scheduleReady = (d: Draft) =>
    !!today &&
    d.start !== null &&
    d.date >= bookingWindow(today).min &&
    d.date <= bookingWindow(today).max;

  if (activeStep === "done" && activeBooking)
    return (
      <StepDone
        booking={activeBooking}
        emailStatus={emailStatus}
        onRestart={() => {
          try {
            window.history.replaceState(null, "", window.location.pathname);
          } catch {}
          setRestoreDismissed(true);
          setDraft(emptyDraft);
          setScheduleError(false);
          setDetailErrors(false);
          setBooking(null);
          setEmailStatus(null);
          setStep("schedule");
        }}
      />
    );

  if (activeStep === "review" && scheduleReady(draft))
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
          // Kirim bukti ke email pelanggan dan notifikasi ke WhatsApp admin.
          setEmailStatus("sending");
          fetch("/api/reservasi", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(paid),
          })
            .then((res) => (res.ok ? res.json() : { email: "failed" }))
            .then((res: { email: EmailStatus }) => setEmailStatus(res.email))
            .catch(() => setEmailStatus("failed"));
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
        setEmailStatus(null);
        setStep("done");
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
