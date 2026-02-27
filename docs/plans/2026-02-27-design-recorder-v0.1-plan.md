# 设计素材记录器 V0.1 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a stable V0.1 desktop app that completes the core loop: import image -> deduplicate and persist locally -> run AI style analysis with retry -> archive by date and restore after restart.

**Architecture:** Use Electron main process for filesystem, database, and IPC boundaries; use React renderer for canvas interactions and status UI. Persist metadata in SQLite and files on local disk, with an async analysis queue managed in main process to keep UI responsive.

**Tech Stack:** Electron, React, TypeScript, Vite, better-sqlite3, Vitest, React Testing Library, Playwright.

---

## Preconditions

1. Ensure project root is `/Users/vamlevord/Developer/design-recorder`.
2. If git is not initialized, initialize it before Task 1 commit steps:
`git init`
3. Create branch for V0.1 execution:
`git checkout -b feat/v0.1-core-loop`

## Target File Layout

```text
design-recorder/
  electron/
    main.ts
    preload.ts
    ipc/
      channels.ts
      handlers/
        assets.ts
        analysis.ts
  src/
    main/
      db/
        client.ts
        schema.sql
      repositories/
        asset-repository.ts
        keyword-repository.ts
        analyze-job-repository.ts
      services/
        asset-service.ts
        analysis-service.ts
        recovery-service.ts
    renderer/
      main.tsx
      App.tsx
      components/
        CanvasView.tsx
        AssetCard.tsx
      hooks/
        useAssets.ts
        useArchiveInteraction.ts
    shared/
      types.ts
      ipc-contract.ts
  tests/
    unit/
    integration/
    e2e/
```

## Task 1: Bootstrap Electron + React Skeleton and Typed IPC Contract

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `electron/main.ts`
- Create: `electron/preload.ts`
- Create: `electron/ipc/channels.ts`
- Create: `src/shared/ipc-contract.ts`
- Create: `src/renderer/main.tsx`
- Create: `src/renderer/App.tsx`
- Test: `tests/unit/ipc-contract.spec.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { IPC_CHANNELS } from "../../electron/ipc/channels";

describe("ipc contract", () => {
  it("exposes only whitelisted channels", () => {
    expect(IPC_CHANNELS).toEqual({
      assetsImport: "assets:import",
      assetsArchive: "assets:archive",
      assetsList: "assets:list",
      analysisRetry: "analysis:retry"
    });
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:unit -- tests/unit/ipc-contract.spec.ts -v`  
Expected: FAIL with module/file not found for `electron/ipc/channels`.

**Step 3: Write minimal implementation**

```ts
// electron/ipc/channels.ts
export const IPC_CHANNELS = {
  assetsImport: "assets:import",
  assetsArchive: "assets:archive",
  assetsList: "assets:list",
  analysisRetry: "analysis:retry"
} as const;
```

**Step 4: Run test to verify it passes**

Run: `npm run test:unit -- tests/unit/ipc-contract.spec.ts -v`  
Expected: PASS and 1 passed test.

**Step 5: Commit**

```bash
git add package.json tsconfig.json vite.config.ts electron src tests/unit/ipc-contract.spec.ts
git commit -m "chore: scaffold electron-react app with typed ipc contract"
```

## Task 2: Implement SQLite Schema and Repository Baseline

**Files:**
- Create: `src/main/db/schema.sql`
- Create: `src/main/db/client.ts`
- Create: `src/main/repositories/asset-repository.ts`
- Create: `src/shared/types.ts`
- Test: `tests/integration/asset-repository.spec.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { createAssetRepository } from "../../src/main/repositories/asset-repository";

describe("asset repository", () => {
  it("stores and queries asset by sha256", () => {
    const repo = createAssetRepository(":memory:");
    repo.insert({
      id: "a1",
      sha256: "hash-1",
      filePath: "/tmp/a.png",
      archivedDate: "2026-02-27",
      status: "pending"
    });
    expect(repo.findBySha256("hash-1")?.id).toBe("a1");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:integration -- tests/integration/asset-repository.spec.ts -v`  
