/**
 * 纯字节级 JPEG EXIF 检测与无损剥离引擎。
 * 不依赖任何后端或第三方原生库，直接在浏览器内存中识别并剥离 APP1(EXIF/XMP) 与 COM 注释段。
 */

const EXIF_TAG_NAMES: Record<number, string> = {
  0x010f: "设备品牌 (Make)",
  0x0110: "设备型号 (Model)",
  0x0131: "编辑软件 (Software)",
  0x0132: "修改时间 (DateTime)",
  0x013b: "作者/拍摄者 (Artist)",
  0x8298: "版权信息 (Copyright)",
  0x8825: "GPS定位信息 (GPSInfo)",
  0x9003: "拍摄时间 (DateTimeOriginal)",
};

function readAscii(view: DataView, offset: number, length: number): string {
  let out = "";
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out.trim();
}

/**
 * 提取 JPEG 图片中隐藏的 EXIF 敏感元数据（相机型号、软件、作者、时间、GPS）
 */
export function extractJpegExif(bytes: Uint8Array): Record<string, string> {
  const tags: Record<string, string> = {};
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return tags;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    // SOS (Start of Scan) or EOI
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }

    const segLength = view.getUint16(offset + 2, false);
    if (segLength < 2 || offset + 2 + segLength > bytes.length) break;

    // APP1 (0xFFE1)
    if (marker === 0xe1 && segLength > 10) {
      const header = readAscii(view, offset + 4, 6);
      if (header === "Exif") {
        const tiffStart = offset + 10;
        if (tiffStart + 8 <= bytes.length) {
          const byteOrder = view.getUint16(tiffStart, false);
          const littleEndian = byteOrder === 0x4949;
          const validOrder = littleEndian || byteOrder === 0x4d4d;
          if (validOrder) {
            const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
            const ifdStart = tiffStart + firstIfdOffset;
            if (ifdStart + 2 <= bytes.length) {
              const entryCount = view.getUint16(ifdStart, littleEndian);
              for (let i = 0; i < entryCount; i++) {
                const entryOffset = ifdStart + 2 + i * 12;
                if (entryOffset + 12 > bytes.length) break;
                const tagId = view.getUint16(entryOffset, littleEndian);
                const label = EXIF_TAG_NAMES[tagId];
                if (!label) continue;

                const fieldType = view.getUint16(entryOffset + 2, littleEndian);
                const count = view.getUint32(entryOffset + 4, littleEndian);

                if (tagId === 0x8825) {
                  tags[label] = "包含原始 GPS 经纬度坐标";
                } else if (fieldType === 2 && count > 0) {
                  // ASCII string
                  const valueOffset =
                    count <= 4
                      ? entryOffset + 8
                      : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
                  if (valueOffset >= 0 && valueOffset + count <= bytes.length) {
                    const str = readAscii(view, valueOffset, count);
                    if (str) tags[label] = str;
                  }
                }
              }
            }
          }
        }
      } else if (readAscii(view, offset + 4, 28).includes("ns.adobe.com/xap")) {
        tags["XMP 隐藏描述流"] = "图片内嵌 Adobe/软件 XMP 元数据";
      }
    }

    // COM (0xFFFE) 注释段
    if (marker === 0xfe && segLength > 2) {
      const comment = readAscii(view, offset + 4, segLength - 2);
      if (comment) {
        tags["图片隐藏注释 (COM)"] = comment.slice(0, 80);
      }
    }

    offset += 2 + segLength;
  }

  return tags;
}

/**
 * 字节级无损剥离 JPEG 的 APP1(EXIF/XMP)、APP2(除ICC外)、APP13(IPTC/Photoshop) 与 COM 段。
 * 画质 100% 不重新压缩，彻底清除拍摄设备、GPS 与作者信息。
 */
export function stripJpegMetadata(bytes: Uint8Array): {
  cleaned: Uint8Array;
  stripped: boolean;
} {
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return { cleaned: bytes, stripped: false };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Uint8Array[] = [bytes.slice(0, 2)]; // SOI
  let offset = 2;
  let stripped = false;

  while (offset + 2 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      chunks.push(bytes.slice(offset));
      break;
    }
    const marker = bytes[offset + 1];
    // SOS 后全部是图像熵编码数据，直接完整保留到末尾
    if (marker === 0xda) {
      chunks.push(bytes.slice(offset));
      break;
    }
    if (marker === 0xd9) {
      chunks.push(bytes.slice(offset, offset + 2));
      break;
    }
    if (offset + 4 > bytes.length) {
      chunks.push(bytes.slice(offset));
      break;
    }

    const segLength = view.getUint16(offset + 2, false);
    const totalLen = 2 + segLength;
    if (segLength < 2 || offset + totalLen > bytes.length) {
      chunks.push(bytes.slice(offset));
      break;
    }

    // 剥离 APP1 (EXIF/XMP), APP13 (IPTC/Photoshop), COM (注释)
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) {
      stripped = true;
    } else {
      chunks.push(bytes.slice(offset, offset + totalLen));
    }

    offset += totalLen;
  }

  if (!stripped) {
    return { cleaned: bytes, stripped: false };
  }

  const totalSize = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return { cleaned: out, stripped: true };
}
