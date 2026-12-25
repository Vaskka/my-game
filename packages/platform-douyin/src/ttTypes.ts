import type { CanvasLike } from '@my-game/core';

export interface TtTouchPoint {
  readonly identifier: number;
  readonly clientX: number;
  readonly clientY: number;
}

export interface TtTouchEvent {
  readonly touches: readonly TtTouchPoint[];
  readonly changedTouches: readonly TtTouchPoint[];
  readonly timeStamp: number;
}

export interface TtSafeArea {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly width: number;
  readonly height: number;
}

export interface TtSystemInfo {
  readonly windowWidth: number;
  readonly windowHeight: number;
  readonly pixelRatio: number;
  readonly statusBarHeight?: number;
  readonly safeArea?: TtSafeArea;
}

export interface TtMenuButtonRect {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly width: number;
  readonly height: number;
}

export interface TtRewardedVideoAd {
  load(): Promise<void>;
  show(): Promise<void>;
  onClose(cb: (res?: { readonly isEnded?: boolean }) => void): void;
  offClose?(cb: (res?: { readonly isEnded?: boolean }) => void): void;
  onError(cb: (err: { readonly errCode?: number; readonly errMsg?: string }) => void): void;
  offError?(cb: (err: { readonly errCode?: number; readonly errMsg?: string }) => void): void;
}

export interface TtAudioParamLike {
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
}

export interface TtAudioNodeLike {
  connect(dest: TtAudioNodeLike): void;
}

export interface TtOscillatorNodeLike extends TtAudioNodeLike {
  type: 'sine' | 'square' | 'sawtooth' | 'triangle';
  readonly frequency: TtAudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface TtGainNodeLike extends TtAudioNodeLike {
  readonly gain: TtAudioParamLike;
}

export interface TtBiquadFilterNodeLike extends TtAudioNodeLike {
  type: 'lowpass' | 'highpass' | 'bandpass';
  readonly frequency: TtAudioParamLike;
}

export interface TtWebAudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: TtAudioNodeLike;
  resume(): Promise<void>;
  suspend?(): Promise<void>;
  createOscillator(): TtOscillatorNodeLike;
  createGain(): TtGainNodeLike;
  createBiquadFilter?(): TtBiquadFilterNodeLike;
}

export interface TtCanvas extends CanvasLike {
  toTempFilePathSync?(opts: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly destWidth: number;
    readonly destHeight: number;
    readonly fileType?: 'png' | 'jpg';
  }): string;
}

export interface TtGlobalApi {
  createCanvas(): TtCanvas;
  getSystemInfoSync(): TtSystemInfo;
  getMenuButtonBoundingClientRect?(): TtMenuButtonRect;
  getCustomButtonBoundingClientRect?(): {
    readonly leftIcon?: TtMenuButtonRect;
    readonly capsule?: TtMenuButtonRect;
  };
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, data: string): void;
  onTouchStart(cb: (e: TtTouchEvent) => void): void;
  offTouchStart?(cb: (e: TtTouchEvent) => void): void;
  onTouchMove(cb: (e: TtTouchEvent) => void): void;
  offTouchMove?(cb: (e: TtTouchEvent) => void): void;
  onTouchEnd(cb: (e: TtTouchEvent) => void): void;
  offTouchEnd?(cb: (e: TtTouchEvent) => void): void;
  onTouchCancel(cb: (e: TtTouchEvent) => void): void;
  offTouchCancel?(cb: (e: TtTouchEvent) => void): void;
  onWindowResize?(cb: (res: { readonly windowWidth: number; readonly windowHeight: number }) => void): void;
  offWindowResize?(cb: (res: { readonly windowWidth: number; readonly windowHeight: number }) => void): void;
  onShow?(cb: () => void): void;
  onHide?(cb: () => void): void;
  createWebAudioContext?(): TtWebAudioContextLike;
  createRewardedVideoAd?(opts: { readonly adUnitId: string }): TtRewardedVideoAd;
  showShareMenu?(opts?: { readonly withShareTicket?: boolean }): void;
  onShareAppMessage?(cb: () => { readonly title: string; readonly imageUrl?: string; readonly query?: string }): void;
  shareAppMessage?(opts: { readonly title: string; readonly imageUrl?: string; readonly query?: string }): void;
  getEnvInfoSync?(): {
    readonly microapp?: { readonly envType?: 'development' | 'preview' | 'production' };
  };
}

declare global {
  const tt: TtGlobalApi | undefined;
  function requestAnimationFrame(callback: (timestampMs: number) => void): number;
  function cancelAnimationFrame(handle: number): void;
  function setInterval(callback: () => void, ms: number): number;
  function clearInterval(handle: number): void;
  function setTimeout(callback: () => void, ms: number): number;
  function clearTimeout(handle: number): void;
}
