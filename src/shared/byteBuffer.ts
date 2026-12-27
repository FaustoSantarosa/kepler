// @file Compact binary writing/reading: variable-length integers (small numbers take 1 byte), signed via zigzag, short strings.

export interface ByteBufferWriter {
  bytes: Uint8Array;
  length: number;
}

export interface ByteBufferReader {
  bytes: Uint8Array;
  offset: number;
}

export function byteBuffer_writer(): ByteBufferWriter {
  return { bytes: new Uint8Array(256), length: 0 };
}

export function byteBuffer_reader(bytes: Uint8Array): ByteBufferReader {
  return { bytes, offset: 0 };
}

/** Unsigned integer up to 2^53, 7 bits per byte. */
export function byteBuffer_writeUint(w: ByteBufferWriter, value: number): void {
  let v = Math.max(0, Math.floor(value));
  do {
    let byte = v % 128;
    v = Math.floor(v / 128);
    if (v > 0) byte |= 0x80;
    byteBuffer_push(w, byte);
  } while (v > 0);
}

/** Signed integer (zigzag: 0,-1,1,-2… -> 0,1,2,3…). */
export function byteBuffer_writeInt(w: ByteBufferWriter, value: number): void {
  byteBuffer_writeUint(w, value >= 0 ? value * 2 : -value * 2 - 1);
}

export function byteBuffer_writeString(w: ByteBufferWriter, text: string): void {
  const encoded = new TextEncoder().encode(text);
  byteBuffer_writeUint(w, encoded.length);
  for (const byte of encoded) byteBuffer_push(w, byte);
}

export function byteBuffer_readUint(r: ByteBufferReader): number {
  let value = 0;
  let factor = 1;
  for (;;) {
    if (r.offset >= r.bytes.length) throw new Error('byteBuffer: read past the end');
    const byte = r.bytes[r.offset++];
    value += (byte & 0x7f) * factor;
    if ((byte & 0x80) === 0) return value;
    factor *= 128;
  }
}

export function byteBuffer_readInt(r: ByteBufferReader): number {
  const v = byteBuffer_readUint(r);
  return v % 2 === 0 ? v / 2 : -(v + 1) / 2;
}

export function byteBuffer_readString(r: ByteBufferReader): string {
  const length = byteBuffer_readUint(r);
  const slice = r.bytes.subarray(r.offset, r.offset + length);
  r.offset += length;
  return new TextDecoder().decode(slice);
}

export function byteBuffer_writeBytes(w: ByteBufferWriter, bytes: Uint8Array): void {
  byteBuffer_writeUint(w, bytes.length);
  for (const byte of bytes) byteBuffer_push(w, byte);
}

/** A copy, free of the message it came in. */
export function byteBuffer_readBytes(r: ByteBufferReader): Uint8Array {
  const length = byteBuffer_readUint(r);
  if (r.offset + length > r.bytes.length) throw new Error('byteBuffer: read past the end');
  const bytes = r.bytes.slice(r.offset, r.offset + length);
  r.offset += length;
  return bytes;
}

/** The written bytes (a copy-free view). */
export function byteBuffer_done(w: ByteBufferWriter): Uint8Array {
  return w.bytes.subarray(0, w.length);
}

export function byteBuffer_atEnd(r: ByteBufferReader): boolean {
  return r.offset >= r.bytes.length;
}

function byteBuffer_push(w: ByteBufferWriter, byte: number): void {
  if (w.length === w.bytes.length) {
    const bigger = new Uint8Array(w.bytes.length * 2);
    bigger.set(w.bytes);
    w.bytes = bigger;
  }
  w.bytes[w.length++] = byte;
}
