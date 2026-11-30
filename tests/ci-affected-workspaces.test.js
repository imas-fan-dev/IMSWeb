import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "vitest";

const detectorUrl = pathToFileURL(
  path.resolve(__dirname, "../scripts/ci/detect-affected-workspaces.mjs"),
).href;
const detector = import(detectorUrl);

async function classify(changedPaths) {
  const { classifyChangedPaths } = await detector;
  return classifyChangedPaths(changedPaths);
}

const REPOSITORY_ONLY = Object.freeze({
  repo: true,
  app: false,
  web: false,
  api: false,
  integration: false,
});
const ALL_JOBS = Object.freeze({
  repo: true,
  app: true,
  web: true,
  api: true,
  integration: true,
});

const singlePathCases = [
  ["docs/operations/github-actions-deployment.md", REPOSITORY_ONLY],
  ["docs/README.md", { ...REPOSITORY_ONLY, app: true }],
  [
    "docs/development/app-device-delivery.md",
    { ...REPOSITORY_ONLY, app: true },
  ],
  ["deploy/compose.yaml", REPOSITORY_ONLY],
  ["apps/web/src-tauri/tauri.conf.json", { ...REPOSITORY_ONLY, app: true }],
  ["apps/web/scripts/build-app.js", { ...REPOSITORY_ONLY, app: true }],
  [
    "apps/web/scripts/preview-app.js",
    { ...REPOSITORY_ONLY, app: true, web: true, integration: true },
  ],
  ["apps/api/tests/fixtures/app-static-preview-server.ts", ALL_JOBS],
  ["apps/api/src/infra/http/filesystem/static-assets.ts", ALL_JOBS],
  ["apps/api/src/middleware/static-path-policy.ts", ALL_JOBS],
  ["apps/web/app/pages/home/idol-birthdays.json", ALL_JOBS],
  [
    "apps/api/tests/assets/static-preview.contract.test.ts",
    { ...REPOSITORY_ONLY, integration: true },
  ],
  [
    "apps/web/tests/unit/pages/home/home-page.test.tsx",
    { ...REPOSITORY_ONLY, web: true },
  ],
  [
    "apps/web/tests/e2e/fixtures/office-picker.ts",
    { ...REPOSITORY_ONLY, app: true, web: true },
  ],
  [
    "apps/web/app/routes.ts",
    { ...REPOSITORY_ONLY, app: true, web: true, integration: true },
  ],
  [
    "apps/web/public/brand/imsweb-app-icon.png",
    { ...REPOSITORY_ONLY, app: true, web: true, integration: true },
  ],
  ["apps/api/src/domains/news/service.ts", { ...REPOSITORY_ONLY, api: true }],
  [
    "apps/api/src/domains/news/routes.ts",
    { ...REPOSITORY_ONLY, api: true, integration: true },
  ],
  [
    "apps/api/scripts/build/build-client.js",
    { ...REPOSITORY_ONLY, integration: true },
  ],
  [
    "apps/api/src/routing/frontend-route-delivery.ts",
    { ...REPOSITORY_ONLY, api: true, integration: true },
  ],
  ["packages/contracts/src/news.ts", ALL_JOBS],
  ["package.json", ALL_JOBS],
  ["scripts/testing/run-test-owner.mjs", ALL_JOBS],
  [".github/workflows/ci.yml", ALL_JOBS],
  ["unclassified/new-file.xyz", ALL_JOBS],
];

