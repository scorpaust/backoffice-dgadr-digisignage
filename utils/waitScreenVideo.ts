import { WaitScreenVideo } from "../constants/Types";

const MB = 1024 * 1024;

export const VIDEO_LIMITS = {
  width: 1080,
  height: 1920,
  minFps: 24,
  maxFps: 30,
  maxBitrate: 12_000_000,
  maxDurationSeconds: 60,
  maxSizeBytes: 100 * MB,
};

export const VIDEO_RECOMMENDED = {
  minBitrate: 6_000_000,
  maxBitrate: 8_000_000,
  minDurationSeconds: 8,
  maxDurationSeconds: 30,
  maxSizeBytes: 30 * MB,
};

// 0,1 fps aceita 23,976 e 29,97; 0,1 s absorve arredondamentos do contentor.
const FPS_TOLERANCE = 0.1;
const DURATION_TOLERANCE = 0.1;

const AVC_PROFILES_8BIT_420 = [66, 77, 100]; // Baseline, Main, High

export interface VideoMetadata {
  fileName: string;
  sizeBytes: number;
  fragmented: boolean;
  fastStart: boolean;
  videoCodecs: string[];
  audioCodecs: string[];
  avcProfile?: number;
  chromaFormat?: number; // 1 = 4:2:0
  bitDepth?: number;
  width: number;
  height: number;
  rotated: boolean;
  fps: number;
  bitrate: number;
  durationSeconds: number;
  hdr: boolean;
}

export interface VideoValidation {
  errors: string[];
  warnings: string[];
}

const formatNumber = (value: number, decimals = 1) =>
  String(Number(value.toFixed(decimals))).replace(".", ",");

export const formatSize = (bytes: number) => `${formatNumber(bytes / MB)} MB`;
export const formatDuration = (seconds: number) => `${formatNumber(seconds)} s`;
export const formatBitrate = (bps: number) => `${formatNumber(bps / 1e6)} Mbps`;

const isH264 = (codec: string) => /^avc[13](\.|$)/.test(codec);

const codecName = (codec: string) => {
  if (/^(hev1|hvc1|dvh1|dvhe)/.test(codec)) return "HEVC/H.265";
  if (/^av01/.test(codec)) return "AV1";
  if (/^ap(ch|cn|cs|co|4h|4x)/.test(codec)) return "ProRes";
  return codec || "desconhecido";
};

export const validateVideo = (meta: VideoMetadata): VideoValidation => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!/\.mp4$/i.test(meta.fileName)) {
    errors.push("O ficheiro tem de ser .mp4.");
  }
  if (meta.sizeBytes > VIDEO_LIMITS.maxSizeBytes) {
    errors.push(
      `O ficheiro tem ${formatSize(meta.sizeBytes)}; o máximo é ${formatSize(VIDEO_LIMITS.maxSizeBytes)}.`
    );
  }
  if (meta.videoCodecs.length === 0) {
    errors.push("O ficheiro não tem vídeo.");
    return { errors, warnings };
  }
  if (meta.videoCodecs.length > 1) {
    errors.push("O ficheiro tem mais do que uma faixa de vídeo; só pode ter uma.");
  }

  const wrongCodec = meta.videoCodecs.find((codec) => !isH264(codec));
  if (wrongCodec !== undefined) {
    errors.push(
      `O codec de vídeo é ${codecName(wrongCodec)}; tem de ser H.264. Exporte novamente em H.264.`
    );
  } else {
    if (meta.bitDepth !== undefined && meta.bitDepth !== 8) {
      errors.push(`O vídeo tem ${meta.bitDepth} bits de cor; tem de ter 8 bits.`);
    }
    if (meta.chromaFormat !== undefined && meta.chromaFormat !== 1) {
      errors.push("A amostragem de cor do vídeo tem de ser 4:2:0.");
    }
    const depthOrChromaReported =
      (meta.bitDepth !== undefined && meta.bitDepth !== 8) ||
      (meta.chromaFormat !== undefined && meta.chromaFormat !== 1);
    if (
      !depthOrChromaReported &&
      !AVC_PROFILES_8BIT_420.includes(meta.avcProfile ?? -1)
    ) {
      errors.push(
        "O perfil H.264 não é suportado; use o perfil High, 8 bits, 4:2:0."
      );
    }
  }

  // Alguns codecs recusados não expõem a resolução; nesse caso basta o erro do codec.
  const sizeUnknown = !meta.width || !meta.height;
  if (
    !(sizeUnknown && wrongCodec !== undefined) &&
    (meta.width !== VIDEO_LIMITS.width || meta.height !== VIDEO_LIMITS.height)
  ) {
    errors.push(
      `A resolução é ${meta.width}×${meta.height}; tem de ser ${VIDEO_LIMITS.width}×${VIDEO_LIMITS.height} (vertical).`
    );
  }
  if (meta.rotated) {
    errors.push(
      "O vídeo tem uma rotação aplicada; exporte-o já na vertical, sem rotação."
    );
  }
  if (meta.hdr) {
    errors.push("O vídeo é HDR; tem de ser SDR (BT.709).");
  }

  if (meta.fragmented) {
    // Nos ficheiros fragmentados a duração não está no cabeçalho.
    errors.push("O MP4 é fragmentado; exporte um MP4 normal.");
    return { errors, warnings };
  }
  if (!(meta.durationSeconds > 0)) {
    errors.push("Não foi possível determinar a duração do vídeo.");
    return { errors, warnings };
  }

  if (
    meta.fps < VIDEO_LIMITS.minFps - FPS_TOLERANCE ||
    meta.fps > VIDEO_LIMITS.maxFps + FPS_TOLERANCE
  ) {
    errors.push(
      `O vídeo tem ${formatNumber(meta.fps, 2)} fps; tem de ter entre ${VIDEO_LIMITS.minFps} e ${VIDEO_LIMITS.maxFps}.`
    );
  }
  if (meta.bitrate > VIDEO_LIMITS.maxBitrate) {
    errors.push(
      `O bitrate é ${formatNumber(meta.bitrate / 1e6, 2)} Mbps; o máximo é ${formatBitrate(VIDEO_LIMITS.maxBitrate)}.`
    );
  }
  if (meta.durationSeconds > VIDEO_LIMITS.maxDurationSeconds + DURATION_TOLERANCE) {
    errors.push(
      `O vídeo dura ${formatDuration(meta.durationSeconds)}; o máximo é ${formatDuration(VIDEO_LIMITS.maxDurationSeconds)}.`
    );
  }

  if (errors.length > 0) return { errors, warnings };

  if (!meta.fastStart) {
    warnings.push(
      'O vídeo não tem "Fast Start" (ou "Otimizar para web"). Funciona, mas pode demorar mais a começar.'
    );
  }
  if (
    meta.durationSeconds < VIDEO_RECOMMENDED.minDurationSeconds ||
    meta.durationSeconds > VIDEO_RECOMMENDED.maxDurationSeconds + DURATION_TOLERANCE
  ) {
    warnings.push(
      `O vídeo dura ${formatDuration(meta.durationSeconds)}; recomenda-se entre ${VIDEO_RECOMMENDED.minDurationSeconds} e ${VIDEO_RECOMMENDED.maxDurationSeconds} s.`
    );
  }
  if (meta.sizeBytes > VIDEO_RECOMMENDED.maxSizeBytes) {
    warnings.push(
      `O ficheiro tem ${formatSize(meta.sizeBytes)}; recomenda-se até ${formatSize(VIDEO_RECOMMENDED.maxSizeBytes)}.`
    );
  }
  if (
    meta.bitrate < VIDEO_RECOMMENDED.minBitrate ||
    meta.bitrate > VIDEO_RECOMMENDED.maxBitrate
  ) {
    warnings.push(
      `O bitrate é ${formatNumber(meta.bitrate / 1e6, 2)} Mbps; recomenda-se entre 6 e 8 Mbps.`
    );
  }
  if (meta.audioCodecs.some((codec) => !/^mp4a\.40(\.|$)/.test(codec))) {
    warnings.push("O áudio não é AAC. O totem reproduz sem som.");
  }

  return { errors, warnings };
};

