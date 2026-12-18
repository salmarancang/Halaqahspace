import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { MAX_TASK_FILE_BYTES, SubmissionChunk, TaskSubmission } from '../types';

export const CHUNK_CHAR_SIZE = 450000;
export const INLINE_DATA_URL_LIMIT = 550000;

export function formatBytesLabel(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function readTaskFileAsDataUrl(file: File): Promise<{
  dataUrl: string;
  size: number;
  type: string;
}> {
  if (file.size > MAX_TASK_FILE_BYTES) {
    throw new Error('Ukuran file melebihi batas maksimal 25 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) {
        reject(new Error('File kosong atau gagal dibaca.'));
        return;
      }
      resolve({
        dataUrl,
        size: file.size,
        type: file.type || 'application/octet-stream',
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

export function splitDataUrlChunks(dataUrl: string): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < dataUrl.length; i += CHUNK_CHAR_SIZE) {
    chunks.push(dataUrl.slice(i, i + CHUNK_CHAR_SIZE));
  }
  return chunks;
}

export async function uploadSubmissionChunks(
  submissionId: string,
  uid: string,
  chunks: string[],
  onProgress?: (percent: number) => void
): Promise<void> {
  const batchSize = 10;
  for (let start = 0; start < chunks.length; start += batchSize) {
    const batch = writeBatch(db);
    const slice = chunks.slice(start, start + batchSize);
    slice.forEach((chunkData, offset) => {
      const index = start + offset;
      const chunkId = `chunk_${String(index).padStart(4, '0')}`;
      const chunkRef = doc(db, 'submissions', submissionId, 'chunks', chunkId);
      batch.set(chunkRef, {
        id: chunkId,
        uid,
        index,
        data: chunkData,
      });
    });
    await batch.commit();
    if (onProgress) {
      const done = Math.min(chunks.length, start + slice.length);
      onProgress(Math.round((done / chunks.length) * 100));
    }
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Format file tidak valid.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';

  const binaryStr = atob(base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function downloadTaskAttachment(submission: TaskSubmission): Promise<void> {
  let fullDataUrl = submission.fileDataUrl || '';

  if (!fullDataUrl && (submission.chunkCount || 0) > 0) {
    const snap = await getDocs(
      query(
        collection(db, 'submissions', submission.id, 'chunks'),
        where('uid', '==', submission.uid)
      )
    );
    const chunks = snap.docs
      .map((d) => d.data() as SubmissionChunk)
      .sort((a, b) => a.index - b.index);
    if (chunks.length === 0) {
      throw new Error('Bagian file lampiran tidak ditemukan.');
    }
    fullDataUrl = chunks.map((c) => c.data).join('');
  }

  if (!fullDataUrl) {
    throw new Error('Tidak ada file lampiran pada pengumpulan ini.');
  }

  const blob = dataUrlToBlob(fullDataUrl);
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = submission.fileName || 'lampiran_tugas';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
}
