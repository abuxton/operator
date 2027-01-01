import { z } from 'zod'

const fileName = z.string().min(1).max(1000)

export const skillFile = z.object({
  name: fileName.describe('Its path inside the skill\'s folder, always with `/`. `SKILL.md` comes first.'),
  size: z.number().int().nonnegative().describe('Its size in bytes.'),
  unread: z.enum(['binary', 'outside', 'no-access', 'history', 'too-large']).optional().describe('Why its text isn\'t shown: it isn\'t text, it is a link that leads out of the skill\'s folder, it can\'t be read, it is where git keeps its history, or it is too large.'),
}).meta({ id: 'SkillFile' })

export type SkillFile = z.infer<typeof skillFile>
