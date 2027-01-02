import type { KeyPlace } from '../../core/keys'

const RAIN: [string, string][] = [
  ['Full-page rain', 'Where it opens, and it falls until you click it or press Enter or an arrow key. Every session has columns in it, in its agent’s colour. A white R that hops is a session that waits for you. Accessible mode has no full page.'],
  ['A group of columns', 'One session. Each column has its own mark on top, and pointing at the group spells them out.'],
  ['Speed', 'Fast is working now. Slow is waiting or idle, and a drizzle has ended.'],
  ['Brightness', 'Bright did something just now. It fades the longer a session is quiet.'],
  ['Length', 'What it’s doing gets longer with more tool calls, and the context column with how much of it is used. The others don’t change.'],
  ['The dim rain behind', 'Only fills the space. Background rain in Settings changes how much there is.'],
]

/** What the person is looking at on each screen, in plain words. */
export const ABOUT: Record<KeyPlace, [string, string][]> = {
  rain: RAIN,
  wall: RAIN,
  sessions: [
    ['The order', 'Your pinned sessions, then the running ones, then the rest.'],
    ['STALE', 'The plugin couldn’t read this session again, so you see it as it last was.'],
    ['Archiving', 'ARCHIVE in an open session hides it here and in RAIN. Nothing changes in its agent, and TOKENS and ACTIVITY still count it. ARCHIVED above the list shows those you hid. One comes back by itself when you use it again.'],
    ['Opening one', 'Shows its tools, files and subagents, your tags and note, and, where its agent has one, the command that continues it.'],
  ],
  tokens: [
    ['Input and output', 'Input is what was sent to the models, cache included. Output is what they wrote. The two are never added up.'],
    ['~', 'An estimate, from an agent that doesn’t count exactly.'],
    ['No day', 'The agent counted these, but its files don’t say when they were used, so they aren’t in the chart.'],
    ['Cost and models', 'For whole sessions, also when only part of one is in the range.'],
  ],
  activity: [
    ['The calendar', 'One mark for each day, a column for each week. A fuller mark is a day with more sessions.'],
    ['No longer on disk', 'The agent deleted the session. Operator remembers its numbers, but never its title or your prompts.'],
  ],
  skills: [
    ['Places', 'GLOBAL has the skills that work everywhere. Each project has its own, which work only there. Projects are the folders that your sessions ran in.'],
    ['Worth reading', 'What a skill could do, such as run a command as soon as it loads. Fixed rules find it. It doesn’t mean the skill is bad, and finding nothing doesn’t mean it is safe.'],
    ['Operator, I need…', 'Say what a skill should do, or who it is from and what it is called, and press Return. Your words go to skills.sh, a public list of skills, and nothing else does. Open a result to read all of its collection first. How often a skill was installed is their count, and doesn’t mean it is safe.'],
    ['INSTALL SKILLS', 'Name a repository or a folder, read what is in it, and choose. Nothing reaches an agent before you press INSTALL. Operator does it with npx skills, so a project’s skills are in its skills-lock.json.'],
    ['Security ratings', 'What three services said about a public skill, on skills.sh. Operator only passes them on.'],
    ['Plugins', 'Whole packages for an agent, if it has them. They can bring programs that run by themselves, and nobody rates them, so read one first. Operator installs, updates and removes them with the agent’s own commands.'],
    ['CHANGED SINCE REVIEW', 'A file in it is not what it was when you marked it REVIEWED.'],
  ],
  plugins: [
    ['Agents and platforms', 'An agent is a tool such as a coding assistant. A platform is a place it runs, such as the terminal. Each has its own switch. Choose an agent’s name for its page.'],
    ['LIMITED', 'Operator works with it, but can’t show everything. The plugin says what is missing.'],
  ],
  settings: [
    ['Accessible mode', 'Rain that falls once and then stands still, stronger colours and lines, and larger targets. It can follow your computer’s own contrast setting.'],
    ['Sound', 'Short sounds as Operator starts, as a screen opens and as Downpour turns into Monitors. SOUND in the sidebar silences them. Accessible mode has none.'],
    ['Saving', 'Every change is saved at once, in config.json. You can edit that file too, and Operator follows.'],
  ],
}
