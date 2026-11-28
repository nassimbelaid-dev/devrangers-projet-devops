import { spawnSync } from "node:child_process"
import { createInterface } from "node:readline/promises"

import pc from "picocolors"

const isWindows = process.platform === "win32"
const pnpm = isWindows ? "pnpm.cmd" : "pnpm"

function run(script) {
  console.log(`\n▶ Running ${pc.bold(script)}...`)

  const result = spawnSync(pnpm, ["run", script], {
    stdio: "inherit",
    shell: isWindows,
  })

  return !result.error && result.status === 0
}

const checks = [
  { name: "ESLint", script: "lint", color: pc.cyan },
  { name: "TypeScript", script: "typecheck", color: pc.blue },
  { name: "Prettier", script: "format:check", color: pc.magenta },
  { name: "Prisma validation", script: "db:validate", color: pc.cyan },
]

const failed = []

for (const { name, script, color } of checks) {
  console.log(`\n${pc.bold(color(`========== ${name} ==========`))}`)

  let passed = run(script)

  // Offer automatic formatting if Prettier fails
  if (!passed && script === "format:check") {
    console.log(pc.yellow("\n⚠ Formatting issues detected."))

    if (process.stdin.isTTY) {
      const rl = createInterface({
        input: process.stdin,
        output: process.stdout,
      })

      const answer = await rl.question(
        pc.yellow("Apply formatting fixes now? [y/N] ")
      )

      rl.close()

      if (/^y(es)?$/i.test(answer.trim())) {
        passed = run("format") && run("format:check")
      }
    } else {
      console.log(pc.yellow("Run 'pnpm format' to fix formatting issues."))
    }
  }

  if (passed) {
    console.log(pc.green(`✓ ${name} passed`))
  } else {
    console.log(pc.red(`✗ ${name} failed`))
    failed.push(name)
  }
}

console.log(`\n${pc.bold("========== SUMMARY ==========")}`)

if (failed.length > 0) {
  console.log(pc.red(`✗ Failed checks: ${failed.join(", ")}`))
  process.exitCode = 1
} else {
  console.log(pc.green("✓ All checks passed!"))
}
