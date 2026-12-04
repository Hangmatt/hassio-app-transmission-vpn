import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readAppMap } from "./map.mjs";

const assets = [
    ["/", "index.html", "text/html; charset=utf-8"],
    ["/client.js", "client.js", "text/javascript; charset=utf-8"],
    ["/styles.css", "styles.css", "text/css; charset=utf-8"],
];

const securityHeaders = {
    "cache-control": "no-store",
    "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    "x-content-type-options": "nosniff",
};

function respond(response, status, contentType, body) {
    response.writeHead(status, {
        ...securityHeaders,
        "content-type": contentType,
    });
    response.end(body);
}

export async function startCanvasServer(rootPath) {
    const loadedAssets = new Map(await Promise.all(assets.map(async ([route, fileName, contentType]) => [
        route,
        { contentType, body: await readFile(new URL(`./${fileName}`, import.meta.url)) },
    ])));

    const server = createServer((request, response) => {
        void (async () => {
            if (request.method !== "GET") {
                respond(response, 405, "text/plain; charset=utf-8", "GET requests only.");
                return;
            }

            const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
            if (requestUrl.search) {
                respond(response, 400, "text/plain; charset=utf-8", "Query parameters are not supported.");
                return;
            }

            const asset = loadedAssets.get(requestUrl.pathname);
            if (asset) {
                respond(response, 200, asset.contentType, asset.body);
                return;
            }

            if (requestUrl.pathname === "/api/map") {
                try {
                    respond(response, 200, "application/json; charset=utf-8", JSON.stringify(await readAppMap(rootPath)));
                } catch (error) {
                    respond(response, 500, "application/json; charset=utf-8", JSON.stringify({
                        error: error instanceof Error ? error.message : "The repository map could not be generated.",
                    }));
                }
                return;
            }

            respond(response, 404, "text/plain; charset=utf-8", "Not found.");
        })();
    });

    const url = await new Promise((resolve, reject) => {
        const handleError = error => reject(error);
        server.once("error", handleError);
        server.listen(0, "127.0.0.1", () => {
            server.off("error", handleError);
            const address = server.address();
            if (!address || typeof address === "string") {
                server.close();
                reject(new Error("The canvas server did not receive a valid local address."));
                return;
            }
            resolve(`http://127.0.0.1:${address.port}/`);
        });
    });

    return {
        url,
        close: () => new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        }),
    };
}
