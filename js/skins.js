'use strict';
/* Skins change the cube's corners and face, never its colour (colour is the
   game). Bought with orbs banked from clears. */
(function () {
  // tier: how rare it reads in the shop (common, rare, epic, legendary); legendary faces move
  PM.SKINS = [
    { id: 'classic', name: 'Classic', price: 0, corner: 0.34, face: 'visor', tier: 'common' },
    { id: 'smile', name: 'Sunny', price: 8, corner: 0.38, face: 'smile', tier: 'common' },
    { id: 'eyes', name: 'Lookout', price: 10, corner: 0.34, face: 'eyes', tier: 'common' },
    { id: 'sleepy', name: 'Dozer', price: 12, corner: 0.42, face: 'sleepy', tier: 'common' },
    { id: 'frame', name: 'Frame', price: 15, corner: 0.2, face: 'frame', tier: 'common' },
    { id: 'wink', name: 'Wink', price: 15, corner: 0.36, face: 'wink', tier: 'common' },
    { id: 'pips', name: 'Die', price: 20, corner: 0.28, face: 'pips', tier: 'common' },
    { id: 'dots', name: 'Nine', price: 20, corner: 0.22, face: 'dots', tier: 'common' },
    { id: 'cross', name: 'Plus', price: 25, corner: 0.34, face: 'cross', tier: 'common' },
    { id: 'grumpy', name: 'Grump', price: 25, corner: 0.3, face: 'grumpy', tier: 'common' },
    { id: 'core', name: 'Core', price: 35, corner: 0.12, face: 'core', tier: 'rare' },
    { id: 'shades', name: 'Shades', price: 40, corner: 0.34, face: 'shades', tier: 'rare' },
    { id: 'cyclops', name: 'Cyclops', price: 45, corner: 0.5, face: 'cyclops', tier: 'rare' },
    { id: 'cute', name: 'Blush', price: 45, corner: 0.46, face: 'cute', tier: 'rare' },
    { id: 'moon', name: 'Crescent', price: 50, corner: 0.4, face: 'moon', tier: 'rare' },
    { id: 'bolt', name: 'Bolt', price: 50, corner: 0.16, face: 'bolt', tier: 'rare' },
    { id: 'chevron', name: 'Climber', price: 55, corner: 0.2, face: 'chevron', tier: 'rare' },
    { id: 'dizzy', name: 'Dizzy', price: 55, corner: 0.38, face: 'dizzy', tier: 'rare' },
    { id: 'star', name: 'Star', price: 60, corner: 0.3, face: 'star', tier: 'rare' },
    { id: 'ninja', name: 'Ninja', price: 65, corner: 0.18, face: 'ninja', tier: 'rare' },
    { id: 'grin', name: 'Grin', price: 70, corner: 0.42, face: 'grin', tier: 'rare' },
    { id: 'ghost', name: 'Boo', price: 70, corner: 0.48, face: 'ghost', tier: 'rare' },
    { id: 'target', name: 'Bullseye', price: 80, corner: 0.5, face: 'target', tier: 'rare' },
    { id: 'split', name: 'Split', price: 90, corner: 0.08, face: 'split', tier: 'epic' },
    { id: 'cat', name: 'Cat', price: 95, corner: 0.4, face: 'cat', tier: 'epic' },
    { id: 'owl', name: 'Owl', price: 100, corner: 0.44, face: 'owl', tier: 'epic' },
    { id: 'robot', name: 'Unit', price: 105, corner: 0.14, face: 'robot', tier: 'epic' },
    { id: 'gem', name: 'Facet', price: 110, corner: 0.1, face: 'gem', tier: 'epic' },
    { id: 'angry', name: 'Fury', price: 110, corner: 0.2, face: 'angry', tier: 'epic' },
    { id: 'heart', name: 'Heart', price: 120, corner: 0.46, face: 'heart', tier: 'epic' },
    { id: 'triclops', name: 'Triclops', price: 125, corner: 0.36, face: 'triclops', tier: 'epic' },
    { id: 'pixel', name: '8-Bit', price: 130, corner: 0.04, face: 'pixel', tier: 'epic' },
    { id: 'stripes', name: 'Hazard', price: 135, corner: 0.12, face: 'stripes', tier: 'epic' },
    { id: 'mask', name: 'Masquerade', price: 140, corner: 0.3, face: 'mask', tier: 'epic' },
    { id: 'skull', name: 'Skull', price: 150, corner: 0.36, face: 'skull', tier: 'epic' },
    { id: 'arrow', name: 'Pointer', price: 160, corner: 0.24, face: 'arrow', tier: 'epic' },
    { id: 'monocle', name: 'Sir', price: 175, corner: 0.3, face: 'monocle', tier: 'legendary' },
    { id: 'hexeye', name: 'Hex Eye', price: 190, corner: 0.22, face: 'hexeye', tier: 'legendary' },
    { id: 'pyramid', name: 'All-Seeing', price: 200, corner: 0.06, face: 'pyramid', tier: 'legendary' },
    { id: 'crown', name: 'Royal', price: 220, corner: 0.28, face: 'crown', tier: 'legendary' },
    { id: 'flower', name: 'Bloom', price: 230, corner: 0.5, face: 'flower', tier: 'legendary' },
    { id: 'scanner', name: 'Scanner', price: 250, corner: 0.16, face: 'scanner', tier: 'legendary' },
    { id: 'spiral', name: 'Hypno', price: 260, corner: 0.5, face: 'spiral', tier: 'legendary' },
    { id: 'glitch', name: 'Glitch', price: 275, corner: 0.1, face: 'glitch', tier: 'legendary' },
    { id: 'rune', name: 'Rune', price: 290, corner: 0.3, face: 'rune', tier: 'legendary' },
    { id: 'void', name: 'Void', price: 300, corner: 0.5, face: 'void', tier: 'legendary' },
  ];
  const KEY = 'prismM.wallet';
  let w = { orbs: 0, owned: ['classic'], skin: 'classic' };
  try { Object.assign(w, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  PM.wallet = w;
  PM.saveWallet = () => { try { localStorage.setItem(KEY, JSON.stringify(w)); } catch (e) {} };
  PM.skin = () => PM.SKINS.find(s => s.id === w.skin) || PM.SKINS[0];
})();