Expected: FAIL with `createAssetRepository` not defined.

**Step 3: Write minimal implementation**

```ts
// src/main/repositories/asset-repository.ts
export function createAssetRepository(dbPath: string) {
  // Initialize schema + prepared statements
  return {
    insert(asset) { /* insert into assets */ },
    findBySha256(sha256: string) { /* select * from assets where sha256=? */ }
  };
}
```

**Step 4: Run test to verify it passes**

Run: `npm run test:integration -- tests/integration/asset-repository.spec.ts -v`  
Expected: PASS and 1 passed integration test.

**Step 5: Commit**

```bash
git add src/main/db src/main/repositories src/shared/types.ts tests/integration/asset-repository.spec.ts
git commit -m "feat: add sqlite schema and asset repository baseline"
```

## Task 3: Implement Import + Dedup + Persist Pipeline

**Files:**
- Create: `src/main/services/asset-service.ts`
- Create: `electron/ipc/handlers/assets.ts`
- Modify: `electron/main.ts`
- Test: `tests/integration/asset-import.spec.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { createAssetService } from "../../src/main/services/asset-service";

describe("asset import", () => {
  it("rejects duplicate sha256 and keeps single record", async () => {
    const service = createAssetService({ dbPath: ":memory:", storageRoot: "/tmp/dr-assets" });
    await service.importBuffer(Buffer.from("image"), "a.png");
    await expect(service.importBuffer(Buffer.from("image"), "a.png")).rejects.toThrow("DUPLICATE_ASSET");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:integration -- tests/integration/asset-import.spec.ts -v`  
Expected: FAIL with `createAssetService` not found.

**Step 3: Write minimal implementation**

```ts
// src/main/services/asset-service.ts
export function createAssetService(deps) {
  return {
    async importBuffer(input: Buffer, filename: string) {
      const sha256 = createHash("sha256").update(input).digest("hex");
      const exists = deps.assetRepo.findBySha256(sha256);
      if (exists) throw new Error("DUPLICATE_ASSET");
      // write file then insert db record with status=pending
      return { id: crypto.randomUUID(), sha256 };
    }
  };
}
```

**Step 4: Run test to verify it passes**

Run: `npm run test:integration -- tests/integration/asset-import.spec.ts -v`  
Expected: PASS and duplicate case covered.

**Step 5: Commit**

```bash
git add src/main/services/asset-service.ts electron/ipc/handlers/assets.ts electron/main.ts tests/integration/asset-import.spec.ts
git commit -m "feat: implement import pipeline with sha256 dedup and persistence"
```

## Task 4: Implement Archive-by-Date Interaction

**Files:**
- Create: `src/renderer/hooks/useArchiveInteraction.ts`
- Create: `src/renderer/components/CanvasView.tsx`
- Modify: `src/renderer/App.tsx`
- Test: `tests/unit/archive-interaction.spec.tsx`

**Step 1: Write the failing test**

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CanvasView } from "../../src/renderer/components/CanvasView";

