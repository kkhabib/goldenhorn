// Landscape-always view. iOS home-screen apps can't lock orientation, so in portrait
// the whole game is drawn rotated 90° and touch coordinates are mapped back.
function screenSize() {
  // iOS home-screen apps: innerWidth/innerHeight can be stale or exclude the status bar
  // at launch, while the page really covers the whole screen. Use the screen itself there.
  if (navigator.standalone && screen.width && screen.height) {
    const portrait = matchMedia('(orientation: portrait)').matches;
    const a = Math.min(screen.width, screen.height), b = Math.max(screen.width, screen.height);
    return portrait ? [a, b] : [b, a];
  }
  const de = document.documentElement;
  return [de.clientWidth || innerWidth, de.clientHeight || innerHeight];
}
export const view = {
  W: innerWidth, H: innerHeight, rot: false, sw: innerWidth, sh: innerHeight,
  update() {
    const [sw, sh] = screenSize();
    this.sw = sw; this.sh = sh;
    this.rot = sh > sw;
    this.W = this.rot ? sh : sw; this.H = this.rot ? sw : sh;
    const app = document.getElementById('app');
    app.style.width = this.W + 'px'; app.style.height = this.H + 'px';
    app.style.transform = this.rot ? `translateX(${sw}px) rotate(90deg)` : 'none';
    const bc = document.body.classList;
    bc.toggle('rot', this.rot);
    bc.toggle('compact', this.H <= 400); bc.toggle('narrow', this.W <= 700);
  },
  changed() { const [sw, sh] = screenSize(); return sw !== this.sw || sh !== this.sh; },
  // screen (client) coordinates -> game coordinates
  local(cx, cy) { return this.rot ? [cy, this.sw - cx] : [cx, cy]; },
};
