// Types shared by the main process, the preload bridge and the renderer.

export type TrackKind = 'captions' | 'cards' | 'avatar' | 'fx' | 'media' | 'voice' | 'sfx' | 'background'

export const TRACK_ORDER: TrackKind[] = ['captions', 'cards', 'avatar', 'fx', 'media', 'voice', 'sfx', 'background']

export type Clip = {
  id: string
  track: TrackKind
  start: number
  duration: number
  label: string
  /** path relative to the vfx root (image/audio source), when the clip has one */
  src?: string
  /** when that file last changed (ms) — a re-made voice keeps its name, so caches key on both */
  srcAt?: number
  /** audio only */
  mediaStart?: number
  volume?: number
  /** true when the clip was added from the media bin (lives in overrides.json) */
  added?: boolean
  /** added image/video position on the 1080×1920 frame */
  box?: { x: number; y: number; w: number; h: number }
  /** line index in script.json (captions/avatar), when known */
  line?: number
}

export type ProjectSummary = {
  name: string
  title: string
  hasVoice: boolean
  hasBuild: boolean
  hasFinal: boolean
  /** a reel made with "+ New reel" that has no script lines yet */
  draft: boolean
  /** a long-form (longform.json): finished reels as chapters of one 16:9 video — no script lines, no voice picker */
  longform: boolean
  updatedAt: number
}

export type ProjectDetail = ProjectSummary & {
  duration: number
  /** the composition's frame (its data-width/data-height): 1080×1920 for a reel, 1920×1080 for a long-form */
  width: number
  height: number
  background: string | null
  cta: string | null
  clips: Clip[]
  /** vfx:// URL of the HyperFrames composition */
  compositionUrl: string
  /** when index.html was last built (ms) — the preview reloads when it changes */
  builtAt: number
  /** index.html is older than its script / voice / timeline edits, or is missing the voice that exists → rebuild */
  stale: boolean
  /** vfx:// URL of the rendered FINAL mp4, if any */
  finalUrl: string | null
  lines: { text: string; react?: string }[]
}

export type MediaKind = 'image' | 'audio' | 'video' | 'other'

export type MediaItem = {
  name: string
  /** path relative to the vfx root */
  path: string
  url: string
  kind: MediaKind
  group: string
  note?: string
}

export type MediaLibrary = {
  stickers: MediaItem[]
  sfx: MediaItem[]
  backgrounds: MediaItem[]
  project: MediaItem[]
}

/** hyperframes/<project>/overrides.json — timeline edits made in the app, applied by build.mjs */
export type Overrides = {
  moves: Record<string, number>
  added: AddedClip[]
}

export type AddedClip = {
  id: string
  kind: 'image' | 'video' | 'audio'
  src: string
  start: number
  duration: number
  volume?: number
  /** image/video box in reel pixels (1080×1920) */
  x?: number
  y?: number
  w?: number
  h?: number
}

export type RunKind = 'make' | 'voice' | 'enhance' | 'review' | 'build' | 'render' | 'setup-voice' | 'revoice'

/** scripts/originality.mjs --json: YouTube's repetitive / mass-produced content rules for one reel */
export type Originality = {
  pass: boolean
  prev: string | null
  compared: number
  results: { level: 'ok' | 'warn' | 'fail'; rule: string; msg: string }[]
}

/** Voice enhancer preset (scripts/voice-fx.mjs): the channel's sound on top of the ElevenLabs voice */
export type VoiceFx = 'warm' | 'clear' | 'off'

/** Who speaks the reel (script.json "voice.engine"): ElevenLabs (default, credits) or the free voice on the Mac */
export type VoiceEngine = 'elevenlabs' | 'free'
/** The free voice's 28 English voices (Kokoro v1.0 ids, scripts/free-voice.py), by group; each has a ▶ sample in
 * input/general/voice/free-samples/<id>.mp3 (scripts/free-voice-samples.sh) */
