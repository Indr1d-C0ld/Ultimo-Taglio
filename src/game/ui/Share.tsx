import { t } from "../i18n";
import { Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { copyText, pageUrl, shareText } from "../share";
import type { RunRecord } from "../stats";

export function ShareButton({ run }: { run: RunRecord }) {
  const [done, setDone] = useState<"" | "ok" | "ko">("");
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(""), 2500);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      onClick={() => void copyText(shareText(run, pageUrl())).then((ok) => setDone(ok ? "ok" : "ko"))}
      className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-sm border border-line text-sm text-lcd"
    >
      <Share2 className="size-4" />
      <span aria-live="polite">{done === "ok" ? t("Copiato: incollalo dove vuoi") : done === "ko" ? t("Il browser non permette di copiare") : t("Copia il risultato e il link per la sfida")}</span>
    </button>
  );
}
