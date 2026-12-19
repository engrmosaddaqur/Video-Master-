import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  ChevronRight,
  Focus,
  Link2,
  RotateCcw,
} from 'lucide-react';
import {
  AudioEQPreset,
  BlendMode,
  ColorPresetName,
  MaskShape,
  MotionPreset,
  SpeedCurveMode,
  TextAnimation,
  TimelineClip,
  TransitionType,
} from '../../types/studio';
import { MOTION_CATALOG, TRANSITION_CATALOG } from '../../data/templates';
import { getEQPresetGains } from '../../engine/timelineMath';

type PaletteTab = 'properties' | 'effects' | 'animation';

interface ReferencePropertiesPaletteProps {
  selectedClip: TimelineClip | null;
  onUpdateClip: (updater: (c: TimelineClip) => TimelineClip) => void;
  onAutoFocus: () => void;
  onResetGrading: () => void;
  defaultTab?: PaletteTab;
}

const FONT_OPTIONS = [
  'Plus Jakarta Sans',
  'DM Sans',
  'Poppins',
  'Noto Sans Bengali',
  'Hind Siliguri',
  'Georgia',
  'Impact',
];

const COLOR_PRESETS: Array<{ id: ColorPresetName; label: string }> = [
  { id: 'natural', label: 'Natural' },
  { id: 'teal_orange', label: 'Teal & Orange' },
  { id: 'warm_vintage', label: 'Warm Vintage' },
  { id: 'monochrome', label: 'Monochrome' },
  { id: 'vibrant_social', label: 'Vibrant' },
  { id: 'moody_dark', label: 'Moody Dark' },
];

