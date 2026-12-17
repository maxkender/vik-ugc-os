import { Logo } from "@/components/logo";
import { AppShell } from "@/components/app/shell";
import { Dialogues } from "@/components/app/dialogues";
import { SessionProvider } from "@/components/session-provider";
import { NouvelleVersion } from "@/components/app/nouvelle-version";

function Loading() {
  return (
    <div className="grid flex-1 place-items-center" role="status" aria-label="Chargement">
      <Logo className="h-7 animate-pulse" />
    </div>
  );
}

// Toutes les pages de l'OS (une fois connecté) vivent sous ce layout.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider fallback={<Loading />}>
      <AppShell extra={<><Dialogues /><NouvelleVersion /></>}>{children}</AppShell>
    </SessionProvider>
  );
}
