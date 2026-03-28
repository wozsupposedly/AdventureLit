const state = {
  library: null,
  modules: new Map(),
  activeModuleId: null,
  activeSceneId: null,
  history: []
};

const moduleList = document.querySelector("#module-list");
const storyFrame = document.querySelector("#story-frame");
const reloadButton = document.querySelector("#reload-library");
const moduleCardTemplate = document.querySelector("#module-card-template");

reloadButton.addEventListener("click", async () => {
  await loadLibrary(true);
});

window.addEventListener("hashchange", () => {
  syncRouteFromHash();
  render();
});

function parseText(node) {
  return node?.textContent?.trim() ?? "";
}

function parseLibrary(xmlText) {
  const xml = new DOMParser().parseFromString(xmlText, "application/xml");
  const root = xml.querySelector("library");
  const modules = Array.from(root.querySelectorAll("module")).map((moduleNode) => ({
    id: moduleNode.getAttribute("id"),
    title: moduleNode.getAttribute("title"),
    author: moduleNode.getAttribute("author"),
    file: moduleNode.getAttribute("file"),
    summary: parseText(moduleNode.querySelector("summary"))
  }));

  return {
    title: root.getAttribute("title") || "AdventureLit",
    modules
  };
}

function parseStory(xmlText) {
  const xml = new DOMParser().parseFromString(xmlText, "application/xml");
  const root = xml.querySelector("story");
  const scenes = new Map();

  Array.from(root.querySelectorAll("scene")).forEach((sceneNode) => {
    const scene = {
      id: sceneNode.getAttribute("id"),
      title: sceneNode.getAttribute("title") || "Untitled Scene",
      art: sceneNode.getAttribute("art") || root.getAttribute("cover") || "",
      texts: Array.from(sceneNode.querySelectorAll(":scope > text")).map(parseText),
      choices: Array.from(sceneNode.querySelectorAll(":scope > choice")).map((choiceNode) => ({
        label: parseText(choiceNode),
        to: choiceNode.getAttribute("to")
      })),
      ending: sceneNode.getAttribute("ending") === "true"
    };

    scenes.set(scene.id, scene);
  });

  return {
    id: root.getAttribute("id"),
    title: root.getAttribute("title"),
    author: root.getAttribute("author"),
    start: root.getAttribute("start"),
    cover: root.getAttribute("cover") || "",
    summary: parseText(root.querySelector("summary")),
    scenes
  };
}

async function fetchXml(path) {
  const response = await fetch(path, { cache: "no-store" });

  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }

  return response.text();
}

async function loadLibrary(resetModuleCache = false) {
  if (resetModuleCache) {
    state.modules.clear();
  }

  try {
    const libraryXml = await fetchXml("./content/modules.xml");
    state.library = parseLibrary(await libraryXml);

    if (!state.activeModuleId && state.library.modules.length > 0) {
      const first = state.library.modules[0];
      await activateModule(first.id, first.file);
      return;
    }

    if (state.activeModuleId) {
      const activeDefinition = state.library.modules.find((module) => module.id === state.activeModuleId);

      if (activeDefinition) {
        await activateModule(activeDefinition.id, activeDefinition.file, state.activeSceneId);
        return;
      }
    }

    render();
  } catch (error) {
    renderError(error);
  }
}

async function activateModule(moduleId, file, nextSceneId = null) {
  try {
    let story = state.modules.get(moduleId);

    if (!story) {
      const storyXml = await fetchXml(`./content/${file}`);
      story = parseStory(await storyXml);
      state.modules.set(moduleId, story);
    }

    state.activeModuleId = moduleId;
    state.activeSceneId = nextSceneId || story.start;
    state.history = [];
    updateHash(moduleId, state.activeSceneId);
    render();
  } catch (error) {
    renderError(error);
  }
}

function moveToScene(sceneId) {
  const story = state.modules.get(state.activeModuleId);
  const scene = story?.scenes.get(sceneId);

  if (!story || !scene) {
    renderError(new Error(`Scene "${sceneId}" was not found.`));
    return;
  }

  if (state.activeSceneId) {
    state.history.push(state.activeSceneId);
  }

  state.activeSceneId = sceneId;
  updateHash(state.activeModuleId, sceneId);
  render();
}

function goBack() {
  const previousSceneId = state.history.pop();

  if (!previousSceneId) {
    return;
  }

  state.activeSceneId = previousSceneId;
  updateHash(state.activeModuleId, previousSceneId);
  render();
}

function restartStory() {
  const story = state.modules.get(state.activeModuleId);

  if (!story) {
    return;
  }

  state.activeSceneId = story.start;
  state.history = [];
  updateHash(state.activeModuleId, story.start);
  render();
}

