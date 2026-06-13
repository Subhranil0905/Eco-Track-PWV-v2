import { Sparkles } from "lucide-react";
import { motion } from "framer-motion";

export function LogBar({ onOpen }: { onOpen: () => void }) {
  function openLogSheet() {
    onOpen();
    window.dispatchEvent(new Event("ecotrack:open-log"));
  }

  return (
    <motion.button
      onClick={openLogSheet}
      whileTap={{ scale: 0.98 }}
      aria-label="Log an activity"
      className="w-full mt-2 mb-1 group flex items-center gap-3 h-14 px-4 rounded-2xl bg-surface border border-border hover:border-primary/50 hover:bg-primary/[0.03] transition-all text-left shadow-sm"
    >
      <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
        <Sparkles className="h-4 w-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-foreground/80 group-hover:text-foreground transition-colors truncate">
          Tell EcoTrack what you did…
        </div>
        <div className="text-[11px] text-muted-foreground truncate">
          "I drove 20 km" · "2 vegan meals" · "150 kWh"
        </div>
      </div>
      <kbd className="hidden sm:inline-flex text-[10px] font-mono px-2 py-0.5 rounded-md bg-muted text-muted-foreground border border-border">
        Log
      </kbd>
    </motion.button>
  );
}
