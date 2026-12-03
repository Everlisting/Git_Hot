import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import type { AppSettings } from './types/models.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

export const SERVER_PORT = Number(process.env.PORT || 3001);
export const DEFAULT_DB_PATH = process.env.DB_PATH || path.join(ROOT_DIR, 'data', 'githot.db');
export const CLIENT_DIST_DIR = path.join(ROOT_DIR, 'client', 'dist');

export const DEFAULT_SETTINGS: AppSettings = {
  timezone: process.env.TIMEZONE || 'Asia/Shanghai',
  daily_cron: process.env.DAILY_CRON || '0 9 * * *',
  sunday_cron: process.env.SUNDAY_CRON || '30 9 * * *',
  github_token: process.env.GITHUB_TOKEN || '',
  http_proxy: process.env.HTTP_PROXY || process.env.HTTPS_PROXY || '',
  ai_enabled: process.env.AI_ENABLED === 'true',
  ai_api_base_url: process.env.AI_API_BASE_URL || 'https://api.openai.com/v1',
  ai_api_key: process.env.AI_API_KEY || '',
  ai_model: process.env.AI_MODEL || 'gpt-4o-mini',
};

/**
 * Formats a Date into YYYY-MM-DD in the specified IANA timezone.
 */
export function formatDateInTz(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
}

export function addDaysToYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().slice(0, 10);
}

export function getYesterdayDate(timeZone: string, baseDate = new Date()): string {
  const today = formatDateInTz(baseDate, timeZone);
  return addDaysToYmd(today, -1);
}

export function getMonthStartDate(timeZone: string, baseDate = new Date()): string {
  const today = formatDateInTz(baseDate, timeZone);
  return `${today.slice(0, 7)}-01`;
}

export function getDaysAgoDate(days: number, timeZone: string, baseDate = new Date()): string {
  const today = formatDateInTz(baseDate, timeZone);
  return addDaysToYmd(today, -days);
}

export function daysBetweenYmd(startYmd: string, endYmd: string): number {
  const [y1, m1, d1] = startYmd.split('-').map(Number);
  const [y2, m2, d2] = endYmd.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86400000);
}

function parseCronField(field: string, min: number, max: number): Set<number> | null {
  const values = new Set<number>();
  const parts = field.split(',');
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) return null;
    if (trimmed === '*') {
      for (let i = min; i <= max; i++) values.add(i);
      continue;
    }
    const stepMatch = trimmed.match(/^(\*|\d+-\d+|\d+)\/(\d+)$/);
    if (stepMatch) {
      const step = Number(stepMatch[2]);
      if (!Number.isInteger(step) || step <= 0) return null;
      let start = min;
      let end = max;
      if (stepMatch[1] !== '*') {
        if (stepMatch[1].includes('-')) {
          const [a, b] = stepMatch[1].split('-').map(Number);
          start = a;
          end = b;
        } else {
          start = Number(stepMatch[1]);
        }
      }
      for (let i = start; i <= end; i += step) {
        if (i >= min && i <= max) values.add(i);
      }
      continue;
    }
    if (trimmed.includes('-')) {
      const [a, b] = trimmed.split('-').map(Number);
      if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) return null;
      for (let i = a; i <= b; i++) {
        if (i >= min && i <= max) values.add(i);
      }
      continue;
    }
    const num = Number(trimmed);
    if (!Number.isInteger(num) || num < min || num > max) return null;
    values.add(num);
  }
  return values.size > 0 ? values : null;
}

function getDatePartsInTz(date: Date, timeZone: string): {
  minute: number;
  hour: number;
  day: number;
  month: number;
  weekday: number;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  let hour = Number(map.hour);
  if (hour === 24) hour = 0;

  return {
    minute: Number(map.minute),
    hour,
    day: Number(map.day),
    month: Number(map.month),
    weekday: weekdayMap[map.weekday] ?? 0,
  };
}

/**
 * Computes the next ISO timestamp for a 5-field cron expression in the target timezone.
 */
export function getNextCronTimestamp(
  cronExpr: string,
  timeZone: string,
  fromDate = new Date(),
): string | null {
  const fields = cronExpr.trim().split(/\s+/);
  if (fields.length !== 5) return null;

  const minutes = parseCronField(fields[0], 0, 59);
  const hours = parseCronField(fields[1], 0, 23);
  const doms = parseCronField(fields[2], 1, 31);
  const months = parseCronField(fields[3], 1, 12);
  let dows = parseCronField(fields[4], 0, 7);

  if (!minutes || !hours || !doms || !months || !dows) return null;
  if (dows.has(7)) {
    dows = new Set(dows);
    dows.add(0);
    dows.delete(7);
  }

  const domWildcard = fields[2].trim() === '*';
  const dowWildcard = fields[4].trim() === '*';

  // Scan up to 14 days minute-by-minute (~20,160 iterations, <2ms)
  const startMs = Math.ceil((fromDate.getTime() + 1000) / 60000) * 60000;
  const maxSteps = 14 * 24 * 60;

  for (let i = 0; i < maxSteps; i++) {
    const candidate = new Date(startMs + i * 60000);
    const p = getDatePartsInTz(candidate, timeZone);
    if (!months.has(p.month) || !hours.has(p.hour) || !minutes.has(p.minute)) {
      continue;
    }
    const domMatch = doms.has(p.day);
    const dowMatch = dows.has(p.weekday);
    const dayMatches =
      domWildcard && dowWildcard
        ? true
        : domWildcard
          ? dowMatch
          : dowWildcard
            ? domMatch
            : domMatch || dowMatch;

    if (dayMatches) {
      return candidate.toISOString();
    }
  }
  return null;
}
