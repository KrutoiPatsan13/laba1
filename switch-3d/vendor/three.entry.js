// Источник сборки vendor/three.bundle.js: только то, что нужно странице.
// Пересборка (three 0.187.0, esbuild 0.28.2):
//   npm i three@0.187.0 esbuild@0.28.2
//   npx esbuild three.entry.js --bundle --minify --format=iife --global-name=THREE \
//     --legal-comments=eof --outfile=three.bundle.js
export {
  WebGLRenderer, WebGLRenderTarget, Scene, PerspectiveCamera, OrthographicCamera, Group, Mesh,
  Vector2, Vector3, Matrix4, Quaternion, Euler, Spherical, Color, Box3, Raycaster, MathUtils,
  BufferGeometry, Float32BufferAttribute,
  BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, LatheGeometry, ExtrudeGeometry,
  PlaneGeometry, CircleGeometry, TubeGeometry, CatmullRomCurve3, Shape, Path,
  MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, ShadowMaterial,
  CanvasTexture, SRGBColorSpace, NeutralToneMapping, PCFShadowMap,
  DirectionalLight, PMREMGenerator, DoubleSide, BackSide, NoBlending, AdditiveBlending,
} from 'three';
export { OrbitControls } from 'three/addons/controls/OrbitControls.js';
export { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
