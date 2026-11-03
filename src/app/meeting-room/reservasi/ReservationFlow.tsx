"use client";

import { useEffect, useState } from "react";
import type {
  AvailabilitySlot,
  Reservation,
  ReservationConfig,
  Site,
} from "@/lib/api-types";
import { ApiError } from "@/lib/api";
import {
  buildCatalog,
  getReservation,
  loadAvailability,
  loadConfig,
  loadMenu,
  type Catalog,
} from "@/lib/reservation-client";
import { apiFetch } from "@/lib/api";
import {
  clearDraft,
  clearReservationID,
  emptyDraft,
  readDraft,
  readReservationID,
  saveDraft,
  saveReservationID,
  validateDetails,
  type DetailField,
  type Draft,
  type Rules,
  type Step,
} from "@/lib/reservation-draft";
import { withSession } from "@/lib/reservation-client";
import { StepDetails } from "./StepDetails";
import { StepDone } from "./StepDone";
import { StepReview } from "./StepReview";
import { StepSchedule } from "./StepSchedule";
import s from "./reservasi.module.css";

const detailOrder: DetailField[] = [
  "name",
  "phone",
  "email",
  "room",
  "layout",
  "purpose",
  "platters",
  "drinks",
];

function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return "Terjadi kesalahan. Coba lagi.";
}

export function ReservationFlow() {
  const [config, setConfig] = useState<ReservationConfig | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [site, setSite] = useState<Site | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("schedule");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [slots, setSlots] = useState<AvailabilitySlot[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [showScheduleError, setShowScheduleError] = useState(false);
  const [showDetailErrors, setShowDetailErrors] = useState(false);
  const [reservation, setReservation] = useState<Reservation | null>(null);

  // Muat konfigurasi, katalog, dan situs dari server; pulihkan draft dan
  // reservasi yang masih berjalan.
  useEffect(() => {
    let cancelled = false;
    // Tiket lama dari prototipe tidak pernah dianggap bukti pembayaran.
    try {
      window.localStorage.removeItem("tentang-kopi:reservasi-v2");
    } catch {}
    Promise.all([
      loadConfig(),
      loadMenu(),
      apiFetch<Site>("/v1/site").catch(() => null),
    ])
      .then(([cfg, menu, siteData]) => {
        if (cancelled) return;
        setConfig(cfg);
        setCatalog(buildCatalog(menu));
        setSite(siteData);
        const stored = readDraft();
        if (stored) setDraft(stored);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(messageOf(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (step !== "schedule" && step !== "details") return;
    let cancelled = false;
    const id = readReservationID();
    if (!id) return;
    getReservation(id)
      .then((found) => {
        if (cancelled) return;
        if (found.status === "confirmed") {
          setReservation(found);
          setStep("done");
        } else if (
          found.status === "awaiting_payment" ||
          found.status === "payment_review"
        ) {
          setReservation(found);
          setStep("review");
        } else {
          clearReservationID();
        }
      })
      .catch(() => {
        clearReservationID();
      });
    return () => {
      cancelled = true;
    };
  }, [step]);

  // Simpan draft (bukan tiket) supaya refresh tidak menghilangkan isian.
  useEffect(() => {
    if (typeof window !== "undefined") saveDraft(draft);
  }, [draft]);

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  async function changeDate(date: string) {
    update({ date, start: null });
    setSlots(null);
    setSlotsError(null);
    setSlotsLoading(true);
    try {
      const availability = await withSession(() => loadAvailability(date));
      setSlots(availability.slots);
    } catch (error) {
      setSlotsError(messageOf(error));
    } finally {
      setSlotsLoading(false);
    }
  }

  function restart() {
    clearDraft();
    clearReservationID();
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch {}
    setReservation(null);
    setDraft(emptyDraft);
    setStep("schedule");
    setSlots(null);
    setShowScheduleError(false);
    setShowDetailErrors(false);
  }

  if (loadError) {
    return (
      <p className={s.errorText} role="alert">
        {loadError}
      </p>
    );
  }
  if (!config || !catalog) {
    return (
      <p className={s.info} role="status">
        Memuat konfigurasi reservasi…
      </p>
    );
  }

  const rules: Rules = {
    drinks: config.package.includedDrinks,
    platters: config.package.includedPlatters,
    maxExtrasPerItem: config.rules.maxExtrasPerItem,
    maxGuests: config.package.maxGuests,
    maxNotes: config.rules.maxNotesLength,
  };

  if (step === "done" && reservation) {
    return (
      <StepDone reservation={reservation} site={site} onRestart={restart} />
    );
  }

  if (step === "review" && (reservation || draft.start !== null)) {
    return (
      <StepReview
        draft={draft}
        config={config}
        initialReservation={reservation}
        onEdit={setStep}
        onConfirmed={(confirmed) => {
          saveReservationID(confirmed.id);
          setReservation(confirmed);
          try {
            window.history.replaceState(null, "", "?done=1");
          } catch {}
          setStep("done");
        }}
        onRestart={restart}
      />
    );
  }

  if (step === "details") {
    const errors = showDetailErrors ? validateDetails(draft, rules) : {};
    return (
      <StepDetails
        draft={draft}
        config={config}
        catalog={catalog}
        rules={rules}
        errors={errors}
        onChange={update}
        onBack={() => setStep("schedule")}
        onNext={() => {
          const found = validateDetails(draft, rules);
          const first = detailOrder.find((key) => found[key]);
          if (first) {
            setShowDetailErrors(true);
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
      config={config}
      slots={slots}
      slotsLoading={slotsLoading}
      slotsError={slotsError}
      showError={showScheduleError}
      onChange={update}
      onDateChange={changeDate}
      onNext={() => {
        if (!draft.date || draft.start === null) {
          setShowScheduleError(true);
          return;
        }
        setStep("details");
      }}
    />
  );
}
