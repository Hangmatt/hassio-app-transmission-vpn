const content = document.querySelector("#content");
const status = document.querySelector("#status");
const refreshButton = document.querySelector("#refresh");

function makeElement(tagName, text) {
    const element = document.createElement(tagName);
    if (text !== undefined) {
        element.textContent = text;
    }
    return element;
}

function addList(parent, values, format = value => String(value)) {
    const list = makeElement("ul");
    for (const value of values) {
        list.append(makeElement("li", format(value)));
    }
    if (values.length === 0) {
        list.append(makeElement("li", "None declared"));
    }
    parent.append(list);
}

function addSection(title, className = "") {
    const section = makeElement("section");
    if (className) {
        section.className = className;
    }
    section.append(makeElement("h2", title));
    content.append(section);
    return section;
}

function renderMap(map) {
    content.replaceChildren();

    const overview = addSection("Add-on");
    const details = makeElement("dl");
    for (const [label, value] of [
        ["Name", map.addon.name],
        ["Slug", map.addon.slug],
        ["Version", map.addon.version],
        ["Architectures", map.addon.architectures.join(", ") || "None declared"],
    ]) {
        details.append(makeElement("dt", label), makeElement("dd", value));
    }
    overview.append(details);

    const dependencies = addSection("Build dependencies");
    dependencies.append(makeElement("h3", "Base images"));
    addList(dependencies, map.dependencies.baseImages, image => (
        image.stage ? `${image.image} (stage: ${image.stage})` : image.image
    ));
    dependencies.append(makeElement("h3", "Build stages"));
    addList(dependencies, map.dependencies.stages, stage => (
        stage.dependsOn ? `${stage.name} depends on ${stage.dependsOn}` : stage.name
    ));
    dependencies.append(makeElement("h3", "APK packages"));
    addList(dependencies, map.dependencies.packages);
    dependencies.append(makeElement("h3", "Build arguments"));
    addList(dependencies, map.dependencies.buildArguments);

    const runtime = addSection("Ports and storage");
    runtime.append(makeElement("h3", "Ports"));
    addList(runtime, map.addon.ports, ([containerPort, hostPort]) => `${containerPort} -> ${hostPort}`);
    runtime.append(makeElement("h3", "Mapped folders"));
    addList(runtime, map.addon.mounts, mount => (
        `${mount.type}${mount.readOnly ? " (read-only)" : " (read/write)"}`
    ));

    const variables = addSection("Configuration variables", "wide");
    const table = makeElement("table");
    const caption = makeElement("caption", "Declared option paths and schema only; defaults and configured values are omitted.");
    table.append(caption);
    const head = makeElement("thead");
    const headerRow = makeElement("tr");
    for (const label of ["Option", "Schema"]) {
        const header = makeElement("th", label);
        header.scope = "col";
        headerRow.append(header);
    }
    head.append(headerRow);
    table.append(head);
    const body = makeElement("tbody");
    for (const variable of map.variables) {
        const row = makeElement("tr");
        row.append(makeElement("td", variable.name), makeElement("td", variable.schema));
        body.append(row);
    }
    table.append(body);
    variables.append(table);

    const locations = addSection("File locations", "wide");
    for (const group of map.fileGroups) {
        locations.append(makeElement("h3", group.name));
        addList(locations, group.files, file => file);
    }
    const sources = addSection("Map sources", "wide");
    addList(sources, map.generatedFrom);
}

async function loadMap() {
    refreshButton.disabled = true;
    content.setAttribute("aria-busy", "true");
    status.textContent = "Loading repository map…";
    try {
        const response = await fetch("/api/map", { headers: { accept: "application/json" } });
        const map = await response.json();
        if (!response.ok) {
            throw new Error(map.error || `Map request failed with status ${response.status}.`);
        }
        renderMap(map);
        status.textContent = "Repository map is up to date.";
    } catch (error) {
        content.replaceChildren();
        status.textContent = error instanceof Error ? error.message : "The repository map could not be loaded.";
    } finally {
        content.setAttribute("aria-busy", "false");
        refreshButton.disabled = false;
    }
}

refreshButton.addEventListener("click", loadMap);
loadMap();
