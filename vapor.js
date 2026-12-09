'use strict';

function makeVaporField(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
    premultipliedAlpha: true,
  });
  if (!gl) return null;

  const vertexSource = `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform vec2 resolution;
    uniform vec2 pointer;
    uniform float time;
    uniform float travel;

    float haze(vec2 coord) {
      float a = sin(coord.x * 2.8 + sin(coord.y * 2.2));
      float b = sin(coord.y * 5.7 + sin(coord.x * 4.6 + 0.5));
      return 0.55 * a + 0.22 * b;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / resolution;
      vec2 screen = (gl_FragCoord.xy - 0.5 * resolution) / resolution.y;
      vec2 origin = vec2(0.23, -0.21) + pointer * 0.043;
      vec3 color = vec3(0.0);
      float alpha = 0.0;

      // The ray crosses five animated mist planes at successively greater depth.
      for (int index = 0; index < 5; index++) {
        float layer = float(index);
        float depth = 1.0 + layer * 0.42;
        vec2 place = screen * depth + origin + pointer * (0.04 * layer);
        float w = time * (0.28 + layer * 0.028) + layer * 1.65 + travel * 4.0;
        float rail = 0.26 * sin(place.x * 2.0 - w)
                   + 0.075 * sin(place.x * 6.4 + w * 0.6)
                   + 0.065 * haze(place * 1.4 + vec2(w, 0.0));
        float distance = abs(place.y - rail + 0.29 * place.x + 0.23 - layer * 0.044);
        float catchLight = exp(-distance * (9.0 + layer * 4.0));
        float filament = exp(-distance * (48.0 + layer * 5.0));
        float fog = (catchLight * 0.15 + filament * 0.075)
                    * (0.47 + 0.53 * smoothstep(0.05, 0.78, uv.x));
        vec3 tint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 1.0, 0.90), fract(layer * 0.36));
        color += tint * fog * (1.0 - alpha);
        alpha += fog * (1.0 - alpha);
      }

      // A narrow highlight tracks the diagonal cut to the second set.
      float cut = abs(uv.x - (1.28 - travel * 1.65) + (uv.y - 0.5) * 0.23);
      float flash = exp(-cut * 49.0) * smoothstep(0.22, 0.34, travel) * (1.0 - smoothstep(0.55, 0.7, travel));
      color += vec3(1.0, 1.0, 0.91) * flash * 0.13 * (1.0 - alpha);
      alpha += flash * 0.13 * (1.0 - alpha);
      gl_FragColor = vec4(color, alpha);
    }
  `;

  function shader(kind, code) {
    const result = gl.createShader(kind);
    gl.shaderSource(result, code);
    gl.compileShader(result);
    if (gl.getShaderParameter(result, gl.COMPILE_STATUS)) return result;
    gl.deleteShader(result);
    return null;
  }

  const vertex = shader(gl.VERTEX_SHADER, vertexSource);
  const fragment = shader(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

  gl.useProgram(program);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const resolution = gl.getUniformLocation(program, 'resolution');
  const pointer = gl.getUniformLocation(program, 'pointer');
  const time = gl.getUniformLocation(program, 'time');
  const travel = gl.getUniformLocation(program, 'travel');

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    canvas.hidden = true;
  });

  return {
    resize(compact) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height || gl.isContextLost()) return;
      const scale = Math.min(1, (compact ? 460 : 840) / Math.max(width, height));
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(resolution, w, h);
    },
    draw(seconds, progress, x, y) {
      if (gl.isContextLost() || canvas.hidden) return;
      gl.uniform1f(time, seconds);
      gl.uniform1f(travel, progress);
      gl.uniform2f(pointer, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function makeCanvasMist(canvas) {
  const context = canvas.getContext('2d');
  if (!context) return null;
  let w = 1;
  let h = 1;
  return {
    resize(compact) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(1, (compact ? 460 : 840) / Math.max(width, height));
      w = canvas.width = Math.round(width * scale);
      h = canvas.height = Math.round(height * scale);
    },
    draw(time, progress, x, y) {
      context.clearRect(0, 0, w, h);
      for (let i = 0; i < 5; i++) {
        const depth = i / 4;
        const crest = h * (.52 + depth * .19 + y * depth * .046);
        const drift = Math.sin(time * .47 + i * 1.4 + progress * 5.7);
        const shift = x * w * (.025 + depth * .02);
        context.beginPath();
        context.moveTo(-w * .1, crest + drift * 21);
        context.bezierCurveTo(
          w * .32 + shift, crest - h * (.29 + drift * .12),
          w * .64 + shift, crest + h * (.33 - depth * .09),
          w * 1.12, crest - h * .42 - drift * 14
        );
        context.lineWidth = (4 + i * 2) * Math.max(.45, h / 600);
        context.shadowColor = '#f4fcff';
        context.shadowBlur = 16 + i * 4;
        context.strokeStyle = 'rgba(247, 254, 255, ' + (.09 + depth * .065) + ')';
        context.stroke();
      }
      context.shadowBlur = 0;
    },
  };
}
