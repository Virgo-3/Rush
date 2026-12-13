# Rush

A local animation workspace with a shared media library, a 16:9 layout editor and a plain-language direction box. Phase 1 saves your scene directions as text. AI interpretation, playback of an assembled sequence and video generation are future work.

## Open the studio

Download the branch as a ZIP, extract it and open **index.html** in a current desktop version of Edge or Chrome. Keep the files together. No account, installer, build step, API key or internet connection is needed.

The first launch opens **The Long Way Home**, a two-scene example with original vector artwork. To start fresh, click the project name and select **New project**. The library is shared across projects.

Use the moon or sun beside **Export** to switch between Pearl and Graphite. Rush remembers that preference in this browser when local storage is available. The color around the canvas follows the background image. Both the theme and the surrounding color stay out of your exports.

## Make a scene

1. Select **Add asset**. Name an object or environment, optionally enter its class, category and type, and attach images, sounds or videos. For a dog, you might use Animal → Dog → Golden Retriever. Search by name or classification, or use the filter beside the search field.
2. Click a library card to place it. A second click creates another instance of an object. Selecting a new environment replaces the background. On small screens, use the library icon beside the scene name.
3. Drag objects on the canvas. Click an object or its chip for the width slider, stacking order, duplicate and remove actions. A focused object moves with the arrow keys. Hold Shift for larger steps. Press Escape to clear selection.
4. Select **Save configuration** to store the current arrangement. Applying it adds editable copies of the layers and replaces the background if the configuration contains one. The original asset definitions are shared, so editing an asset updates all its uses.
5. Write a direction. Select **New scene** to insert a scene after this one, optionally keeping the layout. Click the scene name to browse thumbnails and switch, reorder, rename, duplicate or delete scenes.

Open a card’s **…** menu to edit it or play attachments. The first image or video is the on-canvas visual for an imported asset. Audio-only and text-only assets have placeholder icons. Sample illustrations keep their built-in artwork. Playback support depends on the browser’s codecs.

## Keep your work safe

Rush autosaves to IndexedDB in this browser profile. Opening another copy, switching browser profiles, using private browsing or clearing browsing data can make saved work unavailable. Wait for **Saved locally** before closing. If storage fails or another tab has saved changes, export a backup before reloading.

**Export** offers three choices.

- **Workspace backup** includes every project, the full library, configurations and attached media. This is the best option before moving or updating the app.
- **Current project** includes that project's scenes, directions and referenced assets. Configurations placed on a scene have already expanded into individual layers.
- **Scene image** produces a 1920 × 1080 PNG of image layers. Video layers must be removed for still export. Audio and placeholders are omitted.

To restore a `.rush` file, click the project name and select **Import**. Each import adds copies with independent IDs, so repeated imports can produce duplicates. Backups contain your private media in unencrypted form. Store them accordingly.

## Development

All runtime files are plain HTML, CSS and JavaScript. The model and backup format live in `model.js`, IndexedDB transactions in `storage.js`, original artwork in `art.js`, and browser interactions in `studio.js` and `dialogs.js`.

With Node.js 22 or later, run `node --test` to test the model and backup format. Run `node portable.js` to build **Rush.html**, a single-file edition that can be opened directly. Both commands use only Node built-ins.
