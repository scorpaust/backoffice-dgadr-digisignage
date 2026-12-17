import { useEffect, useState } from "react";
import {
  get,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
} from "firebase/database";
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from "firebase/storage";
import { WaitScreenVideo } from "../constants/Types";
import { db, storage } from "../firebaseConfig";
import { moveVideo, parseVideos, sortVideos } from "../utils/waitScreenVideo";

const DB_PATH = "/wait_screen";
const STORAGE_FOLDER = "wait_screen";

export type VideoDetails = Pick<
  WaitScreenVideo,
  "title" | "startDate" | "endDate"
>;

export interface VideoUpload {
  file: File;
  durationMs: number;
  onProgress: (percent: number) => void;
  signal: AbortSignal;
}

/** orphanPath: ficheiro que ficou por apagar no Storage. */
export type VideoResult =
  | { status: "ok"; orphanPath?: string }
  | { status: "cancelled"; orphanPath?: string }
  | { status: "error"; orphanPath?: string };

const deleteFile = async (path: string): Promise<string | undefined> => {
  try {
    await deleteObject(storageRef(storage, path));
    return undefined;
  } catch (err: any) {
    if (err?.code === "storage/object-not-found") return undefined;
    console.error("Erro ao apagar ficheiro de vídeo:", err);
    return path;
  }
};

const uploadFile = (path: string, upload: VideoUpload): Promise<void> =>
  new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef(storage, path), upload.file, {
      contentType: "video/mp4",
    });
    const cancel = () => task.cancel();
    upload.signal.addEventListener("abort", cancel);
    const settle = (action: () => void) => () => {
      upload.signal.removeEventListener("abort", cancel);
      action();
    };
    task.on(
      "state_changed",
      ({ bytesTransferred, totalBytes }) =>
        upload.onProgress(
          totalBytes ? Math.floor((bytesTransferred / totalBytes) * 100) : 0
        ),
      (err) => settle(() => reject(err))(),
      settle(resolve)
    );
  });

/**
 * Carrega o ficheiro e só depois chama "save". Se algo falhar a seguir ao
 * upload, o ficheiro carregado é apagado.
 */
const uploadThenSave = async (
  path: string,
  upload: VideoUpload,
  save: () => Promise<VideoResult>
): Promise<VideoResult> => {
  try {
    await uploadFile(path, upload);
  } catch (err) {
    if (upload.signal.aborted) return { status: "cancelled" };
    console.error("Erro ao carregar vídeo:", err);
    return { status: "error" };
  }
  // O cancelamento pode chegar quando o upload já terminou.
  if (upload.signal.aborted) {
    return { status: "cancelled", orphanPath: await deleteFile(path) };
  }
  try {
    return await save();
  } catch (err) {
    console.error("Erro ao gravar vídeo:", err);
    return { status: "error", orphanPath: await deleteFile(path) };
  }
};

/**
 * Altera um registo existente e devolve a versão anterior. Usa uma transação
 * para não recriar, incompleto, um vídeo apagado noutra sessão.
 */
const changeRecord = async (
  id: string,
  changes: Partial<WaitScreenVideo>
): Promise<WaitScreenVideo> => {
  let previous: WaitScreenVideo | null = null;
  const result = await runTransaction(ref(db, `${DB_PATH}/${id}`), (current) => {
    previous = current;
    return current
      ? { ...current, ...changes, updatedAt: serverTimestamp() }
      : current;
  });
  if (!result.committed || !previous) {
    throw new Error("O vídeo já não existe.");
  }
  return previous;
};

export const addVideo = async (
  details: VideoDetails,
  upload: VideoUpload
): Promise<VideoResult> => {
  const id = push(ref(db, DB_PATH)).key as string;
  const storagePath = `${STORAGE_FOLDER}/${id}.mp4`;
  return uploadThenSave(storagePath, upload, async () => {
    const existing = parseVideos((await get(ref(db, DB_PATH))).val());
    await set(ref(db, `${DB_PATH}/${id}`), {
      ...details,
      storagePath,
      order: Math.max(0, ...existing.map((video) => video.order)) + 1,
      active: true,
      sizeBytes: upload.file.size,
      durationMs: upload.durationMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { status: "ok" };
  });
};

export const updateVideo = async (
  id: string,
  details: VideoDetails,
  upload?: VideoUpload
): Promise<VideoResult> => {
  if (!upload) {
    try {
      await changeRecord(id, details);
      return { status: "ok" };
    } catch (err) {
      console.error("Erro ao atualizar vídeo:", err);
      return { status: "error" };
    }
  }

  const fileId = push(ref(db, DB_PATH)).key as string;
  const storagePath = `${STORAGE_FOLDER}/${fileId}.mp4`;
  return uploadThenSave(storagePath, upload, async () => {
    const previous = await changeRecord(id, {
      ...details,
      storagePath,
      sizeBytes: upload.file.size,
      durationMs: upload.durationMs,
    });
    return { status: "ok", orphanPath: await deleteFile(previous.storagePath) };
  });
};

export const setVideoActive = async (
  id: string,
  active: boolean
): Promise<boolean> => {
  try {
    await changeRecord(id, { active });
    return true;
  } catch (err) {
    console.error("Erro ao alterar o estado do vídeo:", err);
    return false;
  }
};

export const deleteVideo = async (
  video: WaitScreenVideo
): Promise<VideoResult> => {
  try {
    await remove(ref(db, `${DB_PATH}/${video.id}`));
  } catch (err) {
    console.error("Erro ao apagar vídeo:", err);
    return { status: "error" };
  }
  return { status: "ok", orphanPath: await deleteFile(video.storagePath) };
};

export const reorderVideo = async (
  id: string,
  direction: "up" | "down",
  today: string
): Promise<boolean> => {
  try {
    const result = await runTransaction(ref(db, DB_PATH), (current) => {
      if (!current) return current;
      const changes = moveVideo(parseVideos(current), id, direction, today);
      const next = { ...current };
      Object.entries(changes).forEach(([videoId, order]) => {
        next[videoId] = {
          ...current[videoId],
          order,
          updatedAt: serverTimestamp(),
        };
      });
      return next;
    });
    return result.committed;
  } catch (err) {
    console.error("Erro ao reordenar vídeos:", err);
    return false;
  }
};

export const getVideoUrl = (storagePath: string): Promise<string> =>
  getDownloadURL(storageRef(storage, storagePath));

export const useWaitScreenVideos = () => {
  const [videos, setVideos] = useState<WaitScreenVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onValue(
        ref(db, DB_PATH),
        (snapshot) => {
          setVideos(sortVideos(parseVideos(snapshot.val())));
          setError(null);
          setLoading(false);
        },
        (err) => {
          console.error("Erro ao carregar vídeos:", err);
          setError("Erro ao carregar vídeos.");
          setLoading(false);
        }
      ),
    []
  );

  return { videos, loading, error };
};