export const FREE_VOICE_GROUPS = ['US men', 'UK men', 'US women', 'UK women'] as const
/** The short list the picker shows first; "More voices" opens all 28 */
export const FEATURED_FREE_VOICES = ['am_michael', 'am_adam', 'am_liam', 'am_onyx', 'am_puck', 'bm_george'] as const
export const FREE_VOICES = [
  { id: 'am_adam', name: 'Adam', group: 'US men' },
  { id: 'am_echo', name: 'Echo', group: 'US men' },
  { id: 'am_eric', name: 'Eric', group: 'US men' },
  { id: 'am_fenrir', name: 'Fenrir', group: 'US men' },
  { id: 'am_liam', name: 'Liam', group: 'US men' },
  { id: 'am_michael', name: 'Michael', group: 'US men' },
  { id: 'am_onyx', name: 'Onyx', group: 'US men' },
  { id: 'am_puck', name: 'Puck', group: 'US men' },
  { id: 'am_santa', name: 'Santa', group: 'US men' },
  { id: 'bm_daniel', name: 'Daniel', group: 'UK men' },
  { id: 'bm_fable', name: 'Fable', group: 'UK men' },
  { id: 'bm_george', name: 'George', group: 'UK men' },
  { id: 'bm_lewis', name: 'Lewis', group: 'UK men' },
  { id: 'af_alloy', name: 'Alloy', group: 'US women' },
  { id: 'af_aoede', name: 'Aoede', group: 'US women' },
  { id: 'af_bella', name: 'Bella', group: 'US women' },
  { id: 'af_heart', name: 'Heart', group: 'US women' },
  { id: 'af_jessica', name: 'Jessica', group: 'US women' },
  { id: 'af_kore', name: 'Kore', group: 'US women' },
  { id: 'af_nicole', name: 'Nicole', group: 'US women' },
  { id: 'af_nova', name: 'Nova', group: 'US women' },
  { id: 'af_river', name: 'River', group: 'US women' },
  { id: 'af_sarah', name: 'Sarah', group: 'US women' },
  { id: 'af_sky', name: 'Sky', group: 'US women' },
  { id: 'bf_alice', name: 'Alice', group: 'UK women' },
  { id: 'bf_emma', name: 'Emma', group: 'UK women' },
  { id: 'bf_isabella', name: 'Isabella', group: 'UK women' },
  { id: 'bf_lily', name: 'Lily', group: 'UK women' }
] as const
export type FreeVoiceId = (typeof FREE_VOICES)[number]['id']
export const DEFAULT_FREE_VOICE: FreeVoiceId = 'am_michael'
export type VoiceChoice = { engine: VoiceEngine; freeVoice: FreeVoiceId }
/** A reel's voice: its choice, whether the free voice is installed, which takes are kept for the current words
 * ("elevenlabs" or "free:<id>") — switching to one of those costs nothing — the ElevenLabs voice's name, and how many
 * characters the current words have (ElevenLabs charges about one credit per character), and the reel's voice speed
 * (both engines use it; the ▶ samples were made at 1.08). */
export type VoiceInfo = VoiceChoice & { installed: boolean; kept: string[]; elevenName: string; chars: number; speed: number }

export type RunEvent =
  | { runId: string; type: 'start'; kind: RunKind; project: string; command: string }
  | { runId: string; type: 'log'; text: string }
  | { runId: string; type: 'exit'; code: number | null }

export type ChatEvent =
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'tool'; name: string; detail: string }
  | { id: string; type: 'error'; text: string }
  | { id: string; type: 'done'; ok: boolean; cost?: number }
  /** a new reel was renamed from its topic (scripts/rename-project.sh printed "renamed a → b") */
  | { id: string; type: 'renamed'; from: string; to: string }

export type AppInfo = {
  root: string | null
  claudeAvailable: boolean
}

/** App appearance: follow macOS, or force light/dark. Saved in the app's settings.json. */
/** Export frame rate (HyperFrames renders either; 30 is the default). */
export type Fps = 30 | 60

export type ThemeSource = 'system' | 'light' | 'dark'
export type ThemeState = { source: ThemeSource; dark: boolean }

/** One usage window: how much is used (0–100) and when it resets (unix seconds). */
export type UsageWindow = { usedPct: number; resetsAt: number | null }
/** ElevenLabs credits this billing cycle — read in the main process; the key never reaches the renderer. */
export type ElevenUsage =
  | { ok: true; used: number; limit: number; resetsAt: number | null; tier: string; at: number }
  | { ok: false; reason: string; at: number }
/** Claude Code plan limits (5-hour session + weekly), from the rate_limit events Claude Code prints. */
export type ClaudeUsage = { session: UsageWindow | null; week: UsageWindow | null; at: number }
export type Usage = { eleven: ElevenUsage | null; claude: ClaudeUsage | null }

/** Clean up: every topic's whole folder in output/ (video + review frames), measured on disk. Sources stay. */
export type CleanupFolder = { path: string; bytes: number } // path relative to the vfx folder, e.g. output/<reel>
export type CleanupPlan = { reels: { name: string; folders: CleanupFolder[]; bytes: number }[]; bytes: number; folders: number }
export type CleanupResult = { freed: number; removed: number; reels: number; skipped: string[] }
/** Delete reel: every folder of one reel (hyperframes/, input/, output/, remotion/), measured on disk. */
export type ReelDeletePlan = { name: string; parts: CleanupFolder[]; bytes: number }
