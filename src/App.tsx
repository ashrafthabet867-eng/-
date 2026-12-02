import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { ChatMessage } from './components/ChatMessage';
import { ChatInput } from './components/ChatInput';
import { QuickPrompts } from './components/QuickPrompts';
import { LegalDocsModal } from './components/LegalDocsModal';
import { PensionCalculatorModal } from './components/PensionCalculatorModal';
import { HowToUseGuide } from './components/HowToUseGuide';
import { ShareAppModal } from './components/ShareAppModal';
import { SidebarDrawer } from './components/SidebarDrawer';
import { SignLanguageVideoPlayer } from './components/SignLanguageVideoPlayer';
import { SignLanguageDictionaryModal } from './components/SignLanguageDictionaryModal';
import { LiveVoiceModal } from './components/LiveVoiceModal';
import { AdvisorLogo } from './components/AdvisorLogo';
import { Watermark } from './components/Watermark';
import { SignTerm } from './data/signLanguageData';
import { ChatMessageItem, LegalDocument, ResponseMode } from './types';
import { AlertCircle } from 'lucide-react';

const STORAGE_KEY = 'egyptian_pension_assistant_v3';
const THEME_KEY = 'nosi_advisor_theme';

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Initialize state from localStorage so conversations survive locking/closing the device
  const [messages, setMessages] = useState<ChatMessageItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
          return parsed.messages.map((m: ChatMessageItem) => ({ ...m, isStreaming: false }));
        }
      }
    } catch (err) {
      console.warn('Failed to load persisted messages from localStorage:', err);
    }
    return [];
  });

  const [mode, setMode] = useState<ResponseMode>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.mode === 'brief' || parsed.mode === 'detailed') return parsed.mode;
      }
    } catch {
      // ignore
    }
    return 'brief';
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const [isHowToUseOpen, setIsHowToUseOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [autoPlayVoice, setAutoPlayVoice] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.autoPlayVoice === 'boolean') return parsed.autoPlayVoice;
      }
    } catch {
      // ignore
    }
    return false; // Default to muted to prevent latency and unexpected audio
  });

  const [autoSignLanguage, setAutoSignLanguage] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.autoSignLanguage === 'boolean') return parsed.autoSignLanguage;
      }
    } catch {
      // ignore
    }
    return false;
  });

  const [isSignPlayerOpen, setIsSignPlayerOpen] = useState(false);
  const [isSignDictOpen, setIsSignDictOpen] = useState(false);
  const [isMicHelpOpen, setIsMicHelpOpen] = useState(false);
  const [isLiveVoiceOpen, setIsLiveVoiceOpen] = useState(false);
  const [signLanguageContent, setSignLanguageContent] = useState('');
  const [signPlayerMode, setSignPlayerMode] = useState<'modal' | 'pip'>('modal');

  const isAnyOverlayOpen =
    isSidebarOpen ||
    isSignPlayerOpen ||
    isSignDictOpen ||
    isDocsOpen ||
    isCalcOpen ||
    isHowToUseOpen ||
    isShareOpen ||
    isMicHelpOpen ||
    isLiveVoiceOpen;

  const [standardDocs, setStandardDocs] = useState<LegalDocument[]>([]);
  const [customDocs, setCustomDocs] = useState<LegalDocument[]>([]);
  const [currentAudio, setCurrentAudio] = useState<HTMLAudioElement | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-save state to localStorage whenever messages, mode, autoPlayVoice, or autoSignLanguage change
  useEffect(() => {
    try {
      const cleanMessages = messages.map((m) => ({ ...m, isStreaming: false }));
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          messages: cleanMessages,
          mode,
          autoPlayVoice,
          autoSignLanguage,
        })
      );
    } catch (err) {
      console.warn('Failed to save chat to localStorage:', err);
    }
  }, [messages, mode, autoPlayVoice, autoSignLanguage]);

  // Handle Device Sleep / Lock / Visibility change & Online/Offline
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    const handleVisibilityChange = () => {
      // When user unlocks phone or opens laptop lid
      if (document.visibilityState === 'visible') {
        setMessages((prev) => {
          const hasStreaming = prev.some((m) => m.isStreaming);
          if (hasStreaming) {
            return prev.map((m) =>
              m.isStreaming
                ? {
                    ...m,
                    isStreaming: false,
                    content:
                      m.content.trim()
                        ? m.content + '\n\n*(توقف تدفق الإجابة مؤقتاً عند قفل الجهاز. اضغط على زر "إعادة المحاولة" بالأسفل لاستكمال الرد)*'
                        : '⚠️ توقف الاتصال مؤقتاً عند قفل شاشة الجهاز أو سكونه. اضغط على زر "إعادة المحاولة" لمتابعة الإجابة فوراً.',
                    hasError: true,
                  }
                : m
            );
          }
          return prev;
        });
        setIsLoading(false);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Auto-scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch legal documents on load
  useEffect(() => {
    const fetchDocs = async () => {
      try {
        const res = await fetch('/api/documents');
        if (res.ok) {
          const data = await res.json();
          setStandardDocs(data.standard || []);
          setCustomDocs(data.custom || []);
        }
      } catch (err) {
        console.error('Error fetching documents:', err);
      }
    };
    fetchDocs();
  }, []);

  const speechSessionRef = useRef<number>(0);
  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechAbortRef = useRef<AbortController | null>(null);

  const splitTextIntoSpeechChunks = (rawText: string, firstChunkMax = 450, nextChunkMax = 750): string[] => {
    const cleaned = rawText
      .replace(/[*#_`>~]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\n{2,}/g, '\n')
      .trim();

    if (!cleaned) return [];

    // Split by paragraph breaks or Arabic/standard sentence endings while keeping punctuation
    const sentences = cleaned
      .split(/(?<=[\n.؟!؛])/)
      .map((s) => s.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    let current = '';

    for (const sentence of sentences) {
      const limit = chunks.length === 0 ? firstChunkMax : nextChunkMax;
      if (sentence.length > limit) {
        if (current) {
          chunks.push(current.trim());
          current = '';
        }
        // Further split overly long sentences on Arabic comma or spaces
        const words = sentence.split(/\s+/);
        let sub = '';
        for (const word of words) {
          const subLimit = chunks.length === 0 ? firstChunkMax : nextChunkMax;
          if ((sub + ' ' + word).trim().length > subLimit && sub) {
            chunks.push(sub.trim());
            sub = word;
          } else {
            sub = sub ? `${sub} ${word}` : word;
          }
        }
        if (sub) current = sub;
      } else if ((current + ' ' + sentence).trim().length > limit && current) {
        chunks.push(current.trim());
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }

    if (current.trim()) {
      chunks.push(current.trim());
    }

    return chunks;
  };

  const stopActiveAudioAndTimers = () => {
    speechSessionRef.current += 1;
    if (speechAbortRef.current) {
      speechAbortRef.current.abort();
      speechAbortRef.current = null;
    }
    if (currentAudioRef.current) {
      currentAudioRef.current.onended = null;
      currentAudioRef.current.onerror = null;
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
    }
    if (currentAudio) {
      currentAudio.pause();
      setCurrentAudio(null);
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  // Handle Text-to-Speech playback for the complete response
  const handleSpeak = async (text: string) => {
    stopActiveAudioAndTimers();
    const sessionId = speechSessionRef.current;
    const chunks = splitTextIntoSpeechChunks(text, 450, 750);
    if (chunks.length === 0) return;

    const abortController = new AbortController();
    speechAbortRef.current = abortController;
    setIsSpeaking(true);

    const fetchTtsChunk = async (chunkText: string): Promise<string | null> => {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: chunkText }),
          signal: abortController.signal,
        });
        if (!res.ok) return null;
        const data = await res.json();
        return data.audioBase64 || null;
      } catch {
        return null;
      }
    };

    const playAudioBase64 = (audioBase64: string): Promise<boolean> => {
      return new Promise((resolve) => {
        if (speechSessionRef.current !== sessionId) {
          resolve(false);
          return;
        }
        const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
        currentAudioRef.current = audio;
        setCurrentAudio(audio);

        audio.onended = () => {
          if (currentAudioRef.current === audio) {
            currentAudioRef.current = null;
            setCurrentAudio(null);
          }
          resolve(true);
        };
        audio.onerror = () => {
          if (currentAudioRef.current === audio) {
            currentAudioRef.current = null;
            setCurrentAudio(null);
          }
          resolve(false);
        };
        audio.play().catch(() => resolve(false));
      });
    };

    const speakWithBrowserChunks = async (remainingText: string) => {
      if (!('speechSynthesis' in window)) {
        if (speechSessionRef.current === sessionId) {
          setIsSpeaking(false);
        }
        return;
      }
      const browserChunks = splitTextIntoSpeechChunks(remainingText, 180, 180);
      for (const bChunk of browserChunks) {
        if (speechSessionRef.current !== sessionId) return;
        await new Promise<void>((resolve) => {
          const utterance = new SpeechSynthesisUtterance(bChunk);
          utterance.lang = 'ar-EG';
          utterance.rate = 0.95;
          utterance.onend = () => resolve();
          utterance.onerror = () => resolve();
          window.speechSynthesis.speak(utterance);
        });
      }
      if (speechSessionRef.current === sessionId) {
        setIsSpeaking(false);
      }
    };

    try {
      // Prefetch first chunk, then pipeline chunk i+1 while chunk i plays
      let nextPromise: Promise<string | null> | null = fetchTtsChunk(chunks[0]);

      for (let i = 0; i < chunks.length; i++) {
        if (speechSessionRef.current !== sessionId) return;

        const currentBase64 = await nextPromise;
        if (speechSessionRef.current !== sessionId) return;

        // Start prefetching next chunk immediately while playing current chunk
        nextPromise = i + 1 < chunks.length ? fetchTtsChunk(chunks[i + 1]) : null;

        if (!currentBase64) {
          // Server TTS unavailable for this chunk: finish remaining chunks via browser synthesis
          await speakWithBrowserChunks(chunks.slice(i).join(' '));
          return;
        }

        const playedOk = await playAudioBase64(currentBase64);
        if (speechSessionRef.current !== sessionId) return;

        if (!playedOk) {
          await speakWithBrowserChunks(chunks.slice(i).join(' '));
          return;
        }
      }

      if (speechSessionRef.current === sessionId) {
        setIsSpeaking(false);
      }
    } catch (err) {
      console.warn('TTS playback fallback triggered:', err);
      await speakWithBrowserChunks(text);
    }
  };

  const handleStopSpeaking = () => {
    stopActiveAudioAndTimers();
    setIsSpeaking(false);
  };

  // Add custom document to server
  const handleAddDocument = async (doc: Partial<LegalDocument>) => {
    const res = await fetch('/api/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(doc),
    });
    if (res.ok) {
      const data = await res.json();
      setCustomDocs((prev) => [...prev, data.document]);
    }
  };

  // Delete custom document from server
  const handleDeleteCustomDoc = async (id: string) => {
    const res = await fetch(`/api/documents/${id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setCustomDocs((prev) => prev.filter((d) => d.id !== id));
    }
  };

  // Upload and parse full PDF document of the law or regulations into knowledge base
  const handleUploadPdf = async (pdfBase64: string, fileName: string, defaultCategory: string) => {
    const res = await fetch('/api/documents/upload-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pdfBase64, fileName, defaultCategory }),
    });
    if (!res.ok) {
      let errorMsg = 'فشل رفع ملف الـ PDF';
      try {
        const err = await res.json();
        if (err.error) errorMsg = err.error;
      } catch {
        if (res.status === 413) {
          errorMsg = 'حجم ملف الـ PDF كبير جداً ويتجاوز سعة النقل المباشر. علماً بأن القانون 148 ولائحته 2437 مدمجة بالكامل مسبقاً داخل النظام!';
        } else if (res.status === 504 || res.status === 408) {
          errorMsg = 'استغرقت معالجة الملف وقتاً طويلاً لكبر حجمه ومئات صفحاته. علماً بأن القانون 148 ولائحته 2437 مدمجة بالفعل.';
        } else {
          errorMsg = `فشل الخادم في معالجة الملف (${res.status})`;
        }
      }
      throw new Error(errorMsg);
    }
    const data = await res.json();
    setCustomDocs((prev) => [...prev, data.document]);
    return data.document;
  };

  const lastUserQueryRef = useRef<{ text: string; image?: any } | null>(null);

  // Handle sending a message with real-time stream updating
  const handleSendMessage = async (
    text: string,
    image?: { data: string; mimeType: string; name: string }
  ) => {
    lastUserQueryRef.current = { text, image };
    const nowTime = new Date().toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessageItem = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      image,
      timestamp: nowTime,
    };

    const botMsgId = `bot-${Date.now()}`;
    const botMsgPlaceholder: ChatMessageItem = {
      id: botMsgId,
      role: 'assistant',
      content: '',
      mode,
      timestamp: nowTime,
      isStreaming: true,
    };

    const newHistory = [...messages, userMsg];
    setMessages([...newHistory, botMsgPlaceholder]);
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Send last 6 messages to avoid compounding prompt token latency
          messages: newHistory.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          mode,
          image,
          customDocuments: customDocs,
        }),
      });

      if (!response.ok || !response.body) {
        if (response.status === 404) {
          throw new Error('مسار الخادم غير متصل (404 Not Found) - يرجى الضغط على زر Export أو Push to GitHub في الشريط العلوي لتحديث ملفات Vercel تلقائياً.');
        }
        let serverErrMsg = '';
        try {
          const errData = await response.json();
          serverErrMsg = errData.error || '';
        } catch {
          // ignore
        }
        throw new Error(serverErrMsg || `فشل الاتصال بالخادم (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let accumulatedText = '';
      let isErrorChunk = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.replace('data: ', '').trim();
            if (dataStr === '[DONE]') {
              break;
            }
            try {
              const parsed = JSON.parse(dataStr);
              if (parsed.text) {
                accumulatedText += parsed.text;
                // Live update streaming bot text
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === botMsgId
                      ? { ...m, content: accumulatedText, isStreaming: true, hasError: false }
                      : m
                  )
                );
              }
              if (parsed.error) {
                isErrorChunk = true;
                const errStr = typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error);
                if (errStr.includes('503') || errStr.includes('UNAVAILABLE') || errStr.includes('high demand') || errStr.includes('Service Unavailable')) {
                  accumulatedText = '⚠️ ضغط مؤقت على خوادم الذكاء الاصطناعي (503 Service Unavailable). يرجى الضغط على زر "إعادة المحاولة" أدناه.';
                } else {
                  accumulatedText = errStr;
                }
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === botMsgId
                      ? { ...m, content: accumulatedText, isStreaming: false, hasError: true }
                      : m
                  )
                );
              }
            } catch {
              // Ignore non-json or incomplete chunk
            }
          }
        }
      }

      // Mark streaming as completed if not an error
      if (!isErrorChunk) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId ? { ...m, content: accumulatedText, isStreaming: false } : m
          )
        );

        // Auto-play response voice directly if enabled
        if (autoPlayVoice && accumulatedText.trim()) {
          setTimeout(() => {
            handleSpeak(accumulatedText);
          }, 100);
        }

        // Auto-open sign language video player if enabled for deaf citizens
        if (autoSignLanguage && accumulatedText.trim()) {
          setTimeout(() => {
            setSignLanguageContent(accumulatedText);
            setSignPlayerMode('pip'); // Open in PiP so user can read while watching sign video
            setIsSignPlayerOpen(true);
          }, 250);
        }
      }
    } catch (err: any) {
      console.error('Error generating response:', err);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                content:
                  err?.message ||
                  'عذراً يا فندم، حدث ضغط لحظي مؤقت في الاتصال بالخدمة. يرجى الضغط على زر إعادة المحاولة أو المحاولة مرة أخرى.',
                isStreaming: false,
                hasError: true,
              }
            : m
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetry = () => {
    if (lastUserQueryRef.current) {
      handleSendMessage(lastUserQueryRef.current.text, lastUserQueryRef.current.image);
    }
  };

  const handleOpenSignLanguage = (content: string, preferMode: 'modal' | 'pip' = 'modal') => {
    setSignLanguageContent(content);
    setSignPlayerMode(preferMode);
    setIsSignPlayerOpen(true);
  };

  const handleSelectTermForVideo = (term: SignTerm) => {
    setIsSignDictOpen(false);
    setSignLanguageContent(`${term.term}: ${term.summary}\n${term.signDescription}\n${term.handMovement}`);
    setSignPlayerMode('modal');
    setIsSignPlayerOpen(true);
  };

  const hasActiveConversation = messages.some(
    (m) => m.role === 'user' || (!m.id.startsWith('welcome-') && m.content.trim().length > 0)
  );

  const handleClearChat = () => {
    if (!hasActiveConversation) return;
    handleStopSpeaking();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setMessages([]);
  };

  const handleCloseLiveVoice = (capturedTurns?: Array<{ role: 'user' | 'assistant'; text: string }>) => {
    setIsLiveVoiceOpen(false);
    if (capturedTurns && capturedTurns.length > 0) {
      const nowTime = new Date().toLocaleTimeString('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const baseTs = Date.now();
      const newItems: ChatMessageItem[] = capturedTurns.map((t, idx) => ({
        id: `live-${t.role}-${baseTs}-${idx}`,
        role: t.role,
        content: t.text,
        mode: t.role === 'assistant' ? 'brief' : undefined,
        timestamp: nowTime,
      }));
      setMessages((prev) => [...prev, ...newItems]);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col text-slate-800 dark:text-slate-100 transition-colors">
      {/* Clean Top Portal Header */}
      <Header
        onOpenMenu={() => setIsSidebarOpen(true)}
        onNewChat={handleClearChat}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-6 flex flex-col">
        {/* Live Audio Speaking Playing Banner */}
        {isSpeaking && (
          <div className="mt-3 bg-emerald-900 dark:bg-emerald-950 text-emerald-50 text-xs px-4 py-2 rounded-xl flex items-center justify-between shadow-sm animate-fadeIn">
            <div className="flex items-center gap-2.5 truncate">
              <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
              </span>
              <span className="font-bold flex-shrink-0">المستشار يتحدث الآن...</span>
            </div>
            <button
              type="button"
              onClick={handleStopSpeaking}
              className="bg-emerald-800 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer flex-shrink-0"
            >
              إيقاف الصوت
            </button>
          </div>
        )}

        {/* Offline Connectivity Warning Banner */}
        {!isOnline && (
          <div className="mt-3 bg-amber-600 text-white text-xs px-4 py-2 rounded-xl flex items-center gap-2 shadow-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span className="font-medium">
              أنت الآن غير متصل بالإنترنت. محادثاتك محفوظة بأمان وسيستأنف المستشار الرد فور عودة الشبكة.
            </span>
          </div>
        )}

        {/* Centered Clean Welcome Hero OR Active Chat Thread */}
        {!hasActiveConversation ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-10 sm:py-14 space-y-5 animate-fadeIn">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_6px_24px_-4px_rgba(15,23,42,0.1)] flex items-center justify-center p-2.5">
              <AdvisorLogo className="w-full h-full" />
            </div>

            <div className="space-y-2 max-w-xl">
              <p className="text-xs sm:text-sm font-medium text-sky-900/80 dark:text-sky-300/80">
                الهيئة القومية للتأمين الاجتماعي · قانون 148 لسنة 2019 ولائحته التنفيذية
              </p>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-sky-950 dark:text-white tracking-tight">
                مستشارك التأميني الذكي
              </h2>
              <p className="text-sm sm:text-base font-semibold text-emerald-600 dark:text-emerald-400">
                دقة قانونية – أمان – خدمة متطورة
              </p>
            </div>

            <div className="pt-2 w-full flex justify-center">
              <QuickPrompts
                onSelectPrompt={(prompt) => handleSendMessage(prompt)}
                onOpenHowToUse={() => setIsHowToUseOpen(true)}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-2 py-4 max-w-3xl w-full mx-auto">
            {messages.map((msg) => (
              <ChatMessage
                key={msg.id}
                message={msg}
                onSpeak={handleSpeak}
                isSpeaking={isSpeaking}
                onStopSpeaking={handleStopSpeaking}
                onRetry={handleRetry}
                onOpenSignLanguage={(text) => handleOpenSignLanguage(text, 'modal')}
              />
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </main>

      {/* Sleek Floating Pill Chat Input with Live Voice Trigger */}
      <ChatInput
        onSendMessage={handleSendMessage}
        isLoading={isLoading}
        mode={mode}
        onModeChange={setMode}
        onOpenMenu={() => setIsSidebarOpen(true)}
        onMicHelpOpenChange={setIsMicHelpOpen}
        onStartLiveVoice={() => {
          handleStopSpeaking();
          setIsLiveVoiceOpen(true);
        }}
        onOpenCalculator={() => setIsCalcOpen(true)}
        autoPlayVoice={autoPlayVoice}
        onToggleAutoPlayVoice={() => setAutoPlayVoice(!autoPlayVoice)}
        autoSignLanguage={autoSignLanguage}
        onToggleAutoSignLanguage={() => setAutoSignLanguage(!autoSignLanguage)}
      />

      {/* Subtle Modern Animated Watermark (Hidden whenever any modal, drawer, or tool is open) */}
      <Watermark visible={!isAnyOverlayOpen} />

      {/* Real-Time Gemini Live Voice Conversation Modal */}
      <LiveVoiceModal isOpen={isLiveVoiceOpen} onClose={handleCloseLiveVoice} />

      {/* Slide-out Sidebar Drawer for Mobile & Desktop */}
      <SidebarDrawer
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        mode={mode}
        onModeChange={setMode}
        onOpenCalculator={() => setIsCalcOpen(true)}
        onOpenDocs={() => setIsDocsOpen(true)}
        onOpenHowToUse={() => setIsHowToUseOpen(true)}
        onOpenShare={() => setIsShareOpen(true)}
        onClearChat={handleClearChat}
        docsCount={standardDocs.length + customDocs.length}
        autoPlayVoice={autoPlayVoice}
        onToggleAutoPlayVoice={() => setAutoPlayVoice(!autoPlayVoice)}
        autoSignLanguage={autoSignLanguage}
        onToggleAutoSignLanguage={() => setAutoSignLanguage(!autoSignLanguage)}
        onOpenSignLanguageDictionary={() => setIsSignDictOpen(true)}
      />

      {/* Sign Language Video Interpreter Player (Supports Modal & Floating PiP Window) */}
      <SignLanguageVideoPlayer
        isOpen={isSignPlayerOpen}
        onClose={() => setIsSignPlayerOpen(false)}
        content={signLanguageContent}
        mode={signPlayerMode}
        onTogglePipMode={() => setSignPlayerMode(signPlayerMode === 'modal' ? 'pip' : 'modal')}
        onOpenDictionary={() => {
          setIsSignPlayerOpen(false);
          setIsSignDictOpen(true);
        }}
      />

      {/* Egyptian Sign Language Illustrated & Video Dictionary Modal */}
      <SignLanguageDictionaryModal
        isOpen={isSignDictOpen}
        onClose={() => setIsSignDictOpen(false)}
        onSelectTermForVideo={handleSelectTermForVideo}
      />

      {/* Legal Documents Knowledge Base Modal */}
      <LegalDocsModal
        isOpen={isDocsOpen}
        onClose={() => setIsDocsOpen(false)}
        standardDocs={standardDocs}
        customDocs={customDocs}
        onAddDocument={handleAddDocument}
        onDeleteCustomDoc={handleDeleteCustomDoc}
        onUploadPdf={handleUploadPdf}
      />

      {/* Pension & Early Retirement Calculator Modal */}
      <PensionCalculatorModal
        isOpen={isCalcOpen}
        onClose={() => setIsCalcOpen(false)}
        onSendResultToChat={(summary) => handleSendMessage(summary)}
      />

      {/* "ازاي استخدمه ؟" How To Use Guide Modal */}
      <HowToUseGuide
        isOpen={isHowToUseOpen}
        onClose={() => setIsHowToUseOpen(false)}
      />

      {/* Share & Workplace Deployment Modal */}
      <ShareAppModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        sharedUrl={typeof window !== 'undefined' && window.location.href ? window.location.href : "https://ais-pre-jhd3zvpmqzqwwf2tpf2z2c-581583184321.europe-west3.run.app"}
      />
    </div>
  );
}
