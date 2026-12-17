// Declaração mínima: o pacote só publica tipos através de "exports", que o
// moduleResolution "node" deste projeto não lê.
declare module "mp4box" {
  export interface MP4Track {
    id: number;
    codec: string;
    timescale: number;
    duration: number;
    nb_samples: number;
    bitrate: number;
    video?: { width: number; height: number };
  }

  export interface MP4Info {
    isFragmented: boolean;
    tracks: MP4Track[];
  }

  export interface MP4SampleEntry {
    avcC?: { AVCProfileIndication: number; ext?: ArrayLike<number> };
    boxes?: {
      type: string;
      colour_type?: string;
      colour_primaries?: number;
      transfer_characteristics?: number;
    }[];
  }

  export interface MP4TrackBox {
    tkhd: { matrix: ArrayLike<number> };
    mdia: {
      hdlr: { handler: string };
      minf: { stbl: { stsd: { entries: MP4SampleEntry[] } } };
    };
  }

  export interface MP4File {
    onReady: ((info: MP4Info) => void) | null;
    onError: ((module: string, message: string) => void) | null;
    appendBuffer(data: ArrayBuffer & { fileStart: number }): number | undefined;
    getTrackById(id: number): MP4TrackBox | undefined;
  }

  export function createFile(): MP4File;
}
