import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Globe,
  RotateCcw,
  Send,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { AiLanguage, sendAiChatMessage } from '../../lib/aiClient';
import { useFirebaseAuth } from '../FirebaseProvider';

interface ChatBubble {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  time: string;
  followUps?: string[];
  error?: boolean;
}

interface AgriChatbotPanelProps {
  language: AiLanguage;
  onLanguageChange: (lang: AiLanguage) => void;
  contextSummary?: string;
  compact?: boolean;
}

const STARTER_QUESTIONS: Record<AiLanguage, string[]> = {
  en: [
    'How can I find buyers?',
    'What price should I consider for my crop?',
    'Where can I find nearby farmers?',
    'How does Farm2Connect work?',
  ],
  te: [
    'నేను కొనుగోలుదారులను ఎలా కనుగొనగలను?',
    'నా పంటకు ఎంత ధర నిర్ణయించాలి?',
    'సమీపంలోని రైతులను ఎక్కడ కనుగొనగలను?',
    'Farm2Connect ఎలా పనిచేస్తుంది?',
  ],
};

function makeTime(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getWelcomeText(lang: AiLanguage): string {
  return lang === 'te'
    ? 'నమస్కారం! నేను మీ Farm2Connect AI వ్యవసాయ సహాయకుడిని. కొనుగోలుదారులను కనుగొనడం, పంట ధరల అంచనాలు, సమీప రైతులు లేదా ప్లాట్‌ఫారమ్ వినియోగం గురించి తెలుగు లేదా ఇంగ్లీష్‌లో ఏదైనా అడగండి.'
    : 'Hello! I am your Farm2Connect AI Agricultural Assistant. Ask me anything in English or Telugu about finding buyers, crop pricing considerations, discovering nearby farmers, or negotiating directly.';
}

export function AgriChatbotPanel({
  language,
  onLanguageChange,
  contextSummary,
  compact = false,
}: AgriChatbotPanelProps) {
  const { profile } = useFirebaseAuth();
  const isTe = language === 'te';

  const [messages, setMessages] = useState<ChatBubble[]>([
    {
      id: 'welcome-0',
      role: 'assistant',
      text: getWelcomeText(language),
      time: makeTime(),
      followUps: STARTER_QUESTIONS[language],
    },
  ]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [lastFailedText, setLastFailedText] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Update welcome bubble if user switches language before sending any messages
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === 'welcome-0') {
        return [
          {
            id: 'welcome-0',
            role: 'assistant',
            text: getWelcomeText(language),
            time: prev[0].time,
            followUps: STARTER_QUESTIONS[language],
          },
        ];
      }
      return prev;
    });
  }, [language]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const askQuestion = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || sending) return;

    const userMsg: ChatBubble = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      time: makeTime(),
    };

    const historyForApi = messages
      .filter((m) => !m.error && m.id !== 'welcome-0')
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    setLastFailedText(null);
    setSending(true);

    try {
      const resp = await sendAiChatMessage({
        message: clean,
        history: historyForApi,
        language,
        userRole: profile?.role,
        contextSummary,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: resp.reply,
          time: makeTime(),
          followUps: resp.suggestedFollowUps,
        },
      ]);
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : isTe
            ? 'AI సేవ తాత్కాలికంగా అందుబాటులో లేదు. దయచేసి మళ్లీ ప్రయత్నించండి.'
            : 'The AI assistant is temporarily unavailable. Please try again.';
      setLastFailedText(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: errMsg,
          time: makeTime(),
          error: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(draft);
  };

  const handleReset = () => {
    setLastFailedText(null);
    setMessages([
      {
        id: 'welcome-0',
        role: 'assistant',
        text: getWelcomeText(language),
        time: makeTime(),
        followUps: STARTER_QUESTIONS[language],
      },
    ]);
  };

  return (
    <div
      className={`rounded-3xl bg-white border border-[#123D2A]/12 shadow-sm flex flex-col overflow-hidden ${
        compact ? 'h-[540px]' : 'h-[620px]'
      }`}
    >
      {/* Header */}
      <div className="px-5 py-4 bg-[#123D2A] text-[#F8FAF5] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#B7E36A] text-[#123D2A] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold truncate">
              {isTe ? 'Farm2Connect AI సహాయకుడు' : 'Farm2Connect AI Assistant'}
            </h2>
            <p className="text-[11px] text-white/75 truncate">
              {isTe
                ? 'తెలుగు & ఇంగ్లీష్ వ్యవసాయ మార్గదర్శి'
                : 'Bilingual guidance in English & తెలుగు'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onLanguageChange(isTe ? 'en' : 'te')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-[11px] font-semibold text-white transition-colors cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#B7E36A]" />
            <span>{isTe ? 'English' : 'తెలుగు'}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            title={isTe ? 'కొత్త సంభాషణ' : 'Reset chat'}
            aria-label={isTe ? 'కొత్త సంభాషణ' : 'Reset chat'}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/85 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#F8FAF5]/60 clean-scroll">
        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.24 }}
                className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      msg.error
                        ? 'bg-red-100 text-red-700'
                        : 'bg-[#123D2A] text-[#B7E36A]'
                    }`}
                  >
                    {msg.error ? (
                      <AlertCircle className="w-4 h-4" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[84%] sm:max-w-[76%] space-y-2 ${
                    isUser ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      isUser
                        ? 'bg-[#123D2A] text-[#F8FAF5] rounded-tr-sm'
                        : msg.error
                          ? 'bg-red-50 text-red-900 border border-red-200 rounded-tl-sm'
                          : 'bg-white text-[#123D2A] border border-[#123D2A]/10 shadow-sm rounded-tl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>

                  <p
                    className={`text-[10px] font-mono text-[#466052]/70 px-1 ${
                      isUser ? 'text-right' : 'text-left'
                    }`}
                  >
                    {msg.time}
                  </p>

                  {msg.error && lastFailedText && (
                    <button
                      type="button"
                      onClick={() => void askQuestion(lastFailedText)}
                      className="text-xs font-semibold text-red-700 underline cursor-pointer px-1"
                    >
                      {isTe ? 'మళ్లీ పంపండి' : 'Retry message'}
                    </button>
                  )}

                  {!isUser && msg.followUps && msg.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {msg.followUps.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={sending}
                          onClick={() => void askQuestion(q)}
                          className="px-3 py-1.5 rounded-full bg-white border border-[#123D2A]/14 hover:border-[#4CAF50] hover:bg-[#EFF4E9] text-[11px] font-semibold text-[#123D2A] transition-colors cursor-pointer disabled:opacity-50 text-left"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-[#EFF4E9] text-[#123D2A] flex items-center justify-center shrink-0 mt-0.5">
                    <UserIcon className="w-4 h-4" />
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Typing Indicator */}
        {sending && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2.5"
          >
            <div className="w-8 h-8 rounded-xl bg-[#123D2A] text-[#B7E36A] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-white border border-[#123D2A]/10 shadow-sm flex items-center gap-1.5">
              <motion.span
                className="w-2 h-2 rounded-full bg-[#4CAF50]"
                animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                transition={{ duration: 1, repeat: Infinity, delay: 0 }}
              />
              <motion.span
                className="w-2 h-2 rounded-full bg-[#4CAF50]"
                animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                transition={{ duration: 1, repeat: Infinity, delay: 0.18 }}
              />
              <motion.span
                className="w-2 h-2 rounded-full bg-[#4CAF50]"
                animate={{ opacity: [0.3, 1, 0.3], y: [0, -3, 0] }}
                transition={{ duration: 1, repeat: Infinity, delay: 0.36 }}
              />
              <span className="ml-1.5 text-[11px] font-medium text-[#466052]">
                {isTe ? 'సమాధానం సిద్ధమవుతోంది...' : 'Thinking...'}
              </span>
            </div>
          </motion.div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 sm:p-4 bg-white border-t border-[#123D2A]/10 flex items-center gap-2.5 shrink-0"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={sending}
          placeholder={
            isTe
              ? 'తెలుగు లేదా ఇంగ్లీష్‌లో మీ ప్రశ్న రాయండి...'
              : 'Ask about buyers, prices, nearby farmers, or Farm2Connect...'
          }
          className="flex-1 px-4 py-3 rounded-full bg-[#F8FAF5] border border-[#123D2A]/14 text-sm text-[#123D2A] focus:outline-none focus:ring-2 focus:ring-[#4CAF50] disabled:opacity-60"
        />
        <motion.button
          type="submit"
          disabled={sending || !draft.trim()}
          whileTap={{ scale: 0.94 }}
          className="w-11 h-11 rounded-full bg-[#123D2A] text-[#B7E36A] hover:bg-[#1B4E37] disabled:opacity-45 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          aria-label={isTe ? 'సందేశం పంపండి' : 'Send message'}
        >
          <Send className="w-4 h-4" />
        </motion.button>
      </form>
    </div>
  );
}