// node:test subtests do not exist in Vitest. Keeping the wrapper as a counted
// test that folds the same cases, plus one test per case, preserves the
// executed count and the wrapper's name.
test.describe('affected workspace classification', () => {
  test("classifies the representative single-path ownership table", async () => {
    for (const [changedPath, expected] of singlePathCases) {
      assert.deepEqual(await classify([changedPath]), expected, changedPath);
    }
  });

  for (const [changedPath, expected] of singlePathCases) {
    test(changedPath, async () => {
      assert.deepEqual(await classify([changedPath]), expected);
    });
  }

  test("classifies App scripts, App tests, and browser Web configuration", async () => {
    const { classifyChangedPaths } = await detector;

    for (const changedPath of [
      "apps/web/scripts/app-device.js",
      "apps/web/scripts/app-toolchain.js",
      "apps/web/scripts/dev-app.js",
      "apps/web/scripts/android-release-network.js",
      "apps/web/playwright.app.config.ts",
      "apps/web/tests/e2e/app-shell.spec.ts",
      "tests/tauri-build-configuration.test.js",
      "tests/tauri-device-delivery.test.js",
      "apps/web/.gitignore",
      "apps/web/.rules",
      "docs/development/tauri-mobile.md",
    ]) {
      assert.deepEqual(classifyChangedPaths([changedPath]), {
        ...REPOSITORY_ONLY,
        app: true,
      });
    }

    assert.deepEqual(
      classifyChangedPaths(["apps/api/tests/fixtures/app-static-preview-server.ts"]),
      ALL_JOBS,
    );

    for (const changedPath of [
      "apps/web/tests/e2e/home.smoke.spec.ts",
      "apps/web/eslint.config.js",
      "apps/web/playwright.config.ts",
      "apps/web/vitest.config.ts",
      "tests/test_public_assets.py",
    ]) {
      assert.deepEqual(classifyChangedPaths([changedPath]), {
        ...REPOSITORY_ONLY,
        web: true,
      });
    }
  });

  test("unions ownership across every changed path", async () => {
    const { classifyChangedPaths } = await detector;

    assert.deepEqual(
      classifyChangedPaths([
        "apps/web/src-tauri/tauri.conf.json",
        "apps/web/tests/unit/pages/home/home-page.test.tsx",
        "apps/api/src/domains/news/service.ts",
      ]),
      {
        repo: true,
        app: true,
        web: true,
        api: true,
        integration: false,
      },
    );
    assert.deepEqual(classifyChangedPaths([]), REPOSITORY_ONLY);
  });

  test("parses NUL-delimited additions, modifications, and deletions", async () => {
    const { parseNameStatusDiff } = await detector;

    assert.deepEqual(
      parseNameStatusDiff(
        Buffer.from(
          "A\0apps/web/app/new.ts\0M\0apps/api/src/app.ts\0D\0docs/old.md\0",
        ),
      ),
      ["apps/web/app/new.ts", "apps/api/src/app.ts", "docs/old.md"],
    );
    assert.deepEqual(parseNameStatusDiff(Buffer.alloc(0)), []);
  });

  test("parses both old and new paths for renames", async () => {
    const { parseNameStatusDiff } = await detector;

    assert.deepEqual(
      parseNameStatusDiff(
        Buffer.from("R100\0apps/web/src-tauri/old.json\0apps/web/app/new.ts\0"),
      ),
      ["apps/web/src-tauri/old.json", "apps/web/app/new.ts"],
    );
  });

  test("rejects malformed name-status records", async () => {
    const { parseNameStatusDiff } = await detector;

    for (const malformed of [
      "A\0missing-terminator",
      "R100\0only-old-path\0",
      "R101\0old\0new\0",
      "Q\0unknown-status\0",
      "M\0\0",
    ]) {
      assert.throws(() => parseNameStatusDiff(Buffer.from(malformed)), /diff/i);
    }

    const invalidUtf8 = Buffer.concat([
      Buffer.from("A\0docs/"),
      Buffer.from([0xff]),
      Buffer.from(".md\0"),
    ]);
    assert.throws(() => parseNameStatusDiff(invalidUtf8), /diff/i);
  });

  function successfulGit(stdout) {
    return { status: 0, stdout: Buffer.from(stdout), stderr: Buffer.alloc(0) };
  }

  function withGitHistory(run) {
    const directory = mkdtempSync(path.join(os.tmpdir(), "ims-ci-affected-"));
    const git = (args, input) => {
      const result = spawnSync("git", args, {
        cwd: directory,
        input,
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: "Detector fixture",
          GIT_AUTHOR_EMAIL: "fixture@example.invalid",
          GIT_COMMITTER_NAME: "Detector fixture",
          GIT_COMMITTER_EMAIL: "fixture@example.invalid",
        },
      });
      assert.equal(result.status, 0, result.stderr?.toString());
      return result;
    };
    // Disposable object histories exercise Git's actual rename records and
    // merge-base selection without touching the repository index or refs.
    const revision = (files, parent) => {
      git(["read-tree", "--empty"]);
      for (const name of files) {
        const filename = path.join(directory, name);
        mkdirSync(path.dirname(filename), { recursive: true });
        writeFileSync(filename, "diff fixture\n");
        const blob = git(["hash-object", "-w", filename]).stdout.toString().trim();
        git(["update-index", "--add", "--cacheinfo", `100644,${blob},${name}`]);
      }
      const tree = git(["write-tree"]).stdout.toString().trim();
      return git(["commit-tree", tree, ...(parent ? ["-p", parent] : [])], "fixture\n")
        .stdout.toString().trim();
    };
    try {
      git(["init", "--quiet"]);
      run({ directory, git, revision });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }

  test("selects cross-workspace consumers from real PR merge-base and main-push additions, deletions and renames", async () => {
    const { detectAffectedWorkspaces } = await detector;
    withGitHistory(({ git, revision }) => {
      const empty = revision([]);
      for (const [name, expected] of singlePathCases.filter(([name]) => [
        "apps/web/scripts/preview-app.js",
        "apps/api/tests/fixtures/app-static-preview-server.ts",
        "apps/api/tests/assets/static-preview.contract.test.ts",
        "apps/api/src/infra/http/filesystem/static-assets.ts",
        "apps/api/src/middleware/static-path-policy.ts",
        "apps/web/app/pages/home/idol-birthdays.json",
        "apps/web/tests/e2e/fixtures/office-picker.ts",
      ].includes(name))) {
        const present = revision([name], empty);
        const removed = revision([], present);
        const renamed = revision(["docs/renamed-preview.md"], present);
        const renamedBack = revision([name], renamed);
        for (const [beforeSha, headSha, status] of [
          [empty, present, "A"],
          [present, removed, "D"],
          [present, renamed, "R100"],
          [renamed, renamedBack, "R100"],
        ]) {
          const raw = git(["diff", "--name-status", "-z", "--find-renames", beforeSha, headSha]);
          assert.equal(raw.stdout.toString().split("\0")[0], status);
          for (const eventName of ["push", "pull_request"]) {
            // PR base advances independently, so diffing base->head directly
            // would falsely select all lanes for this unclassified base file.
            const baseSha = revision(["base-only-input.xyz"], beforeSha);
            const calls = [];
            const result = detectAffectedWorkspaces({
              eventName, beforeSha, baseSha, headSha,
              runGit: (args) => { calls.push(args); return git(args); },
            });
            assert.deepEqual(result, expected, `${eventName} ${status} ${name}`);
            assert.deepEqual(calls, [
              ...(eventName === "pull_request" ? [["merge-base", baseSha, headSha]] : []),
              ["diff", "--name-status", "-z", "--find-renames", beforeSha, headSha],
            ]);
          }
        }
      }
    });
  });

  test("reports advisory Playwright candidates from the PR diff without changing lane outputs", () => {
    withGitHistory(({ directory, revision }) => {
      const e2e = "apps/web/tests/e2e/";
      const web = e2e + "home.smoke.spec.ts";
      const app = e2e + "app-shell.spec.ts";
      const empty = revision([]);
      const baseSha = revision(["base-only-input.xyz"], empty);
      const headSha = revision([web, app], empty);
      const outputPath = path.join(directory, "outputs");
      const summaryPath = path.join(directory, "summary");
      const report = (overrides = {}) => {
        writeFileSync(outputPath, "");
        writeFileSync(summaryPath, "");
        const result = spawnSync(process.execPath, [fileURLToPath(detectorUrl)], {
          cwd: directory,
          encoding: "utf8",
          env: {
            ...process.env,
            CI_EVENT_NAME: "pull_request",
            CI_BASE_SHA: baseSha,
            CI_HEAD_SHA: headSha,
            CI_PLAYWRIGHT_SHADOW: "true",
            GITHUB_OUTPUT: outputPath,
            GITHUB_STEP_SUMMARY: summaryPath,
            ...overrides,
          },
        });
        assert.equal(result.status, 0, result.stderr);
        return {
          outputs: readFileSync(outputPath, "utf8"),
          summary: readFileSync(summaryPath, "utf8"),
          stderr: result.stderr,
        };
      };

      const selected = report();
      assert.equal(
        selected.outputs,
        "repo=true\napp=true\nweb=true\napi=false\nintegration=false\n",
      );
      assert.match(selected.summary, /advisory only/);
      for (const [lane, spec] of [["Web core", web], ["App", app]]) {
        assert.ok(selected.summary.includes(
          `**${lane}:** 1 candidate spec file(s).\n  - \`${spec}\``
        ));
      }

      const webOnly = report({ CI_HEAD_SHA: revision([web], empty) });
      assert.match(webOnly.summary, /\*\*App:\*\* lane not selected/);

      const sharedFixture = report({
        CI_HEAD_SHA: revision([e2e + "fixtures/test.ts"], empty),
      });
      assert.equal(sharedFixture.outputs, selected.outputs);
      for (const lane of ["Web core", "App"]) {
        assert.ok(sharedFixture.summary.includes(
          `**${lane}:** full suite (diff is not limited to eligible Playwright specs)`,
        ));
      }

      for (const otherFile of [
        e2e + "ui-capture.spec.ts",
        "apps/web/app/routes.ts",
        "apps/web/playwright.config.ts",
        "pnpm-lock.yaml",
        "unclassified/input.xyz",
      ]) {
        const mixed = report({ CI_HEAD_SHA: revision([web, otherFile], empty) });
        assert.match(mixed.summary, /full suite \(diff is not limited to eligible Playwright specs\)/, otherFile);
        assert.doesNotMatch(mixed.summary, /candidate spec file\(s\)/, otherFile);
      }

      const deleted = report({ CI_BASE_SHA: headSha, CI_HEAD_SHA: revision([web], headSha) });
      assert.match(deleted.summary, /full suite \(diff includes changes other than additions or edits\)/);
      const renamed = report({ CI_BASE_SHA: headSha, CI_HEAD_SHA: revision([web, e2e + "app-other.spec.ts"], headSha) });
      assert.match(renamed.summary, /full suite \(diff includes changes other than additions or edits\)/);
      const missing = report({ CI_BASE_SHA: "f".repeat(40) });
      assert.equal(missing.outputs, "repo=true\napp=true\nweb=true\napi=true\nintegration=true\n");
      assert.match(missing.summary, /full suite \(PR diff unavailable or invalid\)/);

      for (const disabled of [
        { CI_PLAYWRIGHT_SHADOW: "false" },
        { CI_EVENT_NAME: "push", CI_BEFORE_SHA: empty },
        { CI_EVENT_NAME: "workflow_dispatch" },
      ]) {
        assert.equal(report(disabled).summary, "");
      }
      const unwritable = report({ GITHUB_STEP_SUMMARY: directory });
      assert.equal(unwritable.outputs, selected.outputs);
      assert.match(unwritable.stderr, /Could not write the advisory Playwright spec summary/);
    });
  });

  test("detects additions, deletions, and rename ownership from a push diff", async () => {
    const { detectAffectedWorkspaces } = await detector;
    const calls = [];
    const beforeSha = "1".repeat(40);
    const headSha = "2".repeat(40);
    const runGit = (argumentsList) => {
      calls.push(argumentsList);
      return successfulGit(
        "A\0docs/README.md\0D\0apps/web/src-tauri/removed.json\0" +
          "R095\0apps/api/src/domains/news/service.ts\0" +
          "apps/api/src/domains/news/routes.ts\0",
      );
    };

    assert.deepEqual(
      detectAffectedWorkspaces({ eventName: "push", beforeSha, headSha, runGit }),
      {
        repo: true,
        app: true,
        web: false,
        api: true,
        integration: true,
      },
    );
    assert.deepEqual(calls, [
      ["diff", "--name-status", "-z", "--find-renames", beforeSha, headSha],
    ]);
  });

  test("uses the pull-request merge base and accepts a valid empty diff", async () => {
    const { detectAffectedWorkspaces } = await detector;
    const calls = [];
    const baseSha = "3".repeat(40);
    const headSha = "4".repeat(40);
    const mergeBase = "5".repeat(40);
    const runGit = (argumentsList) => {
      calls.push(argumentsList);
      if (argumentsList[0] === "merge-base") {
        return successfulGit(`${mergeBase}\n`);
      }
      return successfulGit("");
    };

    assert.deepEqual(
      detectAffectedWorkspaces({
        eventName: "pull_request",
        baseSha,
        headSha,
        runGit,
      }),
      REPOSITORY_ONLY,
    );
    assert.deepEqual(calls, [
      ["merge-base", baseSha, headSha],
      ["diff", "--name-status", "-z", "--find-renames", mergeBase, headSha],
    ]);
  });

  test("fails open for unavailable bases, Git failures, and malformed diffs", async () => {
    const { detectAffectedWorkspaces } = await detector;
    const validSha = "6".repeat(40);
    const zeroSha = "0".repeat(40);

    assert.deepEqual(
      detectAffectedWorkspaces({
        eventName: "push",
        beforeSha: zeroSha,
        headSha: validSha,
        runGit: () => {
          throw new Error("Git must not run for an all-zero base");
        },
      }),
      ALL_JOBS,
    );
    assert.deepEqual(
      detectAffectedWorkspaces({
        eventName: "pull_request",
        baseSha: "7".repeat(40),
        headSha: validSha,
        runGit: () => ({ status: 128, stdout: Buffer.alloc(0) }),
      }),
      ALL_JOBS,
    );
    assert.deepEqual(
      detectAffectedWorkspaces({
        eventName: "push",
        beforeSha: "8".repeat(40),
        headSha: validSha,
        runGit: () => ({ status: 1, stdout: Buffer.alloc(0) }),
      }),
      ALL_JOBS,
    );
    assert.deepEqual(
      detectAffectedWorkspaces({
        eventName: "push",
        beforeSha: "8".repeat(40),
        headSha: validSha,
        runGit: () => successfulGit("R100\0missing-new-path\0"),
      }),
      ALL_JOBS,
    );
    assert.deepEqual(
      detectAffectedWorkspaces({
        eventName: "push",
        beforeSha: "8".repeat(40),
        headSha: validSha,
        runGit: () =>
          successfulGit(
            Buffer.concat([
              Buffer.from("A\0docs/"),
              Buffer.from([0xff]),
              Buffer.from(".md\0"),
            ]),
          ),
      }),
      ALL_JOBS,
    );
    assert.deepEqual(
      detectAffectedWorkspaces({
        eventName: "push",
        beforeSha: "invalid",
        headSha: validSha,
        runGit: () => {
          throw new Error("Git must not run for invalid input");
        },
      }),
      ALL_JOBS,
    );
  });

  test("formats deterministic lowercase GitHub outputs", async () => {
    const { formatGitHubOutputs } = await detector;

    assert.equal(
      formatGitHubOutputs({
        repo: true,
        app: false,
        web: true,
        api: false,
        integration: true,
      }),
      "repo=true\napp=false\nweb=true\napi=false\nintegration=true\n",
    );
  });
});
