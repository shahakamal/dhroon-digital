import crypto from 'crypto';
import type { AuditLogEntry } from '../../src/types';
import { generateId } from './crypto';
import type { PlatformState } from './types';

function computeAuditHash(entry: Omit<AuditLogEntry, 'entryHash'>): string {
  const canonical = JSON.stringify({
    id: entry.id,
    seq: entry.seq,
    timestamp: entry.timestamp,
    actorId: entry.actorId,
    actorRole: entry.actorRole,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    summary: entry.summary,
    beforeSnapshot: entry.beforeSnapshot ?? null,
    afterSnapshot: entry.afterSnapshot ?? null,
    prevHash: entry.prevHash,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function appendAuditLog(
  state: PlatformState,
  params: {
    actorId: string;
    actorName: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    summary: string;
    beforeSnapshot?: string;
    afterSnapshot?: string;
  },
): AuditLogEntry {
  const lastEntry = state.auditLogs[state.auditLogs.length - 1];
  const prevHash = lastEntry ? lastEntry.entryHash : '0'.repeat(64);
  const seq = lastEntry ? lastEntry.seq + 1 : 1;
  const base: Omit<AuditLogEntry, 'entryHash'> = {
    id: generateId('aud'),
    seq,
    timestamp: new Date().toISOString(),
    actorId: params.actorId,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    summary: params.summary,
    beforeSnapshot: params.beforeSnapshot,
    afterSnapshot: params.afterSnapshot,
    prevHash,
  };
  const entry: AuditLogEntry = {
    ...base,
    entryHash: computeAuditHash(base),
  };
  state.auditLogs.push(entry);
  return entry;
}

export function verifyAuditChain(logs: AuditLogEntry[]): {
  valid: boolean;
  checkedCount: number;
  brokenAtSeq?: number;
} {
  let expectedPrev = '0'.repeat(64);
  for (const entry of logs) {
    if (entry.prevHash !== expectedPrev) {
      return { valid: false, checkedCount: entry.seq, brokenAtSeq: entry.seq };
    }
    const { entryHash, ...rest } = entry;
    const recomputed = computeAuditHash(rest);
    if (recomputed !== entryHash) {
      return { valid: false, checkedCount: entry.seq, brokenAtSeq: entry.seq };
    }
    expectedPrev = entryHash;
  }
  return { valid: true, checkedCount: logs.length };
}
