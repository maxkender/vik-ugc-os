import { Hammer } from "lucide-react";
import { ViewHeader } from "@/components/app/shell";

/** Section pas encore construite : son titre et l'étape où elle arrive. */
export function AVenir({ title, etape }: { title: string; etape: string }) {
  return (
    <>
      <ViewHeader title={title} />
      <div className="px-4 md:px-6">
        <div className="glass flex items-center gap-3 rounded-2xl px-4 py-3.5 text-[13.5px] text-muted-foreground">
          <Hammer className="size-4 text-faint" aria-hidden />
          <span>
            En construction · <span className="num">{etape}</span>
          </span>
        </div>
      </div>
    </>
  );
}
