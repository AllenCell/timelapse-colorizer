import { Color } from "three";
import type { StateCreator } from "zustand";

import type { ChannelSource } from "src/colorizer/Dataset";
import {
  type BackdropChannelLoadResult,
  ChannelRangePreset,
  type ChannelSetting,
  type TCZYX,
  type VolumeLoadResult,
} from "src/colorizer/types";
import {
  decodeInt,
  decodeMaybeChannelSetting,
  encodeChannelSetting,
  isChannelKey,
  UrlParam,
} from "src/colorizer/utils/url_utils";
import type { SerializedStoreData, SubscribableStore } from "src/state/types";
import { addDerivedStateSubscriber } from "src/state/utils/store_utils";

import type { CollectionSlice } from "./collection_slice";
import type { DatasetSlice } from "./dataset_slice";

const WHITE = new Color(1, 1, 1);
const MAGENTA = new Color(1, 0, 1);
const CYAN = new Color(0, 1, 1);
const YELLOW = new Color(1, 1, 0);
const GREEN = new Color(0, 1, 0);

const ONE_CHANNEL_PALETTE = [WHITE];
const TWO_CHANNEL_PALETTE = [MAGENTA, GREEN];
const THREE_CHANNEL_PALETTE = [MAGENTA, CYAN, YELLOW];

function getDefaultColorForChannel(index: number, totalChannels: number): Color {
  if (totalChannels <= 1) {
    return ONE_CHANNEL_PALETTE[0];
  } else if (totalChannels === 2) {
    return TWO_CHANNEL_PALETTE[index] ?? WHITE;
  } else {
    return THREE_CHANNEL_PALETTE[index] ?? WHITE;
  }
}

function getDefaultChannelSetting(index: number, totalChannels: number, backdropData?: ChannelSource): ChannelSetting {
  return {
    visible: false,
    color: getDefaultColorForChannel(index, totalChannels),
    opacity: 1,
    // Null values mean that this should be initialized with loaded data
    min: backdropData?.min ?? null,
    max: backdropData?.max ?? null,
    dataMin: null,
    dataMax: null,
  };
}

export type ChannelSliceState = {
  channelSettings: ChannelSetting[];

  loadedScaleLevel: number | null;
  useExactScaleLevel: boolean;
  targetScaleLevel: number | null;
  multiscaleLevels: TCZYX<number>[];

  // Stored callbacks:
  getChannelDataRange: (channelIndex: number) => null | [number, number];
  applyChannelRangePreset: (channelIndex: number, preset: ChannelRangePreset) => void;
};

export type ChannelSliceSerializableState = Pick<
  ChannelSliceState,
  "channelSettings" | "targetScaleLevel" | "useExactScaleLevel"
>;

export type ChannelSliceActions = {
  setTargetScaleLevel: (scaleLevel: number | null) => void;
  setUseExactScaleLevel: (useExact: boolean) => void;

  updateChannelSettings: (index: number, settings: Partial<ChannelSetting>) => void;
  setGetChannelDataRangeCallback: (callback: (channelIndex: number) => null | [number, number]) => void;
  setApplyChannelRangePresetCallback: (callback: (channelIndex: number, preset: ChannelRangePreset) => void) => void;
  /**
   * Updates the channel range settings using loaded volume data. Initializes
   * min and max ramp if not already set, and updates dataMin and dataMax to
   * reflect the min and max across all loaded volumes.
   */
  updateChannelRangeWithVolumeData: (loadResult: BackdropChannelLoadResult) => void;
  updateVolumeScales: (loadResult: VolumeLoadResult) => void;
};

export type ChannelSlice = ChannelSliceState & ChannelSliceActions;

