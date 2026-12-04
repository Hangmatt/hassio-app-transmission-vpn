import { CanvasError, createCanvas, joinSession } from "@github/copilot-sdk/extension";
import declaration from "./extension.json" with { type: "json" };
import { findAppRoot, readAppMap } from "./map.mjs";
import { startCanvasServer } from "./server.mjs";

const instances = new Map();
const instanceOperations = new Map();

function serializeInstance(instanceId, operation) {
    const previous = instanceOperations.get(instanceId) ?? Promise.resolve();
    const current = previous.then(operation, operation);
    instanceOperations.set(instanceId, current);
    return current.finally(() => {
        if (instanceOperations.get(instanceId) === current) {
            instanceOperations.delete(instanceId);
        }
    });
}

function validateEmptyInput(input, label) {
    if (input === undefined || input === null) {
        return;
    }
    if (typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 0) {
        throw new CanvasError("invalid_input", `${label} does not accept input.`);
    }
}

async function getWorkspaceRoot(session) {
    const startPath = session?.workingDirectory ?? process.cwd();
    try {
        return await findAppRoot(startPath);
    } catch (error) {
        throw new CanvasError("workspace_not_found", error instanceof Error ? error.message : "The add-on repository could not be located.");
    }
}

async function refreshMap({ input, session }) {
    validateEmptyInput(input, "refresh_map");
    const rootPath = await getWorkspaceRoot(session);
    try {
        return await readAppMap(rootPath);
    } catch (error) {
        throw new CanvasError("map_read_failed", error instanceof Error ? error.message : "The repository map could not be generated.");
    }
}

async function openCanvasInstance({ instanceId, input, session }) {
    validateEmptyInput(input, "This canvas");
    const rootPath = await getWorkspaceRoot(session);
    try {
        await readAppMap(rootPath);
    } catch (error) {
        throw new CanvasError("map_read_failed", error instanceof Error ? error.message : "The repository map could not be generated.");
    }

    const existing = instances.get(instanceId);
    let server;
    try {
        server = await startCanvasServer(rootPath);
    } catch (error) {
        throw new CanvasError("canvas_server_failed", error instanceof Error ? error.message : "The canvas server could not be started.");
    }

    try {
        if (existing) {
            await existing.close();
        }
    } catch (error) {
        await server.close();
        throw new CanvasError("canvas_server_failed", error instanceof Error ? error.message : "The previous canvas server could not be stopped.");
    }

    instances.set(instanceId, { ...server, rootPath });
    return { url: server.url, title: "Transmission App Map" };
}

function openCanvas(context) {
    return serializeInstance(context.instanceId, () => openCanvasInstance(context));
}

async function closeCanvasInstance({ instanceId }) {
    const instance = instances.get(instanceId);
    if (!instance) {
        return;
    }
    instances.delete(instanceId);
    await instance.close();
}

function closeCanvas(context) {
    return serializeInstance(context.instanceId, () => closeCanvasInstance(context));
}

const actionHandlers = {
    refresh_map: refreshMap,
};

const canvases = declaration.canvases.map(canvas => createCanvas({
    ...canvas,
    actions: canvas.actions?.map(action => {
        const handler = actionHandlers[action.name];
        if (!handler) {
            throw new Error(`No handler is registered for canvas action "${action.name}".`);
        }
        return { ...action, handler };
    }),
    open: openCanvas,
    onClose: closeCanvas,
}));

await joinSession({ canvases });
