import 'fake-indexeddb/auto';
import {beforeEach, describe, expect, it} from 'vitest';
import fc from 'fast-check';
import {getDB} from '../db';
import {merge} from '../merge';
import {saveRecord, getAllRecords, getFlaggedRecords, countDistinctTickets} from '../repositories/checkInRepo';
import {splitIntoFrames, reassembleFrames, FrameCollector, FRAME_SIZE_LIMIT} from '../frameSplit';
import {validatePayload} from '../importValidation';
import event from '../data/event.json';
import type {CheckInRecord} from '../types';
const record = (id: string, ticket='TKT-001', gate='Gate A'): CheckInRecord => ({recordId:id, ticketId:ticket, gateName:gate, deviceId:`device-${gate}`, eventId:event.eventId, timestamp:'2026-11-19T12:00:00.000Z', duplicateFlag:false});
beforeEach(async () => {const db=await getDB(); await db.clear('checkin_records');});
describe('Persistent check-in and merge', () => {
 it('persists records, deduplicates imports, and counts unique tickets', async () => {
   await saveRecord(record('a')); await merge([record('a'),record('b','TKT-002')]);
   expect(await merge([record('a'),record('b','TKT-002')])).toEqual({inserted:0, skipped:2});
   expect(await countDistinctTickets()).toBe(2);
 });
 it('preserves both gates, flags all observations and keeps one attendance per ticket', async () => {
   await merge([record('a'),record('b','TKT-001','Gate B'),record('c')]);
   expect((await getFlaggedRecords()).map(r=>r.recordId).sort()).toEqual(['a','b','c']);
   expect(await countDistinctTickets()).toBe(1);
 });
 it('serializes concurrent local check-ins so one ticket cannot be admitted twice', async () => {
   const results=await Promise.allSettled([saveRecord(record('a')),saveRecord(record('b'))]);
   expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
   expect(await getAllRecords()).toHaveLength(1);
 });
 it('does not flag different observations from one gate', async () => {
   await merge([record('a'),record('b')]); expect(await getFlaggedRecords()).toEqual([]);
 });
 it('rolls back the whole batch on a conflicting existing record ID', async () => {
   await merge([record('a')]);
   await expect(merge([record('b','TKT-002'),record('a','TKT-003')])).rejects.toThrow('Conflicting');
   expect((await getAllRecords()).map(r=>r.recordId)).toEqual(['a']);
 });
 it('rejects invalid incoming records before any write', async () => {
   await expect(merge([record('a'), {...record('b'),eventId:'other'}])).rejects.toThrow();
   expect(await getAllRecords()).toEqual([]);
 });
 it('is idempotent for arbitrary valid batches', async () => {
   await fc.assert(fc.asyncProperty(fc.uniqueArray(fc.integer({min:0,max:19}), {maxLength:20}), async ids => {
     const db=await getDB(); await db.clear('checkin_records');
     const records=ids.map(i=>record(`id-${i}`,event.guests[i].ticketId));
     await merge(records);const before=await getAllRecords();await merge([...records].reverse());
     expect(await getAllRecords()).toEqual(before); expect(await countDistinctTickets()).toBe(ids.length);
   }), {numRuns:30});
 });
 it('converges regardless of cross-gate import order', async () => {
   const records=[record('a'),record('b','TKT-001','Gate B'),record('c','TKT-002')];
   await merge(records);const forward=await getAllRecords();const db=await getDB();await db.clear('checkin_records');
   await merge([...records].reverse());expect(await getAllRecords()).toEqual(forward);
 });
});
describe('QR exchange integrity', () => {
 it('round trips arbitrary batches within the byte budget even with Unicode gate names', () => {
   fc.assert(fc.property(fc.array(fc.integer({min:0,max:19}), {maxLength:100}), ids => {
     const records=ids.map((i,n)=>record(`id-${n}`,event.guests[i].ticketId,'Ẹnu-ọ̀nà 🟢'));
     const frames=splitIntoFrames(records,event.eventId);
     frames.forEach(f=>expect(new TextEncoder().encode(f).length).toBeLessThanOrEqual(FRAME_SIZE_LIMIT));
     expect(reassembleFrames([...frames].reverse())).toEqual(records);
   }), {numRuns:50});
 });
 it('waits for all frames and ignores repeated scans', () => {
   const frames=splitIntoFrames(Array.from({length:12},(_,i)=>record(`id-${i}`)),event.eventId);
   const c=new FrameCollector();expect(c.add(frames[0],event.eventId)).toBeNull();c.add(frames[0],event.eventId);expect(c.count).toBe(1);
   expect(()=>reassembleFrames([frames[0]])).toThrow('missing');
   let complete: CheckInRecord[] | null=null; for (const f of frames.slice(1)) complete=c.add(f,event.eventId);
   expect(complete).toHaveLength(12);
 });
 it('rejects mixed exports and clears the partial collection', () => {
   const records=Array.from({length:12},(_,i)=>record(`id-${i}`));
   const a=splitIntoFrames(records,event.eventId), b=splitIntoFrames(records,event.eventId);const c=new FrameCollector();
   c.add(a[0],event.eventId);expect(()=>c.add(b[1],event.eventId)).toThrow('Different export');expect(c.count).toBe(0);
 });
 it('rejects oversize records instead of generating an unreadable frame', () => {
   expect(()=>splitIntoFrames([{...record('a'),gateName:'X'.repeat(2000)}],event.eventId)).toThrow('too large');
 });
});
describe('Import validation', () => {
 const payload=(r: CheckInRecord=record('a'))=>({eventId:event.eventId,totalFrames:1,frameIndex:0,records:[r]});
 it('accepts a complete legacy file export',()=>expect(validatePayload(payload(),event.eventId).ok).toBe(true));
 it.each([
   {eventId:'other'}, {totalFrames:0}, {frameIndex:1}, {records:null},
   {records:[{...record('a'),ticketId:'TKT-999'}]},
   {records:[{...record('a'),eventId:'other'}]},
   {records:[{...record('a'),timestamp:'yesterday'}]},
   {records:[{...record('a'),gateName:''}]},
   {records:[{...record('a'),duplicateFlag:'false'}]},
 ])('rejects malformed input %j', fields => expect(validatePayload({...payload(),...fields},event.eventId).ok).toBe(false));
 it('rejects multi-frame data without a snapshot identity',()=>expect(validatePayload({...payload(),totalFrames:2},event.eventId).ok).toBe(false));
});
