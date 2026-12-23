// Types for doctor.mjs, which is plain JavaScript so that it runs on a Node too old for TypeScript.

export type Status = 'ok' | 'warn' | 'fail' | 'info';
export interface Result {
  status: Status;
  label: string;
  detail?: string;
  fix?: string[];
}
export interface Section {
  title: string;
  results: Result[];
}
export interface Probes {
  root: string;
  platform: string;
  env: Record<string, string | undefined>;
  nodeVersion: string;
  now: () => number;
  exists: (path: string) => boolean;
  read: (path: string) => string;
  mtime: (path: string) => number;
  run: (command: string, args?: string[], options?: { cwd?: string; timeoutMs?: number }) => Promise<{ code: number | null; out: string }>;
  fetchStatus: (url: string) => Promise<number | string>;
}

export const REPO_ROOT: string;
export function realProbes(): Probes;
export function versionParts(version: string): number[];
export function atLeast(version: string, minimum: number[]): boolean;
export function javaMajor(output: string): number | undefined;
export function setEnv(platform: string, name: string, value: string, options?: { persist?: boolean }): string;
export function installedBrowsers(probes: Probes): string[];
export function mcpVariant(probes: Probes, server: string): { variant: string; config: unknown };
export function playwrightMcp(probes: Probes): { pkg?: string; state?: string; browser: string };
export function tokenExpiry(state: unknown, nowMs: number): number | undefined;
export function checkNode(probes: Probes): Result;
export function checkRootInstall(probes: Probes): Result;
export function checkMcpServer(probes: Probes, server: string, title: string): Result;
export function checkCopilot(probes: Probes): Promise<Result>;
export function checkJava(probes: Probes): Promise<Result>;
export function checkMaven(probes: Probes): Promise<Result>;
export function checkUiInstall(probes: Probes): Result;
export function checkUiBrowser(probes: Probes, uiInstalled: boolean): Promise<Result>;
export function checkPlaywrightMcp(probes: Probes, offline: boolean): Promise<Result>;
export function checkSavedLogin(probes: Probes): Result;
export function checkToolshop(probes: Probes, offline: boolean): Promise<Result>;
export function runChecks(probes: Probes, options?: { offline?: boolean }): Promise<Section[]>;
export function report(sections: Section[]): { text: string; exitCode: number };
