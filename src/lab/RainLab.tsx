import { useMemo, useRef, useState } from 'react'
import { RAIN_VIEWS, type RainView as View } from '../../core/rain-layout'
import type { OperatorApi } from '../../core/api'
import { colorOfAgent, DEFAULT_SETTINGS, type Settings } from '../../core/settings'
import type { StreamGroup } from '../../core/workload'
import { Ascii, ScreenHeader, Solid } from '../ascii/Ascii'
import { Boot } from '../ascii/Boot'
import { Confirm } from '../ascii/Confirm'
import { SOLIDS, type SolidName } from '../ascii/solids'
import { bar, spark } from '../ascii/text'
import { drawRain } from '../rain/draw'
import { createRain, markReady, phase, reshapeRain, stepRain, type RainMode, type RainState } from '../rain/engine'
import { RainView } from '../rain/RainView'
import type { PickedStream } from '../rain/RainWall'
import { useRainCanvas } from '../rain/useRainCanvas'
import { Sound } from '../screens/Settings/Sound'
import { SoundContext, useSound } from '../sound/useSound'
import { Appearance, type Agent } from '../screens/Settings/Appearance'
import screen from '../screens/Screen.module.css'
import settingsStyles from '../screens/Settings/Settings.module.css'
import { LookProvider } from '../theme/LookProvider'
import { useAccessible, useLook } from '../theme/look'

// A plain browser has no main process. Nothing visits the sample sessions.
window.operator ??= { rabbit: { visit: async () => null }, on: () => () => {} } as unknown as OperatorApi

const AGENTS: Agent[] = ['A', 'B', 'C'].map((sigil) => ({ id: sigil, name: `Sample agent ${sigil}`, sigil }))
const MODES: (RainMode | View)[] = ['load', 'strip', ...RAIN_VIEWS]

/** A development page for judging the look: the rain in each mode, its cost, and every ASCII piece. */
export function RainLab() {
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS, agentOrder: AGENTS.map(({ id }) => id) })
  const [mode, setMode] = useState<RainMode | View>('monitors')
  const [count, setCount] = useState(12)
  const [run, setRun] = useState(0)
  const [open, setOpen] = useState<'boot' | 'confirm' | null>(null)
  const close = () => setOpen(null)
  const sound = useSound(settings, useAccessible(settings))

  return (
    <LookProvider settings={settings}>
      <SoundContext.Provider value={sound}>
        <div className={screen.screen} style={{ height: '100vh', overflow: 'auto', maxWidth: 'none' }}>
          <section>
            <h2>Rain</h2>
            <div className={settingsStyles.choices}>
              {MODES.map((each) => (
                <button key={each} aria-pressed={each === mode} onClick={() => { setMode(each); setRun(run + 1) }}>{each}</button>
              ))}
            </div>
            <label className={settingsStyles.field}>
              Targets or sessions: {count}
              <input type="range" min={0} max={80} value={count} onChange={(event) => setCount(Number(event.target.value))} />
            </label>
            {mode === 'load' || mode === 'strip' ? <Stage key={run} mode={mode} count={count} />
              : <Sessions count={count} layout={mode} settings={settings} />}
          </section>

          <Appearance settings={settings} agents={AGENTS} onReplay={() => setOpen('boot')}
            onChange={(patch) => setSettings((now) => ({ ...now, ...patch }))} />

          <Sound settings={settings} onChange={(patch) => setSettings((now) => ({ ...now, ...patch }))} />

          <section>
            <h2>ASCII</h2>
            <ScreenHeader label="SESSIONS" solid="screen">A screen header. {bar(0.61, 8)} 61% {spark([1, 3, 2, 6, 4, 8, 5])}</ScreenHeader>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
              {(Object.keys(SOLIDS) as SolidName[]).map((name) => <Solid key={name} name={name} />)}
            </div>
            {(['error', 'loading', 'stale'] as const).map((art) => <Ascii key={art} art={art} label={art} />)}
            <button className={settingsStyles.action} onClick={() => setOpen('confirm')}>SHOW THE CONFIRMATION</button>
          </section>
        </div>
        {open === 'boot' && <Boot onDone={close} agents={AGENTS.map(({ name }) => name)} lines={['OPERATOR lab', '', 'sample .......... ok']} />}
        {open === 'confirm' && <Confirm title="Delete this session?" action="DELETE" onConfirm={close} onCancel={close}>Its files are removed from disk.</Confirm>}
      </SoundContext.Provider>
    </LookProvider>
  )
}

