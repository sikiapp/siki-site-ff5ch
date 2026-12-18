// Siki site plugin for 5chスレタイ検索 (ff5ch.syoboi.jp): search results as a thread list.
//
// A board is one search query; its thread list is the site's JSON search result, and each
// row links to the thread on 5ch, which Siki opens with its 5ch support. The plugin has no
// threads of its own. Posting is not supported.
//
//   https://ff5ch.syoboi.jp/?q=<query> → board
//
// Board keys become folder names, so the query is kept as base64url of its UTF-8 bytes.

// Only types come from the SDK, so the bundle holds this file's code alone.
import type { BoardInfo, BoardRef, SiteContext, SitePlugin, SiteRef, ThreadPage, ThreadRow } from '@romtenma/siki-site-plugin-sdk'

const HOST = 'ff5ch.syoboi.jp'
const ORIGIN = `https://${HOST}`
/** Results per list, as before. */
const PAGE_SIZE = 200
/** Siki's limit on a board key's length. */
const MAX_KEY = 128

type Item = {
  title: string
  count?: number
  created?: number
  board_id?: string
  url: string
  board?: { title?: string, url?: string } | null
}

export const queryToBoard = (query: string) => Buffer.from(query, 'utf8').toString('base64url')
export const boardToQuery = (board: string) => Buffer.from(board, 'base64url').toString('utf8')
export const boardUrl = (board: string) => `${ORIGIN}/?q=${encodeURIComponent(boardToQuery(board))}`

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©' }

/** Decodes character references in titles. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, ref: string) => {
    if (ref[0] !== '#') return NAMED[ref.toLowerCase()] ?? all
    const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all
  })
}

const THREAD_URL = /^https?:\/\/([\w.-]+)\/test\/read\.cgi\/(\w+)\/(\d+)\/?$/

/** Turns the JSON search result into rows. */
export function parseResult(items: Item[]): ThreadRow[] {
  const rows: ThreadRow[] = []
  for (const item of items) {
    const m = typeof item?.url === 'string' ? item.url.match(THREAD_URL) : null
    if (!m || typeof item.title !== 'string') continue
    const [, server, board, threadkey] = m
    let title = decodeEntities(item.title).trim()
    let author: string | undefined
    // News boards end the title with the reporter's name: "… [記者★]".
    if (/plus/.test(board)) {
      const t = title.match(/^(.*?)\s+\[([^\]]+?)★\]$/)
      if (t) [, title, author] = t
    }
    if (!title) continue
    const row: ThreadRow = {
      threadkey,
      // The board stays in the title as before: the board name column is hidden by default.
      title: `《${board}》${title}`,
      resCount: Number.isInteger(item.count) && item.count! >= 0 ? item.count! : 0,
      createdAt: (typeof item.created === 'number' && item.created > 0 ? item.created : Number(threadkey)) * 1000,
      url: `https://${server}/test/read.cgi/${board}/${threadkey}/`,
      boardName: item.board?.title?.trim() || board,
    }
    if (author) row.author = author
    rows.push(row)
  }
  return rows
}

const plugin: SitePlugin = {
  resolveUrl(url: URL): SiteRef | null {
    if (url.hostname !== HOST || url.pathname !== '/') return null
    const query = url.searchParams.get('q')?.trim()
    if (!query) return null
    const board = queryToBoard(query)
    return board.length <= MAX_KEY ? { type: 'board', host: HOST, board } : null
  },

  buildUrl(ref: SiteRef): string {
    return boardUrl(ref.board)
  },

  async getBoardInfo(ref: BoardRef): Promise<BoardInfo> {
    return { title: boardToQuery(ref.board) }
  },

  async getThreadList(ref: BoardRef, ctx: SiteContext): Promise<ThreadRow[]> {
    const url = `${boardUrl(ref.board)}&alt=json&page=${PAGE_SIZE}`
    const res = await ctx.fetch(url)
    if (res.status !== 200) throw new Error(`HTTP ${res.status} for ${url}`)
    let items: unknown
    try {
      items = JSON.parse(res.text)?.items
    } catch {
      throw new Error(`the search result is not JSON: ${url}`)
    }
    return Array.isArray(items) ? parseResult(items) : []
  },

  async getThread(_ref, _opts, ctx: SiteContext): Promise<ThreadPage> {
    // resolveUrl never returns a thread: every row links to 5ch.
    throw ctx.errors.notFound('5chスレタイ検索 has no threads of its own; open them from the list')
  },
}

export default plugin
