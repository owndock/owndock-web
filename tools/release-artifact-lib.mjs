import { constants, open, lstat, rm } from 'node:fs/promises'
import path from 'node:path'

const sameFile = (left, right) => left.dev === right.dev && left.ino === right.ino
const sameMetadata = (left, right) => sameFile(left, right) &&
  left.size === right.size && left.mode === right.mode &&
  left.mtimeMs === right.mtimeMs && left.ctimeMs === right.ctimeMs

const cleanPath = (value, label) => {
  if (typeof value !== 'string' || value.trim() !== value || value === '' || path.normalize(value) !== value) {
    throw new Error(`${label} must be a clean path`)
  }
}

export async function validateNewArtifact(filePath) {
  cleanPath(filePath, 'artifact path')
  const directory = path.dirname(filePath)
  const directoryInfo = await lstat(directory)
  if (!directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) {
    throw new Error('artifact directory must be an existing non-symlink directory')
  }
  try {
    await lstat(filePath)
    throw new Error('artifact already exists and is immutable')
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
}

async function removeOwnedArtifact(filePath, openedInfo, directoryHandle) {
  if (!openedInfo) return
  try {
    const current = await lstat(filePath)
    if (!sameFile(openedInfo, current)) return
    await rm(filePath)
    await directoryHandle.sync()
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
}

export async function writeImmutableArtifact(filePath, value, mode = 0o644) {
  await validateNewArtifact(filePath)
  if (mode !== 0o644 && mode !== 0o600) throw new Error('artifact mode is not supported')
  const payload = Buffer.isBuffer(value) ? value : Buffer.from(value)
  const directoryPath = path.dirname(filePath)
  const directoryBefore = await lstat(directoryPath)
  const directoryHandle = await open(directoryPath, constants.O_RDONLY | constants.O_DIRECTORY)
  let fileHandle
  let openedInfo
  let completed = false
  try {
    const directoryOpened = await directoryHandle.stat()
    if (!sameFile(directoryBefore, directoryOpened)) throw new Error('artifact directory changed before it was opened')
    fileHandle = await open(filePath,
      constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW,
      0o600)
    await fileHandle.chmod(mode)
    openedInfo = await fileHandle.stat()
    const { bytesWritten } = await fileHandle.write(payload, 0, payload.length, 0)
    if (bytesWritten !== payload.length) throw new Error('artifact write was incomplete')
    await fileHandle.sync()
    await fileHandle.close()
    fileHandle = undefined
    await directoryHandle.sync()
    const [directoryCurrent, artifactCurrent] = await Promise.all([lstat(directoryPath), lstat(filePath)])
    if (!sameFile(directoryBefore, directoryCurrent) || !sameFile(openedInfo, artifactCurrent) ||
        !artifactCurrent.isFile() || artifactCurrent.isSymbolicLink() || (artifactCurrent.mode & 0o777) !== mode) {
      throw new Error('artifact path changed while it was being written')
    }
    completed = true
  } finally {
    if (fileHandle) await fileHandle.close().catch(() => {})
    if (!completed) await removeOwnedArtifact(filePath, openedInfo, directoryHandle)
    await directoryHandle.close()
  }
}

async function readAt(fileHandle, size) {
  const value = Buffer.alloc(size)
  let offset = 0
  while (offset < size) {
    const { bytesRead } = await fileHandle.read(value, offset, size - offset, offset)
    if (bytesRead === 0) throw new Error('artifact input ended before its declared size')
    offset += bytesRead
  }
  return value
}

export async function readStableArtifact(filePath, maximumBytes = 1024 * 1024) {
  cleanPath(filePath, 'artifact input')
  const before = await lstat(filePath)
  if (!before.isFile() || before.isSymbolicLink() || before.size <= 0 || before.size > maximumBytes ||
      (before.mode & 0o022) !== 0) {
    throw new Error('artifact input is unsafe or outside its size bound')
  }
  const fileHandle = await open(filePath, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    const opened = await fileHandle.stat()
    if (!sameMetadata(before, opened)) throw new Error('artifact input changed before it was opened')
    const first = await readAt(fileHandle, before.size)
    const second = await readAt(fileHandle, before.size)
    if (!first.equals(second)) throw new Error('artifact input changed while it was read')
    const [after, current] = await Promise.all([fileHandle.stat(), lstat(filePath)])
    if (!sameMetadata(opened, after) || !sameMetadata(after, current)) {
      throw new Error('artifact input metadata changed while it was read')
    }
    return first
  } finally {
    await fileHandle.close()
  }
}
