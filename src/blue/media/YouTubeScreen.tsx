import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ExternalLink, Maximize2, Minimize2, Pause, Play, Volume2, VolumeX } from 'lucide-react'

/** The one video of ARC CINEMA: "Arc Mainnet is Live Drone Show" from Circle on YouTube. It is only loaded once someone sits down. */
export const VIDEO_ID = 'eEqN6T0vhOc'
export const VIDEO_URL = `https://www.youtube.com/watch?v=${VIDEO_ID}`

/** The few parts of the YouTube IFrame Player API that we use. */
interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getPlayerState(): number
  getDuration(): number
  isMuted(): boolean
  mute(): void
  unMute(): void
  setVolume(volume: number): void
  getIframe(): HTMLIFrameElement
  destroy(): void
}
interface YTEvent { target: YTPlayer; data: number }
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: { videoId: string; host: string; width: string; height: string; playerVars: Record<string, string | number>; events: { onReady: (e: YTEvent) => void; onStateChange: (e: YTEvent) => void; onError: () => void } },
  ) => YTPlayer
}
interface YTWindow { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }

let ytApi: Promise<YTNamespace> | null = null
/** Loads the YouTube player script the first time it is needed. */
function loadYouTubeApi(): Promise<YTNamespace> {
  ytApi ??= new Promise<YTNamespace>((resolve, reject) => {
    const w = window as unknown as YTWindow
    if (w.YT?.Player) return resolve(w.YT)
    const previous = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => {
      previous?.()
      if (w.YT) resolve(w.YT)
    }
    const tag = document.createElement('script')
    tag.src = 'https://www.youtube.com/iframe_api'
    tag.async = true
    tag.onerror = () => {
      ytApi = null
      reject(new Error('YouTube could not be loaded'))
    }
    document.head.appendChild(tag)
  })
  return ytApi
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function BarButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold text-white"
      style={{ background: 'rgba(255,255,255,0.14)' }}
    >
      {children}
    </button>
  )
}

/**
 * The one Arc video (YouTube), with our own Play, Pause, seek bar, mute, Fullscreen and a Leave or Close button.
 * It only loads when it is mounted and is destroyed when it is unmounted, so nothing streams in the background.
 */
