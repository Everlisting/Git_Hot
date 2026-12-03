import { useEffect, useRef, useState } from 'react';
import type {
  JobProgressState,
  RateLimitInfo,
  SchedulerStatus,
  SnapshotCategory,
  SnapshotWithItems,
} from '../types';

export type SseConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export interface LiveEventCallbacks {
  onSnapshotCreated?: (category: SnapshotCategory, snapshot: SnapshotWithItems) => void;
  onJobComplete?: (info: { scope: string; message: string }) => void;
  onJobError?: (info: { scope: string; message: string }) => void;
}

export function useLiveEvents(callbacks: LiveEventCallbacks) {
  const [sseStatus, setSseStatus] = useState<SseConnectionStatus>('reconnecting');
  const [jobState, setJobState] = useState<JobProgressState>({
    running: false,
    jobType: null,
    step: 0,
    totalSteps: 0,
    message: '空闲',
    percent: 0,
    startedAt: null,
  });
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);

  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    const es = new EventSource('/api/events');

    es.onopen = () => {
      setSseStatus('connected');
    };

    es.onerror = () => {
      setSseStatus(es.readyState === EventSource.CLOSED ? 'offline' : 'reconnecting');
    };

    es.addEventListener('connected', (evt) => {
      setSseStatus('connected');
      try {
        const data = JSON.parse((evt as MessageEvent).data);
        if (data.scheduler) setScheduler(data.scheduler);
        if (data.rateLimit) setRateLimit(data.rateLimit);
        if (data.jobState) setJobState(data.jobState);
      } catch {
        // ignore
      }
    });

    es.addEventListener('job:start', (evt) => {
      try {
        setJobState(JSON.parse((evt as MessageEvent).data));
      } catch {
        // ignore
      }
    });

    es.addEventListener('job:progress', (evt) => {
      try {
        setJobState(JSON.parse((evt as MessageEvent).data));
      } catch {
        // ignore
      }
    });

    es.addEventListener('snapshot:created', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data);
        cbRef.current.onSnapshotCreated?.(data.category, data.snapshot);
      } catch {
        // ignore
      }
    });

    es.addEventListener('ratelimit:update', (evt) => {
      try {
        setRateLimit(JSON.parse((evt as MessageEvent).data));
      } catch {
        // ignore
      }
    });

    es.addEventListener('scheduler:status', (evt) => {
      try {
        setScheduler(JSON.parse((evt as MessageEvent).data));
      } catch {
        // ignore
      }
    });

    es.addEventListener('job:complete', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data);
        setJobState((prev) => ({
          ...prev,
          running: false,
          percent: 100,
          message: data.message,
        }));
        cbRef.current.onJobComplete?.(data);
      } catch {
        // ignore
      }
    });

    es.addEventListener('job:error', (evt) => {
      try {
        const data = JSON.parse((evt as MessageEvent).data);
        setJobState((prev) => ({
          ...prev,
          running: false,
          percent: 0,
          message: data.message,
        }));
        cbRef.current.onJobError?.(data);
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
    };
  }, []);

  return {
    sseStatus,
    jobState,
    rateLimit,
    scheduler,
    setRateLimit,
    setScheduler,
    setJobState,
  };
}
