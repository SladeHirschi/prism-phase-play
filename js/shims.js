'use strict';
/* What the desktop files (shared/js) expect the desktop game to have defined.
   Loaded first. Values here are the phone's, not the desktop's. */
const CONFIG = { dash: false, ranks: true, bindings: false, noHazards: false, shardTrails: true, stars: false, demo: false, juice: false, trailerPunch: false };
let VIEW_WEIGHT = 1;
// piece scales come from the look (js/look.js), read when a hazard is made
function pieceSize() { return PM.LOOK.hazardScale; }
function playerSize() { return PM.LOOK.cubeScale; }
const PM = {};   // the phone game's namespace
