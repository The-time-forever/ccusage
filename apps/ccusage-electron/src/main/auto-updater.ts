import { app, BrowserWindow } from 'electron';
import { autoUpdater, UpdateInfo, ProgressInfo } from 'electron-updater';
import { UpdateStatus } from '../shared/types';

export class AutoUpdaterManager {
  private currentStatus: UpdateStatus;
  private isDev: boolean;

  constructor() {
    this.isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
    this.currentStatus = {
      checking: false,
      downloading: false,
      downloadProgress: 0,
      available: false,
      currentVersion: app.getVersion(),
      downloaded: false
    };
    this.setupAutoUpdater();
  }

  private setupAutoUpdater(): void {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowDowngrade = false;
    autoUpdater.allowPrerelease = false;

    if (this.isDev) {
      autoUpdater.updateConfigPath = null;
    }

    autoUpdater.on('checking-for-update', () => {
      this.updateStatus({ checking: true, error: undefined });
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
      this.updateStatus({
        checking: false,
        available: true,
        latestVersion: info.version
      });
    });

    autoUpdater.on('update-not-available', () => {
      this.updateStatus({
        checking: false,
        available: false
      });
    });

    autoUpdater.on('download-progress', (progress: ProgressInfo) => {
      this.updateStatus({
        downloading: true,
        downloadProgress: progress.percent
      });
    });

    autoUpdater.on('update-downloaded', () => {
      this.updateStatus({
        downloading: false,
        downloadProgress: 100,
        downloaded: true
      });
    });

    autoUpdater.on('error', (err: Error) => {
      this.updateStatus({
        checking: false,
        downloading: false,
        error: err.message
      });
    });
  }

  private updateStatus(updates: Partial<UpdateStatus>): void {
    this.currentStatus = { ...this.currentStatus, ...updates };
    this.broadcastStatus();
  }

  private broadcastStatus(): void {
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      if (!win.isDestroyed()) {
        win.webContents.send('update:status', this.currentStatus);
      }
    }
  }

  public async checkForUpdates(manual: boolean = false): Promise<UpdateStatus> {
    if (this.isDev) {
      const devStatus: UpdateStatus = {
        ...this.currentStatus,
        checking: false,
        available: false,
        error: manual ? 'Update checking disabled in development mode' : undefined
      };
      this.currentStatus = devStatus;
      return devStatus;
    }

    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.updateStatus({ checking: false, error: message });
    }
    return this.currentStatus;
  }

  public async downloadUpdate(): Promise<UpdateStatus> {
    if (!this.currentStatus.available) {
      return this.currentStatus;
    }

    try {
      await autoUpdater.downloadUpdate();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.updateStatus({ downloading: false, error: message });
    }
    return this.currentStatus;
  }

  public installAndRestart(): void {
    if (this.currentStatus.downloaded) {
      autoUpdater.quitAndInstall(false, true);
    }
  }

  public getStatus(): UpdateStatus {
    return { ...this.currentStatus };
  }

  public setAutoCheck(enabled: boolean): void {
    if (enabled && !this.isDev) {
      autoUpdater.checkForUpdates().catch(() => {});
    }
  }
}
