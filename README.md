# Rush

Rush is a personal animation workspace. Select your assets, choose a scene for inspiration and describe what happens. **Generate** sends these inputs to the optional Seedance 2.5 cloud service. Each result can inspire the next scene. **Layout** and **Preview** let you arrange and animate your assets locally.

## Open the studio

**Local AI on 64-bit Windows** — Download this branch as a ZIP, extract it and double-click **Start-Rush.cmd**. It opens [Rush on this computer](http://127.0.0.1:49327/). Leave the launcher window open. The first run downloads about 1.15 GB if the files are missing. You can then work offline without an API key or account. Press Ctrl+C in that window to stop the server.

**Basic commands** — Open **index.html** or the single-file **Rush.html** in a current desktop Edge or Chrome browser. This mode uses name and keyword matching. It also takes over if the AI service is unavailable. Check the label beside **Scene direction** or in the preview to see which interpreter is active.

**Moving from the original HTML file** — The local AI address has its own browser storage. In your previous copy, select **Export → Workspace backup**. In the AI studio, click the project name, choose **Import** and select the saved `.rush` file. Import it once to avoid duplicate projects.

The first launch opens **The Long Way Home**, a two-scene animation with original vector artwork. To start fresh, click the project name and select **New project**. The library is shared across projects. Existing scenes from Phase 2 open as five-second stills. Choose **Play → Try an example** to preview motion without changing a saved layout.

Use the moon or sun beside **Export** to switch between Pearl and Graphite. Rush remembers that preference in this browser when local storage is available. The color around the canvas follows the background image. Both the theme and the surrounding color stay out of your exports.

## Start with inspiration

1. Select assets in the library. Their names appear beneath **Scene direction**. Select an object again to deselect it.
2. Choose **Inspiration** on the canvas. Drop in an image or video, choose a scene or library visual, or write an idea. Choose **None** to clear the inspiration. The selected assets remain in the scene.
3. Write what you want to happen. For example, “Follow the van around the lake as the sun dips behind the mountains.” Choose **Generate** to review the inputs and cost before sending anything to BytePlus.

The canvas shows one source. Existing scenes use their selected environment by default. Choosing another scene copies its inspiration choice. If it has none, Rush uses the first 1,000 characters of its direction, or its first visual if the direction is empty. You can preview that choice before saving. A saved generated scene supplies the clip. A new upload also appears under **Environments** in the library.

## Preview local animation

**Layout** opens the local arrangement. **Preview** uses the scene’s layers and your direction to plan local edits. In the first demo scene, click **Preview** or press **Ctrl+Enter** to try the prefilled direction.

> Drive the van in from the left over 4 seconds while the campfire flickers and the camera slowly zooms in over 6 seconds.

Inspect the preview and change list. **Apply** updates this scene. Check **Apply as a new scene** to insert a new shot after it. **Cancel** leaves the layout and motion alone. **Undo** reverses the last application until the next saved edit, scene change or reload. Typing saves the direction text immediately.

- Use a name or type for each change. Join short edits with commas or “and”. For instance, try “Make the van smaller and bring it to the front.”
- Place or move objects, replace the background, apply a configuration, duplicate or remove objects, change stacking order, or resize in 25% steps. Place reuses an existing instance. Use “duplicate” for another copy. For fine adjustments, select a layer on the canvas.
- The local model can misinterpret a request. Review the preview, particularly if several assets share a name or type. A preview supports up to 12 edits and 1,000 characters. For large libraries Rush prioritizes matching and visible assets, with at most 32 candidates in each request.

## Generate with Seedance 2.5

1. Open **Start-Rush.cmd**. In the same folder, double-click **Start-Seedance.cmd**. Its first run downloads a checksum-verified Windows x64 Node.js runtime into `.rush-ai`.
2. Enter a [BytePlus ModelArk API key](https://ai.byteplus.com/ark/region:ap-southeast-1/apikey) with access to [Dreamina Seedance 2.5](https://docs.byteplus.com/en/docs/ModelArk/seedance-2-5) in the second window. Press Enter at the optional storage prompt unless you want to upload local videos. Keep both windows open.
3. In [the local studio](http://127.0.0.1:49327/), choose your assets and inspiration, then write your **Scene direction**. You can also start with an empty scene and just type.
4. Choose **Generate**. The confirmation below your direction lists what will go to BytePlus. Use the arrow beside **Seedance 2.5** to adjust the clip length, generated sound or references for this render. The default length follows your scene, rounded to a whole second within 4–30 seconds. Editing the scene or direction dismisses the confirmation.
5. Review [pricing](https://docs.byteplus.com/en/docs/modelark/model-pricing). **Confirm** submits a paid request. Images and final stills are sent as individual PNGs. Full audio and video include the original bytes, metadata and any embedded sound. Hosted links include their query parameters. Other library assets stay local. **Cancel** or Escape returns to editing.
6. Once the task ID appears, you can close the panel and edit. Choose **Check clip** to resume in the same browser, even after a reload. Rush tracks one task at a time. Closing the panel or forgetting the task leaves any generation and charges at BytePlus in place. If submission is unconfirmed, check your BytePlus history before trying again.
7. Review the 16:9, 720p result and **Download MP4** or **Add as new scene** promptly. Provider links expire. Adding creates a single video layer and a reusable environment, and keeps your original scene intact. Check **Start the next scene with this clip as inspiration** before adding to open a fresh scene with the clip selected and a blank direction. Project backups include the clip once. Project video exports are still WebM.

Close the Seedance window to disconnect. Local previews continue to work. The bridge listens on `127.0.0.1:49329` and accepts browser requests from the local studio origin. Other local software can reach this port. Only run it on a trusted machine. The browser stores the active task ID, direction, length and source scene information separately from backups. Rush does not store the API key in the browser or project.

### How Rush chooses the inputs

> Follow the van along the lakeshore. Match the camera movement in the video and time the cuts to the beat of the music.

- The scene direction drives the shot. A written idea adds context. With no media selected, the request contains only text and output settings.
- A visual inspiration goes first. Rush asks Seedance to use it for atmosphere, lighting and continuity while composing a fresh shot. The local layout, layer positions and motion cues stay on your computer.
- Each selected asset contributes its first visual and first audio track. Repeated layers share a single reference. An asset used only for inspiration contributes only its visual. Artwork and imported images are sent separately. No opening frame is required.
- For a video used as inspiration, Rush takes a still near the end by default. To include motion and sound, expand the settings and check **Send full video instead of final still**. Other selected videos default to full clips. Each video has its own switch.
- Expand the settings to choose additional attachments or exclude individual references. Unchecked files, unused library assets and local filenames stay on your computer. Review the list before you confirm.

Exact dialogue, voice matching and lip sync can vary. To keep a recording unchanged, generate a silent clip and add the original audio as a separate object in the new scene.

| Reference | What Rush accepts |
| --- | --- |
| Images | Up to 30 individual PNG references under 30 MB each. Rush converts supported visuals locally and pads extreme aspect ratios. |
| Audio | Up to 10 WAV or MP3 clips, each 2–30 seconds and up to 15 MB. Audio alone works. |
| Video | Up to 10 MP4 or MOV clips, each 2–30 seconds and up to 200 MB. Use 24–60 fps. Convert WebM exports to MP4 for full video references. |

Keep audio within 30 seconds total and video within 30 seconds total. Local files must be readable by your browser. Images and videos need sides of 300–6,000 pixels and an aspect ratio between 2:5 and 5:2. Video frames must have 407,696–8,847,360 pixels. The local multipart request has a 256 MB limit. Inline images and audio share a 64 MB request limit after Base64 encoding. BytePlus checks hosted inputs, codecs and [portrait restrictions](https://docs.byteplus.com/en/docs/modelark/video-generation-tutorial). Check [ModelArk’s input requirements](https://docs.byteplus.com/en/docs/modelark/create-video-generation-task-api) if it rejects a request.

### Using video

**Hosted clips** work with just the ModelArk key. Expand the settings beside **Seedance 2.5** and enter an HTTPS video link readable by BytePlus or a supported `asset://` ID under **Hosted video**. Enter one per line. Uncheck a local clip if the link replaces it. Use a direct file link, ideally short-lived. Rush passes it to the model without fetching it locally.

A **final still** from a local video only needs the ModelArk key. **Full local clips** require a reachable link for ModelArk. Rush can stage them in your own [BytePlus TOS bucket](https://docs.byteplus.com/en/docs/tos/docs-region-and-endpoint). Use a private bucket and a dedicated access key limited to reading, writing and deleting objects under `rush-seedance/`. Configure a short lifecycle expiration for that prefix to cover interrupted sessions. Storage and transfer charges may apply.

1. When **Start-Seedance.cmd** asks for the bucket, enter its name. Enter the region ID (default `ap-southeast-1`), TOS access key ID and TOS secret. These are separate from the ModelArk key. The credential prompts are masked.
2. Select the MP4 or MOV and make sure full video is checked in generation settings. On **Confirm**, the bridge uploads only selected videos under random names and sends one-hour signed read links to ModelArk. Anyone with a signed link can read it until it expires or the object is removed.
3. Keep the bridge running. It requests deletion of its temporary copies when Rush sees a terminal result or after an hour. Closing the bridge early or losing connectivity can leave copies in storage. Check the bucket if cleanup fails. Link expiry alone does not remove files.

## Animate and play

Choose **Layout** to see the arrangement. **Play**, WebM and PNG exports use the local layers. Inspiration-only drafts stay in project backups. Until they have layers, playback and video exports skip them. Use **Add as new scene** to include a generated clip in playback. In the player, use **This scene** or **Full project**, pause, drag the playhead and replay. The player starts paused if your browser requests reduced motion. Direction previews start muted. Use the speaker to listen when clips are attached.

| Direction | Result |
| --- | --- |
| Move the van right | Set its position in the layout. |
| Move the van right over 3 seconds, then fade it out over 2 seconds | Animate the move, then the fade, in a five-second scene. |
| Add the guitar on the left and spin it for 3 seconds while the camera pans right | Add an object, rotate it and pan at the same time. |
| Make the tent bounce for 2 seconds, then let the backpack float for 3 seconds | Animate two different objects in sequence. |
| Set the scene to 8 seconds | Retime the whole scene. |

- Use **while** or **and** for simultaneous actions and **then** for the next group. Unspecified actions share the duration of their group. Name the object or its type. A new motion direction replaces the affected object's motion or camera movement, leaving other tracks in place.
- Objects can enter, exit, move, fade, spin, float, bounce and flicker. The camera can pan or zoom. The campsite demo includes rolling wheels, animated flames and rising embers.
- In **Play → This scene**, change **Seconds** to retime the scene from 0.5 to 120 seconds. Length changes save immediately. Preview **Clear motion** to remove animation while keeping the arrangement. Media clips still play.
- Full projects play in scene order with cuts between shots. The first image or video and the first audio attachment of each asset play from the start of each shot. Clips end at their own length or the end of the shot. Repeated instances of the same asset share playback. A shorter video holds its last frame. Placeholder icons stay out of the video.

The launcher runs the CPU build of [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13170) with [Qwen2.5-1.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF). It checks SHA-256 hashes of downloads, stores them in `.rush-ai`, and listens on this computer’s loopback interface. The model receives direction text, asset names, classifications and scene membership. Media files, notes and other projects stay out of the prompt. Other local programs can reach this server while it is running.

## Make a scene

1. Select **Add asset**. Name an object or environment, optionally enter its class, category and type, and attach images, sounds or videos. For a dog, you might use Animal → Dog → Golden Retriever. Search by name or classification, or use the filter beside the search field.
2. Click a library card to select it. In **Layout**, a second click creates another instance of an object. Selecting a new environment replaces the background. On small screens, use the library icon beside the scene name.
3. Choose **Layout** to drag objects on the canvas. Click an object or its chip for the width slider, stacking order, duplicate and remove actions. A focused object moves with the arrow keys. Hold Shift for larger steps. Press Escape to clear selection.
4. Select **Save configuration** to store the current arrangement. Applying it adds editable copies of the layers and replaces the background if the configuration contains one. The original asset definitions are shared, so editing an asset updates all its uses.
5. Write a direction. Click the scene name and select **New scene** to insert a scene after this one, optionally reusing its inspiration or layout. The same menu lets you browse thumbnails and switch, reorder, rename, duplicate or delete scenes.

Open a card’s **…** menu to edit it or play attachments. The first image or video is the on-canvas visual for an imported asset. Audio-only and text-only assets have placeholder icons. Sample illustrations keep their built-in artwork. Playback support depends on the browser’s codecs.

## Keep your work safe

Rush autosaves to IndexedDB in this browser profile. Opening another copy, switching browser profiles, using private browsing or clearing browsing data can make saved work unavailable. Wait for **Saved locally** before closing. If storage fails or another tab has saved changes, export a backup before reloading.

**Export** offers these choices when the corresponding layers are available.

- **Workspace backup** includes every project, the full library, configurations and attached media. This is the best option before moving or updating the app.
- **Current project** includes that project's scenes, directions, inspiration and referenced assets. Configurations placed on a scene have already expanded into individual layers.
- **Scene video** records the current shot as 1280 × 720 WebM with attached audio.
- **Project video** records all shots in order as one WebM. Video export runs in real time and uses the browser's encoder. Leave Rush visible until it finishes. Closing the progress window cancels the recording. Playback and encoding speed depend on your computer, and long projects need extra memory.
- **Scene image** produces a 1920 × 1080 PNG of the editable layout. Video layers must be removed for still export. Audio and placeholders are omitted.

To restore a `.rush` file, click the project name and select **Import**. Each import adds copies with independent IDs, so repeated imports can produce duplicates. Backups contain your private media in unencrypted form. Store them accordingly.

## Development

The browser app uses plain HTML, CSS and JavaScript. The workspace and backup format live in `model.js`, IndexedDB transactions in `storage.js`, original artwork in `art.js`, and browser interactions in `studio.js` and `dialogs.js`. The direction planner and checks live in `director.js`. Model access, preview and undo live in `direction-ui.js`. Motion planning and interpolation are in `motion.js`. Playback and export in `playback.js` share the canvas renderer in `renderer.js`.

With Node.js 22 or later, run `node --test` to test planning, editing, backups and the Seedance bridge. Tests use a simulated BytePlus service and require no paid calls. For live Qwen tests, start `Start-Rush.cmd --no-browser`, set `$env:RUSH_LIVE_TEST = "1"` in a separate PowerShell window and run the tests there. Run `node portable.js` to build **Rush.html**. Reopen the launcher to refresh its copy of the web files after editing.

The optional bridge can also run via `node seedance-server.cjs` with `ARK_API_KEY` set in its environment. It implements the ModelArk [create](https://docs.byteplus.com/en/docs/modelark/create-video-generation-task-api) and [retrieve](https://docs.byteplus.com/en/docs/modelark/get-video-generation-task-api) endpoints for `dreamina-seedance-2-5-260628`. Keep `seedance-server.cjs`, `seedance-storage.cjs`, `seedance-media.js` and **Start-Seedance.cmd** alongside **Start-Rush.cmd** outside the web root when distributing the portable build. The studio embeds the shared media checks. MP4 downloads are capped at 256 MiB.

The launcher skips interactive key and bucket selection when `ARK_API_KEY` is set. To enable local video uploads via the environment, set `RUSH_TOS_BUCKET`, `RUSH_TOS_REGION`, `RUSH_TOS_ACCESS_KEY_ID` and `RUSH_TOS_SECRET_ACCESS_KEY`. For temporary credentials also set `RUSH_TOS_SESSION_TOKEN`. Keep credentials out of project files.
