import { defineConfig } from "vite";
import { icpBindgen } from "@icp-sdk/bindgen/plugins/vite";
import { execSync } from "node:child_process";

const base = "./";
const plugins = [icpBindgen({ didFile: "../backend/backend.did", outDir: "./src/bindings" })];

export default defineConfig(({ command }) => {
  if (command !== "serve") return { base, plugins };

  const env = process.env.ICP_ENVIRONMENT || "local";
  const network = JSON.parse(execSync(`icp network status -e ${env} --json`, { encoding: "utf-8" }));
  const backendId = execSync(`icp canister status backend -e ${env} -i`, { encoding: "utf-8" }).trim();
  const cookie = `PUBLIC_CANISTER_ID:backend=${backendId}&ic_root_key=${network.root_key}`;
  return {
    plugins,
    server: {
      headers: { "Set-Cookie": `ic_env=${encodeURIComponent(cookie)}; SameSite=Lax;` },
      proxy: { "/api": { target: network.api_url, changeOrigin: true } },
    },
  };
});
