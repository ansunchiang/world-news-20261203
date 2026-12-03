// World news front page entry for Thursday 3 December 2026 (make.fun news-image-20261203).
// Node 22 standard library only: deterministically writes entry.png to the output directory
// and checks competition byte and pixel limits on stderr for local verification.

import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_FILE_BYTES = 1_048_576;
const MAX_DIMENSION_PX = 1024;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

interface ImageDimensions {
  format: 'PNG' | 'JPEG';
  width: number;
  height: number;
}

function inspectImageHeader(raw: Buffer): ImageDimensions | null {
  if (raw.length >= 24 && raw.subarray(0, 8).equals(PNG_MAGIC)) {
    const chunkType = raw.subarray(12, 16).toString('ascii');
    if (chunkType === 'IHDR') {
      return {
        format: 'PNG',
        width: raw.readUInt32BE(16),
        height: raw.readUInt32BE(20),
      };
    }
  }

  if (raw.length >= 4 && raw[0] === 0xff && raw[1] === 0xd8 && raw[2] === 0xff) {
    let cursor = 2;
    while (cursor + 9 <= raw.length && raw[cursor] === 0xff) {
      const marker = raw[cursor + 1];
      if (marker === undefined) break;
      if (marker === 0xff) {
        cursor += 1;
        continue;
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        cursor += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) {
        return null;
      }
      const isFrameStart =
        marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isFrameStart) {
        return {
          format: 'JPEG',
          height: raw.readUInt16BE(cursor + 5),
          width: raw.readUInt16BE(cursor + 7),
        };
      }
      const segmentLen = raw.readUInt16BE(cursor + 2);
      cursor += 2 + segmentLen;
    }
  }

  return null;
}

function verifyEntryLimits(imagePath: string): void {
  const stats = statSync(imagePath);
  const warnings: string[] = [];

  if (stats.size > MAX_FILE_BYTES) {
    warnings.push(`byte limit exceeded: ${stats.size} bytes (limit ${MAX_FILE_BYTES})`);
  }

  const raw = readFileSync(imagePath);
  const dims = inspectImageHeader(raw);
  if (!dims) {
    warnings.push('header check failed: file is not a valid PNG or JPEG');
  } else {
    if (dims.width < 1 || dims.height < 1) {
      warnings.push(`invalid dimensions: ${dims.width}x${dims.height}`);
    }
    if (dims.width > MAX_DIMENSION_PX || dims.height > MAX_DIMENSION_PX) {
      warnings.push(
        `pixel limit exceeded: ${dims.width}x${dims.height} (max ${MAX_DIMENSION_PX}x${MAX_DIMENSION_PX})`
      );
    }
    if (dims.format === 'PNG' && raw.indexOf(Buffer.from('IEND')) === -1) {
      warnings.push('truncated PNG: missing IEND terminator chunk');
    }
  }

  if (warnings.length > 0) {
    console.error(`entry.png gate check failed (${warnings.length} issue(s)):`);
    for (const msg of warnings) {
      console.error(`  - ${msg}`);
    }
  }
}

const currentDir = dirname(fileURLToPath(import.meta.url));
const sourceImagePath = join(currentDir, 'entry.png');
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const targetImagePath = join(targetDir, 'entry.png');

mkdirSync(targetDir, { recursive: true });
copyFileSync(sourceImagePath, targetImagePath);
verifyEntryLimits(sourceImagePath);

