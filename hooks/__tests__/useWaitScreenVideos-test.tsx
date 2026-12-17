import React from "react";
import renderer, { act } from "react-test-renderer";
import {
  VideoUpload,
  addVideo,
  deleteVideo,
  reorderVideo,
  setVideoActive,
  updateVideo,
  useWaitScreenVideos,
} from "../useWaitScreenVideos";

const NOW = 999;

// Base de dados e Storage simulados em memória. O prefixo "mock" é exigido
// pelo Jest para serem usados dentro de jest.mock.
const mockState = {
  records: {} as Record<string, any>,
  files: new Set<string>(),
  nextKey: 0,
  failSet: false,
  failTransaction: false,
  failDeleteFile: false,
  listener: null as null | { next: (s: any) => void; error: (e: any) => void },
  upload: null as null | {
    path: string;
    metadata: any;
    progress: (s: any) => void;
    error: (e: any) => void;
    complete: () => void;
  },
  log: [] as string[],
};

jest.mock("../../firebaseConfig", () => ({ db: {}, storage: {} }));

jest.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => path,
  push: () => ({ key: `key${++mockState.nextKey}` }),
  serverTimestamp: () => 999,
  get: async () => ({ val: () => mockState.records }),
  set: async (path: string, value: any) => {
    if (mockState.failSet) throw new Error("set");
    mockState.log.push("set");
    mockState.records[path.split("/")[2]] = value;
  },
  remove: async (path: string) => {
    mockState.log.push("remove");
    delete mockState.records[path.split("/")[2]];
  },
  runTransaction: async (path: string, change: (value: any) => any) => {
    if (mockState.failTransaction) throw new Error("transaction");
    const id = path.split("/")[2];
    if (id) {
      const next = change(mockState.records[id] ?? null);
      if (next) mockState.records[id] = next;
    } else {
      mockState.records = change(mockState.records);
    }
    mockState.log.push("transaction");
    return { committed: true };
  },
  onValue: (_path: string, next: any, error: any) => {
    mockState.listener = { next, error };
    return () => {
      mockState.listener = null;
    };
  },
}));

jest.mock("firebase/storage", () => ({
  ref: (_storage: unknown, path: string) => path,
  getDownloadURL: async (path: string) => `https://files/${path}`,
  deleteObject: async (path: string) => {
    mockState.log.push(`delete ${path}`);
    if (mockState.failDeleteFile) throw new Error("delete");
    mockState.files.delete(path);
  },
  uploadBytesResumable: (path: string, _file: unknown, metadata: any) => ({
    on: (_event: string, progress: any, error: any, complete: any) => {
      mockState.upload = {
        path,
        metadata,
        progress,
        error,
        complete: () => {
          mockState.files.add(path);
          mockState.log.push("uploaded");
          complete();
        },
      };
    },
    cancel: () => mockState.upload?.error({ code: "storage/canceled" }),
  }),
}));

const details = {
  title: "Natal",
  startDate: "2026-12-15",
  endDate: "2026-12-26",
};

const record = (order: number, extra: object = {}) => ({
  ...details,
  storagePath: `wait_screen/old${order}.mp4`,
  order,
  active: true,
  sizeBytes: 1,
  durationMs: 1,
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});

const makeUpload = () => {
  const controller = new AbortController();
  const onProgress = jest.fn();
  const upload: VideoUpload = {
    file: { size: 5000 } as File,
    durationMs: 8384,
    onProgress,
    signal: controller.signal,
  };
  return { controller, onProgress, upload };
};

