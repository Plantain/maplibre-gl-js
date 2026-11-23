import {describe, expect, test} from 'vitest';
import {compactHeights, fromHalf, toHalf} from './dem_image.ts';
import {DEMData} from '../data/dem_data.ts';
import {RGBAImage} from './image.ts';
import {serialize, deserialize} from './web_worker_transfer.ts';

describe('scalar DEM heights', () => {
    test('round-trips every finite binary16 pattern and rounds ties to even', () => {
        for (let bits = 0; bits < 65536; bits++) {
            if ((bits & 0x7c00) === 0x7c00) continue;
            expect(toHalf(fromHalf(bits))).toBe(bits);
        }
        expect(fromHalf(toHalf(2049))).toBe(2048);
        expect(fromHalf(toHalf(2051))).toBe(2052);
        expect(compactHeights(new Float32Array([123.1]))).toBeInstanceOf(Float32Array);
    });

    test('samples, pads and transfers half-float elevations', () => {
        const pixels = new Uint16Array(36);
        pixels.set([toHalf(-10), toHalf(100)], 14);
        pixels.set([toHalf(200), toHalf(400)], 20);
        const dem = new DEMData('half', {width: 6, height: 6, data: pixels}, 'mapbox');
        expect(dem.min).toBe(-10);
        expect(dem.max).toBe(400);
        expect(dem.get(-2, -2)).toBe(-10);
        expect(dem.get(3, 3)).toBe(400);
        expect(dem.sampleBilinear(0.5, 0.5)).toBe(172.5);
        const transfers: Transferable[] = [];
        const copy = deserialize(serialize(dem, transfers)) as DEMData;
        expect(transfers).toEqual([pixels.buffer]);
        expect(copy.get(1, 1)).toBe(400);
        expect(copy.getPixels().data.byteLength).toBe(72);
    });

    test('preserves mixed WebP and scalar borders in metres', () => {
        const half = new DEMData('half', {width: 6, height: 6, data: new Uint16Array(36).fill(toHalf(120.0625))}, 'mapbox');
        const rgba = new RGBAImage({width: 6, height: 6});
        for (let i = 0; i < 36; i++) rgba.data.set([1, 135, 31, 255], i * 4);
        const webp = new DEMData('webp', rgba, 'mapbox');
        const reference = webp.get(0, 0);
        webp.backfillBorder(half, 1, 0);
        expect(webp.get(2, 0)).toBe(120.0625);
        expect(webp.get(0, 0)).toBeCloseTo(reference, 4);
        half.backfillBorder(webp, -1, 0);
        expect(half.get(-1, 0)).toBeCloseTo(reference, 4);
        expect(half.storage).toBe('float32');
    });
});
