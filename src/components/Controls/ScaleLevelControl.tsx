import { Radio } from "antd";
import React, { type ReactElement } from "react";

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

export default function ScaleLevelControl(props: ScaleLevelControlProps): ReactElement {
  const useExactScaleLevel = useViewerStateStore((state) => state.useExactScaleLevel);
  const setUseExactScaleLevel = useViewerStateStore((state) => state.setUseExactScaleLevel);
  const targetScaleLevel = useViewerStateStore((state) => state.targetScaleLevel);
  const setTargetScaleLevel = useViewerStateStore((state) => state.setTargetScaleLevel);
  const multiscaleLevels = useViewerStateStore((state) => state.multiscaleLevels);
  const loadedScaleLevel = useViewerStateStore((state) => state.loadedScaleLevel);

  const dropdownOptions: SelectItem[] = multiscaleLevels.map(([, , z, y, x], index) => ({
    label: `${x} × ${y} × ${z}`,
    value: index.toString(),
  }));

  const onScaleLevelChange = (value: string | null): void => {
    if (value === null) {
      return;
    }
    const targetScale = parseInt(value, 10);
    setTargetScaleLevel(targetScale);
  };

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
            isLoading={useExactScaleLevel ? targetScaleLevel !== loadedScaleLevel : false}
          ></SelectionDropdown>
        </div>
      </FlexColumn>
    </SettingsItem>
  );
}
