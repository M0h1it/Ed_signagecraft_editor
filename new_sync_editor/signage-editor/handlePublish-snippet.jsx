// ── REPLACE your handlePublish in CanvasEditor.jsx with this ──
// It now handles all three cases: single screen, full-wall media, and a
// video-wall grid. It passes wallMedia so full-wall publishes carry the file.

async function handlePublish() {
  const devices = await api.listDevices();
  if (!devices.length) { alert("Pair a screen first from the dashboard."); return; }

  const design = {
    projectName, canvasW, canvasH, rotationDeg,
    divisionTree: tree, panels, textLayers,
    wallMedia: wallMediaMode === "full-wall" ? wallMedia : null,
  };

  // VIDEO WALL: build one bundle per cell and assign each to a device.
  if (videoWall) {
    const { cols, rows } = videoWall;
    const needed = cols * rows;
    const paired = devices.filter(d => d.paired);
    if (paired.length < needed) {
      alert(`This wall needs ${needed} screens (${cols}×${rows}); ${paired.length} paired. Pair more, or assign in the dashboard.`);
    }
    // Map cells to the first N paired devices in row-major order.
    const assign = {};
    let i = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (paired[i]) assign[`${r}-${c}`] = paired[i].id;
        i++;
      }
    const { publishVideoWall } = await import("../api/publish.js");
    const res = await publishVideoWall({ design, cols, rows, assign });
    const lines = res.cells.map(c =>
      `row ${c.row + 1}, col ${c.col + 1} → ${c.deviceId ? "screen " + c.deviceId : "unassigned"}\n   ${c.indexUrl}`
    ).join("\n");
    alert(`Published ${cols}×${rows} wall:\n\n${lines}`);
    return;
  }

  // SINGLE SCREEN (or full-wall on one screen).
  const { publishDesign } = await import("../api/publish.js");
  await publishDesign({ design, deviceId: devices[0].id });
  alert("Published! The screen updates on its next poll.");
}
