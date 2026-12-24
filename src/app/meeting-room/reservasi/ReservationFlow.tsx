"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type {
  AvailabilitySlot,
  Reservation,
  ReservationConfig,
  Site,
} from "@/lib/api-types";
import { ApiError } from "@/lib/api";
import {
  buildCatalog,
  extrasSubtotal,
  getReservation,
  loadAvailability,
  loadConfig,
  loadMenu,
  selectedPackage,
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
  type PackageKind,
  type Rules,
  type Step,
} from "@/lib/reservation-draft";
import { withSession } from "@/lib/reservation-client";
import { StepDetails } from "./StepDetails";
import { StepDone } from "./StepDone";
import { StepMenu } from "./StepMenu";
import { StepReview } from "./StepReview";
import { StepSchedule } from "./StepSchedule";
import s from "./reservasi.module.css";

const paidDetailOrder: DetailField[] = [
  "name",
  "phone",
  "email",
  "layout",
  "purpose",
  "platters",
  "drinks",
];

const fnbDetailOrder: DetailField[] = [
  "name",
  "phone",
  "email",
  "layout",
  "purpose",
  "notes",
];

function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  return "Terjadi kesalahan. Coba lagi.";
}

export function ReservationFlow({
  initialPackageId = "",
}: {
  initialPackageId?: string;
}) {
  const [config, setConfig] = useState<ReservationConfig | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [site, setSite] = useState<Site | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("schedule");
  const [packageId] = useState(initialPackageId);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  // Jangan tulis draft kosong sebelum localStorage selesai dibaca; kalau tidak,
  // reload di tengah pengisian menghapus isian yang sebenarnya tersimpan.
  const [draftReady, setDraftReady] = useState(false);
  const [slots, setSlots] = useState<AvailabilitySlot[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const [showScheduleError, setShowScheduleError] = useState(false);
  const [showDetailErrors, setShowDetailErrors] = useState(false);
  const [showMenuError, setShowMenuError] = useState(false);
  const [reservation, setReservation] = useState<Reservation | null>(null);

  // Paket dipilih dari URL (?paket=fnb atau id paket). config.package adalah
  // fallback untuk tautan lama tanpa parameter.
  const activePackage = config
    ? selectedPackage(config, packageId)
    : null;
  const activePackageId = activePackage?.id ?? "";
  const wantsFnb =
    packageId === "fnb" || packageId === "meeting-room-fnb-1250";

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
        setDraftReady(true);
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(messageOf(error));
          setDraftReady(true);
        }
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
    if (draftReady && typeof window !== "undefined") saveDraft(draft);
  }, [draft, draftReady]);

  const update = (patch: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...patch }));

  async function changeDate(date: string) {
    update({ date, start: null });
    setSlots(null);
    setSlotsError(null);
    setScheduleNotice(null);
    setSlotsLoading(true);
    try {
      const availability = await withSession(() =>
        loadAvailability(date, activePackageId || undefined),
      );
      setSlots(availability.slots);
    } catch (error) {
      setSlotsError(messageOf(error));
    } finally {
      setSlotsLoading(false);
    }
  }

  // Selama tamu berada di langkah jadwal, ketersediaan disegarkan berkala.
  // Kalau slot yang sedang dipilih baru diambil orang lain, pilihan dilepas
  // dan tamu diberi tahu sebelum lanjut ke data pemesan.
  useEffect(() => {
    if (step !== "schedule" || !draft.date) return;
    let cancelled = false;
    const id = window.setInterval(async () => {
      try {
        const availability = await withSession(() =>
          loadAvailability(draft.date, activePackageId || undefined),
        );
        if (cancelled) return;
        setSlots(availability.slots);
        setSlotsError(null);
        if (
          draft.start !== null &&
          !availability.slots.some(
            (slot) => slot.startHour === draft.start && slot.available,
          )
        ) {
          setDraft((current) => ({ ...current, start: null }));
          setScheduleNotice(
            "Jadwal yang Anda pilih baru saja dibooking tamu lain. Silakan pilih jam lain.",
          );
        }
      } catch {
        // Gangguan sesaat tidak boleh menghapus daftar jam yang sudah tampil.
      }
    }, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [step, draft.date, draft.start, activePackageId]);

  function restart() {
    clearDraft();
    clearReservationID();
    try {
      const isFnbRoute = window.location.pathname.includes("/reservasi-fnb");
      const query =
        activePackage && activePackage.minSpend > 0 && !isFnbRoute
          ? "?paket=fnb"
          : "";
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${query}`,
      );
    } catch {}
    setReservation(null);
    setDraft(emptyDraft);
    setStep("schedule");
    setSlots(null);
    setShowScheduleError(false);
    setShowDetailErrors(false);
    setShowMenuError(false);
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
  if (wantsFnb && !(config.packages ?? []).some((pkg) => pkg.minSpend > 0)) {
    return (
      <div className={s.loadNotice} role="alert">
        <p className={s.eyebrow}>PAKET F&amp;B</p>
        <h1>Paket F&amp;B belum tersedia di server</h1>
        <p className={s.errorText}>
          Server reservasi belum mengirim data paket F&amp;B. Pastikan backend
          sudah diperbarui dan di-restart, lalu muat ulang halaman ini.
        </p>
        <Link className={s.primary} href="/meeting-room">
          Kembali ke Meeting Room
        </Link>
      </div>
    );
  }
  if (!activePackage) {
    return (
      <p className={s.info} role="status">
        Memuat konfigurasi reservasi…
      </p>
    );
  }

  const pkg = activePackage;
  const packageKind: PackageKind = pkg.minSpend > 0 ? "fnb" : "paid";
  const detailOrder =
    packageKind === "fnb" ? fnbDetailOrder : paidDetailOrder;
  const rules: Rules = {
    drinks: pkg.includedDrinks,
    platters: pkg.includedPlatters,
    maxExtrasPerItem: config.rules.maxExtrasPerItem,
    maxGuests: pkg.maxGuests,
    maxNotes: config.rules.maxNotesLength,
    minSpend: pkg.minSpend,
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
        pkg={pkg}
        packageKind={packageKind}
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
    const errors = showDetailErrors
      ? validateDetails(draft, rules, packageKind)
      : {};
    return (
      <StepDetails
        draft={draft}
        config={config}
        catalog={catalog}
        pkg={pkg}
        packageKind={packageKind}
        rules={rules}
        errors={errors}
        onChange={update}
        onBack={() => setStep("schedule")}
        onNext={() => {
          const found = validateDetails(draft, rules, packageKind);
          const first = detailOrder.find((key) => found[key]);
          if (first) {
            setShowDetailErrors(true);
            document.getElementById(`res-${first}`)?.focus();
            return;
          }
          setStep(packageKind === "fnb" ? "menu" : "review");
        }}
      />
    );
  }

  if (step === "menu") {
    const subtotal = extrasSubtotal(draft, catalog);
    return (
      <StepMenu
        draft={draft}
        config={config}
        pkg={pkg}
        catalog={catalog}
        rules={rules}
        subtotal={subtotal}
        showError={showMenuError}
        onChange={(patch) => {
          setShowMenuError(false);
          update(patch);
        }}
        onBack={() => setStep("details")}
        onNext={() => {
          if (subtotal < pkg.minSpend) {
            setShowMenuError(true);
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
      pkg={pkg}
      packageKind={packageKind}
      slots={slots}
      slotsLoading={slotsLoading}
      slotsError={slotsError}
      notice={scheduleNotice}
      showError={showScheduleError}
      onChange={(patch) => {
        if (patch.start !== undefined) setScheduleNotice(null);
        update(patch);
      }}
      onDateChange={changeDate}
      onRefresh={() => changeDate(draft.date)}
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
