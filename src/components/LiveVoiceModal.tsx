import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2, Loader2, X, MessageSquare } from 'lucide-react';
import { AdvisorLogo } from './AdvisorLogo';

interface LiveTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface LiveVoiceModalProps {
  isOpen: boolean;
  onClose: (capturedTurns?: LiveTurn[]) => void;
}

function float32ToPcmBase64(float32Data: Float32Array): string {
  const int16 = new Int16Array(float32Data.length);
  for (let i = 0; i < float32Data.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32Data[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const numSamples = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return float32;
}

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({ isOpen, onClose }) => {
  const [status, setStatus] = useState<'connecting' | 'listening' | 'speaking' | 'error'>('connecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [liveUserText, setLiveUserText] = useState('');
  const [liveAdvisorText, setLiveAdvisorText] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const isMutedRef = useRef<boolean>(false);
  const isCleanedUpRef = useRef<boolean>(false);
  const turnsRef = useRef<LiveTurn[]>([]);
  const liveUserTextRef = useRef<string>('');
  const liveAdvisorTextRef = useRef<string>('');

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  const clearScheduledPlayback = () => {
    for (const source of activeSourcesRef.current) {
      try {
        source.onended = null;
        source.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const cleanupSession = () => {
    isCleanedUpRef.current = true;
    clearScheduledPlayback();

    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }

    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      streamRef.current = null;
    }

    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current && outputCtxRef.current.state !== 'closed') {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
          wsRef.current.close();
        }
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
  };

  const playPcmChunk = (base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx || isCleanedUpRef.current) return;

    if (outCtx.state === 'suspended') {
      outCtx.resume().catch(() => {});
    }

    const samples = base64PcmToFloat32(base64Audio);
    if (samples.length === 0) return;

    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const startAt = Math.max(outCtx.currentTime + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.push(source);
    setStatus('speaking');

    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
      if (activeSourcesRef.current.length === 0 && !isCleanedUpRef.current) {
        setStatus('listening');
      }
    };
  };

  useEffect(() => {
    if (!isOpen) return;

    isCleanedUpRef.current = false;
    setStatus('connecting');
    setErrorMessage(null);
    setTurns([]);
    turnsRef.current = [];
    setLiveUserText('');
    setLiveAdvisorText('');
    liveUserTextRef.current = '';
    liveAdvisorTextRef.current = '';
    setIsMuted(false);
    isMutedRef.current = false;

    const startLiveConversation = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          setStatus('error');
          setErrorMessage('المتصفح الحالي لا يدعم الوصول المباشر إلى الميكروفون.');
          return;
        }

        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        const inputCtx = new AudioCtx({ sampleRate: 16000 });
        const outputCtx = new AudioCtx({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        if (isCleanedUpRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProtocol}//${window.location.host}/live`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isCleanedUpRef.current) {
            ws.close();
            return;
          }
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          source.connect(processor);
          processor.connect(inputCtx.destination);

          processor.onaudioprocess = (event) => {
            if (isCleanedUpRef.current || ws.readyState !== WebSocket.OPEN) return;
            const inputData = event.inputBuffer.getChannelData(0);

            // Calculate level for subtle orb visual feedback
            let sum = 0;
            for (let i = 0; i < inputData.length; i++) {
              sum += Math.abs(inputData[i]);
            }
            const avg = sum / inputData.length;
            setMicLevel(isMutedRef.current ? 0 : Math.min(100, Math.round(avg * 450)));

            if (isMutedRef.current) return;
            const base64Audio = float32ToPcmBase64(inputData);
            ws.send(JSON.stringify({ audio: base64Audio }));
          };
        };

        ws.onmessage = (event) => {
          if (isCleanedUpRef.current) return;
          try {
            const msg = JSON.parse(event.data);

            if (msg.ready) {
              setStatus('listening');
            }

            if (msg.error) {
              setStatus('error');
              setErrorMessage(msg.error);
              return;
            }

            if (msg.inputTranscript) {
              const combined = `${liveUserTextRef.current} ${msg.inputTranscript}`.trim();
              liveUserTextRef.current = combined;
              setLiveUserText(combined);
            }

            if (msg.outputTranscript) {
              // Commit pending user transcript before advisor starts responding
              if (liveUserTextRef.current.trim()) {
                const committedUser = liveUserTextRef.current.trim();
                liveUserTextRef.current = '';
                setLiveUserText('');
                setTurns((prev) => [...prev, { role: 'user', text: committedUser }]);
              }
              const combined = `${liveAdvisorTextRef.current} ${msg.outputTranscript}`.trim();
              liveAdvisorTextRef.current = combined;
              setLiveAdvisorText(combined);
            }

            if (msg.audio) {
              playPcmChunk(msg.audio);
            }

            if (msg.interrupted) {
              clearScheduledPlayback();
              if (liveAdvisorTextRef.current.trim()) {
                const partial = liveAdvisorTextRef.current.trim();
                liveAdvisorTextRef.current = '';
                setLiveAdvisorText('');
                setTurns((prev) => [...prev, { role: 'assistant', text: partial }]);
              }
              setStatus('listening');
            }

            if (msg.turnComplete) {
              const newEntries: LiveTurn[] = [];
              if (liveUserTextRef.current.trim()) {
                newEntries.push({ role: 'user', text: liveUserTextRef.current.trim() });
                liveUserTextRef.current = '';
                setLiveUserText('');
              }
              if (liveAdvisorTextRef.current.trim()) {
                newEntries.push({ role: 'assistant', text: liveAdvisorTextRef.current.trim() });
                liveAdvisorTextRef.current = '';
                setLiveAdvisorText('');
              }
              if (newEntries.length > 0) {
                setTurns((prev) => [...prev, ...newEntries]);
              }
            }
          } catch {
            // ignore malformed frames
          }
        };

        ws.onerror = () => {
          if (!isCleanedUpRef.current) {
            setStatus('error');
            setErrorMessage('تعذر الاتصال بخدمة المحادثة المباشرة. تأكد من استقرار الشبكة.');
          }
        };

        ws.onclose = () => {
          if (!isCleanedUpRef.current && status === 'connecting') {
            setStatus('error');
            setErrorMessage('تم إغلاق جلسة المحادثة الصوتية.');
          }
        };
      } catch (err: any) {
        if (!isCleanedUpRef.current) {
          setStatus('error');
          if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
            setErrorMessage('يرجى السماح بإذن الميكروفون من المتصفح لبدء المحادثة الصوتية المباشرة.');
          } else {
            setErrorMessage('تعذر تشغيل الميكروفون للمحادثة المباشرة.');
          }
        }
      }
    };

    startLiveConversation();

    return () => {
      cleanupSession();
    };
  }, [isOpen]);

  const handleFinish = (saveToChat: boolean) => {
    const finalTurns = [...turnsRef.current];
    if (liveUserTextRef.current.trim()) {
      finalTurns.push({ role: 'user', text: liveUserTextRef.current.trim() });
    }
    if (liveAdvisorTextRef.current.trim()) {
      finalTurns.push({ role: 'assistant', text: liveAdvisorTextRef.current.trim() });
    }
    cleanupSession();
    onClose(saveToChat && finalTurns.length > 0 ? finalTurns : undefined);
  };

  if (!isOpen) return null;

  const orbScale = status === 'speaking' ? 1.12 : 1 + Math.min(0.18, micLevel / 450);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 animate-fadeIn"
      dir="rtl"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-scaleUp">
        {/* Top bar */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center">
              <AdvisorLogo className="w-full h-full" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                المحادثة الصوتية المباشرة
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                تحدث مباشرة مع المستشار التأميني لحظياً
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleFinish(true)}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Center Voice Orb & Status */}
        <div className="px-6 py-7 flex flex-col items-center justify-center text-center bg-gradient-to-b from-slate-50/70 to-white dark:from-slate-900 dark:to-slate-950">
          <div className="relative flex items-center justify-center w-32 h-32">
            {status !== 'error' && (
              <span
                className={`absolute inset-0 rounded-full transition-transform duration-150 ${
                  status === 'speaking'
                    ? 'bg-emerald-500/20 animate-ping'
                    : status === 'listening'
                    ? 'bg-sky-500/15'
                    : 'bg-slate-400/15 animate-pulse'
                }`}
                style={{ transform: `scale(${orbScale})` }}
              />
            )}

            <div
              className={`relative w-24 h-24 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 ${
                status === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-2 border-rose-300 dark:border-rose-700 text-rose-600'
                  : status === 'speaking'
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
                  : status === 'listening'
                  ? 'bg-gradient-to-br from-sky-700 to-emerald-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              {status === 'connecting' ? (
                <Loader2 className="w-9 h-9 animate-spin" />
              ) : status === 'speaking' ? (
                <Volume2 className="w-9 h-9 animate-pulse" />
              ) : status === 'error' ? (
                <MicOff className="w-9 h-9" />
              ) : isMuted ? (
                <MicOff className="w-9 h-9 opacity-80" />
              ) : (
                <Mic className="w-9 h-9" />
              )}
            </div>
          </div>

          <div className="mt-4 space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {status === 'connecting' && 'جاري الاتصال بالمستشار المباشر...'}
              {status === 'listening' && (isMuted ? 'الميكروفون مكتوم مؤقتاً' : 'تفضل بالتحدث.. أنا أستمع إليك')}
              {status === 'speaking' && 'المستشار يرد عليك الآن...'}
              {status === 'error' && 'تعذر الاتصال المباشر'}
            </p>
            {errorMessage && (
              <p className="text-xs text-rose-600 dark:text-rose-400 max-w-sm leading-relaxed">
                {errorMessage}
              </p>
            )}
          </div>
        </div>

        {/* Live Transcript Feed */}
        {(turns.length > 0 || liveUserText || liveAdvisorText) && (
          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 overflow-y-auto max-h-48 space-y-2 text-xs">
            {turns.map((t, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl leading-relaxed ${
                  t.role === 'user'
                    ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-950 dark:text-sky-100 border border-sky-200/70 dark:border-sky-800/60 mr-6'
                    : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 ml-6'
                }`}
              >
                <span className="font-bold block text-[10px] mb-0.5 opacity-70">
                  {t.role === 'user' ? 'أنت' : 'المستشار التأميني'}
                </span>
                <span>{t.text}</span>
              </div>
            ))}

            {liveUserText && (
              <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 border border-sky-200/50 mr-6 opacity-80">
                <span className="font-bold block text-[10px] mb-0.5">أنت (مباشر)...</span>
                <span>{liveUserText}</span>
              </div>
            )}

            {liveAdvisorText && (
              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-emerald-200/70 dark:border-emerald-800/50 ml-6">
                <span className="font-bold block text-[10px] mb-0.5 text-emerald-700 dark:text-emerald-400">
                  المستشار التأميني...
                </span>
                <span>{liveAdvisorText}</span>
              </div>
            )}
          </div>
        )}

        {/* Controls */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            disabled={status === 'connecting' || status === 'error'}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold border transition-all cursor-pointer disabled:opacity-40 ${
              isMuted
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{isMuted ? 'إلغاء الكتم' : 'كتم المايك'}</span>
          </button>

          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => handleFinish(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>حفظ بالمحادثة</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleFinish(false)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-sm cursor-pointer"
          >
            <PhoneOff className="w-4 h-4" />
            <span>إنهاء المكالمة</span>
          </button>
        </div>
      </div>
    </div>
  );
};
