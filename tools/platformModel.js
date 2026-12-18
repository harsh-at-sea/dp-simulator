// platformModel.js (tools) — the viewer loads the platform from here.
// The real platform code now lives in src/scene/platform/ (one copy only).
// This line passes all its functions through, so model-viewer.html still works,
// including ?part=createLifeboat etc.
export * from '../src/scene/platform/platformModel.js';
