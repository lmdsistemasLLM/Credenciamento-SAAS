const QRCode = require('qrcode');
const { PNG } = require('pngjs');

const QUIET_ZONE_MODULES = 4;
const ERROR_CORRECTION = 'H';
const BIT_ORDER = 'MSB_FIRST';
const BITMAP_MODE = 0;

function pixelMask(x, bitOrder = BIT_ORDER) {
  return bitOrder === 'LSB_FIRST'
    ? 1 << (x % 8)
    : 0x80 >> (x % 8);
}

function packBitmapNormal({ width, height, isDark, bitOrder = BIT_ORDER }) {
  const widthBytes = Math.ceil(width / 8);
  // TSPL BITMAP: 0 prints black and 1 leaves white in OVERWRITE mode.
  // Starting at 0xff also guarantees that byte-alignment padding stays white.
  const bitmap = Buffer.alloc(widthBytes * height, 0xff);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isDark(x, y)) continue;
      const byteIndex = (y * widthBytes) + Math.floor(x / 8);
      bitmap[byteIndex] &= (~pixelMask(x, bitOrder)) & 0xff;
    }
  }
  return { bitmap, widthBytes };
}

function packBitmapInverted({ width, height, isDark, bitOrder = BIT_ORDER }) {
  const widthBytes = Math.ceil(width / 8);
  const bitmap = Buffer.alloc(widthBytes * height, 0x00);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isDark(x, y)) continue;
      const byteIndex = (y * widthBytes) + Math.floor(x / 8);
      bitmap[byteIndex] |= pixelMask(x, bitOrder);
    }
  }
  return { bitmap, widthBytes };
}

function isTsplDarkPixel(bitmap, widthBytes, x, y, bitOrder = BIT_ORDER) {
  const byteIndex = (y * widthBytes) + Math.floor(x / 8);
  return (bitmap[byteIndex] & pixelMask(x, bitOrder)) === 0;
}

function buildDiagnosticPng({ bitmap, width, height, widthBytes, bitOrder = BIT_ORDER }) {
  const png = new PNG({ width, height, colorType: 0, inputColorType: 0 });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const color = isTsplDarkPixel(bitmap, widthBytes, x, y, bitOrder) ? 0 : 255;
      const offset = ((y * width) + x) * 4;
      png.data[offset] = color;
      png.data[offset + 1] = color;
      png.data[offset + 2] = color;
      png.data[offset + 3] = 255;
    }
  }
  return PNG.sync.write(png, { colorType: 0 });
}

function countDarkPixels(bitmap, width, height, widthBytes) {
  let darkPixelCount = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isTsplDarkPixel(bitmap, widthBytes, x, y)) darkPixelCount += 1;
    }
  }
  return darkPixelCount;
}

