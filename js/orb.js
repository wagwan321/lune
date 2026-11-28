/* ==========================================================
   LUNE — WebGL moon
   A real lunar surface wrapped on a slowly turning sphere,
   washed in the Lune sunset gradient, with crater relief lit
   by a light that follows the cursor, plus a soft halo.
   ========================================================== */
(function () {
  const VERT = `
    attribute vec2 aPos;
    void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform vec2  uRes;
    uniform float uTime;
    uniform vec2  uMouse;
    uniform vec2  uCenter;   // in min-dimension units, y up
    uniform float uRadius;   // in min-dimension units
    uniform float uOpacity;
    uniform float uGlow;
    uniform float uDetail;   // 1 = full moon surface, 0 = pure gradient
    uniform float uSpin;     // rotation angle (radians)
    uniform vec2  uClip;     // visible gl y-range in device px (min, max)
    uniform sampler2D uMoon;
    uniform float uHasTex;
    uniform float uHorizon;  // horizon line, gl y in device px
    uniform float uReflect;  // 0..1 sea reflection strength

    const float PI = 3.14159265;
    const vec3 C1 = vec3(0.957, 0.573, 0.153); // #F49227 tangerine
    const vec3 C2 = vec3(0.973, 0.714, 0.384); // #F8B662 apricot
    const vec3 C3 = vec3(0.953, 0.800, 0.490); // #F3CC7D butter
    const vec3 C4 = vec3(1.000, 0.992, 0.847); // #FFFDD8 horizon
    const vec3 C5 = vec3(0.671, 0.820, 0.761); // #ABD1C2 sage
    const vec3 C6 = vec3(0.459, 0.784, 0.847); // #75C8D8 aqua

    vec3 palette(float t){
      t = clamp(t, 0., 1.);
      vec3 c = mix(C1, C2, smoothstep(0.00, 0.26, t));
      c = mix(c, C3, smoothstep(0.22, 0.46, t));
      c = mix(c, C4, smoothstep(0.46, 0.58, t));
      c = mix(c, C5, smoothstep(0.58, 0.76, t));
      c = mix(c, C6, smoothstep(0.74, 1.00, t));
      return c;
    }

    // sphere normal (view space) -> moon texture uv, after rotation
    vec2 moonUV(vec3 n){
      float c = cos(uSpin), s = sin(uSpin);
      // small axial tilt toward the viewer
      vec3 r = vec3(c*n.x + s*n.z, n.y, -s*n.x + c*n.z);
      float ct = cos(.22), st = sin(.22);
      r = vec3(r.x, ct*r.y - st*r.z, st*r.y + ct*r.z);
      float lon = atan(r.x, r.z) / (2.*PI) + .5;
      float lat = asin(clamp(r.y, -1., 1.)) / PI + .5;
      return vec2(lon, 1. - lat);
    }

    vec4 moon(vec2 uv, float m){
      vec2 p = uv - uCenter;
      float d = length(p);
      float R = max(uRadius, 1e-4);

      vec2 q = p / R;
      float qq = dot(q,q);
      float z = sqrt(max(0., 1. - qq));
      vec3 n = normalize(vec3(q, z + 1e-3));
      float lat = q.y;

      // base: the Lune sunset gradient, top to bottom
      vec3 grad = palette(.5 - .5*lat + .03*sin(q.x*3. + uTime*.2));

      // lunar surface
      float h = .62;
      vec3 bumpN = n;
      if (uHasTex > .5) {
        vec2 t = moonUV(n);
        h = texture2D(uMoon, t).r;
        // relief from neighbouring samples
        float e = 1.2 / 1024.;
        float hx = texture2D(uMoon, t + vec2(e, 0.)).r;
        float hy = texture2D(uMoon, t + vec2(0., e)).r;
        vec3 tangent = normalize(vec3(n.z, 0., -n.x) + 1e-4);
        vec3 bitan = normalize(cross(n, tangent));
        bumpN = normalize(n - (tangent*(hx - h) + bitan*(hy - h)) * 3.5 * uDetail);
      }

      // light follows the cursor
      vec3 L = normalize(vec3(-.45 + uMouse.x*.8, .5 + uMouse.y*.5, .75));
      float diff = clamp(dot(bumpN, L), 0., 1.);
      float terminator = smoothstep(-.25, .55, dot(n, L));

      // moon albedo washed in the gradient
      float hs = smoothstep(.05, .95, h);
      vec3 surf = grad * (.80 + .30*hs);
      surf = mix(surf, C4, .10*hs);
      vec3 lit = surf * (.80 + .28*diff) * mix(.90, 1., terminator);
      vec3 flat_ = grad * (.86 + .22*clamp(dot(n, L), 0., 1.));
      vec3 col = mix(flat_, lit, uDetail);

      // rim glow
      float rim = pow(1. - z, 2.4);
      col += rim * mix(vec3(1.,.78,.45), vec3(.55,.85,.9), smoothstep(-1.,1.,-lat)) * .38;

      float aa = 1.5 / m;
      float inside = 1. - smoothstep(R - aa, R + aa, d);

      float hd = max(d - R, 0.);
      float halo = exp(-hd*5.5/max(R,.25)) * .55 + exp(-hd*22./max(R,.25))*.35;
      vec3 haloCol = mix(C2, C6, smoothstep(-R, R, -p.y));
      halo *= uGlow * (1. - inside);

      vec3 rgb = col*inside + haloCol*halo;
      float a  = clamp(inside + halo, 0., 1.);
      return vec4(rgb, a);
    }

    void main(){
      if (gl_FragCoord.y < uClip.x || gl_FragCoord.y > uClip.y) discard;
      float m = min(uRes.x, uRes.y);
      vec2 uv = (gl_FragCoord.xy - .5*uRes) / m;
      float hy = (uHorizon - .5*uRes.y) / m;
      vec4 c;
      if (uv.y >= hy || uReflect <= 0.001) {
        c = moon(uv, m);
      } else {
        // the moon sinks behind the sea line; below it we see its reflection
        float dy = hy - uv.y;
        float px = uv.y * m;
        float rip = sin(px*.11 + uTime*1.7) * .5 + sin(px*.037 - uTime*1.1) * .5;
        vec2 ruv = vec2(uv.x + rip * (.004 + dy*.05), hy + dy*1.15);
        vec4 r = moon(ruv, m);
        float streak = smoothstep(.15, .85, sin(px*.32 + rip*2.5 + uTime*.6)*.5 + .5);
        r *= (.28 + .5*streak) * exp(-dy*2.4);
        r.rgb *= vec3(.92, 1.0, 1.05);
        c = mix(moon(uv, m), r, uReflect);
      }
      gl_FragColor = c * uOpacity;
    }
  `;

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  class Orb {
    constructor(canvas, textureUrl) {
      this.canvas = canvas;
      this.state = { cx: 0, cy: .035, r: .34, opacity: 1, glow: 1, detail: 1, spin: 0, clipMin: 0, clipMax: 1e6, visible: true, horizon: -1e5, reflect: 0 };
      this.mouse = { x: 0, y: 0, tx: 0, ty: 0 };
      this.hasTex = 0;
      const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
      if (!gl) { this.failed = true; return; }
      this.gl = gl;
      const vs = compile(gl, gl.VERTEX_SHADER, VERT);
      const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) { this.failed = true; return; }
      const prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.failed = true; return; }
      gl.useProgram(prog);
      this.prog = prog;

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      this.u = {};
      ['uRes', 'uTime', 'uMouse', 'uCenter', 'uRadius', 'uOpacity', 'uGlow', 'uDetail', 'uSpin', 'uClip', 'uMoon', 'uHasTex', 'uHorizon', 'uReflect']
        .forEach(n => this.u[n] = gl.getUniformLocation(prog, n));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      if (textureUrl) this.loadTexture(textureUrl);

      this.resize = this.resize.bind(this);
      window.addEventListener('resize', this.resize);
      if (window.ResizeObserver) new ResizeObserver(this.resize).observe(canvas);
      this.resize();

      window.addEventListener('pointermove', e => {
        this.mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
        this.mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
      }, { passive: true });
    }

    loadTexture(url) {
      const gl = this.gl;
      const img = new Image();
      img.onload = () => {
        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.uniform1i(this.u.uMoon, 0);
        this.hasTex = 1;
        this.onTexture && this.onTexture();
      };
      img.src = url;
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      this.dpr = dpr;
      const w = this.canvas.clientWidth || document.documentElement.clientWidth, h = this.canvas.clientHeight || window.innerHeight;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    render(timeSec) {
      if (this.failed) return;
      const gl = this.gl, s = this.state;
      if (!s.visible || s.opacity <= .001) {
        if (this._drawn) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this._drawn = false; }
        return;
      }
      this.mouse.x += (this.mouse.tx - this.mouse.x) * .05;
      this.mouse.y += (this.mouse.ty - this.mouse.y) * .05;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
      gl.uniform1f(this.u.uTime, timeSec);
      gl.uniform2f(this.u.uMouse, this.mouse.x, this.mouse.y);
      gl.uniform2f(this.u.uCenter, s.cx + this.mouse.x * .008, s.cy + this.mouse.y * .004);
      gl.uniform1f(this.u.uRadius, s.r);
      gl.uniform1f(this.u.uOpacity, s.opacity);
      gl.uniform1f(this.u.uGlow, s.glow);
      gl.uniform1f(this.u.uDetail, s.detail * this.hasTex);
      gl.uniform1f(this.u.uSpin, s.spin + this.mouse.x * .25);
      gl.uniform1f(this.u.uHasTex, this.hasTex);
      gl.uniform2f(this.u.uClip, s.clipMin * this.dpr, s.clipMax * this.dpr);
      gl.uniform1f(this.u.uHorizon, s.horizon * this.dpr);
      gl.uniform1f(this.u.uReflect, s.reflect);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this._drawn = true;
    }
  }

  window.LuneOrb = Orb;
})();
