// Every vertex of every word evaluates the flower's surface itself, so words curve with
// the petal at any stage of opening. The same shader draws the reflection (uMirror = 1).
export const wordVertex = /* glsl */ `
  attribute vec4 aRect, aPlace, aParams;
  attribute vec3 aColor, aLife;   // aLife: kind, delay, seed
  uniform float uTime, uGrow, uBud, uGather, uBloom, uLeaf, uTilt, uLoose, uMirror;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vShow, vFlight;

  const float STEM_H = 5.4;

  float outline(float u) {
    u = clamp(u, 0.0, 1.0);
    return 1.72 * pow(u, 0.62) * pow(1.0 - u, 0.5);
  }
  vec3 stem(float t) {
    float sway = t * t * 0.1 * sin(uTime * 0.55);
    return vec3(0.34 * sin(t * 3.0) + sway, STEM_H * t, 0.22 * sin(t * 4.2) + 0.5 * sway * cos(uTime * 0.31));
  }
  // Point on an arc that leaves the axis at angle phi and turns by bend: (outward, up)
  vec2 arc(float u, float L, float phi, float bend) {
    if (abs(bend) < 0.01) bend = 0.01;
    float a = phi + bend * u;
    return vec2(cos(phi) - cos(a), sin(a) - sin(phi)) * L / bend;
  }

  vec3 petal(float u, float v, float open) {
    float th = aParams.x, k = aParams.y, L = aParams.z, W = aParams.w;
    float phi  = mix(0.10 + 0.62 * k, 0.06 + 1.66 * pow(k, 1.1), open);
    float bend = mix(-(0.35 + 1.15 * k), -1.15 + 1.6 * k, open);
    vec2 c = arc(u, L, phi, bend);
    float r = 0.03 + 0.24 * k + c.x;
    float a = phi + bend * u;
    float w = W * outline(u);
    float x = v * w;
    // closed petals wrap round the bud, open ones flatten out
    float R = max(r, 0.1) / mix(1.0, 0.25, open);
    float turn = clamp(x / R, -2.4, 2.4);
    vec3 er = vec3(cos(th), 0.0, sin(th)), el = vec3(-sin(th), 0.0, cos(th));
    vec3 p = er * (r - R + R * cos(turn)) + el * R * sin(turn) + vec3(0.0, c.y + 0.42 * (1.0 - k) * (1.0 - k), 0.0);
    vec3 inward = vec3(0.0, sin(a), 0.0) - er * cos(a);
    return p + inward * w * v * v * mix(0.25, 0.62, open);   // the dahlia's folded-in edges
  }

  vec3 leaf(float u, float v, float open) {
    float th = aParams.x, L = aParams.z;
    vec2 c = arc(u, L, mix(0.12, 0.72, open), mix(0.1, 1.15, open));
    float a = mix(0.12, 0.72, open) + mix(0.1, 1.15, open) * u;
    float w = aParams.w * outline(u) * mix(0.35, 1.0, open);
    vec3 er = vec3(cos(th), 0.0, sin(th)), el = vec3(-sin(th), 0.0, cos(th));
    vec3 up = vec3(0.0, sin(a), 0.0) - er * cos(a);
    float wave = 0.05 * sin(u * 14.0 + v * 2.0) * v * v;
    return stem(aParams.y) + er * c.x + vec3(0.0, c.y, 0.0) + el * v * w
         + up * (abs(v) * w * mix(1.1, 0.38, open) + wave);
  }

  vec3 tube(float t, float around) {
    float ang = aPlace.y + t * 9.0 + around / 0.09;
    float r = 0.085 + 0.05 * pow(1.0 - t, 6.0);
    return stem(t) + vec3(cos(ang), 0.0, sin(ang)) * r;
  }

  vec3 placeHead(vec3 p) {
    float s = sin(uTilt), c = cos(uTilt);
    p *= uBud;
    p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
    return stem(uGrow) + p;
  }

  vec3 surface(vec2 q, float open) {
    float u = aPlace.x + q.x * aPlace.z;
    if (aLife.x < 0.5) return tube(u, q.y * aPlace.w);
    float v = aPlace.y + q.y * aPlace.w;
    if (aLife.x < 1.5) return leaf(u, v, open);
    return placeHead(petal(u, v, open));
  }

  void main() {
    float kind = aLife.x, delay = aLife.y, seed = aLife.z;
    vec2 q = position.xy;
    vUv = mix(aRect.xy, aRect.zw, uv);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 p, n;
    float arrive;

    if (kind > 2.5) {                                   // loose words
      float life = fract(uTime * 0.035 + delay);
      float ang = aParams.x + life * 2.2;
      float rad = 1.5 + life * (1.5 + 3.0 * aParams.y);
      vec3 at = stem(uGrow) + vec3(cos(ang) * rad, 0.5 + 1.3 * aParams.z, sin(ang) * rad);
      at.y = mix(at.y, 0.03, pow(life, 1.4));
      float rock = 0.5 * sin(uTime * (0.6 + aParams.w) + seed * 20.0);
      vec2 s = q * aPlace.zw;
      s = vec2(s.x * cos(rock) - s.y * sin(rock), s.x * sin(rock) + s.y * cos(rock));
      p = at + right * s.x + up * s.y;
      n = vec3(0.0, 1.0, 0.0);
      arrive = 1.0;
      vShow = uLoose * smoothstep(0.0, 0.12, life) * smoothstep(1.0, 0.88, life);
      vShow *= smoothstep(1.5, 4.0, distance(cameraPosition, at));   // never right in the viewer's face
      vFlight = 0.25;
    } else {
      float open;
      if (kind < 0.5)      { open = 1.0; arrive = (uGrow - delay) / 0.05; }
      else if (kind < 1.5) { open = smoothstep(0.25, 1.0, uLeaf); arrive = (uLeaf - delay * 0.6) / 0.3; }
      else {
        open = smoothstep(0.0, 1.0, (uBloom - (1.0 - aParams.y) * 0.62) / 0.38);
        arrive = (uGather - delay * 0.93) / 0.07;
      }
      arrive = clamp(arrive, 0.0, 1.0);

      vec3 home = surface(q, open);
      vec3 mid = surface(vec2(0.0), open);
      n = normalize(cross(surface(vec2(0.25, 0.0), open) - mid, surface(vec2(0.0, 0.4), open) - mid) + 1e-9);

      // Fly in on a loose spiral, facing the viewer, then settle onto the surface.
      float e = 1.0 - pow(1.0 - arrive, 3.0);
      float ang = seed * 44.0 + (1.0 - e) * 2.6;
      float near = mix(0.3, 1.0, uBud);           // a tight swarm round the bud, wider later
      float rad = (1.0 - e) * (1.6 + 3.2 * fract(seed * 17.0)) * near;
      vec3 centre = mid + vec3(cos(ang) * rad, (1.0 - e) * (fract(seed * 91.0) * 3.4 - 1.2) * mix(near, 1.0, 0.4), sin(ang) * rad);
      centre.y = max(centre.y, 0.04);
      float size = 0.075 * mix(0.6, 1.0, seed) * mix(0.35, 1.0, uBud);
      vec2 dims = vec2(size * (aRect.z - aRect.x) / (aRect.w - aRect.y) * ATLAS_ASPECT, size);
      vec3 flying = centre + right * q.x * dims.x + up * q.y * dims.y;
      float land = smoothstep(0.5, 1.0, arrive);
      p = mix(flying, home, land);
      vShow = smoothstep(0.0, 0.4, arrive);
      vFlight = 1.0 - land;
    }

    // Light: warm key from above, plus a glow of light passing through thin petals.
    vec3 V = normalize(cameraPosition - p);
    vec3 key = normalize(vec3(0.5, 0.8, 0.6));
    float d = dot(n, key), facing = abs(dot(n, V));
    float light = 0.34 + 0.72 * abs(d);
    vColor = aColor * light + aColor * aColor * vec3(1.0, 0.55, 0.4) * pow(1.0 - facing, 2.0) * 0.55;
    vColor += aColor * vFlight * 0.6;

    if (p.y < 0.0) vShow = 0.0;
    if (uMirror > 0.5) {
      float depth = p.y;
      p.y = -p.y;
      float spread = 0.012 + 0.012 * depth;
      p.x += spread * sin(p.y * 7.0 + uTime * 1.1) + spread * 0.5 * sin(p.y * 17.0 - uTime * 1.7);
      vColor *= vec3(0.42, 0.36, 0.46) * exp(-depth * 0.13);
    }
    vColor *= exp(-pow(distance(cameraPosition, p) * 0.018, 2.0));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`

