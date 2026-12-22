/** Every cell is one instanced cube. It is a character on a wall of code, or a block in a landscape. */
export const vertexShader = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aCorner;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aWall;   // where the cell sits as a character
layout(location = 3) in vec3 aLand;   // where it sits as a block
layout(location = 4) in vec3 aSize;   // how big the block is
layout(location = 5) in vec4 aMeta;   // random number, place in the build order, character, tint
layout(location = 6) in float aApp;

uniform mat3 uTurn;
uniform vec3 uTarget;
uniform float uDistance;
uniform vec2 uFocal;
uniform vec2 uCentre;
uniform vec2 uDepth;
uniform float uWorld;
uniform float uBuild;
uniform float uPulse;
uniform float uPointer;
uniform vec2 uPointerWall;
uniform vec2 uPointerLand;
uniform float uKind;       // 0 field, 1 letters, 2 the ledge the letters stand on
uniform float uLettersX;
uniform float uHalf;       // half the width of the address
uniform float uApp;

out vec2 vGlyphUv;
out vec3 vNormal;
out vec3 vInside;
out vec3 vPlace;
out float vBlock;
out float vGlow;
out float vCode;
flat out float vTint;
flat out float vRandom;
flat out float vFront;

const float PI = 3.14159265;

void main() {
  float random = aMeta.x;
  vec3 wall = aWall;
  vec3 land = aLand;
  if (uKind > 0.5) { wall.x += uLettersX; land.x += uLettersX; }

  // The change runs outwards from the address.
  float reach = length(wall.xy * vec2(1.0, 1.6));
  float delay = uKind > 0.5 ? random * 0.2 : clamp(reach / 95.0, 0.0, 1.0) * 0.55 + random * 0.12;
  float t = clamp(uWorld * 1.67 - delay, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);

  float ring = exp(-pow((reach - uPulse * 125.0) / 8.0, 2.0)) * (1.0 - uPulse) * step(0.0001, uPulse);
  vec2 fromWall = wall.xy - uPointerWall;
  vec2 fromLand = land.xz - uPointerLand;
  float nearWall = exp(-dot(fromWall, fromWall) / 70.0) * uPointer * (1.0 - t);
  float nearLand = exp(-dot(fromLand, fromLand) / 26.0) * uPointer * t;

  vec3 size = mix(vec3(1.0, 1.0, 0.02), aSize, t);
  float grown = 1.0;
  if (uKind > 0.5) grown = smoothstep(aMeta.y, aMeta.y + 0.1, uBuild * 1.1002);
  if (uKind > 1.5) grown *= t;

  vec3 centre = mix(wall, land, t);
  float flight = sin(PI * t);
  if (uKind < 0.5) {
    centre.y += flight * (1.0 + random * 7.0);
    centre.y += t * (nearLand * 2.4 + ring * 2.2);
  } else {
    centre.y += (1.0 - grown) * 10.0 * t;
    centre.z += (1.0 - grown) * 16.0 * (1.0 - t) + nearWall * 1.2 + flight * 6.0 * random;
  }

  vec3 inside = aCorner * size;
  vec3 place = inside * grown;
  vec3 normal = aNormal;
  if (flight > 0.001) {
    float angle = t * 2.0 * PI * (random > 0.5 ? 1.0 : -1.0);
    float c = cos(angle), s = sin(angle);
    mat3 spin = mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
    // Tall columns turn as if they were single blocks, so nothing sweeps through the picture.
    place.y = mix(place.y, clamp(place.y, -0.5, 0.5), smoothstep(0.0, 0.25, flight));
    place = spin * place;
    normal = spin * normal;
  }
  place += centre;

  vec3 view = uTurn * (place - uTarget);
  view.z -= uDistance;
  gl_Position = vec4(view.xy * uFocal - uCentre * view.z, uDepth.x * view.z + uDepth.y, -view.z);

  vGlyphUv = vec2(mod(aMeta.z, 16.0) + aCorner.x + 0.5, floor(aMeta.z / 16.0) + 0.5 - aCorner.y) / vec2(16.0, 6.0);
  vNormal = normal;
  vInside = inside + size * 0.5;
  vInside.y = size.y * 0.5 - inside.y;
  vPlace = place;
  vBlock = smoothstep(0.12, 0.55, t);
  vTint = aMeta.w;
  vRandom = random;
  vFront = step(0.5, aNormal.z);

  // Code is readable around the address and fades towards the headline and the buttons.
  float band = 1.0 - smoothstep(9.0, 23.0, abs(wall.y - uTarget.y) - uTarget.y + 2.0);
  float chosen = step(abs(aApp - uApp), 0.1);
  vCode = band * (0.4 + 0.6 * chosen) + band * nearWall * 0.9 + ring * 0.75;

  // The letters are the light source of the landscape.
  float along = 1.0 - smoothstep(uHalf - 2.0, uHalf + 16.0, abs(place.x));
  vGlow = along * exp(-abs(place.z) / 7.5) * smoothstep(0.35, 1.0, uBuild) + nearLand * 0.35 + ring * 0.6;
}`;

export const fragmentShader = `#version 300 es
precision highp float;
in vec2 vGlyphUv;
in vec3 vNormal;
in vec3 vInside;
in vec3 vPlace;
in float vBlock;
in float vGlow;
in float vCode;
flat in float vTint;
flat in float vRandom;
flat in float vFront;
uniform sampler2D uGlyphs;
uniform float uKind;
uniform float uCaret;
uniform vec2 uFade;        // where the landscape ends: towards the viewer, towards the horizon
out vec4 colour;

