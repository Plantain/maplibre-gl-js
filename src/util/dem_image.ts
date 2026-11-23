/** Describes grayscale image samples whose numeric values encode metres. */
export type DEMImageEncoding = {offset: number; scale: number; bitDepth: 8 | 16};

/** A single channel of heights in metres, with optional caller-provided padding. */
export type ScalarDEMImage = {width: number; height: number; data: Uint16Array | Float32Array};

/** Rounds an exact positive value to the nearest even integer. */
function roundEven(value: number): number {
    const floor = Math.floor(value);
    const fraction = value - floor;
    return floor + (fraction > 0.5 || (fraction === 0.5 && floor % 2 !== 0) ? 1 : 0);
}

/** Encodes IEEE binary16 without requiring Float16Array on older browsers. */
export function toHalf(value: number): number {
    const sign = value < 0 || Object.is(value, -0) ? 0x8000 : 0;
    const magnitude = Math.abs(value);
    if (Number.isNaN(value)) return 0x7e00;
    if (magnitude >= 65520) return sign | 0x7c00;
    if (magnitude < 2 ** -14) return sign | roundEven(magnitude * 2 ** 24);
    const exponent = Math.floor(Math.log2(magnitude));
    return sign | (((exponent + 15) << 10) + roundEven((magnitude / 2 ** exponent - 1) * 1024));
}

/** Decodes IEEE binary16 to a JavaScript number. */
export function fromHalf(bits: number): number {
    const sign = bits & 0x8000 ? -1 : 1;
    const exponent = (bits >> 10) & 31;
    const mantissa = bits & 1023;
    if (exponent === 31) return mantissa ? NaN : sign * Infinity;
    return sign * (exponent ? (1 + mantissa / 1024) * 2 ** (exponent - 15) : mantissa * 2 ** -24);
}

/** Chooses compact storage only when rounding stays within the given metre budget. */
export function compactHeights(heights: Float32Array, maxError = 0): Uint16Array | Float32Array {
    const half = new Uint16Array(heights.length);
    for (let i = 0; i < heights.length; i++) {
        if (!Number.isFinite(heights[i])) throw new Error('Non-finite DEM height');
        half[i] = toHalf(heights[i]);
        if (Math.abs(fromHalf(half[i]) - heights[i]) > maxError) return heights;
    }
    return half;
}

/**
 * Reads a grayscale DEM without reducing high-bit-depth images to RGBA8.
 * The caller owns the image and closes it after extraction. JXL tiles have
 * already been validated for the final binary16 rounding by their publisher.
 */
export function readScalarDEM(image: ImageBitmap | HTMLImageElement, encoding: DEMImageEncoding, padding = 0): ScalarDEMImage {
    if (!Number.isFinite(encoding.offset) || !Number.isFinite(encoding.scale) || encoding.scale <= 0) throw new Error('Invalid DEM scale');
    const width = image.width + padding * 2;
    const height = image.height + padding * 2;
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const settings = {colorType: encoding.bitDepth === 16 ? 'float16' : 'unorm8', colorSpace: 'srgb', willReadFrequently: true} as const;
    const context = canvas.getContext('2d', settings) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
    if (!context) throw new Error('DEM canvas unavailable');
    try {
        context.drawImage(image, padding, padding);
        const options = {colorSpace: 'srgb', pixelFormat: encoding.bitDepth === 16 ? 'rgba-float16' : 'rgba-unorm8'} as const;
        const pixels = context.getImageData(0, 0, width, height, options).data;
        if (encoding.bitDepth === 16 && pixels.BYTES_PER_ELEMENT !== 2) throw new Error('High-precision DEM readback unavailable');
        const data = new Uint16Array(width * height);
        const divisor = encoding.bitDepth === 16 ? 1 : 255;
        for (let y = padding; y < height - padding; y++) {
            for (let x = padding; x < width - padding; x++) {
                const i = y * width + x;
                const value = pixels[i * 4] / divisor * encoding.scale + encoding.offset;
                data[i] = toHalf(value);
                if (!Number.isFinite(fromHalf(data[i]))) throw new Error('DEM height exceeds binary16 range');
            }
        }
        return {width, height, data};
    } finally {
        canvas.width = canvas.height = 1;
    }
}
