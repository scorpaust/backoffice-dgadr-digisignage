import type { MP4Info } from "mp4box";
import { VideoMetadata } from "./waitScreenVideo";

// Um vídeo de 60 s tem um "moov" de poucos KB; isto só trava ficheiros anómalos.
const MAX_HEADERS_SIZE = 16 * 1024 * 1024;

const TRANSFER_PQ = 16;
const TRANSFER_HLG = 18;
const PRIMARIES_BT2020 = 9;

/** O subconjunto de File que é preciso para ler o cabeçalho. */
export interface ReadableFile {
  name: string;
  size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

interface ByteRange {
  start: number;
  end: number;
}

const hasRotation = (matrix: ArrayLike<number>) =>
  !(matrix[0] > 0 && matrix[1] === 0 && matrix[3] === 0 && matrix[4] > 0);

/**
 * Percorre as caixas de topo lendo só os cabeçalhos. É feito aqui, e não pelo
 * mp4box, porque ele não consegue saltar caixas "free" grandes.
 */
const findHeaders = async (file: ReadableFile) => {
  let offset = 0;
  let mdatOffset = Infinity;
  let ftyp: ByteRange | null = null;
  let moov: ByteRange | null = null;

  while (offset + 8 <= file.size) {
    const header = new DataView(
      await file.slice(offset, Math.min(offset + 16, file.size)).arrayBuffer()
    );
    const type = String.fromCharCode(
      ...[4, 5, 6, 7].map((index) => header.getUint8(index))
    );
    let size = header.getUint32(0);
    let headerSize = 8;
    if (size === 1 && header.byteLength >= 16) {
      size = header.getUint32(8) * 2 ** 32 + header.getUint32(12);
      headerSize = 16;
    } else if (size === 0) {
      size = file.size - offset; // a última caixa pode ir até ao fim
    }
    const end = offset + size;
    if (size < headerSize || end > file.size) {
      throw new Error(`Caixa MP4 inválida ou incompleta na posição ${offset}.`);
    }
    if (type === "ftyp" && !ftyp) ftyp = { start: offset, end };
    if (type === "moov" && !moov) moov = { start: offset, end };
    if (type === "mdat") mdatOffset = Math.min(mdatOffset, offset);
    offset = end;
  }

  if (!ftyp || !moov) throw new Error("Informação do vídeo não encontrada.");
  if (ftyp.end + moov.end - ftyp.start - moov.start > MAX_HEADERS_SIZE) {
    throw new Error("A informação do vídeo é demasiado grande.");
  }
  return { ftyp, moov, fastStart: moov.start < mdatOffset };
};

/**
 * Lê as características de um MP4 a partir do próprio conteúdo, sem carregar
 * os dados de vídeo em memória. Rejeita se o ficheiro não puder ser analisado.
 */
export const readMp4Metadata = async (
  file: ReadableFile
): Promise<VideoMetadata> => {
  const { ftyp, moov, fastStart } = await findHeaders(file);

  // Carregado a pedido. "import()" não é suportado pelo Jest deste projeto.
  const { createFile } = require("mp4box") as typeof import("mp4box");
  const mp4 = createFile();

  let info: MP4Info | null = null;
  let failure: string | null = null;
  mp4.onReady = (result) => {
    info = result;
  };
  mp4.onError = (module, message) => {
    failure = `${module}: ${message}`;
  };

  // Entregues como se estivessem seguidas, sem os dados de vídeo pelo meio.
  let fileStart = 0;
  for (const { start, end } of [ftyp, moov]) {
    const buffer = await file.slice(start, end).arrayBuffer();
    mp4.appendBuffer(Object.assign(buffer, { fileStart }));
    fileStart += end - start;
  }

  // As atribuições são feitas em callbacks, que o TypeScript não acompanha.
  const result = info as MP4Info | null;
  if (!result) {
    throw new Error(failure ?? "Informação do vídeo não encontrada.");
  }

  // O mp4box não classifica ProRes como vídeo, por isso usa-se o handler.
  const tracks = result.tracks.map((track) => ({
    track,
    box: mp4.getTrackById(track.id),
  }));
  const byHandler = (handler: string) =>
    tracks.filter(({ box }) => box?.mdia.hdlr.handler === handler);

  const videos = byHandler("vide");
  const main = videos[0];
  const entry = main?.box?.mdia.minf.stbl.stsd.entries[0];
  const avcExt = entry?.avcC?.ext;
  const hasAvcExt = !!avcExt && avcExt.length >= 2;
  const durationSeconds = main ? main.track.duration / main.track.timescale : 0;

  return {
    fileName: file.name,
    sizeBytes: file.size,
    fragmented: result.isFragmented,
    fastStart,
    videoCodecs: videos.map(({ track }) => track.codec),
    audioCodecs: byHandler("soun").map(({ track }) => track.codec),
    avcProfile: entry?.avcC?.AVCProfileIndication,
    chromaFormat: hasAvcExt ? avcExt[0] & 3 : undefined,
    bitDepth: hasAvcExt ? (avcExt[1] & 7) + 8 : undefined,
    width: main?.track.video?.width ?? 0,
    height: main?.track.video?.height ?? 0,
    rotated: main?.box ? hasRotation(main.box.tkhd.matrix) : false,
    fps: durationSeconds > 0 ? main.track.nb_samples / durationSeconds : 0,
    bitrate: main?.track.bitrate ?? 0,
    durationSeconds,
    hdr: (entry?.boxes ?? []).some(
      (box) =>
        box.type === "colr" &&
        box.colour_type === "nclx" &&
        (box.transfer_characteristics === TRANSFER_PQ ||
          box.transfer_characteristics === TRANSFER_HLG ||
          box.colour_primaries === PRIMARIES_BT2020)
    ),
  };
};
