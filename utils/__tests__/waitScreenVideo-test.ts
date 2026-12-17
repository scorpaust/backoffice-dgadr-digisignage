import { WaitScreenVideo } from "../../constants/Types";
import {
  VideoMetadata,
  getVideoStatus,
  isValidDate,
  moveVideo,
  parseVideos,
  sequenceForDay,
  todayInLisbon,
  validateDateRange,
  validateVideo,
} from "../waitScreenVideo";

const MB = 1024 * 1024;

const goodMeta: VideoMetadata = {
  fileName: "natal.mp4",
  sizeBytes: 12 * MB,
  fragmented: false,
  fastStart: true,
  videoCodecs: ["avc1.640028"],
  audioCodecs: [],
  avcProfile: 100,
  chromaFormat: 1,
  bitDepth: 8,
  width: 1080,
  height: 1920,
  rotated: false,
  fps: 30,
  bitrate: 7_000_000,
  durationSeconds: 15,
  hdr: false,
};

const check = (overrides: Partial<VideoMetadata> = {}) =>
  validateVideo({ ...goodMeta, ...overrides });

const video = (
  id: string,
  order: number,
  overrides: Partial<WaitScreenVideo> = {}
): WaitScreenVideo => ({
  id,
  title: id,
  storagePath: `wait_screen/${id}.mp4`,
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  order,
  active: true,
  sizeBytes: 1,
  durationMs: 1,
  createdAt: 1,
  updatedAt: 1,
  ...overrides,
});

describe("validateVideo", () => {
  it("aceita o formato recomendado sem avisos", () => {
    expect(check()).toEqual({ errors: [], warnings: [] });
  });

  it("aceita um vídeo exatamente nos limites", () => {
    expect(
      check({ bitrate: 12_000_000, durationSeconds: 60, sizeBytes: 100 * MB })
        .errors
    ).toEqual([]);
  });

  it.each([23.976, 24, 25, 29.97, 30])("aceita %s fps", (fps) => {
    expect(check({ fps }).errors).toEqual([]);
  });

  it.each<[string, Partial<VideoMetadata>, RegExp]>([
    ["extensão", { fileName: "natal.mov" }, /\.mp4/],
    ["tamanho", { sizeBytes: 100 * MB + 200_000 }, /100,2 MB.*100 MB/],
    ["sem vídeo", { videoCodecs: [] }, /não tem vídeo/],
    ["duas faixas", { videoCodecs: ["avc1.64", "avc1.64"] }, /mais do que uma/],
    ["HEVC", { videoCodecs: ["hvc1.1.6.L120"] }, /HEVC.*H\.264/],
    ["AV1", { videoCodecs: ["av01.0.08M.08"] }, /AV1/],
    ["ProRes", { videoCodecs: ["apch"], width: 0, height: 0 }, /ProRes/],
    ["10 bits", { avcProfile: 110, bitDepth: 10 }, /10 bits/],
    ["4:4:4", { avcProfile: 244, chromaFormat: 3 }, /4:2:0/],
    ["perfil", { avcProfile: 88 }, /perfil/],
    ["resolução", { width: 1920, height: 1080 }, /1920×1080.*1080×1920/],
    ["rotação", { rotated: true }, /rotação/],
    ["HDR", { hdr: true }, /HDR.*SDR/],
    ["fragmentado", { fragmented: true, durationSeconds: 0 }, /fragmentado/],
    ["sem duração", { durationSeconds: 0 }, /duração/],
    ["23 fps", { fps: 23 }, /23 fps/],
    ["60 fps", { fps: 60 }, /60 fps/],
    ["bitrate", { bitrate: 12_010_000 }, /12,01 Mbps.*12 Mbps/],
    ["duração", { durationSeconds: 61 }, /61 s.*60 s/],
  ])("recusa: %s", (_name, overrides, message) => {
    const { errors } = check(overrides);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(message);
  });

  it("indica todos os problemas em simultâneo", () => {
    expect(check({ fps: 60, durationSeconds: 90 }).errors).toHaveLength(2);
  });

  it.each<[string, Partial<VideoMetadata>, RegExp]>([
    ["sem Fast Start", { fastStart: false }, /Fast Start/],
    ["curto", { durationSeconds: 5 }, /5 s/],
    ["longo", { durationSeconds: 45 }, /45 s/],
    ["pesado", { sizeBytes: 31 * MB }, /31 MB/],
    ["bitrate baixo", { bitrate: 3_000_000 }, /3 Mbps/],
    ["bitrate alto", { bitrate: 10_000_000 }, /10 Mbps/],
    ["áudio não AAC", { audioCodecs: ["mp4a.6b"] }, /AAC/],
  ])("só avisa: %s", (_name, overrides, message) => {
    const { errors, warnings } = check(overrides);
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(message);
  });

  it("não avisa com áudio AAC", () => {
    expect(check({ audioCodecs: ["mp4a.40.2"] }).warnings).toEqual([]);
  });
});

