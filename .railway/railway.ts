import { defineRailway, github, project, service, volume } from "railway/iac";
// This repository manages only its own resources in the environment.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "puff";
export default defineRailway(() => {
  const puff = service("puff", {
    source: github("porteightyeighty/puff", { branch: "main", checkSuites: true }),
    build: { buildCommand: "bun install && bun run build", buildEnvironment: "V3", builder: "RAILPACK" },
    start: "bun server.ts",
    deploy: { sleepApplication: true, restartPolicyType: "ON_FAILURE" },
    replicas: { "europe-west4-drams3a": 1 },
    domains: ["puff.mattport.com"],
    volumeMounts: { "/data": volume("puff-volume", { sizeMB: 5000, region: "europe-west4-drams3a" }) },
    env: {
      DB: "/data/puff.db",
      // Without this Railpack serves dist/ with Caddy and server.ts (the API) never runs.
      RAILPACK_NO_SPA: "1",
    },
  });

  return project("puff", {
    variables: { managed: true },
    resources: [puff],
  });
});