function buildBitmapTestPattern(kind, width = 64, height = 64) {
  const isDark = (x, y) => {
    if (kind === 'square') {
      return x >= 22 && x < 42 && y >= 22 && y < 42;
    }
    if (kind === 'checkerboard') {
      return (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0;
    }
    if (kind === 'orientation') {
      return (x === 0 && y === 0)
        || (x === width - 1 && y === 0)
        || (x === 0 && y === height - 1);
    }
    throw new Error(`Padrao bitmap desconhecido: ${kind}`);
  };
  return {
    ...packBitmapNormal({ width, height, isDark }),
    width,
    height,
    kind
  };
}

function buildQrBitmap(content, {
  dotsPerMm = 203 / 25.4,
  regionMm = 22,
  matrixAreaMm = 20
} = {}) {
  const safeContent = String(content || '').trim();
  if (!/^https:\/\/wa\.me\/\d+$/.test(safeContent)) {
    const error = new Error('Nao foi possivel gerar o QR Code da etiqueta.');
    error.code = 'QR_BITMAP_GENERATION_FAILED';
    throw error;
  }

  try {
    const qr = QRCode.create(safeContent, {
      errorCorrectionLevel: ERROR_CORRECTION
    });
    const moduleCount = qr.modules.size;
    const totalModules = moduleCount + (QUIET_ZONE_MODULES * 2);
    const availableMatrixDots = Math.max(1, Math.floor(matrixAreaMm * dotsPerMm));
    const moduleDots = Math.floor(availableMatrixDots / totalModules);
    if (moduleDots < 1) {
      throw new Error('A matriz QR nao cabe na regiao configurada.');
    }

    const bitmapWidth = totalModules * moduleDots;
    const bitmapHeight = bitmapWidth;
    const widthBytes = Math.ceil(bitmapWidth / 8);
    const packedWidthDots = widthBytes * 8;
    const packed = packBitmapNormal({
      width: bitmapWidth,
      height: bitmapHeight,
      isDark: (x, y) => {
        const moduleX = Math.floor(x / moduleDots) - QUIET_ZONE_MODULES;
        const moduleY = Math.floor(y / moduleDots) - QUIET_ZONE_MODULES;
        return moduleX >= 0
          && moduleY >= 0
          && moduleX < moduleCount
          && moduleY < moduleCount
          && qr.modules.get(moduleY, moduleX);
      }
    });
    const bitmap = packed.bitmap;
    const darkPixelCount = countDarkPixels(bitmap, bitmapWidth, bitmapHeight, widthBytes);
    const paddingBitsPerRow = packedWidthDots - bitmapWidth;
    const middleRowOffset = Math.floor(bitmapHeight / 2) * widthBytes;
    const rowHex = (offset) => bitmap.subarray(offset, offset + widthBytes).toString('hex');
    const diagnosticPng = buildDiagnosticPng({
      bitmap,
      width: bitmapWidth,
      height: bitmapHeight,
      widthBytes
    });

    const regionDots = Math.max(packedWidthDots, Math.round(regionMm * dotsPerMm));
    const offsetDots = Math.max(0, Math.floor((regionDots - packedWidthDots) / 2));

    return {
      bitmap,
      diagnosticPng,
      widthBytes,
      bitmapWidth,
      bitmapHeight,
      packedWidthDots,
      regionDots,
      offsetDots,
      contentLength: Buffer.byteLength(safeContent, 'ascii'),
      estimatedVersion: qr.version,
      moduleCount,
      errorCorrection: ERROR_CORRECTION,
      maskPattern: qr.maskPattern,
      moduleDots,
      renderedQrDots: bitmapWidth,
      quietZoneModules: QUIET_ZONE_MODULES,
      quietZoneDots: QUIET_ZONE_MODULES * moduleDots,
      physicalWidthMm: Number((bitmapWidth / dotsPerMm).toFixed(2)),
      physicalHeightMm: Number((bitmapHeight / dotsPerMm).toFixed(2)),
      packedPhysicalWidthMm: Number((packedWidthDots / dotsPerMm).toFixed(2)),
      diagnostic: {
        widthDots: bitmapWidth,
        heightDots: bitmapHeight,
        bytesPerRow: widthBytes,
        totalBytes: bitmap.length,
        darkPixelCount,
        lightPixelCount: (bitmapWidth * bitmapHeight) - darkPixelCount,
        paddingBitsPerRow,
        firstRowHex: rowHex(0),
        middleRowHex: rowHex(middleRowOffset),
        lastRowHex: rowHex((bitmapHeight - 1) * widthBytes),
        bitmapMode: BITMAP_MODE,
        bitOrder: BIT_ORDER,
        inverted: false
      }
    };
  } catch (cause) {
    if (cause?.code === 'QR_BITMAP_GENERATION_FAILED') throw cause;
    const error = new Error('Nao foi possivel gerar o QR Code da etiqueta.');
    error.code = 'QR_BITMAP_GENERATION_FAILED';
    error.cause = cause;
    throw error;
  }
}

module.exports = {
  buildQrBitmap,
  buildBitmapTestPattern,
  buildDiagnosticPng,
  isTsplDarkPixel,
  packBitmapInverted,
  packBitmapNormal,
  BITMAP_MODE,
  BIT_ORDER,
  ERROR_CORRECTION,
  QUIET_ZONE_MODULES
};