export const ReferencePropertiesPalette: React.FC<ReferencePropertiesPaletteProps> = ({
  selectedClip,
  onUpdateClip,
  onAutoFocus,
  onResetGrading,
  defaultTab = 'properties',
}) => {
  const [activeTab, setActiveTab] = useState<PaletteTab>(defaultTab);
  const [openTransform, setOpenTransform] = useState(true);
  const [openText, setOpenText] = useState(true);
  const [openBgBorder, setOpenBgBorder] = useState(false);
  const [openAudio, setOpenAudio] = useState(false);

  const SectionHeader = ({
    label,
    open,
    onToggle,
  }: {
    label: string;
    open: boolean;
    onToggle: () => void;
  }) => (
    <button
      type="button"
      onClick={onToggle}
      className="w-full py-1.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-100 hover:text-white border-b border-[#1A2A4C]"
    >
      {open ? <ChevronDown className="w-3.5 h-3.5 text-sky-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
      <span>{label}</span>
    </button>
  );

  return (
    <div className="bg-[#0A1326] border border-[#1E3158] rounded-xl flex flex-col overflow-hidden h-full max-h-[430px] shadow-lg shadow-black/25">
      {/* Top 3 Tabs matching both reference screenshots: Properties | Effects | Animation */}
      <div className="grid grid-cols-3 bg-[#081020] border-b border-[#1A2A4C] p-1 gap-1 shrink-0">
        {(
          [
            { id: 'properties', label: 'Properties' },
            { id: 'effects', label: 'Effects' },
            { id: 'animation', label: 'Animation' },
          ] as Array<{ id: PaletteTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`py-1.5 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-gradient-to-b from-[#1F8AFF] to-[#0E6CFF] text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-[#11203E]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="p-2.5 overflow-y-auto flex-1 text-[11px] text-slate-200">
        {!selectedClip ? (
          <div className="py-14 px-3 text-center text-slate-400 text-[11px]">
            Select any clip on the timeline below to inspect Properties, Effects, or Animation.
          </div>
        ) : activeTab === 'properties' ? (
          <div className="flex flex-col gap-2">
            {/* Transform Accordion */}
            <div>
              <SectionHeader
                label="Transform"
                open={openTransform}
                onToggle={() => setOpenTransform((v) => !v)}
              />
              {openTransform && (
                <div className="pt-2 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">Position X:</span>
                    <input
                      type="number"
                      min={-100}
                      max={100}
                      step={1}
                      value={selectedClip.transform.x}
                      onChange={(e) =>
                        onUpdateClip((c) => ({
                          ...c,
                          transform: { ...c.transform, x: Number(e.target.value) },
                        }))
                      }
                      className="w-24 h-6 px-2 rounded bg-[#070E1D] border border-[#243963] text-right font-mono-tabular text-white focus:outline-none focus:border-[#2CA0FF]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">Position Y:</span>
                    <input
                      type="number"
                      min={-100}
                      max={100}
                      step={1}
                      value={selectedClip.transform.y}
                      onChange={(e) =>
                        onUpdateClip((c) => ({
                          ...c,
                          transform: { ...c.transform, y: Number(e.target.value) },
                        }))
                      }
                      className="w-24 h-6 px-2 rounded bg-[#070E1D] border border-[#243963] text-right font-mono-tabular text-white focus:outline-none focus:border-[#2CA0FF]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">Scale:</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={20}
                        max={300}
                        step={5}
                        value={Math.round(selectedClip.transform.scale * 100)}
                        onChange={(e) =>
                          onUpdateClip((c) => ({
                            ...c,
                            transform: {
                              ...c.transform,
                              scale: Math.max(0.2, Math.min(3, Number(e.target.value) / 100)),
                            },
                          }))
                        }
                        className="w-20 h-6 px-2 rounded bg-[#070E1D] border border-[#243963] text-right font-mono-tabular text-white focus:outline-none focus:border-[#2CA0FF]"
                      />
                      <span className="text-[10px] text-slate-400">%</span>
                      <Link2 className="w-3 h-3 text-slate-400" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">Rotation:</span>
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      step={1}
                      value={selectedClip.transform.rotation}
                      onChange={(e) =>
                        onUpdateClip((c) => ({
                          ...c,
                          transform: { ...c.transform, rotation: Number(e.target.value) },
                        }))
                      }
                      className="w-24 h-6 px-2 rounded bg-[#070E1D] border border-[#243963] text-right font-mono-tabular text-white focus:outline-none focus:border-[#2CA0FF]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-slate-300">Opacity:</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedClip.opacity}
                      onChange={(e) =>
                        onUpdateClip((c) => ({ ...c, opacity: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#1A7BFF] h-1.5"
                    />
                    <span className="w-9 text-right font-mono-tabular text-[10px] bg-[#070E1D] border border-[#243963] rounded px-1 py-0.5">
                      {Math.round(selectedClip.opacity * 100)}%
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Text Properties Accordion */}
            {selectedClip.textConfig && (
              <div>
                <SectionHeader
                  label="Text Properties"
                  open={openText}
                  onToggle={() => setOpenText((v) => !v)}
                />
                {openText && (
                  <div className="pt-2 flex flex-col gap-1.5">
                    <input
                      type="text"
                      aria-label="Text Content"
                      value={selectedClip.textConfig.text}
                      onChange={(e) =>
                        onUpdateClip((c) =>
                          c.textConfig ? { ...c, textConfig: { ...c.textConfig, text: e.target.value } } : c
                        )
                      }
                      className="w-full h-6 px-2 rounded bg-[#070E1D] border border-[#243963] text-white text-[11px] focus:outline-none focus:border-[#2CA0FF]"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">Font:</span>
                      <select
                        value={selectedClip.textConfig.fontFamily}
                        onChange={(e) =>
                          onUpdateClip((c) =>
                            c.textConfig
                              ? { ...c, textConfig: { ...c.textConfig, fontFamily: e.target.value } }
                              : c
                          )
                        }
                        className="w-36 h-6 px-1.5 rounded bg-[#070E1D] border border-[#243963] text-white text-[10px]"
                      >
                        {FONT_OPTIONS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">Size:</span>
                      <input
                        type="number"
                        min={16}
                        max={140}
                        step={2}
                        value={selectedClip.textConfig.fontSize}
                        onChange={(e) =>
                          onUpdateClip((c) =>
                            c.textConfig
                              ? { ...c, textConfig: { ...c.textConfig, fontSize: Number(e.target.value) } }
                              : c
                          )
                        }
                        className="w-20 h-6 px-2 rounded bg-[#070E1D] border border-[#243963] font-mono-tabular text-white"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">Color:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="color"
                          aria-label="Text Color"
                          value={selectedClip.textConfig.color}
                          onChange={(e) =>
                            onUpdateClip((c) =>
                              c.textConfig
                                ? { ...c, textConfig: { ...c.textConfig, color: e.target.value } }
                                : c
                            )
                          }
                          className="w-9 h-6 rounded border border-[#243963] bg-transparent cursor-pointer"
                        />
                        {(['left', 'center', 'right'] as const).map((align) => {
                          const Icon =
                            align === 'left' ? AlignLeft : align === 'center' ? AlignCenter : AlignRight;
                          return (
                            <button
                              key={align}
                              type="button"
                              onClick={() =>
                                onUpdateClip((c) =>
                                  c.textConfig ? { ...c, textConfig: { ...c.textConfig, align } } : c
                                )
                              }
                              className={`w-6 h-6 rounded flex items-center justify-center border ${
                                selectedClip.textConfig?.align === align
                                  ? 'bg-[#0E6CFF] border-[#2CA0FF] text-white'
                                  : 'bg-[#070E1D] border-[#243963] text-slate-300 hover:text-white'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">Shadow:</span>
                      <input
                        type="range"
                        min={0}
                        max={40}
                        value={selectedClip.textConfig.shadowBlur}
                        onChange={(e) =>
                          onUpdateClip((c) =>
                            c.textConfig
                              ? { ...c, textConfig: { ...c.textConfig, shadowBlur: Number(e.target.value) } }
                              : c
                          )
                        }
                        className="w-28 accent-[#1A7BFF]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Background & Border Accordion */}
            <div>
              <SectionHeader
                label="Background & Border"
                open={openBgBorder}
                onToggle={() => setOpenBgBorder((v) => !v)}
              />
              {openBgBorder && (
                <div className="pt-2 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">Blend Mode:</span>
                    <select
                      value={selectedClip.blendMode || 'source-over'}
                      onChange={(e) =>
                        onUpdateClip((c) => ({ ...c, blendMode: e.target.value as BlendMode }))
                      }
                      className="w-28 h-6 px-1.5 rounded bg-[#070E1D] border border-[#243963] text-white text-[10px]"
                    >
                      <option value="source-over">Normal</option>
                      <option value="screen">Screen</option>
                      <option value="overlay">Overlay</option>
                      <option value="multiply">Multiply</option>
                      <option value="lighten">Lighten</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">Shape Mask:</span>
                    <select
                      value={selectedClip.maskShape || 'none'}
                      onChange={(e) =>
                        onUpdateClip((c) => ({ ...c, maskShape: e.target.value as MaskShape }))
                      }
                      className="w-28 h-6 px-1.5 rounded bg-[#070E1D] border border-[#243963] text-white text-[10px]"
                    >
                      <option value="none">None</option>
                      <option value="rounded">Rounded</option>
                      <option value="circle">Circle</option>
                      <option value="diamond">Diamond</option>
                      <option value="heart">Heart</option>
                      <option value="split_horizontal">Cinema Split</option>
                    </select>
                  </div>
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-slate-300">Blurred Backdrop Fill</span>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedClip.blurredBgFill)}
                      onChange={(e) =>
                        onUpdateClip((c) => ({ ...c, blurredBgFill: e.target.checked }))
                      }
                      className="accent-[#1A7BFF]"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Audio Accordion */}
            {(selectedClip.type === 'audio' || selectedClip.type === 'video') && (
              <div>
                <SectionHeader
                  label="Audio"
                  open={openAudio}
                  onToggle={() => setOpenAudio((v) => !v)}
                />
                {openAudio && (
                  <div className="pt-2 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">Volume:</span>
                      <input
                        type="range"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={selectedClip.volume}
                        onChange={(e) =>
                          onUpdateClip((c) => ({ ...c, volume: Number(e.target.value) }))
                        }
                        className="flex-1 accent-[#1A7BFF]"
                      />
                      <span className="font-mono-tabular text-[10px] w-9 text-right">
                        {Math.round(selectedClip.volume * 100)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-300">EQ Preset:</span>
                      <select
                        value={selectedClip.eqPreset || 'flat'}
                        onChange={(e) => {
                          const preset = e.target.value as AudioEQPreset;
                          const gains = getEQPresetGains(preset);
                          onUpdateClip((c) => ({
                            ...c,
                            eqPreset: preset,
                            eqGainLow: gains.low,
                            eqGainMid: gains.mid,
                            eqGainHigh: gains.high,
                          }));
                        }}
                        className="w-28 h-6 px-1.5 rounded bg-[#070E1D] border border-[#243963] text-white text-[10px]"
                      >
                        <option value="flat">Flat</option>
                        <option value="voice_clarity">Voice Clarity</option>
                        <option value="bass_boost">Bass Boost</option>
                        <option value="cinema_warm">Cinema Warm</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeTab === 'effects' ? (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-100">Color Presets</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onAutoFocus}
                  className="px-1.5 py-0.5 rounded bg-[#102348] border border-[#243D6E] text-[10px] text-sky-300 flex items-center gap-1"
                >
                  <Focus className="w-3 h-3" />
                  <span>Focus</span>
                </button>
                <button
                  type="button"
                  onClick={onResetGrading}
                  className="px-1.5 py-0.5 rounded bg-[#102348] border border-[#243D6E] text-[10px] text-slate-300 flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {COLOR_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onUpdateClip((c) => ({ ...c, effects: { ...c.effects, preset: p.id } }))
                  }
                  className={`py-1.5 px-2 rounded-md border text-[10px] font-medium ${
                    selectedClip.effects.preset === p.id
                      ? 'bg-[#0E6CFF] border-[#2CA0FF] text-white'
                      : 'bg-[#070E1D] border-[#1F3156] text-slate-300 hover:border-[#2CA0FF]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {(
              [
                ['brightness', 'Brightness', -50, 50],
                ['contrast', 'Contrast', -50, 50],
                ['saturation', 'Saturation', -100, 100],
                ['temperature', 'Warmth', -50, 50],
                ['vignette', 'Vignette', 0, 100],
                ['blur', 'Blur', 0, 20],
              ] as const
            ).map(([key, label, min, max]) => (
              <div key={key} className="flex flex-col gap-0.5">
                <div className="flex justify-between text-[10px] text-slate-300">
                  <span>{label}</span>
                  <span className="font-mono-tabular">{selectedClip.effects[key]}</span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={selectedClip.effects[key]}
                  onChange={(e) =>
                    onUpdateClip((c) => ({
                      ...c,
                      effects: { ...c.effects, [key]: Number(e.target.value) },
                    }))
                  }
                  className="w-full accent-[#1A7BFF] h-1.5"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Motion Preset</label>
              <select
                value={selectedClip.motionPreset}
                onChange={(e) =>
                  onUpdateClip((c) => ({ ...c, motionPreset: e.target.value as MotionPreset }))
                }
                className="w-full h-7 px-2 rounded bg-[#070E1D] border border-[#243963] text-white text-[11px]"
              >
                {MOTION_CATALOG.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Transition In</label>
              <select
                value={selectedClip.transitionIn}
                onChange={(e) =>
                  onUpdateClip((c) => ({ ...c, transitionIn: e.target.value as TransitionType }))
                }
                className="w-full h-7 px-2 rounded bg-[#070E1D] border border-[#243963] text-white text-[11px]"
              >
                {TRANSITION_CATALOG.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.label}
                  </option>
                ))}
              </select>
            </div>
            {selectedClip.textConfig && (
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Text Animation</label>
                <select
                  value={selectedClip.textConfig.animation}
                  onChange={(e) =>
                    onUpdateClip((c) =>
                      c.textConfig
                        ? {
                            ...c,
                            textConfig: {
                              ...c.textConfig,
                              animation: e.target.value as TextAnimation,
                            },
                          }
                        : c
                    )
                  }
                  className="w-full h-7 px-2 rounded bg-[#070E1D] border border-[#243963] text-white text-[11px]"
                >
                  <option value="fade_up">Fade Up</option>
                  <option value="cinematic_tracking">Cinematic Tracking</option>
                  <option value="typewriter">Typewriter</option>
                  <option value="slide_in">Slide In</option>
                  <option value="scale_pop">Scale Pop</option>
                  <option value="neon_glow">Neon Glow</option>
                  <option value="lower_third">Lower Third</option>
                </select>
              </div>
            )}
            <div className="flex flex-col gap-0.5">
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>Playback Speed</span>
                <span className="font-mono-tabular">{selectedClip.speed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.25}
                max={4}
                step={0.05}
                value={selectedClip.speed}
                onChange={(e) =>
                  onUpdateClip((c) => ({ ...c, speed: Number(e.target.value) }))
                }
                className="w-full accent-[#1A7BFF] h-1.5"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">Speed Curve</label>
              <select
                value={selectedClip.speedCurve || 'constant'}
                onChange={(e) =>
                  onUpdateClip((c) => ({ ...c, speedCurve: e.target.value as SpeedCurveMode }))
                }
                className="w-full h-7 px-2 rounded bg-[#070E1D] border border-[#243963] text-white text-[11px]"
              >
                <option value="constant">Constant Speed</option>
                <option value="ramp_in">Ramp In (Slow → Fast)</option>
                <option value="ramp_out">Ramp Out (Fast → Slow)</option>
                <option value="pulse">Beat Pulse Curve</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
