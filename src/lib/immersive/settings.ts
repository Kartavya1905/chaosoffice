export type Quality = "low" | "medium" | "high";
export type ViewMode = "office" | "overview" | "classic";
export const VIEW_MODES: ViewMode[] = ["office", "overview", "classic"];

export interface Settings {
  quality: "auto" | Quality;
  sensitivity: number;
  reducedMotion: boolean;
  headBob: boolean;
  sound: boolean;
  volume: number;
  showFps: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: "auto",
  sensitivity: 1,
  reducedMotion: false,
  headBob: false,
  sound: false,
  volume: 0.5,
  showFps: false,
};

const KEY = "chaosoffice-settings";

export function loadSettings(): Settings {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    // Sound always starts off: browsers and people both expect to be asked.
    return { ...DEFAULT_SETTINGS, reducedMotion, ...saved, sound: false };
  } catch {
    return { ...DEFAULT_SETTINGS, reducedMotion };
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private browsing can refuse storage. The settings still apply to this visit.
  }
}

/** What this browser can draw, checked once before any 3D code is downloaded. */
export function detectGraphics(): { webgl: boolean; software: boolean } {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return { webgl: false, software: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { webgl: true, software: /swiftshader|llvmpipe|software|basic render/i.test(renderer) };
  } catch {
    return { webgl: false, software: false };
  }
}