// --- Datas -----------------------------------------------------------------

export const todayInLisbon = (now: Date = new Date()): string => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Lisbon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
};

export const isValidDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

export const validateDateRange = (
  startDate: string,
  endDate: string
): string[] => {
  const errors: string[] = [];
  if (!startDate) errors.push("Indique a data de início.");
  else if (!isValidDate(startDate))
    errors.push("A data de início não é válida (formato AAAA-MM-DD).");
  if (!endDate) errors.push("Indique a data de fim.");
  else if (!isValidDate(endDate))
    errors.push("A data de fim não é válida (formato AAAA-MM-DD).");
  if (errors.length === 0 && endDate < startDate)
    errors.push("A data de fim não pode ser anterior à data de início.");
  return errors;
};

// --- Estado, sequência e ordem ---------------------------------------------

export type VideoStatus = "Em exibição" | "Agendado" | "Inativo" | "Terminado";

export const getVideoStatus = (
  video: WaitScreenVideo,
  today: string
): VideoStatus => {
  if (video.endDate < today) return "Terminado";
  if (!video.active) return "Inativo";
  return video.startDate > today ? "Agendado" : "Em exibição";
};

export const sortVideos = (videos: WaitScreenVideo[]): WaitScreenVideo[] =>
  [...videos].sort(
    (a, b) =>
      a.order - b.order ||
      a.createdAt - b.createdAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );

export const sequenceForDay = (
  videos: WaitScreenVideo[],
  day: string
): WaitScreenVideo[] =>
  sortVideos(videos).filter(
    (video) => video.active && video.startDate <= day && day <= video.endDate
  );

/**
 * Move um vídeo uma posição entre os não terminados e renumera tudo a partir
 * de 1, com os terminados no fim. Devolve só as ordens que mudam.
 */
export const moveVideo = (
  videos: WaitScreenVideo[],
  id: string,
  direction: "up" | "down",
  today: string
): Record<string, number> => {
  const sorted = sortVideos(videos);
  const current = sorted.filter((video) => video.endDate >= today);
  const ended = sorted.filter((video) => video.endDate < today);

  const from = current.findIndex((video) => video.id === id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= current.length) return {};

  [current[from], current[to]] = [current[to], current[from]];

  const changes: Record<string, number> = {};
  [...current, ...ended].forEach((video, index) => {
    if (video.order !== index + 1) changes[video.id] = index + 1;
  });
  return changes;
};

/** Converte os dados da base de dados, ignorando registos incompletos. */
export const parseVideos = (data: unknown): WaitScreenVideo[] => {
  if (!data || typeof data !== "object") return [];
  return Object.entries(data as Record<string, any>)
    .filter(
      ([, value]) =>
        value &&
        typeof value.title === "string" &&
        typeof value.storagePath === "string" &&
        value.storagePath !== "" &&
        isValidDate(value.startDate) &&
        isValidDate(value.endDate) &&
        typeof value.active === "boolean" &&
        [
          value.order,
          value.sizeBytes,
          value.durationMs,
          value.createdAt,
          value.updatedAt,
        ].every(Number.isFinite)
    )
    .map(([id, value]) => ({ ...value, id }));
};