describe("datas", () => {
  it("usa o dia de Lisboa no inverno e no verão", () => {
    expect(todayInLisbon(new Date("2026-12-26T23:59:00Z"))).toBe("2026-12-26");
    expect(todayInLisbon(new Date("2026-12-27T00:00:00Z"))).toBe("2026-12-27");
    expect(todayInLisbon(new Date("2026-07-01T22:59:00Z"))).toBe("2026-07-01");
    expect(todayInLisbon(new Date("2026-07-01T23:00:00Z"))).toBe("2026-07-02");
  });

  it("recusa datas inexistentes ou com outro formato", () => {
    expect(isValidDate("2028-02-29")).toBe(true);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("26-12-2026")).toBe(false);
  });

  it("valida o intervalo", () => {
    expect(validateDateRange("2026-12-25", "2026-12-25")).toEqual([]);
    expect(validateDateRange("2026-12-26", "2026-12-25")).toHaveLength(1);
    expect(validateDateRange("", "")).toHaveLength(2);
  });
});

describe("estado e sequência", () => {
  it("calcula o estado, com o último dia incluído", () => {
    const lastMinute = todayInLisbon(new Date("2026-12-26T23:59:00Z"));
    const status = (o: Partial<WaitScreenVideo>) =>
      getVideoStatus(video("a", 1, o), lastMinute);
    expect(status({ endDate: "2026-12-26" })).toBe("Em exibição");
    expect(status({ startDate: "2026-12-27" })).toBe("Agendado");
    expect(status({ active: false })).toBe("Inativo");
    expect(status({ endDate: "2026-12-25", active: false })).toBe("Terminado");
  });

  it("um vídeo de um só dia só passa nesse dia", () => {
    const list = [
      video("a", 1, { startDate: "2026-12-25", endDate: "2026-12-25" }),
    ];
    expect(sequenceForDay(list, "2026-12-24")).toHaveLength(0);
    expect(sequenceForDay(list, "2026-12-25")).toHaveLength(1);
    expect(sequenceForDay(list, "2026-12-26")).toHaveLength(0);
  });

  it("ordena por order, createdAt e id, e exclui inativos", () => {
    const list = [
      video("d", 2),
      video("c", 1, { createdAt: 2 }),
      video("b", 1),
      video("a", 1),
      video("x", 1, { active: false }),
    ];
    expect(sequenceForDay(list, "2026-12-10").map((v) => v.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });
});

describe("moveVideo", () => {
  const today = "2026-12-10";

  it("troca com o vizinho e só devolve o que muda", () => {
    const list = [video("a", 1), video("b", 2), video("c", 3)];
    expect(moveVideo(list, "b", "up", today)).toEqual({ b: 1, a: 2 });
    expect(moveVideo(list, "b", "down", today)).toEqual({ c: 2, b: 3 });
  });

  it("não faz nada nos extremos nem com um id desconhecido", () => {
    const list = [video("a", 1), video("b", 2)];
    expect(moveVideo(list, "a", "up", today)).toEqual({});
    expect(moveVideo(list, "b", "down", today)).toEqual({});
    expect(moveVideo(list, "z", "up", today)).toEqual({});
  });

  it("salta os terminados e coloca-os no fim", () => {
    const list = [
      video("a", 1),
      video("fim", 2, { endDate: "2026-12-09" }),
      video("b", 3),
    ];
    expect(moveVideo(list, "b", "up", today)).toEqual({ b: 1, a: 2, fim: 3 });
    expect(moveVideo(list, "fim", "up", today)).toEqual({});
  });

  it("corrige ordens repetidas", () => {
    const list = [video("a", 1), video("b", 1)];
    expect(moveVideo(list, "b", "up", today)).toEqual({ a: 2 });
  });
});

describe("parseVideos", () => {
  it("ignora registos incompletos e usa a chave como id", () => {
    const { id, ...record } = video("a", 1);
    expect(
      parseVideos({ a: record, b: { title: "x" }, c: null }).map((v) => v.id)
    ).toEqual(["a"]);
    expect(parseVideos(null)).toEqual([]);
  });
});
