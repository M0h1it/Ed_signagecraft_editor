import { useState } from "react";
import PanelTreeBuilder from "./PanelTreeBuilder.jsx";
import WizardFrame from "./WizardFrame.jsx";
import { makeInitialTree, assignSplitIds } from "../utils/treeLayout.js";

export default function DivisionSelector({ screen, orientation, onSelect, onBack, onExit, step = 4, total = 4 }) {
  const [tree, setTree] = useState(() => assignSplitIds(makeInitialTree()));

  return (
    <WizardFrame
      step={step} total={total} name="DESIGN YOUR LAYOUT"
      title="Design Your Layout"
      subtitle="Select a panel, then use Split Options on the right to divide it. Drag the handles to resize. Up to 16 panels."
      titleAlign="left"
      onExit={onExit} onBack={onBack}
      onContinue={() => onSelect({ tree })} canContinue continueLabel="Set Up Media"
      status="Draft saved automatically"
    >
      <PanelTreeBuilder orientation={orientation} initialTree={tree} onTreeChange={setTree} hideIntro />
    </WizardFrame>
  );
}
