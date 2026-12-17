import React from "react";
import { Platform } from "react-native";
import renderer, { act, ReactTestRenderer } from "react-test-renderer";
import { WaitScreenVideo } from "../../constants/Types";
import * as data from "../../hooks/useWaitScreenVideos";
import { readMp4Metadata } from "../../utils/mp4";
import { VideoMetadata } from "../../utils/waitScreenVideo";
import niceAlert from "../ui/Alert";
import WaitScreenVideoManager from "../WaitScreenVideoManager";

jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("../../hooks/useWaitScreenVideos", () => ({
  addVideo: jest.fn(),
  deleteVideo: jest.fn(),
  getVideoUrl: jest.fn(),
  reorderVideo: jest.fn(),
  setVideoActive: jest.fn(),
  updateVideo: jest.fn(),
  useWaitScreenVideos: jest.fn(),
}));
jest.mock("../../utils/mp4");
jest.mock("../ui/Alert", () => ({ __esModule: true, default: jest.fn() }));

const mocked = jest.mocked(data);
const mockedRead = jest.mocked(readMp4Metadata);
const mockedAlert = jest.mocked(niceAlert);

const goodMeta: VideoMetadata = {
  fileName: "natal.mp4",
  sizeBytes: 12 * 1024 * 1024,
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

const video = (
  id: string,
  order: number,
  extra: Partial<WaitScreenVideo> = {}
): WaitScreenVideo => ({
  id,
  title: id,
  storagePath: `wait_screen/${id}.mp4`,
  startDate: "2026-12-01",
  endDate: "2026-12-31",
  order,
  active: true,
  sizeBytes: 1024 * 1024,
  durationMs: 8000,
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});

const originalOS = Platform.OS;
const originalDocument = (global as any).document;
let tree: ReactTestRenderer;
let onFeedback: jest.Mock;
let fileInput: any;

const render = (
  videos: WaitScreenVideo[],
  state: { loading?: boolean; error?: string | null } = {}
) => {
  mocked.useWaitScreenVideos.mockReturnValue({
    videos,
    loading: false,
    error: null,
    ...state,
  });
  act(() => {
    tree = renderer.create(
      <WaitScreenVideoManager compact={false} onFeedback={onFeedback} />
    );
  });
};

const text = () => {
  const collect = (node: any): string =>
    node === null
      ? ""
      : typeof node === "string"
      ? node
      : Array.isArray(node)
      ? node.map(collect).join("\n")
      : collect(node.children);
  return collect(tree.toJSON());
};

const button = (label: string) =>
  tree.root.find(
    (node) =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === "function"
  );
const press = (label: string) =>
  act(async () => {
    await button(label).props.onPress();
  });

const fillForm = (title: string, startDate: string, endDate: string) =>
  act(() => {
    tree.root
      .find(
        (node) =>
          node.props.accessibilityLabel === "Título" &&
          typeof node.props.onChangeText === "function"
      )
      .props.onChangeText(title);
    const setDate = (label: string, value: string) =>
      tree.root
        .findByProps({ "aria-label": label })
        .props.onChange({ target: { value } });
    setDate("Data de início", startDate);
    setDate("Data de fim", endDate);
  });

const chooseFile = async (meta: VideoMetadata | Error) => {
  if (meta instanceof Error) mockedRead.mockRejectedValueOnce(meta);
  else mockedRead.mockResolvedValueOnce(meta);
  await press("Escolher ficheiro");
  fileInput.files = [{ name: "natal.mp4", size: 1 }];
  await act(async () => fileInput.onchange());
};

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-17T12:00:00Z") });
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  Platform.OS = "web" as typeof Platform.OS;
  fileInput = { click: () => {} };
  (global as any).document = {
    createElement: () => fileInput,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  onFeedback = jest.fn();
});

afterEach(() => {
  act(() => tree.unmount());
  Platform.OS = originalOS;
  (global as any).document = originalDocument;
  jest.useRealTimers();
});

describe("lista", () => {
  it("mostra carregamento, erro e lista vazia", () => {
    render([], { loading: true });
    expect(text()).toContain("A carregar vídeos...");
    act(() => tree.unmount());

    render([], { error: "Erro ao carregar vídeos." });
    expect(text()).toContain("Erro ao carregar vídeos.");
    expect(text()).not.toContain("Ainda não existem vídeos.");
    act(() => tree.unmount());

    render([]);
    expect(text()).toContain("Ainda não existem vídeos.");
  });

  it("mostra a sequência de hoje, os estados e os terminados à parte", () => {
    render([
      video("A", 1),
      video("B", 2, { startDate: "2026-12-18" }),
      video("C", 3, { active: false }),
      video("D", 4),
      video("E", 5, { endDate: "2026-12-16" }),
    ]);
    const content = text();
    expect(content).toContain("1. A  →  2. D");
    ["Em exibição", "Agendado", "Inativo", "Terminado"].forEach((status) =>
      expect(content).toContain(status)
    );
    expect(content.indexOf("Terminados")).toBeGreaterThan(
      content.lastIndexOf("\nD\n")
    );
    expect(
      tree.root.findAllByProps({ accessibilityLabel: 'Mover "E" para cima' })
    ).toHaveLength(0);
  });

  it("indica quando não há vídeos para hoje e acompanha a mudança de dia", () => {
    render([video("A", 1, { startDate: "2026-12-18" })]);
    expect(text()).toContain("Não há vídeos para hoje.");
    act(() => {
      jest.advanceTimersByTime(12 * 60 * 60 * 1000 + 60_000);
    });
    expect(text()).toContain("1. A");
  });
});

