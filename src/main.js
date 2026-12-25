// Main loop
import { $, clock, loadStep } from './core/helpers.js';
import { Q } from './core/quality.js';
import { applySize, camera, composer, gradePass, renderer, scene, std } from './core/renderer.js';
import { loadModels } from './core/models.js';
import { buildTextures, drawClockFace, drawSignAtlas } from './world/textures.js';
import { M, PADDOCK, T, TREE, setTextures } from './world/layout.js';
import { MOON_DIR, SKY } from './world/sky.js';
import { SIGN_NAMES } from './world/props.js';
import { BULB_MAT } from './world/instanced.js';
import { FXU } from './world/weather.js';
import { updateShadowFocus } from './world/lights.js';
import { buildWorld } from './world/town.js';
import { PEOPLE, buildPeopleRig } from './characters/townsfolk.js';
import { buildDogRig } from './characters/dogs.js';
import { DEER, DEER_NAMES, buildDeerRig, makeDeer } from './characters/reindeer.js';
import { SANTA, animateSanta, buildSanta } from './characters/santa.js';
import { buildImp } from './characters/imps.js';
import { buildGiftMeshes } from './characters/giftModels.js';
import { buildNav, buildObstacleGrid, findPath, walkable, zoneName } from './sim/navigation.js';
import { buildSolidGrid } from './sim/solids.js';
import { crowdStep, dogStep } from './sim/crowd.js';
import { GAME, GIFTS, IMPLIST, NAMED, NIGHT, setImpList } from './game/state.js';
import { spawnPopulation } from './game/population.js';
import { setupGifts } from './game/gifts.js';
import { impStep } from './game/imps.js';
import { buildFX, fxStep } from './game/particles.js';
import { sparkStep } from './game/sparks.js';
import { fireworkStep } from './game/fireworks.js';
import { ballStep, buildBalls } from './game/snowballs.js';
import { checkMidnight, deerStep, deliver, doInteract, findInteraction } from './game/interactions.js';
import { finaleStep, freeRoam, startFinale } from './game/finale.js';
import { applyProgress, clearProgress, loadProgress, progressObj, saveProgress } from './game/save.js';
import { AUDIO } from './audio/audio.js';
import { loadVoices } from './audio/voice.js';
import { SETTINGS, applyGlow, toggleGlow } from './core/settings.js';
import { buildOwnerRings, ownerRingStep } from './game/ownerRings.js';
import { say, uiStep, updateProgressHUD, updateSackHUD } from './ui/hud.js';
import { buildMinimapBase } from './ui/minimap.js';
import { setupTouch, toggleHelp, toggleHud, toggleSound } from './core/input.js';
import { buildFootprints, santaStep } from './game/movement.js';
import { CAM, cameraStep } from './ui/camera.js';
import { enterPlay, startIntro } from './ui/intro.js';
import { finishHandover, handoverStep, HANDOVER } from './game/handover.js';
import { giftStep, perfStep, treeStep } from './game/worldUpdates.js';

let lastNow = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  clock.dt = Math.min(window.__dtCap || 0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  clock.time += clock.dt;
  const t = clock.time;
  FXU.uTime.value = t;
  BULB_MAT.uniforms.uTime.value = t;
  SKY.starMat.uniforms.uTime.value = t;
  gradePass.uniforms.uTime.value = t;
  const jsT0 = performance.now();
  const play = GAME.mode === 'play' || GAME.mode === 'free';
  if (play) {
    santaStep();
    if (GAME.mode === 'play') GAME.elapsed += clock.dt;
    GAME.hoCD -= clock.dt;
  }
  if (GAME.helpers && GAME.mode === 'play' && GAME.elapsed - GAME.lastProgress > 70) {
    GAME.lastProgress = GAME.elapsed;
    // one lying in the snow first, then one an imp is carrying about
    const far = (g) => Math.hypot(g.x - SANTA.x, g.z - SANTA.z) + (g.state === 'imp' ? 1000 : 0);
    const left = GIFTS.filter((g) => g.state === 'ground' || g.state === 'imp').sort((a, b) => far(a) - far(b))[0];
    if (left) {
      left.revealed = true;
      say(NAMED.lena.person, 'Lena', 'lena.spotted', 5, { place: zoneName(left.x, left.z) });
    }
  }
  crowdStep(t);
  dogStep(t);
  handoverStep(SANTA.wantsToGo);
  deerStep(t);
  impStep(t);
  giftStep(t);
  ownerRingStep();
  ballStep();
  sparkStep();
  fireworkStep();
  fxStep();
  if (GAME.mode === 'finale' || GAME.mode === 'ending') finaleStep(t);
  if (SANTA.inSleigh) {
    const a = SANTA.anim;
    a.legL = a.legR = -1.35;
  }
  animateSanta(t);
  if (SANTA.inSleigh) {
    SANTA.body.position.y -= 0.32;
    SANTA.legs[0].rotation.x = SANTA.legs[1].rotation.x = -1.35;
    SANTA.knees[0].rotation.x = SANTA.knees[1].rotation.x = 1.35;
  }
  treeStep();
  cameraStep(t);
  SKY.mesh.position.copy(camera.position);
  SKY.stars.position.copy(camera.position);
  SKY.moon.position.copy(camera.position).addScaledVector(MOON_DIR, 700);
  SKY.moonGlow.position.copy(SKY.moon.position);
  FXU.uCam.value.copy(camera.position);
  updateShadowFocus(GAME.mode === 'title' ? TREE.x : SANTA.x, GAME.mode === 'title' ? TREE.z + 6 : SANTA.z);
  let near = 0;
  for (const p of PEOPLE)
    if (!p.hidden && Math.abs(p.x - camera.position.x) < 14 && Math.abs(p.z - camera.position.z) < 14) near++;
  AUDIO.update(camera, SANTA, near);
  const jsT1 = performance.now();
  uiStep();
  const jsT2 = performance.now();
  composer.render(clock.dt);
  const jsT3 = performance.now();
  if (window.__prof) {
    const P = window.__prof;
    P.sim = (P.sim || 0) + jsT1 - jsT0;
    P.ui = (P.ui || 0) + jsT2 - jsT1;
    P.gl = (P.gl || 0) + jsT3 - jsT2;
    P.n = (P.n || 0) + 1;
  }
  perfStep(now);
}

