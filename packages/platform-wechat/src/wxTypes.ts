import type { CanvasLike } from '@my-game/core';

export interface WxTouch {
  readonly identifier: number;
  readonly clientX: number;
  readonly clientY: number;
}

export interface WxTouchEvent {
  readonly touches: readonly WxTouch[];
  readonly changedTouches: readonly WxTouch[];
  readonly timeStamp: number;
}

export interface WxSafeArea {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface WxWindowInfo {
  readonly windowWidth: number;
  readonly windowHeight: number;
  readonly pixelRatio: number;
  readonly safeArea?: WxSafeArea;
  readonly statusBarHeight?: number;
}

export interface WxCanvas extends CanvasLike {
  toTempFilePathSync?(opts: {
    readonly x?: number;
    readonly y?: number;
    readonly width?: number;
    readonly height?: number;
    readonly destWidth?: number;
    readonly destHeight?: number;
    readonly fileType?: 'jpg' | 'png';
    readonly quality?: number;
  }): string;
}

export interface WxRewardedVideoAd {
  load(): Promise<void>;
  show(): Promise<void>;
  onLoad?(cb: () => void): void;
  offLoad?(cb: () => void): void;
  onError(cb: (err: { readonly errCode?: number; readonly errMsg?: string }) => void): void;
  offError?(cb: (err: { readonly errCode?: number; readonly errMsg?: string }) => void): void;
  onClose(cb: (res?: { readonly isEnded?: boolean }) => void): void;
  offClose?(cb: (res?: { readonly isEnded?: boolean }) => void): void;
}

export interface WxAudioParamLike {
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
}

export interface WxAudioNodeLike {
  connect(dest: WxAudioNodeLike): void;
}

export interface WxOscillatorNodeLike extends WxAudioNodeLike {
  type: 'sine' | 'square' | 'sawtooth' | 'triangle';
  readonly frequency: WxAudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface WxGainNodeLike extends WxAudioNodeLike {
  readonly gain: WxAudioParamLike;
}

export interface WxBiquadFilterNodeLike extends WxAudioNodeLike {
  type: 'lowpass' | 'highpass' | 'bandpass';
  readonly frequency: WxAudioParamLike;
}

export interface WxWebAudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: WxAudioNodeLike;
  resume(): Promise<void>;
  suspend?(): Promise<void>;
  createOscillator(): WxOscillatorNodeLike;
  createGain(): WxGainNodeLike;
  createBiquadFilter(): WxBiquadFilterNodeLike;
}

export interface WxMenuButtonRect {
  readonly width: number;
  readonly height: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface WxGlobal {
  createCanvas(): WxCanvas;
  getWindowInfo?(): WxWindowInfo;
  getSystemInfoSync(): WxWindowInfo;
  getMenuButtonBoundingClientRect?(): WxMenuButtonRect;
  getAccountInfoSync?(): { readonly miniProgram?: { readonly envVersion?: 'develop' | 'trial' | 'release' } };
  onTouchStart(cb: (e: WxTouchEvent) => void): void;
  offTouchStart?(cb: (e: WxTouchEvent) => void): void;
  onTouchMove(cb: (e: WxTouchEvent) => void): void;
  offTouchMove?(cb: (e: WxTouchEvent) => void): void;
  onTouchEnd(cb: (e: WxTouchEvent) => void): void;
  offTouchEnd?(cb: (e: WxTouchEvent) => void): void;
  onTouchCancel(cb: (e: WxTouchEvent) => void): void;
  offTouchCancel?(cb: (e: WxTouchEvent) => void): void;
  onWindowResize?(cb: (res: { readonly windowWidth: number; readonly windowHeight: number }) => void): void;
  offWindowResize?(cb: (res: { readonly windowWidth: number; readonly windowHeight: number }) => void): void;
  getStorageSync(key: string): string;
  setStorageSync(key: string, data: string): void;
  createWebAudioContext?(): WxWebAudioContextLike;
  createRewardedVideoAd?(opts: { readonly adUnitId: string; readonly multiton?: boolean }): WxRewardedVideoAd;
  showShareMenu?(opts: { readonly withShareTicket?: boolean; readonly menus?: readonly string[] }): void;
  onShareAppMessage?(cb: () => { readonly title: string; readonly imageUrl?: string; readonly query?: string }): void;
  shareAppMessage?(opts: { readonly title: string; readonly imageUrl?: string; readonly query?: string }): void;
  onShow?(cb: () => void): void;
  onHide?(cb: () => void): void;
}

declare global {
  const wx: WxGlobal | undefined;
  function requestAnimationFrame(cb: (ts: number) => void): number;
  function cancelAnimationFrame(handle: number): void;
  function setInterval(cb: () => void, ms: number): number;
  function clearInterval(handle: number): void;
}