describe("ações", () => {
  it("reordena e desativa os botões nos extremos", async () => {
    render([video("A", 1), video("B", 2)]);
    expect(button('Mover "A" para cima').props.disabled).toBe(true);
    expect(button('Mover "B" para baixo').props.disabled).toBe(true);

    mocked.reorderVideo.mockResolvedValueOnce(true);
    await press('Mover "B" para cima');
    expect(mocked.reorderVideo).toHaveBeenCalledWith("B", "up", "2026-12-17");

    mocked.reorderVideo.mockResolvedValueOnce(false);
    await press('Mover "B" para cima');
    expect(onFeedback).toHaveBeenCalledWith("error", expect.any(String));
  });

  it("ativa e desativa", async () => {
    render([video("A", 1)]);
    mocked.setVideoActive.mockResolvedValueOnce(true);
    await press('Desativar "A"');
    expect(mocked.setVideoActive).toHaveBeenCalledWith("A", false);
  });

  it("só apaga depois de confirmar", async () => {
    const item = video("A", 1);
    render([item]);
    await press('Apagar "A"');
    expect(mocked.deleteVideo).not.toHaveBeenCalled();

    const options = mockedAlert.mock.calls[0][2]!;
    expect(options.find((o) => o.style === "cancel")!.onPress).toBeUndefined();

    mocked.deleteVideo.mockResolvedValueOnce({
      status: "ok",
      orphanPath: item.storagePath,
    });
    await act(async () => {
      await options.find((o) => o.style === "destructive")!.onPress!();
    });
    expect(mocked.deleteVideo).toHaveBeenCalledWith(item);
    expect(onFeedback).toHaveBeenCalledWith(
      "error",
      expect.stringContaining(item.storagePath)
    );
  });

  it("só carrega o vídeo quando se pede a pré-visualização, sem som", async () => {
    render([video("A", 1)]);
    expect(mocked.getVideoUrl).not.toHaveBeenCalled();
    mocked.getVideoUrl.mockResolvedValueOnce("https://files/a.mp4");
    await press('Pré-visualizar "A"');
    expect(tree.root.findByType("video" as any).props).toMatchObject({
      src: "https://files/a.mp4",
      muted: true,
    });
  });
});

describe("formulário", () => {
  it("mostra as orientações de formato", async () => {
    render([]);
    await press("Novo Vídeo");
    expect(text()).toContain(
      "Vídeo MP4 (H.264), vertical 1080×1920, 30 fps, até 60 segundos e 100 MB. O totem reproduz sem som: a mensagem deve perceber-se só pela imagem."
    );
    expect(text()).toContain("Fast Start");
  });

  it("indica os campos em falta e não grava", async () => {
    render([]);
    await press("Novo Vídeo");
    await press("Guardar");
    ["título", "data de início", "data de fim", "ficheiro de vídeo"].forEach(
      (field) => expect(text()).toMatch(new RegExp(`(Indique|Escolha) .*${field}`))
    );
    expect(mocked.addVideo).not.toHaveBeenCalled();
  });

  it("não grava um ficheiro recusado nem um que não se consegue ler", async () => {
    render([]);
    await press("Novo Vídeo");
    fillForm("Natal", "2026-12-25", "2026-12-25");

    await chooseFile({ ...goodMeta, videoCodecs: ["hvc1.1"] });
    expect(text()).toContain("HEVC");
    await press("Guardar");

    await chooseFile(new Error("lixo"));
    expect(text()).toContain("Não foi possível analisar o ficheiro.");
    await press("Guardar");

    expect(mocked.addVideo).not.toHaveBeenCalled();
  });

  it("grava apesar de um aviso, com progresso e cancelamento", async () => {
    render([]);
    await press("Novo Vídeo");
    fillForm("  Natal ", "2026-12-25", "2026-12-25");
    await chooseFile({ ...goodMeta, fastStart: false });
    expect(text()).toContain("Aviso:");

    let finish: (result: data.VideoResult) => void = () => {};
    mocked.addVideo.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    await act(async () => {
      button("Guardar").props.onPress();
    });
    const [details, upload] = mocked.addVideo.mock.calls[0];
    expect(details).toEqual({
      title: "Natal",
      startDate: "2026-12-25",
      endDate: "2026-12-25",
    });
    expect(upload.durationMs).toBe(15000);

    act(() => upload.onProgress(42));
    expect(text()).toContain("A carregar: 42%");
    expect(button("Guardar").props.disabled).toBe(true);

    await press("Cancelar upload");
    expect(upload.signal.aborted).toBe(true);
    await act(async () => finish({ status: "cancelled" }));
    expect(text()).toContain("Upload cancelado.");

    // Os dados mantêm-se, por isso basta voltar a guardar.
    mocked.addVideo.mockResolvedValueOnce({ status: "ok" });
    await press("Guardar");
    expect(mocked.addVideo.mock.calls[1][0].title).toBe("Natal");
    expect(onFeedback).toHaveBeenCalledWith("success", "Vídeo adicionado.");
  });

  it("edita as datas sem novo ficheiro e recusa datas invertidas", async () => {
    render([video("A", 1)]);
    await press('Editar "A"');
    fillForm("A", "2026-12-20", "2026-12-19");
    await press("Guardar");
    expect(text()).toContain("não pode ser anterior");
    expect(mocked.updateVideo).not.toHaveBeenCalled();

    fillForm("A", "2026-12-20", "2026-12-21");
    mocked.updateVideo.mockResolvedValueOnce({ status: "ok" });
    await press("Guardar");
    expect(mocked.updateVideo).toHaveBeenCalledWith(
      "A",
      { title: "A", startDate: "2026-12-20", endDate: "2026-12-21" },
      undefined
    );
  });
});
