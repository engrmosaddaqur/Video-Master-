import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileText,
  Film,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { AIPlanResult, MediaItem } from '../types/studio';
import { TEMPLATE_LIBRARY } from '../data/templates';

interface AIAssistantViewProps {
  aiAvailable: boolean;
  selectedMedia: MediaItem[];
  onApplyAIPlan: (plan: AIPlanResult) => void;
  onInsertAISubtitles: (
    subtitles: Array<{ startSec: number; endSec: number; text: string }>,
    language: string
  ) => void;
}

const SAMPLE_PROMPTS = [
  'Create a 30-second cinematic travel video using my photos with smooth transitions and relaxing background music.',
  'Make a fast 15-second Instagram Reels fashion showcase with rhythmic zoom cuts and upbeat pop audio.',
  'Build a 25-second professional business product presentation in 16:9 with crisp lower-third headlines.',
];

export const AIAssistantView: React.FC<AIAssistantViewProps> = ({
  aiAvailable,
  selectedMedia,
  onApplyAIPlan,
  onInsertAISubtitles,
}) => {
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS[0]);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planResult, setPlanResult] = useState<AIPlanResult | null>(null);

  const [copyTopic, setCopyTopic] = useState('');
  const [copyLanguage, setCopyLanguage] = useState<'English' | 'Bengali'>('English');
  const [copyPlatform, setCopyPlatform] = useState('YouTube');
  const [loadingCopy, setLoadingCopy] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copyResult, setCopyResult] = useState<{
    titles: string[];
    script: string;
    caption: string;
    description: string;
    hashtags: string[];
    subtitles: Array<{ startSec: number; endSec: number; text: string }>;
  } | null>(null);

  const handleGeneratePlan = async () => {
    setPlanError(null);
    setLoadingPlan(true);
    try {
      const resp = await fetch('/api/ai/plan-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          mediaCount: selectedMedia.length,
          mediaSummary: selectedMedia.map((m) => m.name),
          templateCatalog: TEMPLATE_LIBRARY.map((t) => ({
            id: t.id,
            name: t.name,
            category: t.category,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'AI planning request failed.');
      }
      setPlanResult(data as AIPlanResult);
    } catch (err: unknown) {
      setPlanError(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleGenerateCopy = async () => {
    if (!copyTopic.trim()) return;
    setCopyError(null);
    setLoadingCopy(true);
    try {
      const resp = await fetch('/api/ai/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: copyTopic,
          language: copyLanguage,
          platform: copyPlatform,
          tone: 'Professional & Engaging',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'AI copywriting failed.');
      }
      setCopyResult(data);
    } catch (err: unknown) {
      setCopyError(err instanceof Error ? err.message : 'Unable to generate script.');
    } finally {
      setLoadingCopy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            AI Video Director & Script Studio
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Describe your video idea in plain language — Gemini plans templates, pacing, music, storyboards, and captions
          </p>
        </div>
        {!aiAvailable && (
          <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-lg">
            Configure GEMINI_API_KEY in Settings &gt; Secrets to enable AI calls
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Natural Language AI Video Planner */}
        <div className="lg:col-span-7 bg-[#13161D] border border-[#222734] rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">AI Automatic Video Planner</h2>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(sample)}
                className="text-left text-[11px] px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-[#222734] hover:border-emerald-500/50 text-slate-300"
              >
                {sample.slice(0, 56)}...
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe your video concept, duration, style, and mood..."
            className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-xl p-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              {selectedMedia.length} media clips ready to assemble
            </span>
            <button
              type="button"
              disabled={loadingPlan || !prompt.trim()}
              onClick={handleGeneratePlan}
              className="min-h-[42px] px-5 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              {loadingPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              <span>{loadingPlan ? 'Planning Video...' : 'Generate Video Plan'}</span>
            </button>
          </div>

          {planError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{planError}</span>
            </div>
          )}

          {planResult && (
            <div className="bg-[#0B0D11] border border-[#252B3B] rounded-xl p-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1E2430]">
                <div>
                  <div className="text-xs text-emerald-400 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Recommended Plan Ready</span>
                  </div>
                  <h3 className="text-base font-bold text-white mt-0.5">{planResult.title}</h3>
                  <p className="text-xs text-slate-400">{planResult.subtitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onApplyAIPlan(planResult)}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Film className="w-3.5 h-3.5" />
                  <span>Apply to Studio</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-[#13161D] p-2.5 rounded-lg">
                  <div className="text-slate-400">Aspect</div>
                  <div className="font-mono-tabular text-white font-semibold mt-0.5">{planResult.aspectRatio}</div>
                </div>
                <div className="bg-[#13161D] p-2.5 rounded-lg">
                  <div className="text-slate-400">Duration</div>
                  <div className="font-mono-tabular text-white font-semibold mt-0.5">{planResult.durationSeconds}s</div>
                </div>
                <div className="bg-[#13161D] p-2.5 rounded-lg">
                  <div className="text-slate-400">Transition</div>
                  <div className="text-white font-semibold mt-0.5 truncate">{planResult.transitionStyle}</div>
                </div>
                <div className="bg-[#13161D] p-2.5 rounded-lg">
                  <div className="text-slate-400">Color Grade</div>
                  <div className="text-white font-semibold mt-0.5 truncate">{planResult.colorPreset}</div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">AI Storyboard</div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {planResult.scenes.map((sc) => (
                    <div
                      key={sc.sceneNumber}
                      className="p-2.5 bg-[#13161D] rounded-lg flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono-tabular text-emerald-400 mr-2">
                          Scene {sc.sceneNumber}
                        </span>
                        <span className="font-medium text-white">{sc.headline}</span>
                        <div className="text-slate-400 truncate mt-0.5">{sc.visualNote}</div>
                      </div>
                      <span className="font-mono-tabular text-slate-400 shrink-0">
                        {sc.durationSec}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {planResult.hashtags?.length > 0 && (
                <div className="text-xs text-slate-400">
                  {planResult.hashtags.join(' ')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: AI Script, Titles, Captions & Bengali/English Subtitle Generator */}
        <div className="lg:col-span-5 bg-[#13161D] border border-[#222734] rounded-xl p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">
              Script, Captions & Hashtag Studio
            </h2>
          </div>

          <input
            type="text"
            value={copyTopic}
            onChange={(e) => setCopyTopic(e.target.value)}
            placeholder="Video topic (e.g., Cox's Bazar Travel Vlog or Product Launch)"
            className="w-full bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={copyLanguage}
              onChange={(e) => setCopyLanguage(e.target.value as 'English' | 'Bengali')}
              className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="English">English</option>
              <option value="Bengali">Bengali (বাংলা)</option>
            </select>

            <select
              value={copyPlatform}
              onChange={(e) => setCopyPlatform(e.target.value)}
              className="bg-[#0B0D11] border border-[#252B3B] rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="YouTube">YouTube</option>
              <option value="Facebook">Facebook</option>
              <option value="Instagram">Instagram Reels</option>
              <option value="TikTok">TikTok</option>
            </select>
          </div>

          <button
            type="button"
            disabled={loadingCopy || !copyTopic.trim()}
            onClick={handleGenerateCopy}
            className="min-h-[40px] px-4 py-2 bg-[#1D2330] hover:bg-[#262F40] disabled:opacity-50 text-emerald-400 text-xs font-semibold rounded-lg flex items-center justify-center gap-2"
          >
            {loadingCopy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loadingCopy ? 'Generating Copy & Subtitles...' : 'Generate Script & Subtitles'}</span>
          </button>

          {copyError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300">
              {copyError}
            </div>
          )}

          {copyResult && (
            <div className="bg-[#0B0D11] border border-[#252B3B] rounded-xl p-3.5 flex flex-col gap-3 text-xs max-h-[360px] overflow-y-auto">
              <div>
                <div className="text-slate-400 font-medium mb-1">Suggested Titles</div>
                <ul className="space-y-1 text-white">
                  {copyResult.titles.map((t, i) => (
                    <li key={i}>• {t}</li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="flex items-center justify-between text-slate-400 font-medium mb-1">
                  <span>Script / Narration</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(copyResult.script)}
                    className="text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </button>
                </div>
                <p className="text-slate-200 leading-relaxed whitespace-pre-line">
                  {copyResult.script}
                </p>
              </div>

              <div>
                <div className="text-slate-400 font-medium mb-1">Social Caption & Hashtags</div>
                <p className="text-slate-300">{copyResult.caption}</p>
                <p className="text-emerald-400 mt-1">{copyResult.hashtags.join(' ')}</p>
              </div>

              {copyResult.subtitles.length > 0 && (
                <button
                  type="button"
                  onClick={() => onInsertAISubtitles(copyResult.subtitles, copyLanguage)}
                  className="py-2 px-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg"
                >
                  Insert {copyResult.subtitles.length} Timed Subtitles to Timeline
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
