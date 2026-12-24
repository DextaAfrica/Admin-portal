import { processAllDueCampaignBatches } from "./batch-engine";
import { processDailyHrCelebrations } from "@/lib/hr/celebrations-engine";

const globalForWorker = globalThis as typeof globalThis & {
  __dextaCampaignWorkerStarted?: boolean;
  __dextaCampaignWorkerBusy?: boolean;
  __dextaLastCelebrationCheckAt?: number;
};

/**
 * Starts the singleton in-process campaign batch scheduler.
 * Runs every 5 seconds with a re-entrancy mutex so due batches execute
 * reliably even after browser close or container restart.
 */
export function startCampaignWorker(): void {
  if (globalForWorker.__dextaCampaignWorkerStarted) return;
  globalForWorker.__dextaCampaignWorkerStarted = true;

  const tick = async () => {
    if (globalForWorker.__dextaCampaignWorkerBusy) return;
    globalForWorker.__dextaCampaignWorkerBusy = true;
    try {
      await processAllDueCampaignBatches();
      const now = Date.now();
      const lastCheck = globalForWorker.__dextaLastCelebrationCheckAt || 0;
      // Check daily Birthdays & Work Anniversaries every 6 hours
      if (now - lastCheck > 6 * 60 * 60 * 1000) {
        globalForWorker.__dextaLastCelebrationCheckAt = now;
        await processDailyHrCelebrations();
      }
    } catch (err) {
      console.error("[Campaign Worker] Tick failed:", err);
    } finally {
      globalForWorker.__dextaCampaignWorkerBusy = false;
    }
  };

  // Run an initial recovery pass shortly after boot, then every 5 seconds
  setTimeout(() => void tick(), 2000);
  const timer = setInterval(() => void tick(), 5000);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
}