const vec3 LILAC = vec3(0.796, 0.733, 1.0);
const vec3 INK = vec3(0.07, 0.01, 0.22);
const vec3 TORCH = vec3(1.0, 0.63, 0.2);

vec3 syntax(float tint) {
  if (tint < 0.5) return vec3(0.45, 0.38, 0.72);
  if (tint < 1.5) return vec3(0.62, 0.52, 1.0);
  if (tint < 2.5) return vec3(0.93, 0.9, 1.0);
  return vec3(1.0, 0.74, 0.42);
}

/** Darkens the seams between blocks, but only while they are wide enough to see. */
float seams() {
  vec3 q = abs(fract(vInside) - 0.5);
  vec3 w = fwidth(vInside);
  vec3 line = smoothstep(vec3(0.5) - vec3(0.05) - w, vec3(0.5) - vec3(0.02), q);
  vec3 facing = abs(vNormal);
  line *= 1.0 - smoothstep(0.4, 0.9, facing);
  float width = max(max(w.x, w.y), w.z);
  return max(max(line.x, line.y), line.z) * (1.0 - smoothstep(0.25, 0.6, width));
}

void main() {
  float glyph = vFront * texture(uGlyphs, vGlyphUv).r;
  float up = max(vNormal.y, 0.0);
  float front = max(vNormal.z, 0.0);
  float shade = 0.3 + 0.7 * up + 0.3 * front;

  if (uKind > 0.5 && uKind < 1.5) {
    vec3 code = mix(LILAC, INK, glyph * 0.3);
    // The fronts shine and the other sides stay darker, so the address reads at a glance.
    vec3 block = vec3(0.42, 0.17, 0.05) + vec3(0.58, 0.6, 0.33) * front + vec3(0.4, 0.24, 0.05) * up;
    block *= 1.0 - 0.22 * seams();
    block *= 0.94 + 0.1 * vRandom;
    float alpha = vTint > 8.5 ? uCaret : vTint > 7.5 ? 0.5 : 1.0;
    colour = vec4(mix(code, block, vBlock) * alpha, alpha);
    if (alpha < 0.02) discard;
    return;
  }

  float height = smoothstep(-9.0, 13.0, vPlace.y);
  vec3 ground = mix(vec3(0.085, 0.035, 0.26), vec3(0.36, 0.13, 0.86), height);
  ground *= 0.86 + 0.28 * vRandom;
  vec3 block = ground * shade;
  block *= 1.0 - 0.42 * seams();
  block += TORCH * vGlow * (0.1 + 0.42 * up + (vPlace.z < 0.0 ? 0.5 : 0.12) * front);
  // A few other lights in the distance: more servers.
  if (uKind < 0.5 && vRandom > 0.9935 && vPlace.z < -8.0) block = mix(TORCH, LILAC, step(0.9968, vRandom)) * (0.45 + 0.55 * shade);

  float solid = 1.0;
  if (uKind < 0.5) solid = smoothstep(uFade.x, uFade.x - 15.0, vPlace.z) * smoothstep(uFade.y, uFade.y + 20.0, vPlace.z);
  float written = glyph * clamp(vCode, 0.0, 1.0);
  float alpha = mix(written, solid, vBlock);
  if (alpha < 0.012) discard;
  colour = vec4(mix(syntax(vTint) * written, block * solid, vBlock), alpha);
}`;
