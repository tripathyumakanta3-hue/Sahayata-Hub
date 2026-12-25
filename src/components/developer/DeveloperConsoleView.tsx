import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Database,
  GraduationCap,
  Loader2,
  Lock,
  Presentation,
  Save,
  Shield,
  ShieldCheck,
  Sliders,
  TerminalSquare,
} from 'lucide-react';
import type { Language, ModuleId } from '../../types';
import { TRILINGUAL } from '../../i18n/trilingual';
import { DEVELOPER_EMAIL, useAuthRbac, type RbacRole } from '../../context/AuthRbacContext';
import { subscribeSubTabNavigation } from '../../utils/voiceCommands';
import { GoogleSheetCmsPanel } from './GoogleSheetCmsPanel';
import { MasterSyllabusManager } from './MasterSyllabusManager';

interface DeveloperConsoleViewProps {
  lang: Language;
  onNavigateModule: (moduleId: ModuleId) => void;
  onSwitchRole?: (role: RbacRole) => void;
}

type DevTabId = 'ingestion' | 'syllabus' | 'config' | 'access';

interface SystemConfigState {
  ragTopK: number;
  strictLanguageEnforcement: boolean;
  systemPromptEn: string;
  systemPromptHi: string;
  systemPromptOr: string;
  updatedAt?: string;
  updatedBy?: string;
}

