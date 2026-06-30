// REPLACE WITH:
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "fs";
import path from "path";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "save-zip-locally",
      configureServer(server) {
        server.middlewares.use("/api/save-zip", async (req, res) => {
          if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }

          const chunks = [];
          req.on("data", (chunk) => chunks.push(chunk));
          req.on("end", () => {
            try {
              const body = Buffer.concat(chunks);

              // Parse multipart manually — get filename and file bytes
              const boundary = req.headers["content-type"].split("boundary=")[1];
              const raw = body.toString("binary");

              // Extract filename
              const nameMatch = raw.match(/name="filename"\r\n\r\n([^\r\n]+)/);
              const filename = nameMatch ? nameMatch[1].trim() : "export.zip";

              // Extract file bytes — find the zip part
              const fileStart = raw.indexOf("\r\n\r\n", raw.indexOf('name="file"')) + 4;
              const fileEnd   = raw.lastIndexOf(`\r\n--${boundary}`);
              const fileBytes = Buffer.from(raw.slice(fileStart, fileEnd), "binary");

              // Save to project/zips/
              const zipsDir = path.resolve(process.cwd(), "zips");
              fs.mkdirSync(zipsDir, { recursive: true });
              const savePath = path.join(zipsDir, filename);
              fs.writeFileSync(savePath, fileBytes);

              console.log(`[save-zip] Saved: ${savePath}`);
              res.statusCode = 200;
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify({ ok: true }));
            } catch (err) {
              console.error("[save-zip] Error:", err);
              res.statusCode = 500;
              res.end(JSON.stringify({ ok: false, error: err.message }));
            }
          });
        });
      },
    },
  ],
});