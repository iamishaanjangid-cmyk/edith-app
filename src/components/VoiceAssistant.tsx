import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Volume2, X } from 'lucide-react';

interface VoiceAssistantProps {
  open: boolean;
  lang: string;
  onClose: () => void;
  onSend: (text: string) => Promise<string | null>;
}

type Phase = 'idle' | 'listening' | 'thinking' | 'speaking';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult:
    | ((event: {
        results: ArrayLike<
          ArrayLike<{ transcript: string }> & { isFinal: boolean }
        >;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
}

export default function VoiceAssistant({ open, lang, onClose, onSend }: VoiceAssistantProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [transcript, setTranscript] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const activeRef = useRef(false);
  const interruptedRef = useRef(false);
  const langRef = useRef(lang);
  langRef.current = lang;
  const sendRef = useRef(onSend);
  sendRef.current = onSend;

  function startListening() {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setError('Voice input is not supported in this browser. Try Chrome or Edge.');
      setPhase('idle');
      return;
    }

    const rec = new Ctor();
    rec.lang = langRef.current;
    rec.continuous = false;
    rec.interimResults = true;

    let finalText = '';
    rec.onresult = (event) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result?.[0]?.transcript ?? '';
        if (result.isFinal) finalText += text;
        else interim += text;
      }
      setTranscript(finalText || interim);
    };
    rec.onend = () => {
      recRef.current = null;
      if (!activeRef.current || interruptedRef.current) return;
      const text = finalText.trim();
      if (text) {
        processRef.current(text);
      } else {
        startRef.current();
      }
    };
    rec.onerror = (event) => {
      recRef.current = null;
      if (!activeRef.current) return;
      if (event.error === 'not-allowed') {
        setError('Microphone access was denied. Allow it in your browser settings.');
        setPhase('idle');
      } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
        setError('Voice input failed. Please try again.');
        setPhase('idle');
      }
    };

    recRef.current = rec;
    try {
      rec.start();
      setPhase('listening');
      setTranscript('');
    } catch {
      setPhase('idle');
    }
  }

  async function process(text: string) {
    setPhase('thinking');
    setTranscript(text);
    setReply('');
    const answer = await sendRef.current(text);
    if (!activeRef.current) return;
    if (answer) {
      speak(answer);
    } else {
      setError("Sorry, I couldn't answer that. Please try again.");
      setPhase('idle');
    }
  }

  function speak(text: string) {
    const synth = window.speechSynthesis;
    if (!synth) {
      setReply(text);
      setError('Voice output is not supported in this browser.');
      setPhase('idle');
      return;
    }
    setPhase('speaking');
    setReply(text);

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langRef.current;
    const voices = synth.getVoices();
    const match =
      voices.find((v) => v.lang === langRef.current) ??
      voices.find((v) => v.lang.split('-')[0] === langRef.current.split('-')[0]);
    if (match) utterance.voice = match;
    utterance.onend = () => {
      if (activeRef.current && !interruptedRef.current) startRef.current();
    };
    utterance.onerror = () => {
      if (activeRef.current && !interruptedRef.current) startRef.current();
    };
    synth.cancel();
    synth.speak(utterance);
  }

  const processRef = useRef(process);
  processRef.current = process;
  const startRef = useRef(startListening);
  startRef.current = startListening;

  function handleOrbClick() {
    if (phase === 'speaking') {
      interruptedRef.current = true;
      window.speechSynthesis?.cancel();
      startRef.current();
    } else if (phase === 'listening') {
      interruptedRef.current = true;
      recRef.current?.stop();
      setPhase('idle');
    }
  }

  function close() {
    interruptedRef.current = true;
    onClose();
  }

  useEffect(() => {
    if (!open) return;
    activeRef.current = true;
    interruptedRef.current = false;
    setError(null);
    setTranscript('');
    setReply('');
    startRef.current();
    return () => {
      activeRef.current = false;
      interruptedRef.current = true;
      try {
        recRef.current?.stop();
      } catch {
        // already stopped
      }
      window.speechSynthesis?.cancel();
    };
  }, [open]);

  if (!open) return null;

  const phaseLabel =
    phase === 'listening'
      ? 'Listening... speak now'
      : phase === 'thinking'
        ? 'Thinking...'
        : phase === 'speaking'
          ? 'Speaking — tap to interrupt'
          : 'Tap the orb to talk';

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050807]/95 backdrop-blur">
      <button
        aria-label="Close voice mode"
        onClick={close}
        className="absolute right-4 top-4 rounded-lg p-2 text-emerald-300 transition hover:bg-emerald-950/70"
      >
        <X className="h-6 w-6" />
      </button>

      <div className="relative mb-10 flex h-40 w-40 items-center justify-center">
        {phase === 'listening' && (
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />
        )}
        <button
          aria-label={phaseLabel}
          onClick={handleOrbClick}
          disabled={phase === 'thinking' || phase === 'idle'}
          className={`flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-black shadow-[0_0_48px_rgba(16,185,129,0.5)] transition disabled:cursor-default ${
            phase === 'listening' ? 'animate-pulse' : ''
          } ${phase === 'idle' ? 'opacity-60' : ''}`}
        >
          {phase === 'thinking' ? (
            <Loader2 className="h-12 w-12 animate-spin" />
          ) : phase === 'speaking' ? (
            <Volume2 className="h-12 w-12" />
          ) : phase === 'listening' ? (
            <Mic className="h-12 w-12" />
          ) : (
            <MicOff className="h-12 w-12" />
          )}
        </button>
      </div>

      <p className="mb-4 text-sm tracking-wide text-emerald-300/80">{phaseLabel}</p>

      {transcript && phase !== 'listening' && (
        <p className="mb-2 max-w-md px-6 text-center text-lg text-emerald-100">{transcript}</p>
      )}
      {reply && (
        <p className="max-w-md px-6 text-center text-base leading-relaxed text-emerald-200/70">
          {reply}
        </p>
      )}

      {error && (
        <div className="absolute bottom-10 mx-4 flex max-w-md items-start gap-2 rounded-lg border border-amber-900/70 bg-amber-950/40 px-4 py-2.5 text-sm text-amber-300">
          <span className="flex-1">{error}</span>
          <button
            aria-label="Dismiss"
            onClick={() => setError(null)}
            className="rounded p-0.5 hover:bg-amber-900/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