export function DeveloperConsoleView({
  lang,
  onNavigateModule,
  onSwitchRole,
}: DeveloperConsoleViewProps) {
  const { apiFetch, session, isVerifiedDeveloper } = useAuthRbac();
  const copy = TRILINGUAL[lang];

  const [activeTab, setActiveTab] = useState<DevTabId>('ingestion');
  const [configLoading, setConfigLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [config, setConfig] = useState<SystemConfigState>({
    ragTopK: 6,
    strictLanguageEnforcement: true,
    systemPromptEn: '',
    systemPromptHi: '',
    systemPromptOr: '',
  });

  const loadConfig = useCallback(async () => {
    setConfigLoading(true);
    setErrorMsg(null);
    try {
      const resp = await apiFetch('/api/developer/system-config');
      const data = (await resp.json()) as {
        ok?: boolean;
        config?: SystemConfigState;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.config) {
        throw new Error(data.error || 'Could not load system configuration.');
      }
      setConfig(data.config);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load configuration.');
    } finally {
      setConfigLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (isVerifiedDeveloper && activeTab === 'config') {
      void loadConfig();
    }
  }, [isVerifiedDeveloper, activeTab, loadConfig]);

  useEffect(() => {
    return subscribeSubTabNavigation('developer', (subTab) => {
      if (
        subTab === 'ingestion' ||
        subTab === 'syllabus' ||
        subTab === 'config' ||
        subTab === 'access'
      ) {
        setActiveTab(subTab);
      }
    });
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const resp = await apiFetch('/api/developer/system-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ragTopK: Number(config.ragTopK),
          strictLanguageEnforcement: Boolean(config.strictLanguageEnforcement),
          systemPromptEn: config.systemPromptEn,
          systemPromptHi: config.systemPromptHi,
          systemPromptOr: config.systemPromptOr,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        config?: SystemConfigState;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Failed to save system configuration.');
      }
      if (data.config) setConfig(data.config);
      setFeedback(copy.developer.configSaved);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setSaving(false);
    }
  };


  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-900/15 bg-slate-950 text-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-xl bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
              <TerminalSquare className="w-6 h-6" />
            </span>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
                {copy.developer.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {copy.developer.subtitle}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-900/60 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-100">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-[220px]">
              {copy.developer.ownerBadge} · {session?.email || DEVELOPER_EMAIL}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('ingestion')}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'ingestion'
                ? 'bg-white text-slate-950'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Database className="w-4 h-4 shrink-0" />
            <span className="truncate">{lang === 'or' ? 'ଗୁଗଲ୍ ସିଟ୍ CMS' : 'Google Sheet CMS'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('syllabus')}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'syllabus'
                ? 'bg-white text-slate-950'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <BookOpenCheck className="w-4 h-4 shrink-0" />
            <span className="truncate">{lang === 'or' ? 'ମାଷ୍ଟର ସିଲାବସ୍' : 'Master Syllabus'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('config')}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'config'
                ? 'bg-white text-slate-950'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Sliders className="w-4 h-4 shrink-0" />
            <span className="truncate">{copy.developer.tabConfig}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('access')}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'access'
                ? 'bg-white text-slate-950'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span className="truncate">{copy.developer.tabAccess}</span>
          </button>
        </div>
      </section>

      {activeTab === 'ingestion' && <GoogleSheetCmsPanel lang={lang} />}

      {activeTab === 'syllabus' && <MasterSyllabusManager lang={lang} />}

      {activeTab === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
        >
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-base font-bold text-slate-950">
              {copy.developer.configTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {copy.developer.configSubtitle}
            </p>
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {feedback && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
              {feedback}
            </div>
          )}

          {configLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-600 py-6">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-800" />
              <span>Loading system configuration...</span>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">
                    {copy.developer.ragTopKLabel}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={config.ragTopK}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        ragTopK: Math.max(1, Math.min(20, Number(e.target.value) || 6)),
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm text-slate-950"
                  />
                </label>

                <label className="flex items-center gap-3 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.strictLanguageEnforcement}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        strictLanguageEnforcement: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-emerald-800"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    {copy.developer.strictLangLabel}
                  </span>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  {copy.developer.promptEnLabel}
                </span>
                <textarea
                  rows={3}
                  value={config.systemPromptEn}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, systemPromptEn: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-950"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  {copy.developer.promptHiLabel}
                </span>
                <textarea
                  rows={3}
                  value={config.systemPromptHi}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, systemPromptHi: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-950"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  {copy.developer.promptOrLabel}
                </span>
                <textarea
                  rows={3}
                  value={config.systemPromptOr}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, systemPromptOr: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-950"
                />
              </label>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-60 text-white px-5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{copy.developer.savingConfig}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{copy.developer.saveConfigBtn}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </form>
      )}

      {activeTab === 'access' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-base font-bold text-slate-950">
              {copy.developer.accessTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {copy.developer.accessSubtitle}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() =>
                onSwitchRole ? onSwitchRole('student') : onNavigateModule('setup')
              }
              className="rounded-xl border border-slate-200 bg-slate-50 hover:border-emerald-700 p-4 text-left space-y-2 cursor-pointer transition-colors"
            >
              <GraduationCap className="w-5 h-5 text-emerald-800" />
              <p className="text-sm font-bold text-slate-950">{copy.developer.inspectStudent}</p>
            </button>
            <button
              type="button"
              onClick={() =>
                onSwitchRole ? onSwitchRole('teacher') : onNavigateModule('teachers')
              }
              className="rounded-xl border border-slate-200 bg-slate-50 hover:border-slate-900 p-4 text-left space-y-2 cursor-pointer transition-colors"
            >
              <Presentation className="w-5 h-5 text-slate-900" />
              <p className="text-sm font-bold text-slate-950">{copy.developer.inspectTeacher}</p>
            </button>
            <button
              type="button"
              onClick={() =>
                onSwitchRole ? onSwitchRole('admin') : onNavigateModule('settings')
              }
              className="rounded-xl border border-slate-200 bg-slate-50 hover:border-[#0F2C59] p-4 text-left space-y-2 cursor-pointer transition-colors"
            >
              <Shield className="w-5 h-5 text-[#0F2C59]" />
              <p className="text-sm font-bold text-slate-950">{copy.developer.inspectAdmin}</p>
            </button>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
            <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-800" />
            <p className="leading-relaxed">
              <strong>Provisioning Policy:</strong> User creation, school onboarding, and
              teacher/student ID generation are disabled in Developer Mode and restricted strictly
              to the authenticated Admin role.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
