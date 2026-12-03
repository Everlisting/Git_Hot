import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, Terminal, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import type { JobLogRecord } from '../types';

export function JobLogsView() {
  const [logs, setLogs] = useState<JobLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    void api
      .getJobLogs(60)
      .then((res) => setLogs(res.logs))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="obsidian-panel rounded-2xl p-4">
      <div className="mb-3 flex items-center justify-between border-b border-white/[0.07] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.03]">
            <Terminal className="h-4 w-4 text-zinc-300" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-zinc-100">
              定时调度与手动检索执行日志
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              记录每次自动/手动检索的范围、触发来源、耗时与结果诊断
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#08080b] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          刷新日志
        </button>
      </div>

      {logs.length === 0 ? (
        <div className="p-8 text-center text-xs text-zinc-500">暂无运行日志</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-white/[0.07] text-zinc-500">
                <th className="py-2 pr-3 font-medium">状态</th>
                <th className="px-3 py-2 font-medium">任务范围</th>
                <th className="px-3 py-2 font-medium">触发方式</th>
                <th className="px-3 py-2 font-medium">耗时</th>
                <th className="px-3 py-2 font-medium">开始时间</th>
                <th className="pl-3 py-2 font-medium">执行详情</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {logs.map((log) => (
                <tr key={log.id} className="transition hover:bg-white/[0.03]">
                  <td className="py-2.5 pr-3">
                    {log.status === 'success' ? (
                      <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        成功
                      </span>
                    ) : log.status === 'error' ? (
                      <span className="inline-flex items-center gap-1 rounded border border-rose-500/25 bg-rose-500/12 px-2 py-0.5 text-[11px] font-medium text-rose-400">
                        <XCircle className="h-3 w-3" />
                        失败
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-500/25 bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                        <Clock className="h-3 w-3 animate-spin" />
                        运行中
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-zinc-200">
                    {log.job_type}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-400">
                    {log.trigger_type === 'scheduled'
                      ? '定时调度'
                      : log.trigger_type === 'startup'
                        ? '首启预热'
                        : '手动触发'}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-zinc-300">
                    {log.duration_ms !== null
                      ? `${(log.duration_ms / 1000).toFixed(2)}s`
                      : '--'}
                  </td>
                  <td className="px-3 py-2.5 text-zinc-500">
                    {new Date(log.started_at).toLocaleString('zh-CN')}
                  </td>
                  <td className="py-2.5 pl-3 text-zinc-400">
                    {log.message || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
