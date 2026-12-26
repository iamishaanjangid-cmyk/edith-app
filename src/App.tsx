import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  FileText,
  ImageIcon,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  Paperclip,
  Pencil,
  Plus,
  ScanSearch,
  Send,
  Sparkles,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import VoiceAssistant from '@/components/VoiceAssistant';
import CircleToSearch from '@/components/CircleToSearch';
import { useDictation } from '@/hooks/useDictation';
import { LANGUAGES, languageLabel } from '@/lib/languages';
import {
  askAI,
  createConversation,
  deleteConversation,
  fetchConversations,
  fetchMessages,
  fileToAttachment,
  insertMessage,
  renameConversation,
  touchConversation,
  type Attachment,
  type ChatApiMessage,
  type Conversation,
  type Message,
} from '@/lib/chat';

const SUGGESTIONS = [
  { title: 'Explain a concept', prompt: 'Explain how black holes work in simple terms.' },
  { title: 'Generate an image', prompt: 'Draw a cozy cabin in a snowy forest at sunset.' },
  { title: 'Help me write', prompt: 'Write a friendly thank-you note to my coworkers.' },
  { title: 'Brainstorm ideas', prompt: 'Give me 10 creative names for a coffee shop.' },
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES =
  'image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown,text/csv';

function titleFromPrompt(prompt: string): string {
  const clean = prompt.replace(/\s+/g, ' ').trim();
  return clean.length > 48 ? `${clean.slice(0, 48)}...` : clean || 'New chat';
}

function attachmentToDataUrl(a: Attachment): string {
  return `data:${a.mime};base64,${a.data}`;
}

function AttachmentChip({ a }: { a: Attachment }) {
  const isImage = a.mime.startsWith('image/');
  return (
    <span className="flex items-center gap-1.5 rounded-lg bg-emerald-400/20 px-2 py-1 text-xs text-emerald-100">
      {isImage ? (
        <ImageIcon className="h-3.5 w-3.5" />
      ) : (
        <FileText className="h-3.5 w-3.5" />
      )}
      <span className="max-w-[140px] truncate">{a.name}</span>
    </span>
  );
}

function ChatMessage({ message }: { message: Message }) {
  const isUser = message.role === 'user';
  const images = (message.attachments ?? []).filter((a) => a.mime.startsWith('image/'));
  const docs = (message.attachments ?? []).filter((a) => !a.mime.startsWith('image/'));
  return (
    <div className={`flex gap-3 md:gap-4 ${isUser ? 'justify-end' : ''}`}>
      {!isUser && (
        <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-black shadow-[0_0_12px_rgba(16,185,129,0.35)]">
          <Bot className="h-4 w-4 md:h-5 md:w-5" />
        </div>
      )}
      <div
        className={`max-w-[85%] md:max-w-[75%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap shadow-sm ${
          isUser
            ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-br-md'
            : 'bg-[#0c1512] text-emerald-50 border border-emerald-900/60 rounded-bl-md'
        }`}
      >
        {images.length > 0 && (
          <div className={`flex flex-wrap gap-2 ${message.content ? 'mb-2' : ''}`}>
            {images.map((a, i) => (
              <a key={i} href={attachmentToDataUrl(a)} download={a.name} target="_blank" rel="noreferrer">
                <img
                  src={attachmentToDataUrl(a)}
                  alt={a.name}
                  className="max-h-56 rounded-xl border border-emerald-900/60 object-cover transition hover:opacity-90"
                />
              </a>
            ))}
          </div>
        )}
        {message.content}
        {docs.length > 0 && (
          <div className={`flex flex-wrap gap-1.5 ${message.content || images.length > 0 ? 'mt-2' : ''}`}>
            {docs.map((a, i) => (
              <a
                key={i}
                href={attachmentToDataUrl(a)}
                download={a.name}
                className="flex items-center gap-1.5 rounded-lg bg-black/30 px-2 py-1 text-xs text-inherit transition hover:bg-black/50"
              >
                <FileText className="h-3.5 w-3.5" />
                <span className="max-w-[140px] truncate">{a.name}</span>
              </a>
            ))}
          </div>
        )}
      </div>
      {isUser && (
        <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-full bg-emerald-950 text-emerald-300 ring-1 ring-emerald-800">
          <User className="h-4 w-4 md:h-5 md:w-5" />
        </div>
      )}
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="flex gap-3 md:gap-4">
      <div className="flex h-8 w-8 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-black shadow-[0_0_12px_rgba(16,185,129,0.35)]">
        <Bot className="h-4 w-4 md:h-5 md:w-5" />
      </div>
      <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-emerald-900/60 bg-[#0c1512] px-4 py-3.5 shadow-sm">
        <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500 [animation-delay:0ms]" />
        <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500 [animation-delay:150ms]" />
        <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500 [animation-delay:300ms]" />
      </div>
    </div>
  );
}

interface ConversationActionsProps {
  onRename: (name: string) => void;
  onDelete: () => void;
  onClose: () => void;
}

function ConversationActions({ onRename, onDelete, onClose }: ConversationActionsProps) {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <form
      className="flex w-full items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onRename(name.trim());
        else onClose();
      }}
    >
      <input
        ref={inputRef}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="New name"
        maxLength={60}
        className="min-w-0 flex-1 rounded-md border border-emerald-500 bg-[#0c1512] px-2 py-1 text-sm text-emerald-50 outline-none"
      />
      <button
        type="submit"
        aria-label="Save name"
        className="rounded-md p-1 text-emerald-400 hover:bg-emerald-900/50 hover:text-emerald-300"
      >
        <Check className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Cancel"
        onClick={onClose}
        className="rounded-md p-1 text-emerald-400 hover:bg-emerald-900/50 hover:text-emerald-300"
      >
        <X className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Delete chat"
        onClick={onDelete}
        className="rounded-md p-1 text-emerald-700 hover:bg-red-950 hover:text-red-400"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </form>
  );
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [pendingFiles, setPendingFiles] = useState<Attachment[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [readingFiles, setReadingFiles] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [circleOpen, setCircleOpen] = useState(false);
  const [lang, setLang] = useState(() => localStorage.getItem('edith-lang') || navigator.language || 'en-US');

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem('edith-lang', lang);
  }, [lang]);

  const setInputRef = useRef((text: string) => setInput(text));
  setInputRef.current = (text: string) => setInput(text);
  const dictation = useDictation(lang, (t) => setInputRef.current(t));

  useEffect(() => {
    fetchConversations()
      .then((rows) => setConversations(rows))
      .catch(() => setError('Could not load your chats. Please refresh the page.'))
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, waiting]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setReadingFiles(true);
    try {
      const accepted: Attachment[] = [];
      for (const f of Array.from(files)) {
        if (f.size > MAX_FILE_BYTES) {
          setError(`${f.name} is too large (max 5 MB).`);
          continue;
        }
        accepted.push(await fileToAttachment(f));
      }
      setPendingFiles((prev) => [...prev, ...accepted]);
    } catch {
      setError('Could not read the selected file(s).');
    } finally {
      setReadingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function openConversation(id: string) {
    if (waiting) return;
    setActiveId(id);
    setSidebarOpen(false);
    setLoadingThread(true);
    try {
      const rows = await fetchMessages(id);
      setMessages(rows);
      setError(null);
    } catch {
      setError('Could not load this chat.');
    } finally {
      setLoadingThread(false);
    }
  }

  function newChat() {
    if (waiting) return;
    setActiveId(null);
    setMessages([]);
    setError(null);
    setSidebarOpen(false);
    setInput('');
    setPendingFiles([]);
  }

  async function send(prompt: string, attachments: Attachment[] = []) {
    const text = prompt.trim();
    if ((!text && attachments.length === 0) || waiting) return;

    setError(null);
    setInput('');
    setPendingFiles([]);
    if (dictation.listening) dictation.stop();

    let convId = activeId;
    const userMsg: Message = {
      id: `local-user-${Date.now()}`,
      conversation_id: convId ?? '',
      role: 'user',
      content: text,
      attachments: attachments.length > 0 ? attachments : null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setWaiting(true);

    try {
      if (!convId) {
        const conv = await createConversation(titleFromPrompt(text || attachments[0].name));
        convId = conv.id;
        setActiveId(conv.id);
        setConversations((prev) => [conv, ...prev]);
        userMsg.conversation_id = conv.id;
      }

      const savedUser = await insertMessage(convId, 'user', text, userMsg.attachments);
      setMessages((prev) => prev.map((m) => (m.id === userMsg.id ? savedUser : m)));

      const history = await fetchMessages(convId);
      const apiMessages: ChatApiMessage[] = history
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.role === 'user' && m.attachments?.length ? { attachments: m.attachments } : {}),
        }));

      const { reply, image } = await askAI(apiMessages);

      let savedReply: Message;
      if (image?.data) {
        savedReply = await insertMessage(convId, 'assistant', reply, [
          { name: 'generated-image.png', mime: image.mime, data: image.data },
        ]);
      } else {
        savedReply = await insertMessage(convId, 'assistant', reply);
      }
      setMessages((prev) => [...prev, savedReply]);

      try {
        await touchConversation(convId);
      } catch {
        // reordering is cosmetic; ignore failures
      }
      setConversations((prev) => {
        const moved = prev.find((c) => c.id === convId);
        if (!moved) return prev;
        return [
          { ...moved, updated_at: new Date().toISOString() },
          ...prev.filter((c) => c.id !== convId),
        ];
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong. Please try again.'
      );
    } finally {
      setWaiting(false);
      textareaRef.current?.focus();
    }
  }

  async function handleVoiceSend(text: string): Promise<string | null> {
    try {
      return await askAI([{ role: 'user', content: text }]).then((r) => r.reply);
    } catch {
      return null;
    }
  }

  async function handleCircleSearch(prompt: string, attachment: Attachment) {
    await send(prompt, [attachment]);
  }

  async function handleRename(id: string, title: string) {
    setRenamingId(null);
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
    try {
      await renameConversation(id, title);
    } catch {
      setError('Could not rename this chat.');
    }
  }

  async function handleDelete(id: string) {
    setRenamingId(null);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
    try {
      await deleteConversation(id);
    } catch {
      setError('Could not delete this chat.');
    }
  }

  const activeConversation = conversations.find((c) => c.id === activeId);

  const sidebar = (
    <div className="flex h-full w-72 flex-col bg-black/80 border-r border-emerald-900/60 backdrop-blur">
      <div className="p-3">
        <button
          onClick={newChat}
          disabled={waiting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-sm font-semibold text-black shadow-[0_0_16px_rgba(16,185,129,0.25)] transition hover:brightness-110 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> New chat
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {loadingList ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          </div>
        ) : conversations.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-emerald-200/50">
            Your chats will appear here.
          </p>
        ) : (
          <ul className="space-y-1">
            {conversations.map((c) => (
              <li key={c.id}>
                {renamingId === c.id ? (
                  <div className="rounded-lg bg-[#0c1512] px-2 py-1.5 ring-1 ring-emerald-900/60">
                    <ConversationActions
                      onRename={(name) => handleRename(c.id, name)}
                      onDelete={() => handleDelete(c.id)}
                      onClose={() => setRenamingId(null)}
                    />
                  </div>
                ) : (
                  <div
                    className={`group flex items-center rounded-lg px-2.5 py-2 transition ${
                      activeId === c.id
                        ? 'bg-emerald-950/80 ring-1 ring-emerald-700/60'
                        : 'hover:bg-emerald-950/50'
                    }`}
                  >
                    <button
                      onClick={() => openConversation(c.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span className="truncate text-sm text-emerald-100/80">{c.title}</span>
                    </button>
                    <button
                      aria-label="Rename or delete chat"
                      onClick={() => setRenamingId(c.id)}
                      className="ml-1 hidden rounded-md p-1 text-emerald-700 hover:bg-emerald-900/60 hover:text-emerald-300 group-hover:block"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#050807] text-emerald-50">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.08),transparent_60%)]" />

      <div className="hidden md:block">{sidebar}</div>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/70"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 shadow-xl">{sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex items-center gap-3 border-b border-emerald-900/60 bg-black/60 px-4 py-3 backdrop-blur">
          <button
            aria-label="Open chats"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-emerald-300 hover:bg-emerald-950/70 md:hidden"
          >
            <MessageSquare className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 text-black shadow-[0_0_12px_rgba(16,185,129,0.4)]">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-lg font-semibold tracking-[0.2em] text-emerald-100">
              E.D.I.T.H
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              aria-label="Voice assistant mode"
              onClick={() => setVoiceOpen(true)}
              title="Voice assistant"
              className="rounded-lg border border-emerald-900/70 bg-[#0c1512] p-2 text-emerald-300 transition hover:border-emerald-500 hover:text-emerald-100"
            >
              <Volume2 className="h-4 w-4" />
            </button>
            <button
              aria-label="Share screen and ask"
              onClick={() => setCircleOpen(true)}
              title="Share your screen"
              className="rounded-lg border border-emerald-900/70 bg-[#0c1512] p-2 text-emerald-300 transition hover:border-emerald-500 hover:text-emerald-100"
            >
              <Monitor className="h-4 w-4" />
            </button>
            <button
              aria-label="Circle to search"
              onClick={() => setCircleOpen(true)}
              title="Circle to search"
              className="hidden rounded-lg border border-emerald-900/70 bg-[#0c1512] p-2 text-emerald-300 transition hover:border-emerald-500 hover:text-emerald-100 sm:block"
            >
              <ScanSearch className="h-4 w-4" />
            </button>
          </div>

          <div className="relative">
            <button
              onClick={() => setLangOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-900/70 bg-[#0c1512] px-2.5 py-1.5 text-sm text-emerald-200 transition hover:border-emerald-600 hover:text-emerald-100"
            >
              <Languages className="h-4 w-4" />
                <span className="hidden max-w-[140px] truncate sm:inline">
                  {languageLabel(lang)}
                </span>
            </button>
            {langOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setLangOpen(false)} />
                <div className="absolute right-0 z-20 mt-2 max-h-80 w-64 overflow-y-auto rounded-xl border border-emerald-900/70 bg-[#0a100e] py-1 shadow-2xl">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      onClick={() => {
                        setLang(l.code);
                        setLangOpen(false);
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition hover:bg-emerald-950/80 ${
                        l.code === lang ? 'font-medium text-emerald-300' : 'text-emerald-100/80'
                      }`}
                    >
                      {l.label}
                      {l.code === lang && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </header>

        {/* Messages / welcome */}
        <main className="flex-1 overflow-y-auto">
          {activeId === null && messages.length === 0 ? (
            <div className="relative mx-auto flex h-full max-w-3xl flex-col items-center justify-center px-4 py-10">
              <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-black shadow-[0_0_32px_rgba(16,185,129,0.45)]">
                <Sparkles className="h-8 w-8" />
              </div>
              <h1 className="mb-2 text-3xl font-semibold tracking-[0.15em] text-emerald-100">
                Hi, I&apos;m E.D.I.T.H
              </h1>
              <p className="mb-8 text-center text-emerald-200/60">
                Ask anything, attach files, dictate with your voice, or ask me to
                draw — in 70+ languages.
              </p>
              <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.title}
                    onClick={() => send(s.prompt)}
                    disabled={waiting}
                    className="rounded-xl border border-emerald-900/70 bg-[#0c1512]/90 px-4 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-500/70 hover:shadow-[0_0_20px_rgba(16,185,129,0.15)] disabled:opacity-50"
                  >
                    <span className="block text-sm font-medium text-emerald-100">
                      {s.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-emerald-200/50">
                      {s.prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="relative mx-auto max-w-3xl space-y-5 px-4 py-6">
              {loadingThread ? (
                <div className="flex justify-center py-16">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
                </div>
              ) : (
                messages.map((m) => <ChatMessage key={m.id} message={m} />)
              )}
              {waiting && <TypingBubble />}
              <div ref={bottomRef} />
            </div>
          )}
        </main>

        {/* Error banner */}
        {error && (
          <div className="relative mx-auto mb-2 flex max-w-3xl items-start gap-2 rounded-lg border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
            <span className="flex-1">{error}</span>
            <button
              aria-label="Dismiss error"
              onClick={() => setError(null)}
              className="rounded p-0.5 hover:bg-red-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Dictation error */}
        {dictation.error && (
          <div className="relative mx-auto mb-2 flex max-w-3xl items-start gap-2 rounded-lg border border-amber-900/70 bg-amber-950/40 px-4 py-2.5 text-sm text-amber-300">
            <span className="flex-1">{dictation.error}</span>
            <button
              aria-label="Dismiss"
              onClick={dictation.clearError}
              className="rounded p-0.5 hover:bg-amber-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Composer */}
        <div className="relative border-t border-emerald-900/60 bg-black/60 px-4 py-4 backdrop-blur">
          <div className="mx-auto max-w-3xl">
            {(pendingFiles.length > 0 || readingFiles) && (
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {readingFiles && (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                )}
                {pendingFiles.map((a, i) => (
                  <span
                    key={`${a.name}-${i}`}
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-900/70 bg-[#0c1512] px-2 py-1 text-xs text-emerald-100"
                  >
                    {a.mime.startsWith('image/') ? (
                      <img
                        src={attachmentToDataUrl(a)}
                        alt={a.name}
                        className="h-6 w-6 rounded object-cover"
                      />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    <span className="max-w-[140px] truncate">{a.name}</span>
                    <button
                      aria-label={`Remove ${a.name}`}
                      onClick={() => setPendingFiles((prev) => prev.filter((_, j) => j !== i))}
                      className="rounded p-0.5 text-emerald-600 hover:bg-emerald-950 hover:text-emerald-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                send(input, pendingFiles);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_TYPES}
                className="hidden"
                onChange={(e) => addFiles(e.target.files)}
              />
              <button
                type="button"
                aria-label="Attach files"
                disabled={waiting || readingFiles}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-emerald-900/70 bg-[#0c1512] text-emerald-400 shadow-sm transition hover:border-emerald-500 hover:text-emerald-300 disabled:opacity-40"
              >
                <Paperclip className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label={dictation.listening ? 'Stop dictation' : 'Start dictation'}
                disabled={waiting}
                onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
                className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border shadow-sm transition disabled:opacity-40 ${
                  dictation.listening
                    ? 'animate-pulse border-red-800 bg-red-950/60 text-red-400'
                    : 'border-emerald-900/70 bg-[#0c1512] text-emerald-400 hover:border-emerald-500 hover:text-emerald-300'
                }`}
              >
                {dictation.listening ? (
                  <MicOff className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
              </button>
              <textarea
                ref={textareaRef}
                value={input}
                rows={1}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send(input, pendingFiles);
                  }
                }}
                placeholder={
                  dictation.listening ? 'Listening... speak now' : 'Message E.D.I.T.H...'
                }
                className="max-h-44 min-h-[46px] flex-1 resize-none rounded-2xl border border-emerald-900/70 bg-[#0c1512] px-4 py-3 text-[15px] leading-relaxed text-emerald-50 outline-none transition placeholder:text-emerald-200/30 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-900/60"
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={waiting || (!input.trim() && pendingFiles.length === 0)}
                className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-black shadow-[0_0_16px_rgba(16,185,129,0.3)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {waiting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
              </button>
            </form>
            <p className="mt-2 text-center text-xs text-emerald-200/30">
              E.D.I.T.H can make mistakes. Check important information.
            </p>
          </div>
        </div>
      </div>

      <VoiceAssistant
        open={voiceOpen}
        lang={lang}
        onClose={() => setVoiceOpen(false)}
        onSend={handleVoiceSend}
      />
      <CircleToSearch
        open={circleOpen}
        onClose={() => setCircleOpen(false)}
        onSearch={handleCircleSearch}
      />
    </div>
  );
}
