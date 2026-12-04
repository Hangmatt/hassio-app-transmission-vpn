import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const ADDON_DIR = "transmission";

async function isFile(filePath) {
    try {
        return (await stat(filePath)).isFile();
    } catch (error) {
        if (error.code === "ENOENT" || error.code === "ENOTDIR") {
            return false;
        }
        throw error;
    }
}

export async function findAppRoot(startPath) {
    if (typeof startPath !== "string" || startPath.length === 0 || !path.isAbsolute(startPath)) {
        throw new Error("A valid absolute workspace directory is required.");
    }

    let currentPath = path.resolve(startPath);
    while (true) {
        const configPath = path.join(currentPath, ADDON_DIR, "config.json");
        const dockerfilePath = path.join(currentPath, ADDON_DIR, "Dockerfile");
        if (await isFile(configPath) && await isFile(dockerfilePath)) {
            return currentPath;
        }

        const parentPath = path.dirname(currentPath);
        if (parentPath === currentPath) {
            throw new Error(`Could not find ${ADDON_DIR}/config.json and ${ADDON_DIR}/Dockerfile above the workspace directory.`);
        }
        currentPath = parentPath;
    }
}

async function readJson(filePath) {
    const contents = await readFile(filePath, "utf8");
    try {
        return JSON.parse(contents);
    } catch (error) {
        throw new Error(`Could not parse ${filePath} as JSON.`, { cause: error });
    }
}

function flattenSchema(schema, prefix = "") {
    return Object.entries(schema).flatMap(([name, value]) => {
        const variableName = prefix ? `${prefix}.${name}` : name;
        if (typeof value === "string") {
            return [{ name: variableName, schema: value }];
        }
        if (value && typeof value === "object" && !Array.isArray(value)) {
            return flattenSchema(value, variableName);
        }
        throw new Error(`Unsupported configuration schema entry for ${variableName}.`);
    });
}

function parseDockerfile(contents) {
    const declaredStages = new Set();
    const stages = [...contents.matchAll(/^FROM\s+(?:--platform=\S+\s+)?([^\s]+)(?:\s+AS\s+([^\s]+))?/gim)]
        .map(([, source, stageName], index) => {
            const stage = stageName ?? `stage-${index + 1}`;
            const dependsOn = declaredStages.has(source.toLowerCase()) ? source : null;
            declaredStages.add(stage.toLowerCase());
            return { stage, source, dependsOn };
        });
    const packageBlock = contents.match(/apk\s+add\s+--no-cache([\s\S]*?)&&/i)?.[1] ?? "";
    const packages = packageBlock
        .split("\n")
        .map(line => line.replace(/#.*/, "").replace(/\\/g, ""))
        .flatMap(line => line.trim().split(/\s+/))
        .filter(token => /^[a-zA-Z0-9][a-zA-Z0-9._+-]*$/.test(token));
    const buildArguments = [...contents.matchAll(/^ARG\s+([A-Z0-9_]+)/gim)]
        .map(([, name]) => name);

    return {
        baseImages: stages.filter(item => item.dependsOn === null).map(({ source, stage }) => ({ image: source, stage })),
        stages: stages.map(({ stage, dependsOn }) => ({ name: stage, dependsOn })),
        packages,
        buildArguments,
    };
}

async function listFiles(directory, relativeDirectory = "") {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
        const relativePath = path.posix.join(relativeDirectory, entry.name);
        const absolutePath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...await listFiles(absolutePath, relativePath));
        } else if (entry.isFile() || entry.isSymbolicLink()) {
            files.push(relativePath);
        }
    }
    return files;
}

function groupFiles(files) {
    const groups = [
        ["Initialization hooks", "transmission/rootfs/etc/cont-init.d/"],
        ["Managed services", "transmission/rootfs/etc/services.d/"],
        ["OpenVPN hooks", "transmission/rootfs/etc/openvpn/"],
        ["nginx configuration", "transmission/rootfs/etc/nginx/"],
        ["Health checks", "transmission/rootfs/etc/healthcheck.sh"],
        ["Helper scripts", "transmission/rootfs/scripts/"],
    ];

    return groups
        .map(([name, prefix]) => ({
            name,
            files: files.filter(file => file.startsWith(prefix)),
        }))
        .filter(group => group.files.length > 0);
}

export async function readAppMap(rootPath) {
    const addonPath = path.join(rootPath, ADDON_DIR);
    const [config, dockerfile, rootfsFiles] = await Promise.all([
        readJson(path.join(addonPath, "config.json")),
        readFile(path.join(addonPath, "Dockerfile"), "utf8"),
        listFiles(path.join(addonPath, "rootfs"), "transmission/rootfs"),
    ]);

    if (!config || typeof config !== "object" || Array.isArray(config)
        || typeof config.name !== "string"
        || typeof config.slug !== "string"
        || !config.schema || typeof config.schema !== "object" || Array.isArray(config.schema)) {
        throw new Error("The add-on metadata is missing its name, slug, or configuration schema.");
    }

    const files = [
        "transmission/config.json",
        "transmission/Dockerfile",
        ...rootfsFiles,
    ];
    const dependencies = parseDockerfile(dockerfile);
    return {
        addon: {
            name: config.name,
            slug: config.slug,
            version: typeof config.version === "string" ? config.version : "Not declared",
            architectures: Array.isArray(config.arch) ? config.arch : [],
            ports: config.ports && typeof config.ports === "object" ? Object.entries(config.ports) : [],
            mounts: Array.isArray(config.map) ? config.map.map(mount => ({
                type: typeof mount?.type === "string" ? mount.type : "Unknown",
                readOnly: mount?.read_only === true,
            })) : [],
        },
        dependencies,
        variables: flattenSchema(config.schema),
        fileGroups: groupFiles(files),
        files,
        generatedFrom: [
            "transmission/config.json",
            "transmission/Dockerfile",
            "transmission/rootfs/",
        ],
    };
}
