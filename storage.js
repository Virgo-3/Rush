"use strict";
const StorageDB = (() => {
  let db;
  const store = "workspace";
  const key = "manifest";
  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("rush-studio", 1);
      request.onupgradeneeded = () => request.result.createObjectStore(store);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        db = request.result;
        db.onversionchange = () => db.close();
        resolve(read(key));
      };
    });
  }

  function read(id) {
    return new Promise((resolve, reject) => {
      const request = db.transaction(store).objectStore(store).get(id);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
  }

  // Check revision and update media and metadata in one transaction.
  function save(state, additions, deletions) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      const table = tx.objectStore(store);
      let failure;
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(failure || tx.error || Error("Save cancelled"));
      const current = table.get(key);
      current.onsuccess = () => {
        if ((current.result?.revision ?? 0) !== state.revision - 1) {
          failure = Error("Changed in another tab. Export a copy and reload before editing.");
          tx.abort();
          return;
        }
        for (const [id, blob] of additions) table.put(blob, "media:" + id);
        for (const id of deletions) table.delete("media:" + id);
        table.put(state, key);
      };
    });
  }
  return { open, readFile: id => read("media:" + id), save };
})();
