import { openDB, type IDBPDatabase } from 'idb';
import type { Note } from '../types';

const DB_NAME = 'galaxian-db';
const DB_VERSION = 1;
const STORE_NOTES = 'notes';
const INIT_FLAG_KEY = 'galaxian:vault-initialized';

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NOTES)) {
          db.createObjectStore(STORE_NOTES, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export function hasInitializedVault(): boolean {
  try {
    return localStorage.getItem(INIT_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function markVaultInitialized(): void {
  try {
    localStorage.setItem(INIT_FLAG_KEY, '1');
  } catch {
    // Ignore storage quota / privacy restrictions
  }
}

export async function loadAllNotes(): Promise<Note[]> {
  try {
    const db = await getDb();
    const notes = (await db.getAll(STORE_NOTES)) as Note[];
    return notes.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  } catch (err) {
    console.warn('IndexedDB load failed, falling back to in-memory state:', err);
    return [];
  }
}

export async function saveAllNotes(notes: Note[]): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    const store = tx.objectStore(STORE_NOTES);
    for (const note of notes) {
      await store.put(note);
    }
    await tx.done;
  } catch (err) {
    console.warn('IndexedDB save failed:', err);
  }
}

export async function replaceAllNotes(notes: Note[]): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction(STORE_NOTES, 'readwrite');
    const store = tx.objectStore(STORE_NOTES);
    await store.clear();
    for (const note of notes) {
      await store.put(note);
    }
    await tx.done;
  } catch (err) {
    console.warn('IndexedDB replace failed:', err);
  }
}
