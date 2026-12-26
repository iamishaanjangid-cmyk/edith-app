import { supabase } from './supabase';

export interface Attachment {
  name: string;
  mime: string;
  data: string; // base64 (no data: prefix)
}

export interface Conversation {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments: Attachment[] | null;
  created_at: string;
}

export interface ChatApiMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: Attachment[];
}

export async function fetchConversations(): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id, title, created_at, updated_at')
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function fetchMessages(conversationId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('id, conversation_id, role, content, attachments, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function createConversation(title: string): Promise<Conversation> {
  const { data, error } = await supabase
    .from('conversations')
    .insert({ title })
    .select('id, title, created_at, updated_at')
    .single();

  if (error) throw error;
  return data;
}

export async function renameConversation(id: string, title: string): Promise<void> {
  const { error } = await supabase
    .from('conversations')
    .update({ title, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function touchConversation(id: string): Promise<void> {
  const { error } = await supabase
    .from('conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteConversation(id: string): Promise<void> {
  const { error } = await supabase.from('conversations').delete().eq('id', id);
  if (error) throw error;
}

export async function insertMessage(
  conversationId: string,
  role: 'user' | 'assistant',
  content: string,
  attachments: Attachment[] | null = null
): Promise<Message> {
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      role,
      content,
      ...(attachments ? { attachments } : {}),
    })
    .select('id, conversation_id, role, content, attachments, created_at')
    .single();

  if (error) throw error;
  return data;
}

export async function askAI(messages: ChatApiMessage[]): Promise<{ reply: string; image?: { mime: string; data: string } }> {
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ messages }),
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.error) detail = body.error;
    } catch {
      // non-JSON error body
    }
    throw new Error(detail);
  }

  const body = await response.json();
  if (!body || typeof body.reply !== 'string') {
    throw new Error('Unexpected response from the AI service');
  }
  return body;
}

export function fileToAttachment(file: File): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({ name: file.name, mime: file.type, data: base64 });
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}
