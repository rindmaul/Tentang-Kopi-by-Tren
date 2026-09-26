"use client";
import { useState } from "react";
import { CopyIcon, CheckIcon } from "@phosphor-icons/react";

export function CopyAddress({ address }: { address: string }) {
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setStatus("success");
    } catch {
      setStatus("error");
    }
  };
  return (
    <div className="copy-control">
      <button className="button button-primary" type="button" onClick={copy}>
        {status === "success" ? (
          <CheckIcon size={18} />
        ) : (
          <CopyIcon size={18} />
        )}{" "}
        Salin Alamat
      </button>
      <span role="status" className="copy-status">
        {status === "success"
          ? "Alamat tersalin."
          : status === "error"
            ? "Silakan pilih dan salin teks alamat di atas."
            : ""}
      </span>
    </div>
  );
}
