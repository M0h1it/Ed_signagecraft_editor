// ─────────────────────────────────────────────────────────────────────────────
// REPLACE handlePublish in src/components/CanvasEditor.jsx
// - single screen / full-wall-on-one-screen  -> publishDesign (unchanged path)
// - video wall grid                            -> publishVideoWall (named per cell)
// Names include row+col, e.g. "Menu r2c1".
// ─────────────────────────────────────────────────────────────────────────────
async function handlePublish() {
  const devices = await api.listDevices();
  if (!devices.length) { alert("Pair a screen first from the dashboard."); return; }

  const design = {
    projectName, canvasW, canvasH, rotationDeg,
    divisionTree: tree, panels, textLayers,
    wallMedia: wallMediaMode === "full-wall" ? wallMedia : null,
  };

  if (videoWall) {
    const { cols, rows } = videoWall;
    const paired = devices.filter(d => d.paired);
    // assign first N paired screens to cells row-major (optional — you can
    // also leave assign empty and assign later from the dashboard Designs tab)
    const assign = {};
    let i = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) { if (paired[i]) assign[`${r}-${c}`] = paired[i].id; i++; }

    const { publishVideoWall } = await import("../api/publish.js");
    const res = await publishVideoWall({ design, cols, rows, assign });
    const lines = res.cells.map(c =>
      `${c.name} → ${c.deviceId ? "screen " + c.deviceId : "unassigned"}`
    ).join("\n");
    alert(`Published ${rows}×${cols} wall (named by row/col):\n\n${lines}`);
    return;
  }

  const { publishDesign } = await import("../api/publish.js");
  await publishDesign({ design, deviceId: devices[0].id });
  alert("Published! The screen updates on its next poll.");
}
