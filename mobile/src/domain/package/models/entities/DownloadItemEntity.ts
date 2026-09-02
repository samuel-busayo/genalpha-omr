// ============================================================
// DownloadItemEntity — Domain Entity representing an active or queued download task
// ============================================================

export type DownloadStatus =
  | 'waiting'
  | 'preparing'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'extracting'
  | 'importing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'corrupted';

export interface DownloadItemProps {
  id: string;
  packageId: string;
  packageTitle: string;
  url: string;
  status: DownloadStatus;
  bytesDownloaded: number;
  totalBytes: number;
  speedBps: number;
  etaSeconds: number;
  priority: number;
  createdAt: number;
  updatedAt: number;
  errorMessage?: string;
}

export class DownloadItemEntity {
  public readonly id: string;
  public readonly packageId: string;
  public packageTitle: string;
  public url: string;
  public status: DownloadStatus;
  public bytesDownloaded: number;
  public totalBytes: number;
  public speedBps: number;
  public etaSeconds: number;
  public priority: number;
  public createdAt: number;
  public updatedAt: number;
  public errorMessage?: string;

  constructor(props: DownloadItemProps) {
    this.id = props.id;
    this.packageId = props.packageId;
    this.packageTitle = props.packageTitle;
    this.url = props.url;
    this.status = props.status;
    this.bytesDownloaded = props.bytesDownloaded;
    this.totalBytes = props.totalBytes;
    this.speedBps = props.speedBps;
    this.etaSeconds = props.etaSeconds;
    this.priority = props.priority;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
    this.errorMessage = props.errorMessage;
  }

  get progressPercentage(): number {
    if (this.totalBytes === 0) return 0;
    return Math.min(100, Math.round((this.bytesDownloaded / this.totalBytes) * 100));
  }

  pause(): void {
    if (this.status === 'downloading' || this.status === 'waiting') {
      this.status = 'paused';
      this.speedBps = 0;
      this.updatedAt = Date.now();
    }
  }

  resume(): void {
    if (this.status === 'paused' || this.status === 'failed') {
      this.status = 'downloading';
      this.updatedAt = Date.now();
    }
  }

  cancel(): void {
    this.status = 'cancelled';
    this.speedBps = 0;
    this.updatedAt = Date.now();
  }

  markCorrupted(message: string): void {
    this.status = 'corrupted';
    this.errorMessage = message;
    this.speedBps = 0;
    this.updatedAt = Date.now();
  }

  updateProgress(bytesDownloaded: number, totalBytes: number, speedBps: number): void {
    this.bytesDownloaded = bytesDownloaded;
    this.totalBytes = totalBytes;
    this.speedBps = speedBps;
    const remainingBytes = Math.max(0, totalBytes - bytesDownloaded);
    this.etaSeconds = speedBps > 0 ? Math.ceil(remainingBytes / speedBps) : 0;
    this.updatedAt = Date.now();
  }
}
