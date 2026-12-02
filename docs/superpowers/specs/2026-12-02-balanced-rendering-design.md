# Drive Mad Balanced rendering

Approved on 2026-12-02: implement render DPR at most 1.5, retain antialiasing, synchronize fullscreen/native DPR, and guard unchanged canvas dimensions. This is the selected approach from the performance analysis; JavaScript GL caches did not show a reliable benefit and native renderer source is unavailable.

Stage the change through the existing immutable release adapter, leaving upstream HTML, WASM/data, physics, timestep, input mapping, save database/schema and CSS layout intact. One effective-DPR helper serves ordinary resize, native DPR lookup and the native fullscreen strategy. Fullscreen entry/exit uses the ordinary native size notification without the second hardcoded-DPR-1 call. Guard only canvas dimension assignments; keep native informC/init notifications and overlay styling intact.

Preserve DPR below 1.5, integer canvas coercion and zero-size behavior. Tests cover native init, fractional DPR, unchanged dimensions, orientation, fullscreen strategies, real driving/touch and persisted progress. Fail closed if any rewritten source seam changes. No viewport-meta addition or WebGL cache/shader/heap change is included.
