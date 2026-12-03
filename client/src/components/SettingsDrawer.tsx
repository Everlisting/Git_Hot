import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, PlugZap, Save, X } from 'lucide-react';
import { ShimmerButton } from '@/components/ui/shimmer-button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { api } from '../lib/api';
import type { ConnectivityTestResult, SchedulerStatus } from '../types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  onSaved: (scheduler: SchedulerStatus) => void;
}

export function SettingsDrawer({ open, onClose, onSaved }: SettingsDrawerProps) {
  const [timezone, setTimezone] = useState('Asia/Shanghai');
  const [dailyCron, setDailyCron] = useState('0 9 * * *');
  const [sundayCron, setSundayCron] = useState('30 9 * * *');
  const [githubToken, setGithubToken] = useState('');
  const [hasToken, setHasToken] = useState(false);
  const [httpProxy, setHttpProxy] = useState('');
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiBaseUrl, setAiBaseUrl] = useState('https://api.openai.com/v1');
  const [aiApiKey, setAiApiKey] = useState('');
  const [hasAiKey, setHasAiKey] = useState(false);
  const [aiModel, setAiModel] = useState('gpt-4o-mini');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectivityTestResult | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMessage(null);
    setTestResult(null);
    void api.getSettings().then(({ settings }) => {
      setTimezone(settings.timezone);
      setDailyCron(settings.daily_cron);
      setSundayCron(settings.sunday_cron);
      setHttpProxy(settings.http_proxy);
      setGithubToken(settings.github_token_masked || '');
      setHasToken(settings.has_github_token);
      setAiEnabled(settings.ai_enabled);
      setAiBaseUrl(settings.ai_api_base_url);
      setAiApiKey(settings.ai_api_key_masked || '');
      setHasAiKey(settings.has_ai_api_key);
      setAiModel(settings.ai_model);
    });
  }, [open]);

  const buildPayload = () => ({
    timezone,
    daily_cron: dailyCron,
    sunday_cron: sundayCron,
    http_proxy: httpProxy,
    github_token: githubToken,
    clear_github_token: hasToken && githubToken.trim() === '',
    ai_enabled: aiEnabled,
    ai_api_base_url: aiBaseUrl,
    ai_api_key: aiApiKey,
    clear_ai_api_key: hasAiKey && aiApiKey.trim() === '',
    ai_model: aiModel,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await api.updateSettings(buildPayload());
      setHasToken(res.settings.has_github_token);
      setGithubToken(res.settings.github_token_masked || '');
      setHasAiKey(res.settings.has_ai_api_key);
      setAiApiKey(res.settings.ai_api_key_masked || '');
      onSaved(res.scheduler);
      setMessage({ type: 'ok', text: '设置已保存并立即生效（定时调度已热重载）' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setMessage(null);
    try {
      const res = await api.testSettings(buildPayload());
      setTestResult(res);
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : '测试失败' });
    } finally {
      setTesting(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-white/[0.12] bg-[#07070a] px-3 py-1.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 transition focus:border-white/[0.3] focus:outline-none';

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-full sm:max-w-[480px]"
      >
        <SheetDescription className="sr-only">
          GitHub 访问代理、Cron 定时任务及 AI 中文速览模型配置面板
        </SheetDescription>

        <div className="flex items-center justify-between border-b border-white/[0.08] bg-white/[0.02] p-4">
          <SheetTitle className="text-sm font-bold text-zinc-50">
            系统设置与连通性检测
          </SheetTitle>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="cursor-pointer rounded-lg border border-transparent p-1.5 text-zinc-400 transition hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* 1. GitHub Access */}
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#040406]/75 p-3.5">
            <h3 className="font-semibold text-zinc-100">1. GitHub 访问与代理</h3>
            <label className="block space-y-1.5">
              <span className="text-zinc-400">
                GitHub Token（可选，配置后配额从 60/时提升至 5,000/时）
              </span>
              <input
                type="text"
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder="ghp_...（留空则匿名访问）"
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-zinc-400">
                HTTP 代理地址（可选，如 http://127.0.0.1:7890，用于解锁 Trending 网页）
              </span>
              <input
                type="text"
                value={httpProxy}
                onChange={(e) => setHttpProxy(e.target.value)}
                placeholder="http://127.0.0.1:7890"
                className={inputClass}
              />
            </label>
          </div>

          {/* 2. Scheduler */}
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#040406]/75 p-3.5">
            <h3 className="font-semibold text-zinc-100">2. 自动定时调度 (Cron)</h3>
            <label className="block space-y-1.5">
              <span className="text-zinc-400">时区 (IANA Timezone)</span>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className={inputClass}
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1.5">
                <span className="text-zinc-400">每日增长 Cron</span>
                <input
                  type="text"
                  value={dailyCron}
                  onChange={(e) => setDailyCron(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-zinc-400">每日总榜 Cron</span>
                <input
                  type="text"
                  value={sundayCron}
                  onChange={(e) => setSundayCron(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
          </div>

          {/* 3. AI Summary */}
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#040406]/75 p-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-zinc-100">
                3. AI 中文功能速览 (OpenAI 兼容)
              </h3>
              <button
                type="button"
                onClick={() => setAiEnabled((v) => !v)}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                  aiEnabled
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/[0.1] bg-white/[0.04] text-zinc-400'
                }`}
              >
                {aiEnabled ? '已启用' : '未启用'}
              </button>
            </div>

            <label className="block space-y-1.5">
              <span className="text-zinc-400">API Base URL</span>
              <input
                type="text"
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-zinc-400">API Key</span>
              <input
                type="text"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder="sk-..."
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-zinc-400">模型名称 (Model)</span>
              <input
                type="text"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder="gpt-4o-mini / deepseek-chat"
                className={inputClass}
              />
            </label>
          </div>

          {message && (
            <div
              className={`rounded-xl border px-3 py-2 text-xs ${
                message.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {message.text}
            </div>
          )}

          {testResult && (
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#040406] p-3 text-xs">
              <div className="flex items-center gap-2 text-zinc-200">
                {testResult.githubApi.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                )}
                <span>
                  GitHub API: {testResult.githubApi.message} ({testResult.githubApi.latencyMs}ms)
                </span>
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                {testResult.trending.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span>GitHub Trending: {testResult.trending.message}</span>
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                {testResult.ai.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                )}
                <span>AI 摘要接口: {testResult.ai.message}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={testing}
              onClick={handleTest}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#08080b] px-3.5 text-xs font-medium text-zinc-200 transition hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
            >
              <PlugZap className="h-3.5 w-3.5 text-sky-400" />
              {testing ? '检测中...' : '测试三通道连通性'}
            </button>

            <ShimmerButton
              type="submit"
              disabled={saving}
              shimmerColor="#ffffff"
              shimmerSize="0.06em"
              borderRadius="12px"
              background="rgba(16, 16, 22, 0.96)"
              className="h-9 gap-1.5 border-white/[0.18] px-4 py-0 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5 text-emerald-400" />
              <span>{saving ? '保存中...' : '保存并生效'}</span>
            </ShimmerButton>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
