import { useCallback, useEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { BlurFade } from '@/components/ui/blur-fade';
import { Particles } from '@/components/ui/particles';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BookmarksView } from './components/BookmarksView';
import { HeaderBar, type MainViewTab } from './components/HeaderBar';
import { HistoryArchive } from './components/HistoryArchive';
import { JobLogsView } from './components/JobLogsView';
import { KpiStrip } from './components/KpiStrip';
import { LiveBoard } from './components/LiveBoard';
import { RepoDetailDrawer } from './components/RepoDetailDrawer';
import { SettingsDrawer } from './components/SettingsDrawer';
import { BookmarksProvider, useBookmarks } from './hooks/useBookmarks';
import { useLiveEvents } from './hooks/useLiveEvents';
import { api } from './lib/api';
import type {
  JobScope,
  OverviewStats,
  RepositoryRecord,
  SnapshotCategory,
  SnapshotWithItems,
} from './types';

function AppShell() {
  const { syncFromSnapshots, syncRepo } = useBookmarks();
  const [activeTab, setActiveTab] = useState<MainViewTab>('live');

  const [snapshots, setSnapshots] = useState<
    Record<SnapshotCategory, SnapshotWithItems | null>
  >({
    daily_growth: null,
    mtd_growth: null,
    sunday_monthly_rising: null,
    sunday_global_top: null,
  });
  const [datesByCategory, setDatesByCategory] = useState<
    Record<SnapshotCategory, string[]>
  >({
    daily_growth: [],
    mtd_growth: [],
    sunday_monthly_rising: [],
    sunday_global_top: [],
  });
  const [selectedDates, setSelectedDates] = useState<
    Partial<Record<SnapshotCategory, string>>
  >({});
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('dark');
    document.documentElement.classList.remove('light');
  }, []);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    if (type === 'ok') {
      toast.success(text);
    } else {
      toast.error(text);
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const [latest, histDates] = await Promise.all([
        api.getDashboardLatest(),
        api.getHistoryDates(),
      ]);
      setSnapshots(latest.snapshots);
      setStats(latest.stats);
      setDatesByCategory(histDates.byCategory);
      return latest;
    } catch {
      return null;
    }
  }, []);

  const {
    sseStatus,
    jobState,
    rateLimit,
    scheduler,
    setRateLimit,
    setScheduler,
    setJobState,
  } = useLiveEvents({
    onSnapshotCreated: (category, snapshot) => {
      setSnapshots((prev) => ({ ...prev, [category]: snapshot }));
      setSelectedDates((prev) => ({ ...prev, [category]: snapshot.snapshot_date }));
      void api.getHistoryDates().then((d) => setDatesByCategory(d.byCategory));
      void api.getDashboardLatest().then((d) => setStats(d.stats));
    },
    onJobComplete: (info) => {
      showToast('ok', info.message || '检索已完成');
      void loadDashboard();
    },
    onJobError: (info) => {
      showToast('err', info.message || '检索任务出错');
    },
  });

  useEffect(() => {
    void loadDashboard().then((latest) => {
      if (latest) {
        setRateLimit(latest.rateLimit);
        setScheduler(latest.scheduler);
        setJobState(latest.jobState);
      }
    });
  }, [loadDashboard, setJobState, setRateLimit, setScheduler]);

  useEffect(() => {
    syncFromSnapshots(snapshots);
  }, [snapshots, syncFromSnapshots]);

  const handleRunJob = async (scope: JobScope) => {
    try {
      await api.runJob(scope);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '触发失败');
    }
  };

  const handleSelectPanelDate = async (category: SnapshotCategory, date: string) => {
    setSelectedDates((prev) => ({ ...prev, [category]: date }));
    try {
      const res = await api.getHistorySnapshot(category, date);
      setSnapshots((prev) => ({ ...prev, [category]: res.snapshot }));
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : '加载历史快照失败');
    }
  };

  const handleRepoUpdated = useCallback(
    (updatedRepo: RepositoryRecord) => {
      syncRepo(updatedRepo);
      setSnapshots((prev) => {
        const next = { ...prev };
        (Object.keys(next) as SnapshotCategory[]).forEach((cat) => {
          const snap = next[cat];
          if (!snap) return;
          let changed = false;
          const items = snap.items.map((item) => {
            if (item.repo_full_name === updatedRepo.full_name) {
              changed = true;
              return { ...item, repo: updatedRepo };
            }
            return item;
          });
          if (changed) {
            next[cat] = { ...snap, items };
          }
        });
        return next;
      });
    },
    [syncRepo],
  );

  return (
    <TooltipProvider delayDuration={180}>
      <div className="relative min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {/* Global Obsidian + Interactive Particles Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_48%_at_50%_-12%,rgba(255,255,255,0.07),transparent_70%)]" />
          <Particles
            className="absolute inset-0"
            quantity={95}
            staticity={48}
            ease={60}
            size={0.55}
            vy={-0.04}
            color="#ffffff"
          />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_38%,rgba(3,3,4,0.72)_100%)]" />
        </div>

        {/* Foreground Interactive Shell */}
        <div className="relative z-10">
          <HeaderBar
            activeTab={activeTab}
            onTabChange={setActiveTab}
            sseStatus={sseStatus}
            jobState={jobState}
            scheduler={scheduler}
            onRunJob={handleRunJob}
            onOpenSettings={() => setSettingsOpen(true)}
          />

          <main className="mx-auto max-w-[1640px] space-y-4 px-4 py-4 sm:px-6 sm:py-5">
            <BlurFade delay={0.02} duration={0.28} offset={6}>
              <KpiStrip
                daily={snapshots.daily_growth}
                mtd={snapshots.mtd_growth}
                stats={stats}
                rateLimit={rateLimit}
                onOpenRepo={setSelectedRepo}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </BlurFade>

            <BlurFade key={activeTab} delay={0.05} duration={0.26} offset={8}>
              {activeTab === 'live' && (
                <LiveBoard
                  snapshots={snapshots}
                  datesByCategory={datesByCategory}
                  selectedDates={selectedDates}
                  onSelectDate={handleSelectPanelDate}
                  languages={stats?.languages ?? []}
                  isRunning={jobState.running}
                  onRefreshScope={handleRunJob}
                  onSelectRepo={setSelectedRepo}
                />
              )}

              {activeTab === 'bookmarks' && (
                <BookmarksView
                  onSelectRepo={setSelectedRepo}
                  onGoLive={() => setActiveTab('live')}
                />
              )}

              {activeTab === 'history' && (
                <HistoryArchive
                  languages={stats?.languages ?? []}
                  onSelectRepo={setSelectedRepo}
                />
              )}

              {activeTab === 'logs' && <JobLogsView />}
            </BlurFade>
          </main>
        </div>

        <RepoDetailDrawer
          fullName={selectedRepo}
          onClose={() => setSelectedRepo(null)}
          onRepoUpdated={handleRepoUpdated}
        />

        <SettingsDrawer
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onSaved={(newSched) => {
            setScheduler(newSched);
            showToast('ok', '配置已保存并生效');
          }}
        />

        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: 'rgba(11, 11, 15, 0.96)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#fafafa',
              backdropFilter: 'blur(16px)',
              fontSize: '12px',
            },
          }}
        />
      </div>
    </TooltipProvider>
  );
}

export function App() {
  return (
    <BookmarksProvider>
      <AppShell />
    </BookmarksProvider>
  );
}

export default App;