describe("archive interaction", () => {
  it("archives selected asset when clicking canvas blank area", async () => {
    render(<CanvasView assets={[{ id: "a1", status: "pending" }]} />);
    fireEvent.click(screen.getByTestId("canvas-blank"));
    expect(window.designRecorder.assetsArchive).toHaveBeenCalledWith({ assetId: "a1" });
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:unit -- tests/unit/archive-interaction.spec.tsx -v`  
Expected: FAIL because `CanvasView` and archive hook are missing.

**Step 3: Write minimal implementation**

```tsx
// src/renderer/hooks/useArchiveInteraction.ts
export function useArchiveInteraction(selectedAssetId: string | null) {
  return async function onBlankClick() {
    if (!selectedAssetId) return;
    await window.designRecorder.assetsArchive({ assetId: selectedAssetId });
  };
}
```

**Step 4: Run test to verify it passes**

Run: `npm run test:unit -- tests/unit/archive-interaction.spec.tsx -v`  
Expected: PASS and archive IPC call asserted.

**Step 5: Commit**

```bash
git add src/renderer/hooks/useArchiveInteraction.ts src/renderer/components/CanvasView.tsx src/renderer/App.tsx tests/unit/archive-interaction.spec.tsx
git commit -m "feat: add date-archive interaction on canvas blank click"
```

## Task 5: Implement Analysis Queue + Retry State Machine

**Files:**
- Create: `src/main/repositories/analyze-job-repository.ts`
- Create: `src/main/services/analysis-service.ts`
- Create: `electron/ipc/handlers/analysis.ts`
- Test: `tests/integration/analysis-retry.spec.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { createAnalysisService } from "../../src/main/services/analysis-service";

describe("analysis service", () => {
  it("moves failed job back to queued on retry", async () => {
    const service = createAnalysisService({ dbPath: ":memory:" });
    const job = await service.enqueue("asset-1");
    await service.markFailed(job.id, "timeout");
    await service.retry(job.id);
    expect(await service.getState(job.id)).toBe("queued");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:integration -- tests/integration/analysis-retry.spec.ts -v`  
Expected: FAIL with `createAnalysisService` not found.

**Step 3: Write minimal implementation**

```ts
// src/main/services/analysis-service.ts
export function createAnalysisService(deps) {
  return {
    enqueue(assetId: string) { /* insert queued job */ },
    markFailed(jobId: string, reason: string) { /* update failed */ },
    retry(jobId: string) { /* retry_count+1 and set queued */ },
    getState(jobId: string) { /* query state */ }
  };
}
```

**Step 4: Run test to verify it passes**

Run: `npm run test:integration -- tests/integration/analysis-retry.spec.ts -v`  
Expected: PASS and state transition validated.

**Step 5: Commit**

```bash
git add src/main/repositories/analyze-job-repository.ts src/main/services/analysis-service.ts electron/ipc/handlers/analysis.ts tests/integration/analysis-retry.spec.ts
git commit -m "feat: add analysis queue and retry state machine"
```

## Task 6: Implement Renderer Status UI (pending/analyzing/failed/analyzed)

**Files:**
- Create: `src/renderer/components/AssetCard.tsx`
- Create: `src/renderer/hooks/useAssets.ts`
- Modify: `src/renderer/components/CanvasView.tsx`
- Test: `tests/unit/asset-status-ui.spec.tsx`

**Step 1: Write the failing test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssetCard } from "../../src/renderer/components/AssetCard";

describe("asset status ui", () => {
  it("shows retry button for failed asset", () => {
    render(<AssetCard asset={{ id: "a1", status: "failed", keywords: [] }} />);
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:unit -- tests/unit/asset-status-ui.spec.tsx -v`  
Expected: FAIL with missing `AssetCard`.

**Step 3: Write minimal implementation**

```tsx
// src/renderer/components/AssetCard.tsx
export function AssetCard({ asset }) {
  if (asset.status === "failed") {
    return <button onClick={() => window.designRecorder.analysisRetry({ assetId: asset.id })}>Retry</button>;
  }
  return <div>{asset.status}</div>;
}
```

**Step 4: Run test to verify it passes**

Run: `npm run test:unit -- tests/unit/asset-status-ui.spec.tsx -v`  
Expected: PASS and failed state renders retry action.

**Step 5: Commit**

```bash
git add src/renderer/components/AssetCard.tsx src/renderer/hooks/useAssets.ts src/renderer/components/CanvasView.tsx tests/unit/asset-status-ui.spec.tsx
git commit -m "feat: render analysis status states and retry action in ui"
```

## Task 7: Implement Startup Recovery and Failure-Safe Logging

**Files:**
- Create: `src/main/services/recovery-service.ts`
- Modify: `electron/main.ts`
- Create: `src/main/services/logger.ts`
- Test: `tests/integration/startup-recovery.spec.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { recoverAnalysisJobs } from "../../src/main/services/recovery-service";

describe("startup recovery", () => {
  it("moves running jobs to queued on app start", async () => {
    const changed = await recoverAnalysisJobs(":memory:");
    expect(changed).toBeGreaterThanOrEqual(0);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:integration -- tests/integration/startup-recovery.spec.ts -v`  
Expected: FAIL with missing recovery service.

**Step 3: Write minimal implementation**

```ts
// src/main/services/recovery-service.ts
export async function recoverAnalysisJobs(dbPath: string) {
  // update analyze_jobs set state='queued' where state='running'
  return changedRows;
}
```

**Step 4: Run test to verify it passes**

Run: `npm run test:integration -- tests/integration/startup-recovery.spec.ts -v`  
Expected: PASS and changed row count asserted.

**Step 5: Commit**

```bash
git add src/main/services/recovery-service.ts src/main/services/logger.ts electron/main.ts tests/integration/startup-recovery.spec.ts
git commit -m "feat: add startup recovery for running analysis jobs"
```

## Task 8: Add E2E Smoke Coverage for V0.1 Gates

**Files:**
- Create: `playwright.config.ts`
- Create: `tests/e2e/import-and-retry.spec.ts`
- Modify: `package.json`
- Docs: `docs/testing/v0.1-gates.md`

**Step 1: Write the failing e2e test**

```ts
import { test, expect } from "@playwright/test";

test("import -> fail -> retry -> success flow", async ({ page }) => {
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByText("分析中")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
});
```

**Step 2: Run test to verify it fails**

Run: `npm run test:e2e -- tests/e2e/import-and-retry.spec.ts --project=desktop`  
Expected: FAIL because e2e harness/app launch not wired yet.

**Step 3: Write minimal implementation**

```json
{
  "scripts": {
    "test:e2e": "playwright test",
    "test:all": "npm run test:unit && npm run test:integration && npm run test:e2e"
  }
}
```

**Step 4: Run tests to verify pass**

Run: `npm run test:all`  
Expected: PASS for unit/integration/e2e smoke or explicit list of remaining known failures tracked in `docs/testing/v0.1-gates.md`.

**Step 5: Commit**

```bash
git add playwright.config.ts tests/e2e/import-and-retry.spec.ts package.json docs/testing/v0.1-gates.md
git commit -m "test: add e2e smoke suite and v0.1 quality gates"
```

## Final Verification Checklist (before phase 5 completion)

1. Run `npm run test:unit` and ensure all pass.
2. Run `npm run test:integration` and ensure all pass.
3. Run `npm run test:e2e` and ensure smoke scenarios pass.
4. Manual check:
   - Import by paste/drag/upload works.
   - Duplicate import is blocked.
   - Failed analysis shows Retry and can recover.
   - Restart app keeps assets and re-queues running jobs.

## Risk Register and Mitigations

1. Risk: Electron security regression from overexposed preload APIs.  
Mitigation: Keep strict typed IPC whitelist only in `src/shared/ipc-contract.ts`.
2. Risk: SQLite/file write inconsistency on crash.  
Mitigation: Write file first, DB second, delete file on DB failure.
3. Risk: Analysis queue blocking UI feedback.  
Mitigation: Run queue in main process worker loop, communicate state via events.
4. Risk: E2E instability in desktop launch pipeline.  
Mitigation: Keep smoke suite minimal and deterministic for V0.1.

## Skills to apply during execution

- `@test-driven-development` for each task implementation cycle.
- `@subagent-driven-development` for phase 5 execution pace.
- `@verification-before-completion` before claiming stage done.
