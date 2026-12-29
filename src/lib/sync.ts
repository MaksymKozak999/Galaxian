import type { Note } from '../types';
import { supabase } from './supabase';

interface RemoteNoteRow {
  user_id: string;
  id: string;
  title: string;
  content: string;
  tags: string[] | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

function rowToNote(row: RemoteNoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    content: row.content ?? '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

function noteToRow(note: Note, userId: string): RemoteNoteRow {
  return {
    user_id: userId,
    id: note.id,
    title: note.title,
    content: note.content,
    tags: note.tags,
    created_at: note.createdAt,
    updated_at: note.updatedAt,
    deleted_at: note.deletedAt ?? null,
  };
}

function toTimestamp(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export interface SyncResult {
  mergedNotes: Note[];
  pushedCount: number;
  pulledCount: number;
}

/**
 * Bidirectional last-write-wins sync using `updated_at` timestamps and
 * soft-delete (`deleted_at`) propagation.
 */
export async function syncNotesWithCloud(
  userId: string,
  localNotes: Note[],
): Promise<SyncResult> {
  if (!supabase) {
    throw new Error('Supabase client is not configured');
  }

  const { data, error } = await supabase
    .from('notes')
    .select('user_id, id, title, content, tags, created_at, updated_at, deleted_at')
    .eq('user_id', userId);

  if (error) {
    throw error;
  }

  const remoteRows = (data ?? []) as RemoteNoteRow[];
  const remoteMap = new Map<string, Note>();
  for (const row of remoteRows) {
    remoteMap.set(row.id, rowToNote(row));
  }

  const localMap = new Map<string, Note>();
  for (const note of localNotes) {
    localMap.set(note.id, note);
  }

  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);
  const mergedNotes: Note[] = [];
  const toPush: Note[] = [];
  let pulledCount = 0;

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (local && !remote) {
      mergedNotes.push(local);
      toPush.push(local);
    } else if (!local && remote) {
      mergedNotes.push(remote);
      pulledCount++;
    } else if (local && remote) {
      const localTs = toTimestamp(local.updatedAt);
      const remoteTs = toTimestamp(remote.updatedAt);

      if (localTs > remoteTs) {
        mergedNotes.push(local);
        toPush.push(local);
      } else if (remoteTs > localTs) {
        mergedNotes.push(remote);
        pulledCount++;
      } else {
        mergedNotes.push(remote);
      }
    }
  }

  if (toPush.length > 0) {
    const payload = toPush.map((n) => noteToRow(n, userId));
    const { error: upsertError } = await supabase
      .from('notes')
      .upsert(payload, { onConflict: 'user_id,id' });

    if (upsertError) {
      throw upsertError;
    }
  }

  mergedNotes.sort((a, b) => toTimestamp(b.updatedAt) - toTimestamp(a.updatedAt));

  return {
    mergedNotes,
    pushedCount: toPush.length,
    pulledCount,
  };
}
