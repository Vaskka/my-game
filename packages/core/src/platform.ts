export type EditionType =
  | 'wechat_iaa'
  | 'douyin_iaa'
  | 'steam_premium'
  | 'steam_demo'
  | 'web_playtest';

declare const __HEX_ALLOW_ADS__: boolean | undefined;

/**
 * Compile-time feature flag for rewarded-ad code paths.
 * Steam builds replace `__HEX_ALLOW_ADS__` with `false` so Rollup/esbuild
 * physically strips 100% of ad-related branches and strings from Steam bundles.
 */
export const COMPILE_ALLOW_ADS: boolean =
  typeof __HEX_ALLOW_ADS__ === 'undefined' ? true : __HEX_ALLOW_ADS__;

export type LocaleCode = 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'ko';

export type AdPlacementKind = 'expand' | 'take_all' | 'revive' | 'double_chips';

export type ViewportOrientation = 'portrait' | 'landscape';

export interface ViewportInfo {
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly orientation: ViewportOrientation;
  readonly safeTop?: number;
  readonly safeBottom?: number;
}

export type CanvasTextAlignLike = 'left' | 'right' | 'center' | 'start' | 'end';

export type CanvasTextBaselineLike =
  | 'top'
  | 'hanging'
  | 'middle'
  | 'alphabetic'
  | 'ideographic'
  | 'bottom';

export interface CanvasGradientLike {
  addColorStop(offset: number, color: string): void;
}

export interface CanvasTextMetricsLike {
  readonly width: number;
}

export interface Canvas2DContextLike {
  fillStyle: string | CanvasGradientLike;
  strokeStyle: string | CanvasGradientLike;
  lineWidth: number;
  lineCap: 'butt' | 'round' | 'square';
  lineJoin: 'bevel' | 'round' | 'miter';
  globalAlpha: number;
  font: string;
  textAlign: CanvasTextAlignLike;
  textBaseline: CanvasTextBaselineLike;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  save(): void;
  restore(): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  scale(x: number, y: number): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean,
  ): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  strokeText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): CanvasTextMetricsLike;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradientLike;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): CanvasGradientLike;
}

export interface CanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): Canvas2DContextLike | null;
}

export type WechatCanvas = CanvasLike;

export interface AudioPlayOptions {
  readonly volume?: number;
  readonly loop?: boolean;
  readonly pitch?: number;
}

export type BgmMode = 'off' | 'title' | 'prep' | 'combat' | 'boss';

export interface AudioSettings {
  readonly muted: boolean;
  readonly sfxVolume: number; // 0..1
  readonly bgmVolume: number; // 0..1
}

export interface RewardedAdResult {
  readonly completed: boolean;
  readonly reason?: string;
}

export interface ShareGamePayload {
  readonly title: string;
  readonly summaryText?: string;
  readonly imageUrl?: string;
  readonly query?: string;
}

export type TelemetryProps = Readonly<Record<string, string | number | boolean>>;

export interface IPlatformAdapter {
  readonly edition: EditionType;
  readonly isAdEnabled: boolean;
  readonly supportsSaveSlots?: boolean;
  getCanvas(): CanvasLike;
  getViewport(): ViewportInfo;
  storageGet(key: string): Promise<string | null>;
  storageSet(key: string, value: string): Promise<void>;
  playAudio(id: string, opts?: AudioPlayOptions): void;
  setBgmMode?(mode: BgmMode): void;
  setAudioSettings?(settings: AudioSettings): void;
  showRewardedAd?(placementId: string): Promise<RewardedAdResult>;
  getAdLabel?(placement: AdPlacementKind, usesLeft: number, locale: LocaleCode): string;
  getEditionLabel?(locale: LocaleCode): string;
  unlockAchievement(achievementId: string): Promise<void>;
  shareGame?(payload: ShareGamePayload): void;
  openWishlistPage?(): void;
  openFeedbackPage?(summaryText?: string): void;
  trackEvent?(event: string, props?: TelemetryProps): void;
}

export interface PointerInputEvent {
  readonly type: 'down' | 'move' | 'up' | 'cancel';
  readonly x: number;
  readonly y: number;
  readonly pointerId: number;
}

export interface KeyInputEvent {
  readonly type: 'down' | 'up';
  readonly code: string;
  readonly key: string;
}

export type Unsubscribe = () => void;

export interface IPlatformHost extends IPlatformAdapter {
  now(): number;
  requestFrame(callback: (timestampMs: number) => void): number;
  cancelFrame(handle: number): void;
  onPointer(listener: (event: PointerInputEvent) => void): Unsubscribe;
  onKey(listener: (event: KeyInputEvent) => void): Unsubscribe;
  onResize(listener: (viewport: ViewportInfo) => void): Unsubscribe;
}

export function isSteamEdition(edition: EditionType): boolean {
  return edition === 'steam_premium' || edition === 'steam_demo';
}

export function assertValidPlatformAdapter(adapter: IPlatformAdapter): void {
  if (isSteamEdition(adapter.edition) && adapter.isAdEnabled) {
    throw new Error(
      `Invalid platform configuration: Steam edition "${adapter.edition}" must never enable ads.`,
    );
  }
}
