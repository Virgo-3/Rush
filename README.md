# Rush

Rush is a personal animation workspace. In Phase 2, describe a layout in plain language and a local AI proposes changes to the scene using your library. Each layer stays editable. This release builds still compositions. Motion, generated media and sequence playback are future work.

## Open the studio

**Local AI on 64-bit Windows** — Download this branch as a ZIP, extract it and double-click **Start-Rush.cmd**. It opens [Rush on this computer](http://127.0.0.1:49327/). Leave the launcher window open. The first run downloads about 1.15 GB if the files are missing. You can then work offline without an API key or account. Press Ctrl+C in that window to stop the server.

**Basic commands** — Open **index.html** or the single-file **Rush.html** in a current desktop Edge or Chrome browser. This mode uses name and keyword matching. It also takes over if the AI service is unavailable. Check the label beside **Scene direction** or in the preview to see which interpreter is active.

**Moving from the original HTML file** — The local AI address has its own browser storage. In your previous copy, select **Export → Workspace backup**. In the AI studio, click the project name, choose **Import** and select the saved `.rush` file. Import it once to avoid duplicate projects.

The first launch opens **The Long Way Home**, a two-scene example with original vector artwork. To start fresh, click the project name and select **New project**. The library is shared across projects.

Use the moon or sun beside **Export** to switch between Pearl and Graphite. Rush remembers that preference in this browser when local storage is available. The color around the canvas follows the background image. Both the theme and the surrounding color stay out of your exports.

## Direct a scene

In the first demo scene, click **Preview** or press **Ctrl+Enter** to try the prefilled direction.

> Switch to Blue hour, move the van to the left, center the campfire and add a tent on the right.

Inspect the proposed frame and change list. **Apply** edits the current layout. Check **Apply as a new scene** to insert a new shot after it. **Cancel** leaves the layout alone. **Undo** reverses the last application until the next saved edit, scene change or reload. As before, typing saves the direction text immediately.

- Use a name or type for each change. Join short edits with commas or “and”. For instance, try “Make the van smaller and bring it to the front.”
- Place or move objects, replace the background, apply a configuration, duplicate or remove objects, change stacking order, or resize in 25% steps. Place reuses an existing instance. Use “duplicate” for another copy. For fine adjustments, select a layer on the canvas.
- The local model can misinterpret a request. Review the preview, particularly if several assets share a name or type. A preview supports up to 12 edits and 1,000 characters. For large libraries Rush prioritizes matching and visible assets, with at most 32 candidates in each request.

The launcher runs the CPU build of [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13170) with [Qwen2.5-1.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF). It checks SHA-256 hashes of downloads, stores them in `.rush-ai`, and listens on this computer’s loopback interface. The model receives direction text, asset names, classifications and scene membership. Media files, notes and other projects stay out of the prompt. Other local programs can reach this server while it is running.

## Make a scene

1. Select **Add asset**. Name an object or environment, optionally enter its class, category and type, and attach images, sounds or videos. For a dog, you might use Animal → Dog → Golden Retriever. Search by name or classification, or use the filter beside the search field.
2. Click a library card to place it. A second click creates another instance of an object. Selecting a new environment replaces the background. On small screens, use the library icon beside the scene name.
3. Drag objects on the canvas. Click an object or its chip for the width slider, stacking order, duplicate and remove actions. A focused object moves with the arrow keys. Hold Shift for larger steps. Press Escape to clear selection.
4. Select **Save configuration** to store the current arrangement. Applying it adds editable copies of the layers and replaces the background if the configuration contains one. The original asset definitions are shared, so editing an asset updates all its uses.
5. Write a direction. Click the scene name and select **New scene** to insert a scene after this one, optionally keeping the layout. The same menu lets you browse thumbnails and switch, reorder, rename, duplicate or delete scenes.

Open a card’s **…** menu to edit it or play attachments. The first image or video is the on-canvas visual for an imported asset. Audio-only and text-only assets have placeholder icons. Sample illustrations keep their built-in artwork. Playback support depends on the browser’s codecs.

## Keep your work safe

Rush autosaves to IndexedDB in this browser profile. Opening another copy, switching browser profiles, using private browsing or clearing browsing data can make saved work unavailable. Wait for **Saved locally** before closing. If storage fails or another tab has saved changes, export a backup before reloading.

**Export** offers three choices.

- **Workspace backup** includes every project, the full library, configurations and attached media. This is the best option before moving or updating the app.
- **Current project** includes that project's scenes, directions and referenced assets. Configurations placed on a scene have already expanded into individual layers.
- **Scene image** produces a 1920 × 1080 PNG of image layers. Video layers must be removed for still export. Audio and placeholders are omitted.

To restore a `.rush` file, click the project name and select **Import**. Each import adds copies with independent IDs, so repeated imports can produce duplicates. Backups contain your private media in unencrypted form. Store them accordingly.

## Development

The browser app uses plain HTML, CSS and JavaScript. The workspace and backup format live in `model.js`, IndexedDB transactions in `storage.js`, original artwork in `art.js`, and browser interactions in `studio.js` and `dialogs.js`. The direction planner and checks live in `director.js`. Model access, preview and undo live in `direction-ui.js`.

With Node.js 22 or later, run `node --test` to test planning, workspace editing and backups. For the live model test, start `Start-Rush.cmd --no-browser`, set `$env:RUSH_LIVE_TEST = "1"` in a separate PowerShell window and run the tests there. Run `node portable.js` to build **Rush.html**. Reopen the launcher to refresh its copy of the web files after editing.
