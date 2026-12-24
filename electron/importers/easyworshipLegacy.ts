/**
 * EasyWorship 2007/2009 uses a Paradox table with a separate memo store.
 * Read only linked, live rows and their Words fields. Scanning Songs.MB for
 * RTF strings could recover deleted lyrics or assign them to the wrong song.
 */
import fs from 'node:fs'

const HEADER = 2048
const PAGE = 4096
const PAIR_ERROR = 'The lyrics do not match this song database. Choose Songs.DB and Songs.MB from the same EasyWorship Data folder.'
const TABLE_ERROR = 'Could not read this older EasyWorship Songs.DB. Check that you copied the complete file.'

type Field = { offset: number; width: number; type: number }

function fields(header: Buffer) {
  if (header.length < HEADER || header.readUInt16LE(2) !== HEADER || header[5] < 1 || header[5] > 4) return
  const count = header.readUInt16LE(33)
  // Field descriptors, table and field name pointers, then a fixed table name.
  let nameAt = 120 + count * 2 + 4 + count * 4 + 261
  if (count < 2 || nameAt >= HEADER) return
  const columns = new Map<string, Field>()
  let offset = 0
  for (let i = 0; i < count; i++) {
    const end = header.indexOf(0, nameAt)
    if (end <= nameAt || end >= HEADER) return
    const name = header.toString('latin1', nameAt, end).toLowerCase()
    const type = header[120 + i * 2], width = header[121 + i * 2]
    if (!width || columns.has(name)) return
    columns.set(name, { offset, width, type })
    offset += width
    nameAt = end + 1
  }
  const words = columns.get('words')
  if (offset !== header.readUInt16LE(0) || offset > header[5] * 1024 - 6 ||
      columns.get('title')?.type !== 1 || !words || ![12, 13].includes(words.type) || words.width < 10) return
  return { columns, words, rowSize: offset }
}

export function isLegacySongTable(header: Buffer): boolean {
  return !!fields(header.subarray(0, HEADER))
}

function readAt(file: number, position: number, size: number) {
  const data = Buffer.alloc(size)
  if (fs.readSync(file, data, 0, size, position) !== size) throw new Error(PAIR_ERROR)
  return data
}

// The final ten bytes hold the memo location, exact length and revision.
// A long memo occupies whole pages. Short ones share a 64-entry page.
function memo(file: number, field: Buffer, size: number) {
  const prefix = field.subarray(0, -10)
  const address = field.readUInt32LE(prefix.length)
  if (!address && size <= prefix.length) return prefix.subarray(0, size)
  const page = address - address % 256, slot = address % 256
  if (page < PAGE || page % PAGE !== 0) throw new Error(PAIR_ERROR)
  const header = readAt(file, page, 12)
  const revision = field.readUInt16LE(field.length - 2)
  let start: number
  if (header[0] === 2 && slot === 255) {
    if (header.readUInt32LE(3) !== size || header.readUInt16LE(7) !== revision ||
        size + 9 > header.readUInt16LE(1) * PAGE) throw new Error(PAIR_ERROR)
    start = 9
  } else if (header[0] === 3 && slot < 64) {
    const entry = readAt(file, page + 12 + slot * 5, 5)
    start = entry[0] * 16
    if (start < 12 + 5 * 64 || start + size > PAGE || entry[1] !== Math.ceil(size / 16) ||
        entry[4] !== (size % 16 || 16) || entry.readUInt16LE(2) !== revision) throw new Error(PAIR_ERROR)
  } else throw new Error(PAIR_ERROR)
  const bytes = readAt(file, page + start, size)
  if (!bytes.subarray(0, prefix.length).equals(prefix)) throw new Error(PAIR_ERROR)
  return bytes
}

export function* legacySongRows(tableFile: string, memoFile: string) {
  if (fs.statSync(tableFile).size > 128 * 1024 ** 2) throw new Error('Songs.DB exceeds 128 MiB.')
  const db = fs.readFileSync(tableFile)
  const layout = fields(db.subarray(0, HEADER))
  if (!layout) throw new Error(TABLE_ERROR)
  const { columns, words, rowSize } = layout
  const codePage = db.readUInt16LE(106)
  const decoder = new TextDecoder(codePage >= 1250 && codePage <= 1258 ? 'windows-' + codePage :
    codePage === 852 ? 'windows-1250' : codePage === 866 ? 'windows-1251' : 'windows-1252')
  const blockSize = db[5] * 1024
  const visited = new Set<number>()
  let count = 0, total = 0
  const file = fs.openSync(memoFile, 'r')
  try {
    for (let block = db.readUInt16LE(14); block; ) {
      const pos = HEADER + (block - 1) * blockSize
      if (visited.has(block) || pos + blockSize > db.length) throw new Error(TABLE_ERROR)
      visited.add(block)
      const last = db.readInt16LE(pos + 4)
      if (last < -rowSize || last % rowSize !== 0 || last + rowSize > blockSize - 6) throw new Error(TABLE_ERROR)
      for (let i = 0; i <= last; i += rowSize) {
        if (++count > 10_000) throw new Error('The library contains too many songs for one import.')
        const row = pos + 6 + i
        const text = (name: string) => {
          const field = columns.get(name)
          if (field?.type !== 1) return ''
          const start = row + field.offset
          return decoder.decode(db.subarray(start, start + field.width)).split('\0')[0].trim()
        }
        const field = db.subarray(row + words.offset, row + words.offset + words.width)
        const size = field.readUInt32LE(field.length - 6)
        total += size
        if (size > 16 * 1024 ** 2 || total > 128 * 1024 ** 2) throw new Error('This EasyWorship library contains too much lyric data.')
        const data = memo(file, field, size)
        yield {
          title: text('title'), author: text('author'), copyright: text('copyright'),
          administrator: text('administrator'), reference_number: text('song number'),
          words: data.toString('ascii', 0, 5) === '{\\rtf' ? data : decoder.decode(data),
        }
      }
      block = db.readUInt16LE(pos)
    }
    if (!count) throw new Error('No songs were found in this EasyWorship database.')
  } finally { fs.closeSync(file) }
}
