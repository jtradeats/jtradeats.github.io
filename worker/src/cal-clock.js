// The planner's own timer: one Durable Object whose alarm is set for the next unsent reminder,
// so the Worker wakes itself. No Cloudflare cron trigger or outside timer is needed.
import { runDueAlerts, nextAlertAt } from './cal-alert.js';

export const RETRY_MS = 60000;   // wait after a failed send

export class CalClock {
  constructor(state, env) { this.state = state; this.env = env; this.queue = Promise.resolve(); }
  // One at a time, so an older reading can never overwrite a newer alarm.
  plan(overdueWait) {
    const job = this.queue.then(async () => {
      const at = await nextAlertAt(this.env), now = Date.now();
      if (at === null) return this.state.storage.deleteAlarm();
      return this.state.storage.setAlarm(at > now ? at : now + overdueWait);
    });
    this.queue = job.catch(() => {});
    return job;
  }
  async fetch() { await this.plan(1000); return new Response('ok'); }
  async alarm() {
    try {
      const r = await runDueAlerts(this.env);
      await this.plan(r.failed ? RETRY_MS : 1000);   // 1 s: the rest of a full batch
    } catch (e) {
      await this.state.storage.setAlarm(Date.now() + RETRY_MS);
    }
  }
}
