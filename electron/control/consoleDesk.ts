import type { ConsoleDesk, ControlCommand } from '../../shared/control/schema'

/** Only the desktop's own popup can operate the reviewed preview. Keep
 * screen selection, external transports and listening on the dispatcher. */
export function deskRequest(command: ControlCommand, desk: ConsoleDesk | undefined, revision: unknown) {
  if (command.kind === 'live.restore' && (desk?.canUndo !== undefined || revision !== undefined)) {
    if (!desk || !revision || revision !== desk.revision) throw new Error('The desktop selection changed. Check the wall before undoing.')
    if (!desk.canUndo) throw new Error('No previous output to restore.')
    return { command: 'console-restore', args: { consoleRevision: desk.revision } }
  }
  if (command.kind !== 'live.take' && command.kind !== 'scripture.stage' &&
      command.kind !== 'live.next' && command.kind !== 'live.previous') return null
  if (!desk && revision === undefined) return null
  if (!desk || !revision || revision !== desk.revision) {
    throw new Error('The desktop selection changed. Check the preview and try again.')
  }
  const consoleRevision = desk.revision
  if (command.kind === 'live.take' && !command.reference) {
    if (!desk.ready) throw new Error('Nothing is ready to go live.')
    return { command: 'live', args: { consoleRevision } }
  }
  if (command.kind === 'scripture.stage' || command.kind === 'live.take') {
    return { command: 'verse', args: { consoleRevision, reference: command.reference,
      ...(command.version ? { version: command.version } : {}), live: command.kind === 'live.take' } }
  }
  const anchor = desk.ready ?? desk.live
  const ref = anchor?.reference?.match(/^(.+ \d+):(\d+)(?:[-–](\d+))?$/)
  if (!ref) throw new Error('Select a verse first.')
  const number = command.kind === 'live.next' ? Number(ref[3] || ref[2]) + 1 : Number(ref[2]) - 1
  if (number < 1) throw new Error('This is the first verse in the chapter.')
  return {
    command: 'verse',
    args: { consoleRevision, reference: ref[1] + ':' + number, version: anchor?.version },
  }
}