export const wordFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uMapSize;
  uniform float uMirror;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vShow, vFlight;
  void main() {
    if (vShow < 0.01) discard;
    float a = texture2D(uMap, vUv, uMirror * 1.2).a;
    // small, distant letters lose weight in the mipmaps; give it back
    vec2 px = fwidth(vUv * uMapSize);
    a *= 1.0 + 0.3 * max(0.0, log2(max(px.x, px.y)));
    float edge = mix(1.0, 0.42, vShow);
    a = smoothstep(edge - 0.18, edge + 0.18, a);
    if (a < 0.02) discard;
    gl_FragColor = vec4(vColor, a);
  }
`

export const waterVertex = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
export const waterFragment = /* glsl */ `
  uniform float uTime, uBloom;
  varying vec2 vP;
  void main() {
    float r = length(vP);
    float rings = 0.0;
    for (int i = 0; i < 3; i++) {
      float life = fract(uTime * 0.09 + float(i) / 3.0);
      float x = (r - life * 7.0) * 5.0;
      rings += exp(-x * x) * sin(x * 3.0 + 1.5) * (1.0 - life) * smoothstep(0.0, 0.1, life);
    }
    float glow = exp(-r * 0.42) * (0.25 + 0.75 * uBloom);
    vec3 c = vec3(0.30, 0.07, 0.10) * glow * 0.32 + vec3(1.0, 0.55, 0.48) * max(rings, 0.0) * 0.07;
    gl_FragColor = vec4(c, 1.0);
  }
`

export const pollenVertex = /* glsl */ `
  attribute float aSeed;
  uniform float uTime, uScale;
  varying float vA;
  void main() {
    vec3 p = position;
    p.y = mod(p.y + uTime * (0.04 + 0.07 * aSeed), 11.0);
    p.xz += 0.4 * vec2(sin(uTime * 0.2 + aSeed * 50.0), cos(uTime * 0.16 + aSeed * 31.0));
    vec4 m = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uScale * (0.012 + 0.022 * aSeed) / -m.z;
    vA = smoothstep(0.0, 4.0, uTime) * smoothstep(0.0, 0.8, p.y) * (0.3 + 0.7 * pow(0.5 + 0.5 * sin(uTime * (0.5 + aSeed) + aSeed * 70.0), 2.0));
    gl_Position = projectionMatrix * m;
  }
`
export const pollenFragment = /* glsl */ `
  varying float vA;
  void main() {
    float d = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vec3(1.0, 0.72, 0.45) * d * vA * 0.55, 1.0);
  }
`
