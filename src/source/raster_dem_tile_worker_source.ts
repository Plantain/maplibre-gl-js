import {readScalarDEM} from '../util/dem_image.ts';
import {DEMData} from '../data/dem_data.ts';
import {RGBAImage} from '../util/image.ts';
import {getImageData, isImageBitmap} from '../util/util.ts';

import type {Actor} from '../util/actor.ts';
import type {
    WorkerDEMTileParameters,
    TileParameters
} from './worker_source.ts';

export class RasterDEMTileWorkerSource {
    actor: Actor;
    loaded: {[_: string]: DEMData};

    constructor() {
        this.loaded = {};
    }

    async loadTile(params: WorkerDEMTileParameters): Promise<DEMData | null> {
        const {uid, encoding, rawImageData, redFactor, greenFactor, blueFactor, baseShift} = params;
        const width = rawImageData.width + 4;
        const height = rawImageData.height + 4;
        let imagePixels = rawImageData;
        if (isImageBitmap(rawImageData)) {
            try {
                imagePixels = params.demEncoding ? readScalarDEM(rawImageData, params.demEncoding, 2) :
                    new RGBAImage({width, height}, await getImageData(rawImageData, -2, -2, width, height));
            } finally {
                rawImageData.close();
            }
        }
        const dem = new DEMData(uid, imagePixels as Exclude<typeof imagePixels, ImageBitmap>, encoding, redFactor, greenFactor, blueFactor, baseShift);
        this.loaded ||= {};
        this.loaded[uid] = dem;
        return dem;
    }

    removeTile(params: TileParameters): void {
        const loaded = this.loaded,
            uid = params.uid;
        if (loaded?.[uid]) {
            delete loaded[uid];
        }
    }
}
