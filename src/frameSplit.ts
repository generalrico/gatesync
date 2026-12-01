import type { CheckInRecord, ExchangePayload } from './types';
import { validatePayload } from './importValidation';
// Conservative byte budget for camera readability, including JSON and frame metadata.
export const FRAME_SIZE_LIMIT = 1200;
const bytes = (s: string) => new TextEncoder().encode(s).length;
export function splitIntoFrames(records: CheckInRecord[], eventId: string): string[] {
  const transferId = crypto.randomUUID();
  const groups: CheckInRecord[][] = [[]];
  const encode = (records: CheckInRecord[], totalFrames: number, frameIndex: number) => JSON.stringify({eventId, transferId, totalFrames, frameIndex, records});
  // Reserve enough digits for the maximum permitted number of frames.
  for (const record of records) {
    if (bytes(encode([record], 10000, 10000)) > FRAME_SIZE_LIMIT) throw new Error('Record is too large for QR exchange. Use file exchange.');
    let group = groups[groups.length - 1];
    if (bytes(encode([...group, record], 10000, 10000)) > FRAME_SIZE_LIMIT) { group = []; groups.push(group); }
    group.push(record);
  }
  if (groups.length > 10000) throw new Error('Too many QR frames. Use file exchange.');
  return groups.map((group, i) => encode(group, groups.length, i));
}

export class FrameCollector {
  private frames = new Map<number, ExchangePayload>();
  get count() { return this.frames.size; }
  get total() { return this.frames.values().next().value?.totalFrames ?? 0; }
  reset() { this.frames.clear(); }
  add(json: string, eventId: string): CheckInRecord[] | null {
    try {
      const result = validatePayload(JSON.parse(json), eventId);
      if (!result.ok) throw new Error(result.error.message);
      const p = result.value;
      const first = this.frames.values().next().value;
      if (first && (first.transferId !== p.transferId || first.totalFrames !== p.totalFrames)) throw new Error('Different export detected. Frames cleared; scan one complete export.');
      const previous = this.frames.get(p.frameIndex);
      if (previous && JSON.stringify(previous) !== JSON.stringify(p)) throw new Error('Conflicting QR frame. Frames cleared; export again.');
      this.frames.set(p.frameIndex, p);
      if (this.count !== p.totalFrames) return null;
      return Array.from(this.frames.values()).sort((a,b) => a.frameIndex-b.frameIndex).flatMap(p => p.records);
    } catch (error) { this.reset(); throw error; }
  }
}
export function reassembleFrames(frames: string[]): CheckInRecord[] {
  if (!frames.length) throw new Error('No frames received.');
  const eventId = (JSON.parse(frames[0]) as ExchangePayload).eventId;
  const collector = new FrameCollector();
  let records: CheckInRecord[] | null = null;
  for (const frame of frames) records = collector.add(frame, eventId);
  if (!records) throw new Error('Some QR frames are missing.');
  return records;
}
