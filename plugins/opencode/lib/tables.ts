// What OpenCode keeps in its database, asked for so that both of its versions give the same columns.
// Read from its source (9c9c777e: packages/core/src/session/sql.ts, packages/schema/src/session-message.ts and session-v1.ts) on 2027-01-02.
// What tools gave back can be large, so nothing here asks for it.

export interface SessionRow {
  id: string
  parentId: string | null
  title: string | null
  directory: string
  version: string
  agent: string | null
  cost: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  created: number
  updated: number
  archived: number | null
  /** When its turn began, or 0 if none is open. Version 1 doesn't say. */
  busySince: number | null
}

export interface MessageRow {
  kind: 'user' | 'assistant' | 'compaction' | 'skill'
  at: number
  text: string | null
  model: string | null
  cost: number | null
  input: number | null
  output: number | null
  cacheRead: number | null
  cacheWrite: number | null
  /** An answer that is still being written isn't. */
  done: number
  finish: string | null
  /** Of a compaction: whether the person asked for it. */
  forced: number | null
}

export interface ToolRow {
  name: string | null
  status: string | null
  at: number
  path: string | null
  skill: string | null
  /** The files that it changed, as a JSON list. */
  files: string | null
}

interface Tables { sessions: string; messages: string; tools: string }

const SESSION = `id, parent_id AS parentId, title, directory, version, agent, cost, tokens_input AS input, tokens_output + tokens_reasoning AS output,
  tokens_cache_read AS cacheRead, tokens_cache_write AS cacheWrite, time_created AS created`

const json = (data: string, ...paths: string[]) => (paths.length === 1 ? `json_extract(${data}, '$.${paths[0]}')` : `COALESCE(${paths.map((each) => `json_extract(${data}, '$.${each}')`).join(', ')})`)
const TOKENS = `json_extract(m.data, '$.cost') AS cost, json_extract(m.data, '$.tokens.input') AS input,
  json_extract(m.data, '$.tokens.output') + COALESCE(json_extract(m.data, '$.tokens.reasoning'), 0) AS output,
  json_extract(m.data, '$.tokens.cache.read') AS cacheRead, json_extract(m.data, '$.tokens.cache.write') AS cacheWrite,
  (json_extract(m.data, '$.time.completed') IS NOT NULL OR json_extract(m.data, '$.error') IS NOT NULL) AS done, json_extract(m.data, '$.finish') AS finish`
/** When a message was written. A fork copies it with this time, so what is older than its session is a copy. */
const AT = `COALESCE(json_extract(m.data, '$.time.created'), m.time_created)`

const tool = (data: string, name: string, times: string[]) => `${json(data, name)} AS name, ${json(data, 'state.status')} AS status,
  COALESCE(${times.map((each) => json(data, each)).join(', ')}, ${AT}) AS at, ${json(data, 'state.input.path', 'state.input.filePath')} AS path,
  ${json(data, 'state.input.id', 'state.input.name')} AS skill,
  (SELECT json_group_array(${json('f.value', 'file', 'filePath')}) FROM json_each(${data}, '$.state.metadata.files') f) AS files`

export const VERSION_2: Tables = {
  sessions: `SELECT ${SESSION}, MAX(time_updated, COALESCE(time_busy, 0), COALESCE(time_idle, 0)) AS updated, time_archived AS archived,
    CASE WHEN time_busy > COALESCE(time_idle, 0) THEN time_busy ELSE 0 END AS busySince FROM session_v2`,
  messages: `SELECT m.type AS kind, ${AT} AS at, CASE m.type WHEN 'compaction' THEN ${json('m.data', 'summary')} WHEN 'skill' THEN ${json('m.data', 'name')} ELSE ${json('m.data', 'text')} END AS text,
    ${json('m.data', 'model.id')} AS model, ${TOKENS}, ${json('m.data', 'reason')} = 'manual' AS forced
    FROM session_message m WHERE m.session_id = ?1 AND m.type IN ('user', 'assistant', 'compaction', 'skill') AND ${AT} >= ?2
      AND (m.type != 'compaction' OR ${json('m.data', 'status')} = 'completed') ORDER BY m.seq`,
  // The tools of a session that came from version 1 are inside its messages.
  tools: `SELECT * FROM (
    SELECT ${tool('p.data', 'name', ['time.completed', 'time.ran', 'time.created'])}, m.seq AS seq, p.ordinal AS place
      FROM session_part p JOIN session_message m ON m.id = p.message_id WHERE m.session_id = ?1 AND p.type = 'tool' AND ${AT} >= ?2
    UNION ALL
    SELECT ${tool('c.value', 'name', ['time.completed', 'time.ran', 'time.created'])}, m.seq AS seq, c.key AS place
      FROM session_message m, json_each(m.data, '$.content') c WHERE m.session_id = ?1 AND m.type = 'assistant' AND ${json('c.value', 'type')} = 'tool' AND ${AT} >= ?2
  ) ORDER BY seq, place`,
}

const SUMMARY = `${json('m.data', 'role')} = 'assistant' AND ${json('m.data', 'summary')} = 1`

export const VERSION_1: Tables = {
  sessions: `SELECT ${SESSION}, time_updated AS updated, time_archived AS archived, NULL AS busySince FROM session`,
  messages: `SELECT CASE WHEN ${SUMMARY} THEN 'compaction' ELSE ${json('m.data', 'role')} END AS kind, ${AT} AS at,
    CASE WHEN ${json('m.data', 'role')} = 'user' OR (${SUMMARY}) THEN (
      SELECT group_concat(${json('p.data', 'text')}, char(10)) FROM (SELECT data FROM part WHERE message_id = m.id ORDER BY id) p
        WHERE ${json('p.data', 'type')} = 'text' AND COALESCE(${json('p.data', 'synthetic', 'ignored')}, 0) = 0) END AS text,
    ${json('m.data', 'modelID', 'model.modelID')} AS model, ${TOKENS},
    (SELECT ${json('p.data', 'auto')} = 0 FROM part p WHERE p.message_id = ${json('m.data', 'parentID')} AND ${json('p.data', 'type')} = 'compaction') AS forced
    FROM message m WHERE m.session_id = ?1 AND ${AT} >= ?2 ORDER BY m.time_created, m.id`,
  tools: `SELECT ${tool('p.data', 'tool', ['state.time.end', 'state.time.start'])}
    FROM part p JOIN message m ON m.id = p.message_id WHERE m.session_id = ?1 AND ${json('p.data', 'type')} = 'tool' AND ${AT} >= ?2 ORDER BY m.time_created, m.id, p.id`,
}
