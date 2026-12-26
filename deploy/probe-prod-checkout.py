#!/usr/bin/env python3
"""Probe Checkout QRIS production DOKU (gate cutover).

Membuat order probe Rp1.000 (tidak dibayar; kedaluwarsa sendiri) untuk
memastikan channel QRIS production aktif. Kredensial dibaca dari
deploy/secrets/doku-production.json; tidak mencetak rahasia.
"""
import base64
import hashlib
import hmac
import json
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

BASE = Path(__file__).resolve().parent
cred_path = BASE / "secrets" / "doku-production.json"
if not cred_path.exists():
    raise SystemExit(f"kredensial production tidak ada: {cred_path}")
cred = json.loads(cred_path.read_text())
client_id = cred["clientId"]
secret = cred["secret"]
now = time.gmtime()
invoice = "PAY-PRODTEST-" + time.strftime("%Y%m%d%H%M%S", now)
return_url = "https://tentangkopibytren.web.id/meeting-room/reservasi"
body_obj = {
    "order": {
        "amount": 1000,
        "invoice_number": invoice,
        "currency": "IDR",
        "callback_url": return_url,
        "callback_url_cancel": return_url,
        "callback_url_result": return_url,
    },
    "payment": {
        "payment_due_date": 15,
        "payment_method_types": ["QRIS"],
    },
    "customer": {
        "name": "Production Probe",
        "email": "ops@tentangkopibytren.web.id",
        "phone": "+6281234567890",
    },
    "additional_info": {
        "override_notification_url": "https://tentangkopibytren.web.id/v1/payments/doku/notification",
    },
}
body = json.dumps(body_obj, separators=(",", ":")).encode()
digest = base64.b64encode(hashlib.sha256(body).digest()).decode()
rid = str(uuid.uuid4())
ts = time.strftime("%Y-%m-%dT%H:%M:%SZ", now)
path = "/checkout/v1/payment"
sts = "\n".join([
    "Client-Id:" + client_id,
    "Request-Id:" + rid,
    "Request-Timestamp:" + ts,
    "Request-Target:" + path,
    "Digest:" + digest,
])
sig = "HMACSHA256=" + base64.b64encode(
    hmac.new(secret.encode(), sts.encode(), hashlib.sha256).digest()
).decode()
req = urllib.request.Request("https://api.doku.com" + path, data=body, method="POST")
for k, v in {
    "Content-Type": "application/json",
    "Client-Id": client_id,
    "Request-Id": rid,
    "Request-Timestamp": ts,
    "Digest": digest,
    "Signature": sig,
}.items():
    req.add_header(k, v)
try:
    with urllib.request.urlopen(req, timeout=25) as resp:
        raw = resp.read().decode("utf-8", "replace")
        print("PROD_CHECKOUT http=", resp.status)
        try:
            obj = json.loads(raw)
            pay = (obj.get("response") or {}).get("payment") or {}
            order = (obj.get("response") or {}).get("order") or {}
            print("INVOICE=", invoice)
            print("PAYMENT_URL=", pay.get("url"))
            print("ORDER_STATUS=", order.get("status"), "AMOUNT=", order.get("amount"))
            print("METHODS=", pay.get("payment_method_types"))
            print("TOKEN_ID_PRESENT=", bool(pay.get("token_id")), "EXPIRED_DATE=", pay.get("expired_date"))
        except Exception:
            print("BODY_PREFIX=", raw[:800].replace("\n", " "))
except urllib.error.HTTPError as e:
    raw = e.read().decode("utf-8", "replace")
    print("PROD_CHECKOUT http=", e.code, "BODY=", raw[:1000].replace("\n", " "))
except Exception as e:
    print("PROD_CHECKOUT error=", type(e).__name__, str(e)[:300])
