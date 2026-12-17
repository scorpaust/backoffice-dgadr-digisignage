export interface EntityBase {
  id: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Employee extends EntityBase {
  name: string;
  startYear: string;
  startDate: string;
  endDate?: string;
  department?: string;
}

export interface NewsItem extends EntityBase {
  title: string;
}

export interface ImageItem extends EntityBase {
  name: string;
  url: string;
  path: string;
  size: number;
  type: string;
  link?: string; // Link personalizado para destaques da biblioteca
}

export interface Newsletter extends EntityBase {
  name: string;
  displayName: string;
  color: string;
  issues?: { [key: string]: NewsletterIssue };
}

export interface NewsletterIssue extends EntityBase {
  title: string;
  description: string;
  publishedAt: string;
  url: string;
  coverImagePath: string;
}

export interface EventItem extends EntityBase {
  title: string;
  startDate: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  summary: string;
  imagePath?: string;
  eventUrl?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
}

// Vídeo do wait screen do totem. Não estende EntityBase porque o totem espera
// createdAt/updatedAt em milissegundos.
export interface WaitScreenVideo {
  id: string;
  title: string;
  storagePath: string;
  startDate: string; // AAAA-MM-DD, hora de Lisboa
  endDate: string; // AAAA-MM-DD, último dia incluído
  order: number;
  active: boolean;
  sizeBytes: number;
  durationMs: number;
  createdAt: number;
  updatedAt: number;
}
