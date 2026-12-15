import { Color } from "three";
import { describe, expect, it } from "vitest";

import ColorRamp from "src/colorizer/ColorRamp";
import type Dataset from "src/colorizer/Dataset";
import Track from "src/colorizer/Track";
import { DrawMode, SelectionOutlineColorMode, TrackPathColorMode } from "src/colorizer/types";
import { computeTrackLinePointsAndIds, getTrackPathRenderInfo } from "src/colorizer/utils/data_utils";
import type { TrackPathParams } from "src/colorizer/viewport/tracks/types";
import { makeMockDataset } from "tests/utils";

async function setup(): Promise<{ dataset: Dataset; params: TrackPathParams }> {
  const dataset = await makeMockDataset({ frames: ["frame0.json"], features: [] });
  dataset.centroids = new Float32Array([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
  const ramp = new ColorRamp(["#000000", "#ffffff"]);
  const color = new Color("#ff00ff");
  const params: TrackPathParams = {
    dataset,
    track: null,
    featureKey: null,
    colorRamp: ramp,
    colorRampRange: [0, 1],
    categoricalPaletteRamp: ramp,
    outlierDrawSettings: { mode: DrawMode.USE_COLOR, color },
    outlineColor: color,
    outlineColorMode: SelectionOutlineColorMode.USE_CUSTOM_COLOR,
    outOfRangeDrawSettings: { mode: DrawMode.USE_COLOR, color },
    inRangeLUT: new Uint8Array(5).fill(1),
    showTrackPath: true,
    showTrackPathBreaks: false,
    trackPathColor: color,
    trackPathColorRamp: ramp,
    trackPathWidthPx: 1.5,
    trackPathColorMode: TrackPathColorMode.USE_OUTLINE_COLOR,
    trackPathPastSteps: 25,
    trackPathFutureSteps: 0,
    showAllTrackPathPastSteps: true,
    showAllTrackPathFutureSteps: false,
    persistTrackPathWhenOutOfRange: false,
    trackPathOverlayOpacity: 30,
  };
  return { dataset, params };
}

function makeTrack(times: number[], ids: number[] = times): Track {
  return new Track(1, times, ids, ids.flatMap((id) => [id, id, id]), []);
}

describe("track paths", () => {
  it("keeps segment positions, IDs and visible range aligned, including gaps", async () => {
    const { dataset, params } = await setup();
    const track = makeTrack([0, 2, 4], [0, 2, 4]);
    const bridged = computeTrackLinePointsAndIds(dataset, track, false);
    const broken = computeTrackLinePointsAndIds(dataset, track, true);

    expect(bridged.ids).toEqual([0, 0, 0, 2, 2, 2, 2, 4]);
    expect(broken.ids).toEqual([0, 0, 0, 0, 2, 2, 2, 2]);
    expect(bridged.points.length).toBe(bridged.ids.length * 3);
    expect(broken.points.length).toBe(broken.ids.length * 3);
    expect(getTrackPathRenderInfo({ ...params, track }, 4).endingInstance).toBe(4);
    expect(getTrackPathRenderInfo({ ...params, track, showAllTrackPathPastSteps: false }, 4).endingInstance).toBe(4);
    expect(getTrackPathRenderInfo({ ...params, track, showAllTrackPathFutureSteps: true }, 0).endingInstance).toBe(4);
  });

  it("draws no segments for a single-frame track or a track without centroids", async () => {
    const { dataset, params } = await setup();
    const track = makeTrack([0]);
    const line = computeTrackLinePointsAndIds(dataset, track, false);
    expect(line.ids).toEqual([]);
    expect(line.points.length).toBe(0);
    expect(getTrackPathRenderInfo({ ...params, track }, 0).endingInstance).toBe(0);
    const noCentroids = new Track(2, [0, 1, 2], [0, 1, 2], [], []);
    noCentroids.centroids = [];
    expect(getTrackPathRenderInfo({ ...params, track: noCentroids }, 1).endingInstance).toBe(0);
  });
});
