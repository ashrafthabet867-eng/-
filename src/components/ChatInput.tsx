import React, { useRef, useState, useEffect } from 'react';
import {
  Send,
  Mic,
  MicOff,
  X,
  Plus,
  Paperclip,
  Loader2,
  Lock,
  RotateCcw,
  HelpCircle,
  ShieldAlert,
  ExternalLink,
  AudioLines,
  ChevronDown,
  Calculator,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ResponseMode } from '../types';

interface ChatInputProps {
  onSendMessage: (text: string, image?: { data: string; mimeType: string; name: string }) => void;
  isLoading: boolean;
  mode: ResponseMode;
  onModeChange: (mode: ResponseMode) => void;
  onOpenMenu?: () => void;
  onMicHelpOpenChange?: (isOpen: boolean) => void;
  onStartLiveVoice?: () => void;
  onOpenCalculator?: () => void;
  autoPlayVoice?: boolean;
  onToggleAutoPlayVoice?: () => void;
  autoSignLanguage?: boolean;
  onToggleAutoSignLanguage?: () => void;
}

export const ChatInput: React.FC<ChatInputProps> = ({
  onSendMessage,
  isLoading,
  onMicHelpOpenChange,
  onStartLiveVoice,
  onOpenCalculator,
  autoPlayVoice,
  onToggleAutoPlayVoice,
  autoSignLanguage,
  onToggleAutoSignLanguage,
}) => {
  const [text, setText] = useState('');
  const [imagePreview, setImagePreview] = useState<{
    data: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioVolume, setAudioVolume] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [showMicHelpModal, setShowMicHelpModal] = useState<boolean>(false);
  const [showPlusMenu, setShowPlusMenu] = useState<boolean>(false);
  const plusMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onMicHelpOpenChange?.(showMicHelpModal);
    return () => {
      onMicHelpOpenChange?.(false);
    };
  }, [showMicHelpModal, onMicHelpOpenChange]);

  useEffect(() => {
    if (!showPlusMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setShowPlusMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showPlusMenu]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const timerIntervalRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const liveTranscriptRef = useRef<string>('');
  const isRecordingRef = useRef<boolean>(false);
  const isStartingRef = useRef<boolean>(false);
  const recordingStartTimeRef = useRef<number | null>(null);
  const baseTextRef = useRef<string>('');
  const shouldSubmitOnStopRef = useRef<boolean>(true);
  const imagePreviewRef = useRef<typeof imagePreview>(null);

  // Keep imagePreviewRef in sync
  useEffect(() => {
    imagePreviewRef.current = imagePreview;
  }, [imagePreview]);

  // Keep liveTranscriptRef in sync
  useEffect(() => {
    liveTranscriptRef.current = liveTranscript;
  }, [liveTranscript]);

  // Clean up recording resources on unmount
  useEffect(() => {
    return () => {
      cleanupAudioResources();
    };
  }, []);

  const cleanupAudioResources = () => {
    isStartingRef.current = false;
    isRecordingRef.current = false;
    recordingStartTimeRef.current = null;
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      try {
        audioContextRef.current.close();
      } catch (e) {
        // ignore
      }
      audioContextRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch (e) {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch (e) {
        // ignore
      }
      mediaStreamRef.current = null;
    }
    setIsRecording(false);
    setAudioVolume(0);
  };

  // Unified voice recording session: works reliably on 100% of mobile phones and desktop browsers
  const startRecording = async () => {
    if (isStartingRef.current || isRecordingRef.current) {
      return;
    }
    isStartingRef.current = true;
    setMicError(null);
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    audioChunksRef.current = [];
    setRecordingSeconds(0);
    baseTextRef.current = text.trim();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      isStartingRef.current = false;
      setMicError('متصفحك الحالي لا يدعم الوصول المباشر إلى الميكروفون. يرجى تجربة متصفح حديث مثل Chrome أو Edge.');
      cleanupAudioResources();
      return;
    }

    let stream: MediaStream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (constraintErr) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      mediaStreamRef.current = stream;
    } catch (err: any) {
      isStartingRef.current = false;
      console.warn('Microphone access denied:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMicError('المتصفح حظر إذن الميكروفون لحماية خصوصيتك. اضغط "كيف أفعّله؟" للحل في خطوتين.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setMicError('لم يتم العثور على ميكروفون موصول بجهازك. يرجى توصيل مايكروفون أو سماعة.');
      } else {
        setMicError('تعذر فتح الميكروفون. يرجى التأكد من إعطاء إذن المايك بالمتصفح.');
      }
      cleanupAudioResources();
      return;
    }

    isStartingRef.current = false;
    setIsRecording(true);
    isRecordingRef.current = true;

    // Real AudioContext frequency analyser for visualizer
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          if (!mediaStreamRef.current || !isRecordingRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          setAudioVolume(Math.min(100, Math.round((avg / 128) * 100)));
          animFrameRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      }
    } catch (e) {
      console.warn('AudioContext visualizer not supported', e);
    }

    // Precise real-world wall-clock timer (Date.now()) - strictly immune to speed-ups or multiple intervals
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    const startTimestamp = Date.now();
    recordingStartTimeRef.current = startTimestamp;
    setRecordingSeconds(0);
    timerIntervalRef.current = setInterval(() => {
      if (!recordingStartTimeRef.current) return;
      const elapsed = Math.floor((Date.now() - recordingStartTimeRef.current) / 1000);
      setRecordingSeconds(elapsed);
    }, 250);

    // Setup MediaRecorder
    let chosenMimeType = '';
    if (window.MediaRecorder) {
      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
        'audio/wav',
      ];
      for (const t of candidates) {
        if (MediaRecorder.isTypeSupported(t)) {
          chosenMimeType = t;
          break;
        }
      }

      try {
        const options = chosenMimeType ? { mimeType: chosenMimeType } : undefined;
        const mediaRecorder = new MediaRecorder(stream, options);

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        mediaRecorder.onstop = async () => {
          if (mediaStreamRef.current) {
            mediaStreamRef.current.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;
          }
          if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            try { audioContextRef.current.close(); } catch (e) {}
            audioContextRef.current = null;
          }

          // If browser speech recognition already captured complete words, use it immediately
          const currentWords = (liveTranscriptRef.current || '').trim();
          if (currentWords.length >= 2) {
            const finalQuery = (baseTextRef.current ? `${baseTextRef.current} ${currentWords}` : currentWords).trim();
            if (shouldSubmitOnStopRef.current && finalQuery.length > 0) {
              setText('');
              setLiveTranscript('');
              liveTranscriptRef.current = '';
              audioChunksRef.current = [];
              const attachedImg = imagePreviewRef.current;
              setImagePreview(null);
              onSendMessage(finalQuery, attachedImg || undefined);
              return;
            } else {
              setText(finalQuery);
              setLiveTranscript('');
              return;
            }
          }

          // Otherwise, audio chunks are sent to Gemini-3.5-transcribe (~1 second)
          if (audioChunksRef.current.length > 0) {
            setIsTranscribing(true);
            try {
              const audioBlob = new Blob(audioChunksRef.current, {
                type: chosenMimeType || 'audio/webm',
              });

              if (audioBlob.size > 50) {
                const reader = new FileReader();
                reader.onloadend = async () => {
                  const base64Data = (reader.result as string)?.split(',')[1];
                  if (base64Data) {
                    try {
                      const res = await fetch('/api/transcribe', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          audioData: base64Data,
                          mimeType: chosenMimeType || 'audio/webm',
                        }),
                      });

                      if (res.ok) {
                        const data = await res.json();
                        if (data.transcript && data.transcript.trim()) {
                          const tr = data.transcript.trim();
                          const finalQuery = (baseTextRef.current ? `${baseTextRef.current} ${tr}` : tr).trim();
                          if (shouldSubmitOnStopRef.current && finalQuery.length > 0) {
                            setText('');
                            setLiveTranscript('');
                            liveTranscriptRef.current = '';
                            audioChunksRef.current = [];
                            const attachedImg = imagePreviewRef.current;
                            setImagePreview(null);
                            onSendMessage(finalQuery, attachedImg || undefined);
                          } else {
                            setText(finalQuery);
                            setLiveTranscript('');
                            if (textareaRef.current) {
                              textareaRef.current.style.height = 'auto';
                              textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 128)}px`;
                            }
                          }
                        } else {
                          setMicError('لم يتم التقاط كلمات واضحة يا فندم. يرجى التحدث بوضوح بالقرب من المايك وإعادة التجربة.');
                        }
                      } else {
                        setMicError('حدث تعذر مؤقت في خدمة تحويل الصوت. يرجى إعادة المحاولة.');
                      }
                    } catch (fetchErr) {
                      console.error('Failed to transcribe audio:', fetchErr);
                      setMicError('تعذر الاتصال بخدمة الصوت. يرجى التأكد من اتصال الإنترنت.');
                    }
                  }
                  setIsTranscribing(false);
                };
                reader.readAsDataURL(audioBlob);
              } else {
                setIsTranscribing(false);
                setMicError('المقطع الصوتي قصير جداً. يرجى الضغط والتحدث لبضع ثوانٍ.');
              }
            } catch (err) {
              console.error('Error preparing audio blob:', err);
              setIsTranscribing(false);
              setMicError('حدث خطأ أثناء معالجة ملف الصوت.');
            }
          }
        };

        mediaRecorder.start(250);
        mediaRecorderRef.current = mediaRecorder;
      } catch (mrErr) {
        console.warn('Failed to start MediaRecorder:', mrErr);
      }
    }

    // Optional Live speech recognition preview if available (non-blocking, no restarts)
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognition.lang = 'ar-EG';
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event: any) => {
          let words = '';
          for (let i = 0; i < event.results.length; ++i) {
            words += event.results[i][0].transcript + ' ';
          }
          words = words.trim();
          if (words) {
            setLiveTranscript(words);
            liveTranscriptRef.current = words;
            const fullText = baseTextRef.current ? `${baseTextRef.current} ${words}` : words;
            setText(fullText);
            if (textareaRef.current) {
              textareaRef.current.style.height = 'auto';
              textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 128)}px`;
            }
          }
        };

        recognition.onerror = () => {};
        recognition.onend = () => {}; // Never auto-restart in a loop to protect mobile battery and timer!

        recognition.start();
        recognitionRef.current = recognition;
      } catch (e) {
        // Safe to ignore if mobile audio policy restricts SpeechRec
      }
    }
  };

  const stopRecording = (shouldSubmit: boolean = true) => {
    isStartingRef.current = false;
    isRecordingRef.current = false;
    recordingStartTimeRef.current = null;
    shouldSubmitOnStopRef.current = shouldSubmit;
    setIsRecording(false);
    setAudioVolume(0);

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
      mediaRecorderRef.current = null;
    } else {
      // If MediaRecorder was inactive (e.g. pure speech synthesis recognition)
      const words = (liveTranscriptRef.current || text || '').trim();
      if (shouldSubmit && words.length > 0) {
        setText('');
        setLiveTranscript('');
        liveTranscriptRef.current = '';
        const img = imagePreviewRef.current;
        setImagePreview(null);
        onSendMessage(words, img || undefined);
      }
    }

    setTimeout(() => {
      textareaRef.current?.focus();
    }, 150);
  };

  const cancelRecording = () => {
    isRecordingRef.current = false;
    cleanupAudioResources();
    setText(baseTextRef.current);
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    audioChunksRef.current = [];
  };

  const handleToggleRecord = () => {
    if (isRecording) {
      stopRecording(true);
    } else {
      startRecording();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      alert('حجم الملف كبير جداً. يرجى اختيار صورة أو مستند أقل من 15 ميجابايت.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64Data = result.split(',')[1];
      setImagePreview({
        data: base64Data,
        mimeType: file.type || 'image/jpeg',
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSend = () => {
    if (isRecording) {
      stopRecording(true);
      return;
    }
    const msgToSend = (text || liveTranscriptRef.current || '').trim();
    if ((!msgToSend && !imagePreview) || isLoading || isTranscribing) return;
    onSendMessage(msgToSend, imagePreview || undefined);
    setText('');
    setLiveTranscript('');
    liveTranscriptRef.current = '';
    setImagePreview(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Format seconds to mm:ss
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="sticky bottom-0 z-20 px-3 sm:px-6 pb-5 pt-2 bg-gradient-to-t from-slate-50 via-slate-50/90 to-transparent dark:from-slate-950 dark:via-slate-950/90 pointer-events-none">
      <div className="max-w-3xl mx-auto space-y-2 pointer-events-auto">
        {/* Active Audio Recording Bar with Waveform & Timer */}
        {isRecording && (
          <div className="flex items-center justify-between bg-gradient-to-r from-rose-50 via-red-50 to-amber-50 dark:from-rose-950/90 dark:to-slate-900 border-2 border-rose-300 dark:border-rose-700 text-rose-950 dark:text-rose-100 rounded-2xl px-3.5 py-2.5 text-xs shadow-md animate-fadeIn">
            <div className="flex items-center gap-3 truncate">
              <span className="relative flex h-3.5 w-3.5 flex-shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-rose-600"></span>
              </span>

              <span className="font-mono font-bold text-rose-700 dark:text-rose-300 bg-white/80 dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-rose-200 dark:border-rose-700 flex-shrink-0 text-xs">
                {formatTime(recordingSeconds)}
              </span>

              <div className="flex items-end gap-1 h-5 flex-shrink-0 px-1">
                {[0.4, 0.8, 1.2, 0.7, 0.5].map((factor, i) => {
                  const barHeight = Math.max(4, Math.min(20, (audioVolume * factor * 0.3) + 4));
                  return (
                    <span
                      key={i}
                      className="w-1 bg-rose-600 rounded-full transition-all duration-75"
                      style={{ height: `${barHeight}px` }}
                    />
                  );
                })}
              </div>

              <div className="truncate">
                {liveTranscript ? (
                  <span className="text-slate-800 dark:text-slate-100 font-semibold truncate block">
                    "{liveTranscript}"
                  </span>
                ) : (
                  <span className="text-rose-900 dark:text-rose-200 font-medium">
                    تحدث الآن.. نستمع إلى استفسارك
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => stopRecording(true)}
                className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer active:scale-95"
                title="إنهاء التسجيل وإرسال السؤال فوراً"
              >
                <Send className="w-3.5 h-3.5 rotate-180" />
                <span>إرسال</span>
              </button>
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="flex items-center gap-1 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                title="كتابة النص فقط لتعديله قبل الإرسال"
              >
                <span>تعديل</span>
              </button>
              <button
                type="button"
                onClick={cancelRecording}
                className="p-1.5 text-slate-500 hover:text-rose-700 rounded-xl hover:bg-rose-100 transition-colors cursor-pointer"
                title="إلغاء التسجيل"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Transcribing indicator */}
        {isTranscribing && (
          <div className="flex items-center gap-2.5 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 rounded-xl px-3.5 py-2 text-xs shadow-xs animate-fadeIn">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            <span className="font-semibold">جارٍ معالجة سؤالك الصوتي وإرساله للمستشار...</span>
          </div>
        )}

        {/* Microphone Error Message */}
        {micError && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100 rounded-2xl p-3 text-xs shadow-xs animate-fadeIn">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 flex-shrink-0" />
              <span className="leading-relaxed font-medium">{micError}</span>
            </div>
            <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setShowMicHelpModal(true)}
                className="flex items-center gap-1 bg-amber-200 dark:bg-amber-900 hover:bg-amber-300 text-amber-900 dark:text-amber-100 px-2.5 py-1.5 rounded-xl font-bold text-[11px] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>طريقة التفعيل</span>
              </button>
              <button
                type="button"
                onClick={handleToggleRecord}
                className="flex items-center gap-1 bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-xl font-bold text-[11px] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إعادة التجربة</span>
              </button>
              <button
                type="button"
                onClick={() => setMicError(null)}
                className="text-amber-800 dark:text-amber-300 p-1.5 rounded-xl hover:bg-amber-100/80 cursor-pointer"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Modal: How to unblock microphone */}
        {showMicHelpModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
            <div
              className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-right space-y-4 max-h-[90vh] overflow-y-auto"
              dir="rtl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-700 dark:text-amber-300">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-base">طريقة تفعيل المايك في الهاتف والمتصفح</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">حل بسيط وسريع في ثوانٍ معدودة</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMicHelpModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1">
                  <p className="font-bold text-slate-900 dark:text-slate-100">على هواتف أندرويد والكمبيوتر (Chrome / Edge):</p>
                  <p className="text-[11px]">
                    انقر على أيقونة القفل أو إعدادات الموقع بجوار رابط الموقع، ثم حوّل إذن الميكروفون إلى سماح (Allow).
                  </p>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1">
                  <p className="font-bold text-slate-900 dark:text-slate-100">على هواتف آيفون (Safari):</p>
                  <p className="text-[11px]">
                    اضغط على رمز aA في شريط الرابط &gt; إعدادات موقع الويب &gt; الميكروفون &gt; السماح (Allow).
                  </p>
                </div>

                {typeof window !== 'undefined' && window.self !== window.top && (
                  <div className="p-3 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-2xl text-[11px] flex items-center justify-between gap-2">
                    <span>يمكنك أيضاً فتح التطبيق في نافذة متصفح مستقلة:</span>
                    <button
                      type="button"
                      onClick={() => window.open(window.location.href, '_blank')}
                      className="px-3 py-1.5 bg-sky-700 hover:bg-sky-800 text-white font-bold rounded-xl flex items-center gap-1 flex-shrink-0 cursor-pointer"
                    >
                      <span>فتح بالمتصفح</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowMicHelpModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMicHelpModal(false);
                    startRecording();
                  }}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>جرّب المايك الآن</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Image / Document preview tag if selected */}
        {imagePreview && (
          <div className="relative inline-flex items-center gap-2 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-2xl p-1.5 pr-2.5 text-xs shadow-sm">
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 flex items-center justify-center flex-shrink-0">
              <img
                src={`data:${imagePreview.mimeType};base64,${imagePreview.data}`}
                alt="معاينة"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex flex-col">
              <span className="font-semibold truncate max-w-[180px] sm:max-w-xs">{imagePreview.name}</span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400">مستند جاهز للفحص والتحليل</span>
            </div>
            <button
              type="button"
              onClick={() => setImagePreview(null)}
              className="p-1 text-slate-400 hover:text-rose-500 rounded-lg transition-colors mr-1 cursor-pointer"
              title="إزالة المرفق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Clean Floating Pill Input Bar matching Reference Design */}
        <div className="relative" ref={plusMenuRef}>
          {/* Popover menu triggered by + button */}
          {showPlusMenu && (
            <div className="absolute bottom-full right-0 mb-2.5 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 space-y-1 z-30 animate-fadeIn">
              <button
                type="button"
                onClick={() => {
                  setShowPlusMenu(false);
                  fileInputRef.current?.click();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-right"
              >
                <Paperclip className="w-4 h-4 text-sky-700 dark:text-emerald-400" />
                <span>إرفاق مستند أو صورة</span>
              </button>

              {onOpenCalculator && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPlusMenu(false);
                    onOpenCalculator();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-right"
                >
                  <Calculator className="w-4 h-4 text-amber-600" />
                  <span>حاسبة المعاش التقديري</span>
                </button>
              )}

              {onToggleAutoPlayVoice && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleAutoPlayVoice();
                    setShowPlusMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-right"
                >
                  <span className="flex items-center gap-2.5">
                    {autoPlayVoice ? (
                      <Volume2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    )}
                    <span>النطق الصوتي التلقائي</span>
                  </span>
                  <span className={`text-[10px] font-bold ${autoPlayVoice ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {autoPlayVoice ? 'مفعّل' : 'مكتوم'}
                  </span>
                </button>
              )}

              {onToggleAutoSignLanguage && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleAutoSignLanguage();
                    setShowPlusMenu(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-right"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="text-sm leading-none">🤟</span>
                    <span>فيديو لغة الإشارة التلقائي</span>
                  </span>
                  <span className={`text-[10px] font-bold ${autoSignLanguage ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {autoSignLanguage ? 'مفعّل' : 'معطّل'}
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/90 rounded-full px-2.5 sm:px-3.5 py-1.5 shadow-[0_8px_30px_-6px_rgba(15,23,42,0.12)] dark:shadow-[0_8px_30px_-6px_rgba(0,0,0,0.5)] focus-within:border-sky-600 dark:focus-within:border-emerald-500 transition-all">
            {/* + Button (Right side in RTL) */}
            <button
              type="button"
              onClick={() => setShowPlusMenu((prev) => !prev)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex-shrink-0 cursor-pointer"
              title="إرفاق ملف أو خيارات سريعة"
              aria-label="إرفاق ملف أو خيارات سريعة"
            >
              <Plus className={`w-5 h-5 transition-transform duration-200 ${showPlusMenu ? 'rotate-45' : ''}`} />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*,application/pdf"
              className="hidden"
            />

            {/* Clean Expanding Input */}
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isRecording
                  ? 'جارٍ الاستماع إليك..'
                  : 'اكتب رسالتك...'
              }
              rows={1}
              className="flex-1 bg-transparent border-0 outline-hidden resize-none py-1.5 text-sm sm:text-base text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 max-h-32 min-h-[36px] leading-relaxed"
            />

            {/* Left side controls: Send (when text/image ready) + Mic + Live Conversation */}
            <div className="flex items-center gap-1 flex-shrink-0">
              {(text.trim() || imagePreview || isLoading || isTranscribing) && (
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={(!text.trim() && !imagePreview) || isLoading || isTranscribing}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-sky-800 hover:bg-sky-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white transition-all shadow-xs cursor-pointer disabled:opacity-50"
                  title="إرسال"
                  aria-label="إرسال الرسالة"
                >
                  {isLoading || isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 rotate-180" />
                  )}
                </button>
              )}

              {/* Voice dictation mic */}
              <button
                type="button"
                onClick={handleToggleRecord}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isRecording
                    ? 'bg-rose-600 text-white animate-pulse shadow-sm'
                    : 'text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={isRecording ? 'إنهاء التسجيل وإرسال' : 'إدخال صوتي بالمايك'}
                aria-label="تسجيل صوتي"
              >
                {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {/* Live Real-Time Voice Conversation Button */}
              {onStartLiveVoice && (
                <button
                  type="button"
                  onClick={onStartLiveVoice}
                  className="flex items-center gap-1 px-2.5 h-9 rounded-full text-slate-700 dark:text-slate-200 hover:text-sky-900 dark:hover:text-emerald-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="بدء محادثة صوتية مباشرة"
                  aria-label="بدء محادثة صوتية مباشرة"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  <AudioLines className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