// Boot
function begin(variant, saved) {
  if (GAME.mode !== 'title') return;
  GAME.variant = variant;
  setupGifts(variant);
  if (saved && !saved.done) applyProgress(saved);
  else clearProgress();
  updateProgressHUD();
  updateSackHUD();
  GAME.clockShown = -1;
  AUDIO.start();
  $('#title').classList.add('gone');
  setTimeout(() => {
    $('#title').hidden = true;
  }, 900);
  if (saved && !saved.done) {
    enterPlay();
    checkMidnight(); // saved in the moment between the last gift and the finale
  } else startIntro();
  saveProgress();
}
async function boot() {
  try {
    await loadStep('Painting the snow');
    try {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1800))]);
    } catch (e) {
      /* fonts optional */
    }
    setTextures(buildTextures());
    T.signs = drawSignAtlas(SIGN_NAMES);
    drawClockFace(T, 0);
    M.sign = std({ map: T.signs, emissiveMap: T.signs, emissive: '#ffffff', emissiveIntensity: 0.4, roughness: 0.6 });
    M.sign.userData.noCast = true;
    await loadModels(['townsfolk', 'sleigh', 'imp']);
    await buildWorld();
    await loadStep('Waking the townsfolk');
    buildObstacleGrid();
    buildSolidGrid();
    buildNav();
    buildPeopleRig(Q.crowd + 10);
    buildDogRig(10);
    buildDeerRig(8);
    DEER_NAMES.forEach((n, i) => makeDeer(n, PADDOCK[i][0], PADDOCK[i][1]));
    buildSanta();
    setImpList([0, 1, 2, 3, 4].map(() => buildImp()));
    IMPLIST.forEach((i) => (i.g.visible = false));
    buildGiftMeshes(24);
    buildFX();
    buildBalls();
    buildFootprints();
    buildOwnerRings();
    applyGlow();
    loadVoices();
    buildMinimapBase();
    spawnPopulation();
    applySize();
    await loadStep('Lighting the lamps');
    renderer.compile(scene, camera);
    setupTouch();
    const saved = loadProgress();
    if (saved && !saved.done) {
      const b = $('#bCont');
      b.hidden = false;
      b.textContent = `Continue the night (${saved.gifts.length} gifts home)`;
      b.onclick = () => begin(saved.variant, saved);
    }
    $('#bFull').onclick = () => begin('full');
    $('#bShort').onclick = () => begin('short');
    $('#bSound').onclick = $('#bSound2').onclick = toggleSound;
    $('#bHide').onclick = toggleHud;
    $('#bHelp').onclick = toggleHelp;
    $('#bHelpClose').onclick = toggleHelp;
    $('#bHow').onclick = toggleHelp;
    const glowLabel = () => ($('#bGlow').textContent = `Glow: ${SETTINGS.glow}`);
    glowLabel();
    $('#bGlow').onclick = () => {
      toggleGlow();
      glowLabel();
    };
    $('#bWander').onclick = freeRoam;
    $('#bAgain').onclick = () => {
      clearProgress();
      location.reload();
    };
    $('#loading').classList.add('gone');
    $('#title').classList.remove('gone');
    requestAnimationFrame(frame);
  } catch (err) {
    console.error(err);
    $('#loadstep').textContent = 'Something went wrong while building the town. Reload the page to try again.';
  }
}
window.__starlight = {
  CAM,
  renderer,
  scene,
  camera,
  composer,
  GAME,
  SANTA,
  GIFTS,
  DEER,
  PEOPLE,
  NAMED,
  get IMPLIST() {
    return IMPLIST;
  },
  startFinale,
  HANDOVER,
  finishHandover,
  deliver,
  doInteract,
  findInteraction,
  setupGifts,
  begin,
  freeRoam,
  checkMidnight,
  updateProgressHUD,
  findPath,
  walkable,
  NIGHT,
};
boot();
