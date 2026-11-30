import type { StoryStage, ObjectiveId } from './StoryManager'

export type SaveCheckpoint = 'start' | 'left_house' | 'street' | 'chapter1_end'

export interface StoryFlags {
  phoneSeen: boolean
  innerVoicePlayed: boolean
  leftRoom: boolean
  leftBuilding: boolean
  policeWarned: boolean
  policeShot: boolean
  samanMsgShown: boolean
  chapterEnded: boolean
}

export interface GameSave {
  version: number
  checkpoint: SaveCheckpoint
  position: { x: number; y: number; z: number }
  yaw: number
  completed: {
    introSeen: boolean
    leftHouse: boolean
    reachedStreet: boolean
  }
  stage: StoryStage
  objective: ObjectiveId
  flags: StoryFlags
  savedAt: number
}

const KEY = 'mani-save-v1'
const VERSION = 2
const CHECKPOINTS: SaveCheckpoint[] = ['start', 'left_house', 'street', 'chapter1_end']
const STAGES: StoryStage[] = [
  'wake', 'phone_message', 'leave_home', 'outside', 'street_choice',
  'approach_police', 'go_right', 'near_crowd', 'meet_saman', 'chapter_end'
]
const OBJECTIVES: ObjectiveId[] = [null, 'leave_home', 'reach_meetup', 'go_right', 'find_saman']

const DEFAULT_FLAGS: StoryFlags = {
  phoneSeen: false,
  innerVoicePlayed: false,
  leftRoom: false,
  leftBuilding: false,
  policeWarned: false,
  policeShot: false,
  samanMsgShown: false,
  chapterEnded: false
}

const DEFAULT_COMPLETED = { introSeen: false, leftHouse: false, reachedStreet: false }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function readFlags(value: unknown): StoryFlags | null {
  if (value === undefined) return { ...DEFAULT_FLAGS }
  if (!isRecord(value)) return null
  const result = { ...DEFAULT_FLAGS }
  for (const key of Object.keys(DEFAULT_FLAGS) as (keyof StoryFlags)[]) {
    if (typeof value[key] !== 'boolean') return null
    result[key] = value[key] as boolean
  }
  return result
}

export class SaveSystem {
  load(): GameSave | null {
    try {
      const raw = localStorage.getItem(KEY)
      if (!raw) return null
      const data: unknown = JSON.parse(raw)
      if (!isRecord(data) || (data.version !== 1 && data.version !== VERSION)) return null
      if (!CHECKPOINTS.includes(data.checkpoint as SaveCheckpoint)) return null
      if (!isRecord(data.position)) return null
      const { x, y, z } = data.position
      if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(z) || !isFiniteNumber(data.yaw)) return null

      const completedData = isRecord(data.completed) ? data.completed : {}
      const completed = {
        introSeen: typeof completedData.introSeen === 'boolean' ? completedData.introSeen : false,
        leftHouse: typeof completedData.leftHouse === 'boolean' ? completedData.leftHouse : false,
        reachedStreet: typeof completedData.reachedStreet === 'boolean' ? completedData.reachedStreet : false
      }
      if (data.completed !== undefined && (!isRecord(data.completed) ||
        typeof completedData.introSeen !== 'boolean' ||
        typeof completedData.leftHouse !== 'boolean' ||
        typeof completedData.reachedStreet !== 'boolean')) return null

      const legacyStage: StoryStage =
        data.checkpoint === 'chapter1_end' ? 'chapter_end' :
        data.checkpoint === 'street' ? 'outside' :
        data.checkpoint === 'left_house' ? 'leave_home' : 'wake'
      const stage = STAGES.includes(data.stage as StoryStage) ? data.stage as StoryStage : legacyStage
      const objective = OBJECTIVES.includes(data.objective as ObjectiveId) ? data.objective as ObjectiveId : null
      const flags = readFlags(data.flags)
      if (!flags) return null

      return {
        version: VERSION,
        checkpoint: data.checkpoint as SaveCheckpoint,
        position: { x, y, z },
        yaw: data.yaw,
        completed,
        stage,
        objective,
        flags,
        savedAt: isFiniteNumber(data.savedAt) ? data.savedAt : Date.now()
      }
    } catch {
      return null
    }
  }

  hasSave(): boolean {
    return this.load() !== null
  }

  save(partial: Partial<GameSave> & { checkpoint: SaveCheckpoint }) {
    const prev = this.load()
    const next: GameSave = {
      version: VERSION,
      checkpoint: partial.checkpoint,
      position: partial.position ?? prev?.position ?? { x: 0, y: 1.6, z: 1.2 },
      yaw: partial.yaw ?? prev?.yaw ?? 0,
      completed: {
        introSeen: partial.completed?.introSeen ?? prev?.completed.introSeen ?? false,
        leftHouse: partial.completed?.leftHouse ?? prev?.completed.leftHouse ?? false,
        reachedStreet: partial.completed?.reachedStreet ?? prev?.completed.reachedStreet ?? false
      },
      stage: partial.stage ?? prev?.stage ?? 'wake',
      objective: partial.objective !== undefined ? partial.objective : (prev?.objective ?? null),
      flags: partial.flags ? { ...partial.flags } : { ...(prev?.flags ?? DEFAULT_FLAGS) },
      savedAt: Date.now()
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch (e) {
      console.warn('Save failed', e)
    }
  }

  clear() {
    try {
      localStorage.removeItem(KEY)
    } catch { /* ignore */ }
  }
}

export const saveSystem = new SaveSystem()
