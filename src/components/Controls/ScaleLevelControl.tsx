import { Radio } from "antd";
import React, { type ReactElement, useEffect, useRef } from "react";

import SelectionDropdown from "src/components/Dropdowns/SelectionDropdown";
import type { SelectItem } from "src/components/Dropdowns/types";
import { SettingsItem } from "src/components/SettingsContainer";
import { useViewerStateStore } from "src/state";
import { StyledRadioGroup } from "src/styles/components";
import { FlexColumn } from "src/styles/utils";

type ScaleLevelControlProps = {
  id: string;
  disabled: boolean;
};

// const enum ScaleLevelControlHtmlIds {}

export default function ScaleLevelControl(props: ScaleLevelControlProps): ReactElement {
  const useExactScaleLevel = useViewerStateStore((state) => state.useExactScaleLevel);
  const setUseExactScaleLevel = useViewerStateStore((state) => state.setUseExactScaleLevel);
  const targetScaleLevel = useViewerStateStore((state) => state.targetScaleLevel);
  const setTargetScaleLevel = useViewerStateStore((state) => state.setTargetScaleLevel);
  const multiscaleLevels = useViewerStateStore((state) => state.multiscaleLevels);
  const loadedScaleLevel = useViewerStateStore((state) => state.loadedScaleLevel);

  const pendingScaleLevelPromiseResolver = useRef<(() => void) | null>(null);

  const dropdownOptions: SelectItem[] = multiscaleLevels.map(([, , z, y, x], index) => ({
    label: `${x} × ${y} × ${z}`,
    value: index.toString(),
  }));

  const onScaleLevelChange = async (value: string | null): Promise<void> => {
    if (value === null) {
      return;
    }
    const targetScale = parseInt(value, 10);
    setTargetScaleLevel(targetScale);
    if (targetScale !== loadedScaleLevel) {
      return new Promise<void>((resolve) => {
        console.log("New promise");
        pendingScaleLevelPromiseResolver.current = resolve;
      });
    }
  };

  useEffect(() => {
    if (targetScaleLevel === loadedScaleLevel && pendingScaleLevelPromiseResolver.current !== null) {
      pendingScaleLevelPromiseResolver.current();
      pendingScaleLevelPromiseResolver.current = null;
    }
  }, [targetScaleLevel, loadedScaleLevel]);

  return (
    <SettingsItem label="Scale level" htmlFor={props.id} labelStyle={{ marginBottom: "auto", marginTop: "6px" }}>
      <FlexColumn $gap={6} style={{ alignItems: "flex-start" }}>
        <StyledRadioGroup
          style={{ display: "flex", flexDirection: "row" }}
          value={useExactScaleLevel}
          onChange={(e) => setUseExactScaleLevel(e.target.value)}
          disabled={props.disabled}
        >
          <Radio.Button value={false}>Auto</Radio.Button>
          <Radio.Button value={true}>Manual</Radio.Button>
        </StyledRadioGroup>

        <div>
          <SelectionDropdown
            id={props.id}
            disabled={!useExactScaleLevel || props.disabled}
            selected={((useExactScaleLevel ? targetScaleLevel : loadedScaleLevel) ?? 0).toString()}
            items={dropdownOptions}
            onChange={onScaleLevelChange}
            controlWidth="200px"
            controlTooltipPlacement="right"
          ></SelectionDropdown>
        </div>
      </FlexColumn>
    </SettingsItem>
  );
}