export const createChannelSlice: StateCreator<ChannelSlice, [], [], ChannelSlice> = (set, get) => ({
  channelSettings: [],
  getChannelDataRange: () => {
    return null;
  },
  applyChannelRangePreset: () => {},
  loadedScaleLevel: null,
  useExactScaleLevel: false,
  targetScaleLevel: null,
  multiscaleLevels: [],

  // Actions
  setTargetScaleLevel: (scaleLevel) => set({ targetScaleLevel: scaleLevel }),
  setUseExactScaleLevel: (useExact) => set({ useExactScaleLevel: useExact }),
  updateChannelSettings: (index, settings) => {
    set((state) => {
      const newSettings = [...state.channelSettings];
      if (newSettings[index]) {
        newSettings[index] = { ...newSettings[index], ...settings };
      }
      return { channelSettings: newSettings };
    });
  },
  updateVolumeScales: (loadResult: VolumeLoadResult) => {
    set((state) => {
      let targetScaleLevel = state.targetScaleLevel;
      if (targetScaleLevel === null) {
        // Initialize target scale level if not set
        targetScaleLevel = loadResult.loadedScaleLevel;
      }
      // Clamp target scale level
      const maxScaleLevel = loadResult.multiscaleLevels.length - 1;
      targetScaleLevel = Math.min(Math.max(targetScaleLevel, 0), maxScaleLevel);
      return {
        targetScaleLevel: targetScaleLevel,
        loadedScaleLevel: loadResult.loadedScaleLevel,
        multiscaleLevels: loadResult.multiscaleLevels,
      };
    });
  },
  updateChannelRangeWithVolumeData: (loadResult: BackdropChannelLoadResult) => {
    let channelSetting = get().channelSettings[loadResult.backdropIdx];
    if (!channelSetting) {
      return;
    }
    // Apply default range preset to range if not set. (This needs to happen
    // outside of `set()` since `applyChannelRangePreset()` updates state.)
    if (channelSetting.min === null || channelSetting.max === null) {
      get().applyChannelRangePreset(loadResult.backdropIdx, ChannelRangePreset.DEFAULT);
    }
    // Update data min and max with new loaded data, so they represent the min
    // + max across all previously loaded volumes.
    set((state) => {
      // Re-fetch channel setting in case of changes
      channelSetting = state.channelSettings[loadResult.backdropIdx];
      if (!channelSetting) {
        return {};
      }
      const dataMin = Math.min(channelSetting.dataMin ?? loadResult.dataMin, loadResult.dataMin);
      const dataMax = Math.max(channelSetting.dataMax ?? loadResult.dataMax, loadResult.dataMax);
      if (channelSetting.dataMin !== dataMin || channelSetting.dataMax !== dataMax) {
        const newSettings = [...state.channelSettings];
        newSettings[loadResult.backdropIdx] = {
          ...newSettings[loadResult.backdropIdx],
          dataMin,
          dataMax,
        };
        return { channelSettings: newSettings };
      }
      return {};
    });
  },
  // Callback setters
  setGetChannelDataRangeCallback: (callback) => set({ getChannelDataRange: callback }),
  setApplyChannelRangePresetCallback: (callback) => set({ applyChannelRangePreset: callback }),
});

export const addChannelDerivedStateSubscribers = (
  store: SubscribableStore<ChannelSlice & DatasetSlice & CollectionSlice>
): void => {
  // When the collection changes:
  // - Reset the channel settings.
  // - Reset scale level selection and set to automatic (in case of large volume
  //   data)
  addDerivedStateSubscriber(
    store,
    (state) => state.collection,
    () => {
      const backdropData = store.getState().dataset?.frames3d?.backdrops ?? [];
      const newChannelSettings = backdropData.map((backdrop, index) => {
        return getDefaultChannelSetting(index, backdropData.length, backdrop);
      });
      return {
        channelSettings: newChannelSettings,
        loadedScaleLevel: null,
        multiscaleLevels: [],
        targetScaleLevel: null,
        useExactScaleLevel: false,
      };
    }
  );

  // When the dataset updates:
  // - Create a number of default channel settings equal to the number of
  // backdrop channels in the dataset.
  // - Preserve existing settings for channels that currently exist.
  // - Clear stored scale level data.
  addDerivedStateSubscriber(
    store,
    (state) => ({ dataset: state.dataset }),
    ({ dataset }) => {
      const backdropData = dataset?.frames3d?.backdrops ?? [];
      const newChannelSettings = backdropData.map((backdrop, index) => {
        const defaultSettings = getDefaultChannelSetting(index, backdropData.length, backdrop);
        const currentSettings = store.getState().channelSettings[index] ?? {};
        return { ...defaultSettings, ...currentSettings };
      });

      return { channelSettings: newChannelSettings, loadedScaleLevel: null, multiscaleLevels: [] };
    }
  );
};

export const serializeChannelSlice = (slice: Partial<ChannelSliceSerializableState>): SerializedStoreData => {
  const channelSettings = slice.channelSettings;
  const ret: SerializedStoreData = {};

  channelSettings?.forEach((setting, index) => {
    ret[`c${index}`] = encodeChannelSetting(setting);
  });

  if (slice.targetScaleLevel !== undefined && slice.targetScaleLevel !== null && slice.useExactScaleLevel) {
    ret[UrlParam.TARGET_SCALE_LEVEL] = slice.targetScaleLevel.toString();
  }

  return ret;
};

export const selectChannelSliceSerializationDeps = (slice: ChannelSlice): ChannelSliceSerializableState => ({
  channelSettings: slice.channelSettings,
  targetScaleLevel: slice.targetScaleLevel,
  useExactScaleLevel: slice.useExactScaleLevel,
});

export const loadChannelSliceFromParams = (slice: ChannelSlice, params: URLSearchParams): void => {
  // Find all params matching channel format
  for (const [key, value] of params.entries()) {
    if (isChannelKey(key) && value) {
      const channelIndex = parseInt(key.slice(1), 10);
      if (Number.isNaN(channelIndex)) {
        continue;
      }
      const decodedChannel = decodeMaybeChannelSetting(value) ?? {};
      slice.updateChannelSettings(channelIndex, decodedChannel);
    }
  }

  if (params.has(UrlParam.TARGET_SCALE_LEVEL)) {
    const targetScaleLevel = decodeInt(params.get(UrlParam.TARGET_SCALE_LEVEL));
    if (targetScaleLevel !== undefined && Number.isInteger(targetScaleLevel)) {
      slice.setUseExactScaleLevel(true);
      slice.setTargetScaleLevel(targetScaleLevel);
    }
  }
};
