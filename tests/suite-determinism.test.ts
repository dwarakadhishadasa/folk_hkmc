import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it } from "vitest"

/**
 * `pnpm test:e2e:determinism` runs the whole e2e suite twice, which takes far too
 * long to repeat here. These cases swap the suite for a stub and check only what
 * the script does with the two results.
 */

const SCRIPT = path.resolve(__dirname, "..", "scripts", "verify-suite-determinism.mjs")

let dir: string

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "determinism-stub-"))
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

function runWithGate(source: string) {
  const stub = path.join(dir, "gate.mjs")
  writeFileSync(stub, source)
  // Each token is quoted on its own, so a path with a space survives the split.
  // Forward slashes: `JSON.stringify` would double a Windows path's backslashes.
  const gate = [process.execPath, stub, path.join(dir, "ran-once")]
    .map((token) => `"${token.replaceAll("\\", "/")}"`)
    .join(" ")
  const result = spawnSync(process.execPath, [SCRIPT, "--gate", gate], { encoding: "utf8" })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

describe("the double-run check", () => {
  it("passes when both runs are green", () => {
    const { status, output } = runWithGate('console.log("3 passed (0.1s)")')

    expect(output).toContain("2 consecutive green runs")
    expect(status).toBe(0)
  })

  it("fails and names the run when only the second one breaks", () => {
    const { status, output } = runWithGate(`
      import { existsSync, writeFileSync } from "node:fs"
      const second = existsSync(process.argv[2])
      writeFileSync(process.argv[2], "")
      console.log(second ? "2 passed, 1 failed (0.1s)" : "3 passed (0.1s)")
      process.exit(second ? 1 : 0)
    `)

    expect(status).not.toBe(0)
    expect(output).toContain("FAILED: run 2 of 2")
    expect(output).not.toContain("FAILED: run 1 of 2")
  })

  it("fails a run that exits cleanly without reporting any tests", () => {
    expect(runWithGate('console.log("nothing ran")').status).not.toBe(0)
  })
})
