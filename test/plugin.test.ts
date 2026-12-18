import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

import { createTestContext, readManifest, runResolveUrl, runThreadList } from '@romtenma/siki-site-plugin-sdk/testing'
import plugin, { boardToQuery, queryToBoard } from '../src/index'

// The fixture is a small hand-written search result in the shape of ff5ch's alt=json.
const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8')
const { manifest } = readManifest(join(__dirname, '..'))
const domains = manifest?.domains ?? []

const QUERY = 'ブラウザ'
const KEY = queryToBoard(QUERY)
const BOARD = `https://ff5ch.syoboi.jp/?q=${encodeURIComponent(QUERY)}`
const SEARCH = `${BOARD}&alt=json&page=200`
const board = { type: 'board', host: 'ff5ch.syoboi.jp', board: KEY } as const

test('package.json is a valid manifest', () => {
  assert.deepEqual(readManifest(join(__dirname, '..')).errors, [])
  assert.deepEqual(domains, ['ff5ch.syoboi.jp'])
})

test('the query becomes a board key that is safe as a folder name and reads back', () => {
  assert.equal(KEY, '44OW44Op44Km44K2')
  for (const q of [QUERY, 'a b+c/d?e', 'Firefox & Chrome', '名無し 速報 [記者★]']) {
    assert.match(queryToBoard(q), /^[A-Za-z0-9_-]+$/)
    assert.equal(boardToQuery(queryToBoard(q)), q)
  }
})

test('search URLs resolve to a board without a request', async () => {
  const c = createTestContext()
  const resolve = async (url: string) => {
    const { ref, error } = await runResolveUrl(plugin, url, c, domains)
    assert.equal(error, undefined, url)
    return ref
  }
  assert.deepEqual(await resolve(BOARD), board)
  // The same query however it is written: raw, percent-encoded, with paging, over http.
  assert.deepEqual(await resolve(`https://ff5ch.syoboi.jp/?q=${QUERY}`), board)
  assert.deepEqual(await resolve(`http://ff5ch.syoboi.jp/?q=${encodeURIComponent(QUERY)}&start=200`), board)
  assert.deepEqual(await resolve('https://ff5ch.syoboi.jp/?q=a+b'), { ...board, board: queryToBoard('a b') })
  assert.equal(await resolve('https://ff5ch.syoboi.jp/'), null)
  assert.equal(await resolve('https://ff5ch.syoboi.jp/?q=%20'), null)
  assert.equal(await resolve('https://ff5ch.syoboi.jp/about?q=x'), null)
  assert.equal(await resolve(`https://ff5ch.syoboi.jp/?q=${'あ'.repeat(40)}`), null, 'a key past 128 characters')
  assert.equal(await resolve(`https://example.com/?q=${QUERY}`), null)
  assert.deepEqual(c.requests, [])
})

test('buildUrl gives the search page', () => {
  assert.equal(plugin.buildUrl(board), BOARD)
})

test('board info is the query', async () => {
  assert.deepEqual(await plugin.getBoardInfo!(board, createTestContext()), { title: QUERY })
})

test('the thread list links each result to its thread on 5ch', async () => {
  const c = createTestContext({ routes: { [SEARCH]: fixture('search.json') } })
  const { rows, text, warnings } = await runThreadList(plugin, board, c)
  assert.deepEqual(warnings, [])
  assert.deepEqual(c.requests.map(r => r.url), [SEARCH])
  assert.deepEqual(rows, [
    {
      threadkey: '1797041721', title: '《applism》【専ブラ】5ちゃんねるブラウザ「ChMate」part283', resCount: 6, createdAt: 1797041721000,
      url: 'https://egg.5ch.io/test/read.cgi/applism/1797041721/', boardName: 'スマホアプリ',
    },
    {
      threadkey: '1796630268', title: '《bizplus》久々の新エンジン。ゼロから開発したブラウザ「Ladybird」が誕生', resCount: 55, createdAt: 1796630268000,
      url: 'https://egg.5ch.io/test/read.cgi/bizplus/1796630268/', boardName: 'ビジネスnews+', author: '朝一から閉店までφ',
    },
    {
      // Only news (…plus) boards carry a reporter's name.
      threadkey: '1792579313', title: '《software》Firefox & Chrome <比較> [記者★]', resCount: 12, createdAt: 1792579313000,
      url: 'https://egg.5ch.io/test/read.cgi/software/1792579313/', boardName: 'software',
    },
  ])
  assert.equal(text.split('\n')[1], '1796630268<>《bizplus》久々の新エンジン。ゼロから開発したブラウザ「Ladybird」が誕生 (55)<>1796630268000<><><>https://egg.5ch.io/test/read.cgi/bizplus/1796630268/<>朝一から閉店までφ<>ビジネスnews+')
})

test('a result without items is an empty list; other failures are errors', async () => {
  const list = (route: any) => plugin.getThreadList(board, createTestContext({ routes: { [SEARCH]: route } }))
  assert.deepEqual(await list(JSON.stringify({ query: QUERY, total: 0, items: [] })), [])
  await assert.rejects(list('<html>busy</html>'), /not JSON/)
  await assert.rejects(list({ status: 503, text: '' }), /HTTP 503/)
})

test('there are no threads of its own', async () => {
  const thread = { type: 'thread', host: 'ff5ch.syoboi.jp', board: KEY, threadkey: '1' } as const
  await assert.rejects(plugin.getThread(thread, { knownCount: 0, retry: false }, createTestContext()), (e: any) => e.code === 'not_found')
})
