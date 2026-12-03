import cron, { type ScheduledTask } from 'node-cron';
import { DEFAULT_SETTINGS, getNextCronTimestamp } from '../config.js';
import type { GitHotRepository } from '../db/repository.js';
import type { SchedulerStatus } from '../types/models.js';
import type { RankingEngine } from './rankingEngine.js';
import type { SseHub } from './sseHub.js';

export class TaskScheduler {
  private dailyTask: ScheduledTask | null = null;
  private sundayTask: ScheduledTask | null = null;
  private started = false;

  constructor(
    private readonly repo: GitHotRepository,
    private readonly engine: RankingEngine,
    private readonly sseHub: SseHub,
  ) {}

  start(): void {
    this.stop();
    const settings = this.repo.getSettings(DEFAULT_SETTINGS);
    const tz = settings.timezone || 'Asia/Shanghai';

    const dailyExpr = settings.daily_cron.trim();
    const overallExpr = settings.sunday_cron.trim();

    if (dailyExpr && dailyExpr === overallExpr && cron.validate(dailyExpr)) {
      this.dailyTask = cron.schedule(
        dailyExpr,
        () => {
          void this.engine.runJob('all', 'scheduled');
        },
        { timezone: tz },
      );
    } else {
      if (cron.validate(dailyExpr)) {
        this.dailyTask = cron.schedule(
          dailyExpr,
          () => {
            void this.engine.runJob('daily_all', 'scheduled');
          },
          { timezone: tz },
        );
      }

      if (cron.validate(overallExpr)) {
        this.sundayTask = cron.schedule(
          overallExpr,
          () => {
            void this.engine.runJob('sunday', 'scheduled');
          },
          { timezone: tz },
        );
      }
    }

    this.started = true;
    this.sseHub.broadcast('scheduler:status', this.getStatus());
  }

  reload(): void {
    this.start();
  }

  stop(): void {
    if (this.dailyTask) {
      this.dailyTask.stop();
      this.dailyTask = null;
    }
    if (this.sundayTask) {
      this.sundayTask.stop();
      this.sundayTask = null;
    }
    this.started = false;
  }

  getStatus(): SchedulerStatus {
    const settings = this.repo.getSettings(DEFAULT_SETTINGS);
    const tz = settings.timezone || 'Asia/Shanghai';
    return {
      timezone: tz,
      dailyCron: settings.daily_cron,
      sundayCron: settings.sunday_cron,
      nextDailyRun: getNextCronTimestamp(settings.daily_cron, tz),
      nextSundayRun: getNextCronTimestamp(settings.sunday_cron, tz),
      active: this.started && Boolean(this.dailyTask || this.sundayTask),
    };
  }
}
