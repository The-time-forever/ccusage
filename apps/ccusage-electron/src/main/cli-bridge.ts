import { execFile, spawn } from 'child_process';
import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { CliExecutionResult, ReportOptions } from '../shared/types';

export class CliBridge {
  private binaryPath: string;
  private isDev: boolean;

  constructor() {
    this.isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
    this.binaryPath = this.resolveBinaryPath();
  }

  private resolveBinaryPath(): string {
    const platform = os.platform();
    const arch = os.arch();
    const ext = platform === 'win32' ? '.exe' : '';

    let platformSuffix: string;
    if (platform === 'win32') {
      platformSuffix = arch === 'arm64' ? 'win32-arm64' : 'win32-x64';
    } else if (platform === 'darwin') {
      platformSuffix = arch === 'arm64' ? 'darwin-arm64' : 'darwin-x64';
    } else {
      platformSuffix = arch === 'arm64' ? 'linux-arm64' : 'linux-x64';
    }

    const binaryName = `ccusage${ext}`;

    if (this.isDev) {
      const devPaths = [
        path.resolve(__dirname, '../../../../packages', `ccusage-${platformSuffix}`, binaryName),
        path.resolve(__dirname, '../../../../rust/target/release', binaryName),
        path.resolve(__dirname, '../../../../rust/target/debug', binaryName),
      ];
      for (const p of devPaths) {
        if (fs.existsSync(p)) return p;
      }
      return binaryName;
    } else {
      const packagedPath = path.join(process.resourcesPath, 'binaries', `ccusage-${platformSuffix}`, 'bin', binaryName);
      if (fs.existsSync(packagedPath)) return packagedPath;
      return binaryName;
    }
  }

  public setCustomBinaryPath(customPath: string): void {
    if (fs.existsSync(customPath)) {
      this.binaryPath = customPath;
    }
  }

  public getBinaryPath(): string {
    return this.binaryPath;
  }

  public async execute(args: string[]): Promise<CliExecutionResult> {
    const startTime = Date.now();
    return new Promise((resolve) => {
      execFile(
        this.binaryPath,
        args,
        {
          maxBuffer: 100 * 1024 * 1024,
          env: { ...process.env },
          windowsHide: true
        },
        (error, stdout, stderr) => {
          const durationMs = Date.now() - startTime;
          resolve({
            success: !error,
            stdout: stdout.toString(),
            stderr: stderr.toString(),
            exitCode: typeof error?.code === 'number' ? error.code : error ? 1 : 0,
            durationMs
          });
        }
      );
    });
  }

  public executeStream(
    args: string[],
    onStdout?: (chunk: string) => void,
    onStderr?: (chunk: string) => void
  ): Promise<CliExecutionResult> {
    const startTime = Date.now();
    return new Promise((resolve, reject) => {
      try {
        const child = spawn(this.binaryPath, args, {
          env: { ...process.env },
          windowsHide: true
        });

        let stdout = '';
        let stderr = '';

        child.stdout?.on('data', (chunk) => {
          const str = chunk.toString();
          stdout += str;
          onStdout?.(str);
        });

        child.stderr?.on('data', (chunk) => {
          const str = chunk.toString();
          stderr += str;
          onStderr?.(str);
        });

        child.on('error', (err) => {
          reject(err);
        });

        child.on('close', (exitCode) => {
          const durationMs = Date.now() - startTime;
          resolve({
            success: exitCode === 0,
            stdout,
            stderr,
            exitCode: exitCode ?? 0,
            durationMs
          });
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  public async generateReport(options: ReportOptions): Promise<CliExecutionResult> {
    const args: string[] = [];

    if (options.agent) {
      args.push(options.agent);
    }
    if (options.period) {
      args.push(options.period);
    }
    if (options.since) {
      args.push('--since', options.since);
    }
    if (options.until) {
      args.push('--until', options.until);
    }
    if (options.project) {
      args.push('--project', options.project);
    }
    if (options.json) {
      args.push('--json');
    }

    return this.execute(args);
  }

  public async getVersion(): Promise<string> {
    const result = await this.execute(['--version']);
    if (result.success) {
      return result.stdout.trim();
    }
    return 'unknown';
  }

  public async getHelp(): Promise<string> {
    const result = await this.execute(['--help']);
    return result.stdout;
  }
}
