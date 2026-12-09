"use client";

import dynamic from "next/dynamic";

// The audit workspace is fully interactive and session-local; render it client-side only.
const AuditApp = dynamic(() => import("./AuditApp"), {
  ssr: false,
  loading: () => <div className="p-8 text-sm text-slate-500">Loading audit workspace…</div>,
});

export default function ClientApp() {
  return <AuditApp />;
}