function updateHash(moduleId, sceneId) {
  const nextHash = `${moduleId}/${sceneId}`;

  if (window.location.hash.replace(/^#/, "") !== nextHash) {
    history.replaceState(null, "", `#${nextHash}`);
  }
}

function syncRouteFromHash() {
  const hash = window.location.hash.replace(/^#/, "");

  if (!hash) {
    return;
  }

  const [moduleId, sceneId] = hash.split("/");

  if (!moduleId || !sceneId || !state.library) {
    return;
  }

  const moduleDefinition = state.library.modules.find((entry) => entry.id === moduleId);

  if (!moduleDefinition) {
    return;
  }

  const cachedStory = state.modules.get(moduleId);

  if (cachedStory) {
    state.activeModuleId = moduleId;
    state.activeSceneId = sceneId;
  } else {
    activateModule(moduleId, moduleDefinition.file, sceneId);
  }
}

function renderLibrary() {
  moduleList.innerHTML = "";

  if (!state.library) {
    return;
  }

  state.library.modules.forEach((moduleDefinition) => {
    const fragment = moduleCardTemplate.content.cloneNode(true);
    const button = fragment.querySelector(".module-card");

    fragment.querySelector(".module-card__meta").textContent = moduleDefinition.author;
    fragment.querySelector(".module-card__title").textContent = moduleDefinition.title;
    fragment.querySelector(".module-card__summary").textContent = moduleDefinition.summary;

    if (moduleDefinition.id === state.activeModuleId) {
      button.classList.add("is-active");
    }

    button.addEventListener("click", () => {
      activateModule(moduleDefinition.id, moduleDefinition.file);
    });

    moduleList.appendChild(fragment);
  });
}

function renderStory() {
  const story = state.modules.get(state.activeModuleId);
  const scene = story?.scenes.get(state.activeSceneId);

  if (!story || !scene) {
    storyFrame.innerHTML = `
      <div class="story-placeholder">
        <p>Select a module to begin.</p>
      </div>
    `;
    return;
  }

  const historyItems = state.history
    .map((sceneId) => {
      const priorScene = story.scenes.get(sceneId);
      return priorScene ? `<li>${priorScene.title}</li>` : "";
    })
    .join("");

  const choicesMarkup = scene.choices.length
    ? scene.choices
        .map(
          (choice) =>
            `<button class="choice-button" type="button" data-scene-target="${choice.to}">${choice.label}</button>`
        )
        .join("")
    : `<div class="ending-note">This branch reaches a temporary ending. Edit the XML to extend it.</div>`;

  storyFrame.innerHTML = `
    <article class="story-view">
      <header class="story-header">
        <img class="story-cover" src="./${story.cover}" alt="${story.title} cover art" />
        <div class="story-meta">${story.author}</div>
        <h2 class="story-title">${story.title}</h2>
        <p class="story-summary">${story.summary}</p>
        <div class="story-actions">
          <button class="action-button" type="button" data-action="restart">Restart</button>
          <button class="action-button" type="button" data-action="back" ${state.history.length ? "" : "disabled"}>Back</button>
        </div>
      </header>

      <section class="scene-panel">
        <div class="story-meta">Scene</div>
        <h3 class="scene-title">${scene.title}</h3>
        <img class="scene-art" src="./${scene.art}" alt="${scene.title} illustration" />
        <div class="scene-copy">
          ${scene.texts.map((text) => `<p class="scene-text">${text}</p>`).join("")}
        </div>
        <div class="choice-list">${choicesMarkup}</div>
      </section>

      <section class="scene-panel">
        <div class="story-meta">Path So Far</div>
        ${
          historyItems
            ? `<ol class="history-list">${historyItems}</ol>`
            : `<p class="panel-copy">No prior scenes yet in this branch.</p>`
        }
      </section>
    </article>
  `;

  storyFrame.querySelectorAll("[data-scene-target]").forEach((button) => {
    button.addEventListener("click", () => {
      moveToScene(button.dataset.sceneTarget);
    });
  });

  storyFrame.querySelector('[data-action="restart"]')?.addEventListener("click", restartStory);
  storyFrame.querySelector('[data-action="back"]')?.addEventListener("click", goBack);
}

function renderError(error) {
  storyFrame.innerHTML = `
    <div class="story-placeholder">
      <p>Something broke while loading the story framework.</p>
      <p class="panel-copy">${error.message}</p>
    </div>
  `;
}

function render() {
  renderLibrary();
  renderStory();
}

await loadLibrary();
syncRouteFromHash();
render();
