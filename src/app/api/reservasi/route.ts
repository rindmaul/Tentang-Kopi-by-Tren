import {
  notifyAdmin,
  parseBooking,
  sendReceipt,
  type Delivery,
} from "./notify";

// Dipanggil sekali setelah pembayaran: kirim bukti ke email pelanggan dan
// notifikasi booking ke WhatsApp admin.
export async function POST(request: Request) {
  const booking = parseBooking(await request.json().catch(() => null));
  if (!booking)
    return Response.json(
      { error: "Data reservasi tidak valid." },
      { status: 400 },
    );

  const settle = async (send: Promise<Delivery>): Promise<Delivery> =>
    send.catch((err) => {
      console.error("[reservasi]", err);
      return "failed";
    });
  const [email, whatsapp] = await Promise.all([
    settle(sendReceipt(booking)),
    settle(notifyAdmin(booking)),
  ]);
  return Response.json({ email, whatsapp });
}