/** Invented sessions of five streams, every third one running and every sixth waiting. */
function Sessions({ count, layout, settings }: { count: number; layout: View; settings: Settings }) {
  const readout = useRef<HTMLParagraphElement>(null)
  const costs = useRef<number[]>([])
  const [picked, setPicked] = useState<PickedStream | null>(null)
  const agents = useMemo(() => new Map(AGENTS.map((agent) => [agent.id, { ...agent, color: colorOfAgent(settings, agent.id), textColor: colorOfAgent(settings, agent.id, true) }])), [settings])
  const groups = useMemo(() => Array.from({ length: count }, (_, i): StreamGroup => ({
    key: `s${i}`, agent: AGENTS[i % 3].id, status: i % 3 ? 'idle' : 'running', stale: false, activeAt: i,
    waiting: i % 6 === 3, parts: [],
    streams: ([['main'], ['where', 'terminal'], ['state', i % 6 === 3 ? 'waiting' : i % 3 ? 'idle' : 'working'], ['doing', i % 3 ? 'nothing' : 'editing'], ['context', (['roomy', 'half', 'full'] as const)[i % 3]]] as const).map(([kind, mark], n) => ({
      id: kind, kind, mark, label: `${kind} ${i}`, speed: i % 3 ? 0.1 : 1, length: 0.3 + n * 0.08, brightness: 1 - (i % 5) * 0.15, link: { to: 'session', key: `s${i}` },
    })),
  })), [count])
  return (
    <>
      <div style={{ position: 'relative', height: '60vh' }} onPointerLeave={() => setPicked(null)}>
        <RainView groups={groups} agents={agents} view={layout} onView={() => {}} picked={picked} onPick={setPicked} onOpen={() => {}}
          onCost={(ms) => { costs.current = [...costs.current.slice(-89), ms]; if (readout.current) readout.current.textContent = costText(costs.current) }} />
      </div>
      <p ref={readout} className={screen.dim} />
    </>
  )
}

const costText = (costs: number[]) => {
  const median = [...costs].sort((a, b) => a - b)[costs.length >> 1]
  return `median frame ${median.toFixed(2)} ms (limit 4 ms) · longest ${Math.max(...costs).toFixed(2)} ms`
}

function Stage({ mode, count }: { mode: RainMode; count: number }) {
  const { atlas, moving, rainSpeed, rainDensity } = useLook()
  const rain = useRef<RainState | null>(null)
  const costs = useRef<number[]>([])
  const readout = useRef<HTMLParagraphElement>(null)
  const targets = useMemo(() => Array.from({ length: count }, (_, i) => ({
    id: String(i), label: `Target ${i}`, weight: 1 - (i % 5) * 0.18, speed: (i % 4) / 3, activate: () => {},
  })), [count])

  const canvas = useRainCanvas(moving, (ctx, width, height, dt) => {
    const started = performance.now()
    const columns = Math.ceil(width / (15 / rainDensity))
    const rows = mode === 'strip' ? 4 : Math.ceil(height / 18)
    let state = rain.current ?? createRain({ columns, rows, targets, seed: 1, mode })
    if (state.columns !== columns || state.rows !== rows || state.targets !== targets) state = reshapeRain(state, { columns, rows, targets })
    rain.current = state = stepRain(markReady(state), dt, rainSpeed)
    if (phase(state) !== 'settled' || mode !== 'load') drawRain(ctx, state, atlas, { cellWidth: width / columns, cellHeight: 18 })
    costs.current = [...costs.current.slice(-89), performance.now() - started]
    if (readout.current) readout.current.textContent = `${phase(state)} · ${columns} × ${rows} characters · ${costText(costs.current)}`
  })

  return (
    <>
      <canvas ref={canvas} style={{ display: 'block', width: '100%', height: '60vh' }} />
      <p ref={readout} className={screen.dim} />
    </>
  )
}