beforeEach(() => {
  Object.assign(mockState, {
    records: {},
    files: new Set(),
    nextKey: 0,
    failSet: false,
    failTransaction: false,
    failDeleteFile: false,
    listener: null,
    upload: null,
    log: [],
  });
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("addVideo", () => {
  it("carrega o ficheiro e só depois cria o registo, em último lugar", async () => {
    mockState.records = { a: record(4) };
    const { upload, onProgress } = makeUpload();
    const result = addVideo(details, upload);

    mockState.upload!.progress({ bytesTransferred: 50, totalBytes: 100 });
    expect(onProgress).toHaveBeenCalledWith(50);
    expect(Object.keys(mockState.records)).toEqual(["a"]);

    mockState.upload!.complete();
    expect(await result).toEqual({ status: "ok" });
    expect(mockState.upload!.metadata).toEqual({ contentType: "video/mp4" });
    expect(mockState.records.key1).toEqual({
      ...details,
      storagePath: "wait_screen/key1.mp4",
      order: 5,
      active: true,
      sizeBytes: 5000,
      durationMs: 8384,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(mockState.log).toEqual(["uploaded", "set"]);
  });

  it("não cria registo se for cancelado", async () => {
    const { upload, controller } = makeUpload();
    const result = addVideo(details, upload);
    controller.abort();
    expect(await result).toEqual({ status: "cancelled" });
    expect(mockState.records).toEqual({});
  });

  it("apaga o ficheiro se o cancelamento chegar com o upload concluído", async () => {
    const { upload, controller } = makeUpload();
    const result = addVideo(details, upload);
    mockState.upload!.complete();
    controller.abort();
    expect((await result).status).toBe("cancelled");
    expect(mockState.records).toEqual({});
    expect(mockState.files.size).toBe(0);
  });

  it("não cria registo se o upload falhar", async () => {
    const { upload } = makeUpload();
    const result = addVideo(details, upload);
    mockState.upload!.error({ code: "storage/unauthorized" });
    expect(await result).toEqual({ status: "error" });
    expect(mockState.records).toEqual({});
  });

  it("apaga o ficheiro se o registo falhar", async () => {
    mockState.failSet = true;
    const { upload } = makeUpload();
    const result = addVideo(details, upload);
    mockState.upload!.complete();
    expect((await result).status).toBe("error");
    expect(mockState.files.size).toBe(0);
  });
});

describe("updateVideo", () => {
  beforeEach(() => {
    mockState.records = { a: record(1, { active: false }) };
    mockState.files.add("wait_screen/old1.mp4");
  });

  it("edita os dados sem mudar o ficheiro", async () => {
    await updateVideo("a", { ...details, endDate: "2026-12-31" });
    expect(mockState.records.a).toEqual(
      record(1, { active: false, endDate: "2026-12-31", updatedAt: NOW })
    );
  });

  it("substitui o ficheiro por um caminho novo e apaga o antigo no fim", async () => {
    const { upload } = makeUpload();
    const result = updateVideo("a", details, upload);
    mockState.upload!.complete();
    expect((await result).status).toBe("ok");
    expect(mockState.records.a).toEqual(
      record(1, {
        active: false,
        storagePath: "wait_screen/key1.mp4",
        sizeBytes: 5000,
        durationMs: 8384,
        updatedAt: NOW,
      })
    );
    expect([...mockState.files]).toEqual(["wait_screen/key1.mp4"]);
    expect(mockState.log).toEqual([
      "uploaded",
      "transaction",
      "delete wait_screen/old1.mp4",
    ]);
  });

  it("mantém o ficheiro antigo se o upload ou o registo falhar", async () => {
    const first = makeUpload();
    const failedUpload = updateVideo("a", details, first.upload);
    mockState.upload!.error(new Error("rede"));
    expect((await failedUpload).status).toBe("error");

    mockState.failTransaction = true;
    const second = makeUpload();
    const failedRecord = updateVideo("a", details, second.upload);
    mockState.upload!.complete();
    expect((await failedRecord).status).toBe("error");

    expect(mockState.records.a.storagePath).toBe("wait_screen/old1.mp4");
    expect([...mockState.files]).toEqual(["wait_screen/old1.mp4"]);
  });

  it("não recria um vídeo apagado noutra sessão", async () => {
    mockState.records = {};
    expect((await updateVideo("a", details)).status).toBe("error");
    expect(await setVideoActive("a", true)).toBe(false);
    expect(mockState.records).toEqual({});
  });
});

it("setVideoActive só altera o estado", async () => {
  mockState.records = { a: record(1) };
  expect(await setVideoActive("a", false)).toBe(true);
  expect(mockState.records.a).toEqual(
    record(1, { active: false, updatedAt: NOW })
  );
});

describe("deleteVideo", () => {
  it("remove o registo antes do ficheiro", async () => {
    mockState.records = { a: record(1) };
    expect(await deleteVideo({ id: "a", ...record(1) })).toEqual({
      status: "ok",
      orphanPath: undefined,
    });
    expect(mockState.log).toEqual(["remove", "delete wait_screen/old1.mp4"]);
  });

  it("indica o ficheiro que ficou por apagar", async () => {
    mockState.records = { a: record(1) };
    mockState.failDeleteFile = true;
    expect(await deleteVideo({ id: "a", ...record(1) })).toEqual({
      status: "ok",
      orphanPath: "wait_screen/old1.mp4",
    });
    expect(mockState.records).toEqual({});
  });
});

describe("reorderVideo", () => {
  it("só altera os registos que mudam de posição", async () => {
    mockState.records = { a: record(1), b: record(2), c: record(3) };
    expect(await reorderVideo("b", "up", "2026-12-20")).toBe(true);
    expect(mockState.records.b).toMatchObject({ order: 1, updatedAt: NOW });
    expect(mockState.records.a).toMatchObject({ order: 2, updatedAt: NOW });
    expect(mockState.records.c).toEqual(record(3));
  });

  it("não recria um vídeo apagado noutra sessão", async () => {
    mockState.records = { a: record(1) };
    await reorderVideo("b", "up", "2026-12-20");
    expect(mockState.records).toEqual({ a: record(1) });
  });

  it("indica a falha", async () => {
    mockState.failTransaction = true;
    expect(await reorderVideo("a", "up", "2026-12-20")).toBe(false);
  });
});

describe("useWaitScreenVideos", () => {
  let state: ReturnType<typeof useWaitScreenVideos>;
  const Probe = () => {
    state = useWaitScreenVideos();
    return null;
  };

  it("acompanha as alterações, ordena e ignora registos incompletos", () => {
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<Probe />);
    });
    expect(state.loading).toBe(true);

    const send = (data: any) =>
      act(() => mockState.listener!.next({ val: () => data }));
    send({ b: record(2), a: record(1), x: { title: "incompleto" } });
    expect(state.loading).toBe(false);
    expect(state.videos.map((v) => v.id)).toEqual(["a", "b"]);

    send(null);
    expect(state.videos).toEqual([]);

    act(() => tree.unmount());
    expect(mockState.listener).toBeNull();
  });

  it("expõe o erro de leitura", () => {
    act(() => {
      renderer.create(<Probe />);
    });
    act(() => mockState.listener!.error(new Error("PERMISSION_DENIED")));
    expect(state.loading).toBe(false);
    expect(state.error).toBe("Erro ao carregar vídeos.");
  });
});
