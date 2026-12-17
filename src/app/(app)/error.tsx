"use client";

import { ErreurPage } from "@/components/app/erreur-page";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErreurPage error={error} retry={retry} />;
}
