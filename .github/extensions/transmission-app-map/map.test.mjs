import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { findAppRoot, readAppMap } from "./map.mjs";

async function createFixture() {
    const root = await mkdtemp(path.join(os.tmpdir(), "transmission-map-"));
    const addon = path.join(root, "transmission");
    await mkdir(path.join(addon, "rootfs/etc/cont-init.d"), { recursive: true });
    await writeFile(path.join(addon, "config.json"), JSON.stringify({
        name: "Fixture Add-on",
        slug: "fixture",
        version: "1.0.0",
        arch: ["amd64"],
        ports: { "9091/tcp": "9091" },
        map: [{ type: "media", read_only: false }],
        options: { credentials: { password: "must-not-appear" } },
        schema: {
            download_dir: "match(^/media)",
            credentials: { password: "password" },
        },
    }));
    await writeFile(path.join(addon, "Dockerfile"), [
        "FROM example/base:1 AS base",
        "FROM base AS setup",
        "RUN apk add --no-cache \\",
        "    curl \\",
        "    nginx \\",
        "    && chmod +x /entrypoint",
        "FROM setup AS runtime",
        "ARG BUILD_VERSION",
    ].join("\n"));
    await writeFile(path.join(addon, "rootfs/etc/cont-init.d/10-init.sh"), "# init\n");
    return root;
}

test("builds a repository map without copying option values", async t => {
    const root = await createFixture();
    t.after(() => rm(root, { recursive: true, force: true }));

    const map = await readAppMap(root);

    assert.equal(map.addon.name, "Fixture Add-on");
    assert.deepEqual(map.dependencies.baseImages, [{ image: "example/base:1", stage: "base" }]);
    assert.deepEqual(map.dependencies.stages, [
        { name: "base", dependsOn: null },
        { name: "setup", dependsOn: "base" },
        { name: "runtime", dependsOn: "setup" },
    ]);
    assert.deepEqual(map.dependencies.packages, ["curl", "nginx"]);
    assert.deepEqual(map.dependencies.buildArguments, ["BUILD_VERSION"]);
    assert.deepEqual(map.variables, [
        { name: "download_dir", schema: "match(^/media)" },
        { name: "credentials.password", schema: "password" },
    ]);
    assert.deepEqual(map.fileGroups[0], {
        name: "Initialization hooks",
        files: ["transmission/rootfs/etc/cont-init.d/10-init.sh"],
    });
    assert.equal(JSON.stringify(map).includes("must-not-appear"), false);
});

test("finds the nearest add-on repository root from a nested directory", async t => {
    const root = await createFixture();
    t.after(() => rm(root, { recursive: true, force: true }));

    assert.equal(await findAppRoot(path.join(root, "transmission/rootfs/etc")), root);
});

test("rejects workspace paths that are not absolute", async () => {
    await assert.rejects(() => findAppRoot("transmission"), /absolute workspace directory/);
});
