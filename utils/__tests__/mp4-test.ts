import fs from "fs";
import path from "path";
import { ReadableFile, readMp4Metadata } from "../mp4";
import { validateVideo } from "../waitScreenVideo";

const load = (name: string) =>
  fs.readFileSync(path.join(__dirname, "fixtures", name));

const toFile = (data: Buffer, name = "video.mp4"): ReadableFile => ({
  name,
  size: data.length,
  slice: (start, end) => ({
    arrayBuffer: async () => new Uint8Array(data.subarray(start, end)).buffer,
  }),
});

const read = (name: string) => readMp4Metadata(toFile(load(name)));
const errorsOf = async (name: string) => validateVideo(await read(name)).errors;

beforeAll(() => {
  // O mp4box escreve os erros de leitura na consola.
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
});
afterAll(() => jest.restoreAllMocks());

it("lê um H.264 com Fast Start", async () => {
  const meta = await read("h264-faststart.mp4");
  expect(meta).toMatchObject({
    fastStart: true,
    fragmented: false,
    videoCodecs: [expect.stringMatching(/^avc1\./)],
    audioCodecs: [],
    avcProfile: 100,
    chromaFormat: 1,
    bitDepth: 8,
    width: 1080,
    height: 1920,
    rotated: false,
    hdr: false,
  });
  expect(meta.fps).toBeCloseTo(30);
  expect(meta.durationSeconds).toBeCloseTo(0.5);
  expect(meta.bitrate).toBeGreaterThan(0);
  expect(validateVideo(meta).errors).toEqual([]);
});

it("lê um H.264 sem Fast Start e com áudio AAC", async () => {
  const meta = await read("h264-aac.mp4");
  expect(meta.fastStart).toBe(false);
  expect(meta.audioCodecs).toEqual(["mp4a.40.2"]);
  expect(validateVideo(meta).errors).toEqual([]);
});

it.each([
  ["hevc.mp4", /HEVC/],
  ["av1.mp4", /AV1/],
  ["prores.mp4", /ProRes/],
  ["h264-10bit.mp4", /10 bits/],
  ["h264-444.mp4", /4:2:0/],
  ["h264-hlg.mp4", /HDR/],
  ["h264-rotated.mp4", /rotação/],
  ["h264-fragmented.mp4", /fragmentado/],
])("recusa %s só pelo motivo certo", async (name, message) => {
  const errors = await errorsOf(name);
  expect(errors).toHaveLength(1);
  expect(errors[0]).toMatch(message);
});

it.each(["truncated.mp4", "garbage.mp4"])("rejeita %s", async (name) => {
  await expect(read(name)).rejects.toThrow();
});

it("rejeita um vídeo cortado a meio dos dados, mesmo com Fast Start", async () => {
  const data = load("h264-faststart.mp4");
  await expect(
    readMp4Metadata(toFile(data.subarray(0, data.length - 100)))
  ).rejects.toThrow(/incompleta/);
});

it("salta os dados em vez de ler o ficheiro todo", async () => {
  // ftyp + caixa "free" de 50 MB + resto do ficheiro.
  const original = load("h264-aac.mp4");
  const ftyp = original.readUInt32BE(0);
  const padding = Buffer.alloc(50 * 1024 * 1024);
  padding.writeUInt32BE(padding.length, 0);
  padding.write("free", 4, "latin1");
  const file = toFile(
    Buffer.concat([original.subarray(0, ftyp), padding, original.subarray(ftyp)])
  );
  let bytesRead = 0;
  const counting: ReadableFile = {
    ...file,
    slice: (start, end) => {
      bytesRead += end - start;
      return file.slice(start, end);
    },
  };
  expect((await readMp4Metadata(counting)).width).toBe(1080);
  expect(bytesRead).toBeLessThan(1024 * 1024);
});