export function YouTubeScreen({ onLeave, leaveLabel, leaveIcon, className, style, startAt = 0, syncTime }: { onLeave: () => void; leaveLabel: string; leaveIcon: ReactNode; className?: string; style?: CSSProperties; startAt?: number; syncTime?: () => number | null }) {
  const syncRef = useRef(syncTime)
  const startRef = useRef(startAt)
  useEffect(() => {
    syncRef.current = syncTime
  })
  const boxRef = useRef<HTMLDivElement>(null)
  const mountRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [cur, setCur] = useState(0)
  const [dur, setDur] = useState(0)
  const [muted, setMuted] = useState(false)
  const [failed, setFailed] = useState(false)
  const [full, setFull] = useState(false)

  useEffect(() => {
    const st: { dead: boolean; player: YTPlayer | null } = { dead: false, player: null }
    const mount = mountRef.current
    loadYouTubeApi()
      .then((YT) => {
        if (st.dead || !mount) return
        const el = document.createElement('div')
        mount.appendChild(el)
        st.player = new YT.Player(el, {
          videoId: VIDEO_ID,
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 1, start: Math.max(0, Math.floor(startRef.current)), controls: 0, disablekb: 1, fs: 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, origin: window.location.origin },
          events: {
            onReady: (ev) => {
              if (st.dead) return
              playerRef.current = ev.target
              ev.target.getIframe().allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'
              // sitting down was a key press, so the video starts with sound
              ev.target.unMute()
              ev.target.setVolume(100)
              ev.target.playVideo()
              setDur(ev.target.getDuration())
              setReady(true)
            },
            onStateChange: (ev) => {
              if (st.dead) return
              setPlaying(ev.data === 1)
              if (ev.data === 1) setDur(ev.target.getDuration())
            },
            onError: () => !st.dead && setFailed(true),
          },
        })
      })
      .catch(() => !st.dead && setFailed(true))
    return () => {
      st.dead = true
      playerRef.current = null
      // standing up or leaving stops the video and the stream
      try {
        st.player?.destroy()
      } catch {
        /* the player may not have finished loading */
      }
      mount?.replaceChildren()
    }
  }, [])

  // watching together: when the shared screening is more than a few seconds away from this player, jump to it
  useEffect(() => {
    if (!ready) return
    const id = setInterval(() => {
      const p = playerRef.current
      const target = syncRef.current?.()
      if (!p || target === null || target === undefined || p.getPlayerState() !== 1) return
      if (Math.abs(p.getCurrentTime() - target) > 4) p.seekTo(target, true)
    }, 4000)
    return () => clearInterval(id)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const id = setInterval(() => {
      const p = playerRef.current
      if (!p) return
      setCur(p.getCurrentTime())
      setMuted(p.isMuted())
    }, 250)
    return () => clearInterval(id)
  }, [ready])

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === boxRef.current)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const toggle = () => {
    const p = playerRef.current
    if (!p) return
    if (playing) p.pauseVideo()
    else p.playVideo()
  }
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void boxRef.current?.requestFullscreen?.()
  }

  return (
    <div ref={boxRef} className={className ?? 'absolute z-20 overflow-hidden bg-black'} style={style}>
      <div className="absolute inset-x-0 top-0 bottom-11 overflow-hidden bg-black">
        <div ref={mountRef} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
        {/* our own layer on top: a click anywhere on the picture plays or pauses, and YouTube's overlays stay hidden */}
        <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle} className="absolute inset-0 flex items-center justify-center" style={{ cursor: 'pointer' }}>
          {ready && !playing && !failed && (
            <span className="flex h-16 w-16 items-center justify-center rounded-full text-white" style={{ background: 'rgba(255,79,216,0.85)' }}>
              <Play size={30} />
            </span>
          )}
        </button>
        {!ready && !failed && <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold text-white/80">Loading the video...</p>}
        {failed && (
          <p className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm font-semibold text-white">
            The video could not be played here.
            <a className="inline-flex items-center gap-1 underline" href={VIDEO_URL} target="_blank" rel="noreferrer">
              Watch it on YouTube <ExternalLink size={13} />
            </a>
          </p>
        )}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex h-11 items-center gap-1.5 px-2" style={{ background: 'rgba(8,4,24,0.88)' }}>
        <BarButton label={playing ? 'Pause' : 'Play'} onClick={toggle}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
          <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
        </BarButton>
        <input
          type="range"
          aria-label="Seek"
          min={0}
          max={dur || 1}
          step={1}
          value={Math.min(cur, dur || 1)}
          onChange={(e) => {
            const t = Number(e.target.value)
            setCur(t)
            playerRef.current?.seekTo(t, true)
          }}
          className="h-1.5 min-w-0 flex-1 accent-[#ff4fd8]"
        />
        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-white/85">
          {fmtTime(cur)} / {dur ? fmtTime(dur) : '--:--'}
        </span>
        <BarButton
          label={muted ? 'Unmute' : 'Mute'}
          onClick={() => {
            const p = playerRef.current
            if (!p) return
            if (p.isMuted()) p.unMute()
            else p.mute()
            setMuted(p.isMuted())
          }}
        >
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </BarButton>
        <BarButton label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={fullscreen}>
          {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          <span className="hidden sm:inline">{full ? 'Exit' : 'Fullscreen'}</span>
        </BarButton>
        <BarButton label={leaveLabel} onClick={onLeave}>
          {leaveIcon}
          <span className="hidden md:inline">{leaveLabel}</span>
        </BarButton>
      </div>
    </div>
  )
}

