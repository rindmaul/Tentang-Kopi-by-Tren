import { rupiah, site } from "@/content/site";
import { meetingPackage, rooms } from "@/content/reservation";
import {
  isEmail,
  listLabel,
  longDate,
  roomLabel,
  timeRange,
  type Booking,
  type Extra,
  type Picked,
} from "@/app/meeting-room/reservasi/booking";

export type Delivery = "sent" | "skipped" | "failed";

// Booking dibuat di browser, jadi isinya dicek ulang sebelum dikirim ke mana pun.
const text = (v: unknown, max: number) =>
  typeof v === "string" && v.length <= max ? v : null;
const items = (v: unknown, priced = false) =>
  Array.isArray(v) &&
  v.length <= 60 &&
  v.every(
    (i) =>
      text(i?.name, 120) !== null &&
      Number.isInteger(i?.qty) &&
      i.qty > 0 &&
      (!priced || Number.isInteger(i?.price)),
  );

export function parseBooking(body: unknown): Booking | null {
  const b = body as Booking;
  if (
    !b ||
    !/^TK-\d{4}-[A-Z2-9]{3}$/.test(text(b.code, 20) ?? "") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(text(b.date, 10) ?? "") ||
    !Number.isInteger(b.start) ||
    b.start < 0 ||
    b.start > 23 ||
    !text(b.name, 100)?.trim() ||
    !text(b.phone, 30) ||
    !isEmail(text(b.email, 200) ?? "") ||
    text(b.org, 120) === null ||
    text(b.purpose, 60) === null ||
    !Number.isInteger(b.guests) ||
    text(b.layout, 60) === null ||
    !rooms.some((r) => r.id === b.room) ||
    text(b.notes, 1000) === null ||
    !items(b.platters) ||
    !items(b.drinks) ||
    !items(b.extras, true) ||
    !Number.isInteger(b.total)
  )
    return null;
  return b;
}

const menu = (b: Booking): (Picked | Extra)[] => [
  ...b.platters,
  ...b.drinks,
  ...b.extras,
];
const schedule = (b: Booking) =>
  `${longDate(b.date)}, ${timeRange(b.start)} WIB`;
const place = (b: Booking) =>
  `Area Lantai ${meetingPackage.floor} · ${roomLabel(b.room)}`;

export function adminMessage(b: Booking) {
  const phoneDigits = b.phone.replace(/\D/g, "");
  return [
    `*Reservasi baru · ${b.code}*`,
    "",
    `Nama: ${b.name}`,
    `WhatsApp: ${b.phone} (wa.me/${phoneDigits})`,
    `Email: ${b.email}`,
    ...(b.org ? [`Instansi: ${b.org}`] : []),
    `Keperluan: ${b.purpose}`,
    "",
    `Jadwal: ${schedule(b)}`,
    `Tempat: ${place(b)}`,
    `Tamu: ${b.guests} orang · ${b.layout}`,
    `Menu: ${listLabel(menu(b))}`,
    ...(b.notes ? [`Catatan: ${b.notes}`] : []),
    "",
    `Total dibayar: ${rupiah(b.total)}`,
  ].join("\n");
}

const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

export function receiptEmail(b: Booking) {
  const rows: [string, string][] = [
    ["Kode reservasi", b.code],
    ["Nama", b.name],
    ["Jadwal", schedule(b)],
    ["Tempat", place(b)],
    ["Tamu", `${b.guests} orang · ${b.layout}`],
    ["Menu", listLabel(menu(b))],
    ...(b.notes ? [["Catatan", b.notes] as [string, string]] : []),
    ["Total dibayar", rupiah(b.total)],
  ];
  const contact = site.whatsappNumber
    ? `WhatsApp admin: <a href="${site.whatsapp}" style="color:#9a7a2c">+${site.whatsappNumber}</a>`
    : `Instagram: <a href="${site.instagram}" style="color:#9a7a2c">@tentangkopibytren</a>`;
  const html = `<!doctype html>
<html lang="id"><body style="margin:0;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;color:#1d1b17">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#14120f;color:#d7b35e;padding:24px 28px;font-size:13px;letter-spacing:2px">${escape(site.name.toUpperCase())}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 8px;font-size:22px">Reservasi terkonfirmasi</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5">Terima kasih, ${escape(b.name)}. Tunjukkan kode reservasi ini ke kasir saat datang.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.5">
${rows
  .map(
    ([label, value]) =>
      `<tr><td style="padding:8px 0;color:#6b665c;vertical-align:top;width:38%">${escape(label)}</td><td style="padding:8px 0;font-weight:600">${escape(value)}</td></tr>`,
  )
  .join("\n")}
</table>
<p style="margin:24px 0 0;font-size:14px;line-height:1.5">${escape(site.address)} Masuk lewat kedai Tentang Kopi, lalu naik ke lantai ${meetingPackage.floor}.</p>
<p style="margin:12px 0 0;font-size:14px;line-height:1.5">Butuh bantuan? ${contact}</p>
</td></tr>
</table>
</td></tr>
</table>
</body></html>`;
  const plain = [
    `Reservasi terkonfirmasi · ${site.name}`,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    site.address,
    site.whatsappNumber
      ? `WhatsApp admin: +${site.whatsappNumber}`
      : `Instagram: ${site.instagram}`,
  ].join("\n");
  return {
    subject: `Bukti reservasi ${b.code} · ${site.name}`,
    html,
    text: plain,
  };
}

export async function sendReceipt(b: Booking): Promise<Delivery> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESERVASI_EMAIL_FROM;
  if (!key || !from) {
    console.warn(
      "[reservasi] RESEND_API_KEY/RESERVASI_EMAIL_FROM belum diisi.",
    );
    return "skipped";
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      // Kirim ulang dengan kode yang sama tidak menghasilkan email ganda.
      "Idempotency-Key": `receipt-${b.code}`,
    },
    body: JSON.stringify({ from, to: [b.email], ...receiptEmail(b) }),
  });
  if (res.ok) return "sent";
  console.error("[reservasi] Resend gagal:", res.status, await res.text());
  return "failed";
}

export async function notifyAdmin(b: Booking): Promise<Delivery> {
  const token = process.env.FONNTE_TOKEN;
  if (!token || !site.whatsappNumber) {
    console.warn("[reservasi] FONNTE_TOKEN/nomor WhatsApp admin belum diisi.");
    return "skipped";
  }
  const res = await fetch("https://api.fonnte.com/send", {
    method: "POST",
    headers: { Authorization: token },
    body: new URLSearchParams({
      target: site.whatsappNumber,
      message: adminMessage(b),
    }),
  });
  const data = (await res.json().catch(() => null)) as {
    status?: boolean;
    reason?: string;
  } | null;
  if (res.ok && data?.status) return "sent";
  console.error("[reservasi] Fonnte gagal:", res.status, data?.reason);
  return "failed";
}
